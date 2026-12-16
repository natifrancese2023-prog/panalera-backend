const pool = require('../db');
const stockService = require('../services/stockService');
const cuentaCorrienteModel = require('./cuentaCorrienteModel');
const cajaModel = require('./cajaModel');
const notaCreditoModel = require('./notaCreditoModel');
const { AppError } = require('./errors');

const crear = async ({ id_pedido, forma_pago, observaciones }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const pedidoRes = await client.query(
      'SELECT * FROM public.pedido WHERE id_pedido = $1 FOR UPDATE',
      [id_pedido],
    );
    const pedido = pedidoRes.rows[0];
    if (!pedido) throw new AppError('Pedido no encontrado.', 404);

    if (pedido.estado !== 'entregado') {
      throw new AppError('El pedido debe estar en estado entregado para facturar.', 409);
    }

    const facturaExistente = await client.query(
      'SELECT id_factura FROM public.factura WHERE id_pedido = $1',
      [id_pedido],
    );
    if (facturaExistente.rowCount > 0) {
      throw new AppError('Este pedido ya fue facturado.', 409);
    }

    throw new AppError(
      'La creación de facturas de ventas debe realizarse mediante Cobrar/Venta Directa.',
      409,
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const obtenerTodas = async () => {
  const result = await pool.query(`
    SELECT
      f.*,
      p.id_pedido,
      p.id_cliente,
      p.estado AS pedido_estado,
      u.nombre AS cliente_nombre,
      u.apellido AS cliente_apellido,
      u.email AS cliente_email
    FROM public.factura f
    JOIN public.pedido p ON p.id_pedido = f.id_pedido
    JOIN public.usuario u ON u.id_usuario = p.id_cliente
    ORDER BY f.fecha DESC
  `);
  return result.rows;
};
const obtenerPorId = async (id) => {
  const facturaResult = await pool.query(`
    SELECT
      f.*,
      u.nombre AS cliente_nombre,
      u.apellido AS cliente_apellido,
      u.email AS cliente_email
    FROM factura f
    JOIN pedido p ON p.id_pedido = f.id_pedido
    JOIN usuario u ON u.id_usuario = p.id_cliente
    WHERE f.id_factura = $1
  `, [id]);

  const factura = facturaResult.rows[0];

  if (!factura) {
    return null;
  }

  const detalleResult = await pool.query(`
    SELECT
      dp.id_detalle,
      dp.id_producto,
      dp.id_variante,
      pr.nombre AS nombre_producto,
      pv.nombre_variante,
      dp.cantidad,
      dp.precio_unitario,
      dp.subtotal
    FROM detallepedido dp
    JOIN producto pr
      ON pr.id_producto = dp.id_producto
    LEFT JOIN producto_variantes pv
      ON pv.id_variante = dp.id_variante
    WHERE dp.id_pedido = $1
    ORDER BY dp.id_detalle
  `, [factura.id_pedido]);

  return {
    ...factura,
    detalle: detalleResult.rows
  };
};
const anularFactura = async (
  id_factura,
  {
    motivo = null,
    tipo_reversion = 'dinero',
    id_usuario = null,
  } = {},
) => {
  if (!['dinero', 'nota_credito'].includes(tipo_reversion)) {
    throw new AppError('Tipo de reversión inválido.', 400);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // ============================================================
    // 1. OBTENER Y BLOQUEAR FACTURA
    // ============================================================
    const facturaRes = await client.query(
      `SELECT *
         FROM public.factura
        WHERE id_factura = $1
        FOR UPDATE`,
      [id_factura],
    );

    if (facturaRes.rowCount === 0) {
      throw new AppError('La factura no existe.', 404);
    }

    const factura = facturaRes.rows[0];

    if (factura.estado === 'anulada') {
      throw new AppError('La factura ya se encuentra anulada.', 409);
    }

    // ============================================================
    // 2. BLOQUEAR PEDIDO
    // ============================================================
    const pedidoRes = await client.query(
      `SELECT *
         FROM public.pedido
        WHERE id_pedido = $1
        FOR UPDATE`,
      [factura.id_pedido],
    );

    if (pedidoRes.rowCount === 0) {
      throw new AppError(
        'El pedido asociado a la factura no existe.',
        409,
      );
    }

    const pedido = pedidoRes.rows[0];

    // ============================================================
    // 2.1 BLOQUEAR CLIENTE PARA SERIALIZAR PAGOS Y ANULACIONES
    // ============================================================
    const clienteRes = await client.query(
      `SELECT id_usuario
         FROM public.usuario
        WHERE id_usuario = $1
          AND rol = 'cliente'
        FOR UPDATE`,
      [pedido.id_cliente],
    );

    if (clienteRes.rowCount === 0) {
      throw new AppError('El cliente asociado al pedido no existe.', 409);
    }

    // ============================================================
    // 3. OBTENER DETALLE DE PRODUCTOS
    // ============================================================
    const detallesRes = await client.query(
      `SELECT
          dp.id_producto,
          dp.id_variante,
          dp.cantidad,
          dp.precio_unitario,
          dp.subtotal
       FROM public.detallepedido dp
       WHERE dp.id_pedido = $1
       ORDER BY dp.id_detalle ASC`,
      [pedido.id_pedido],
    );

    if (detallesRes.rowCount === 0) {
      throw new AppError(
        'La factura no tiene productos asociados para devolver.',
        409,
      );
    }

    // ============================================================
    // 4. CONTROLAR PAGOS POSTERIORES DE CUENTA CORRIENTE
    // ============================================================
    //
    // Los pagos posteriores que no tienen id_pedido no pueden
    // atribuirse inequívocamente a esta factura.
    //
    const pagosPosterioresRes = await client.query(
      `SELECT id_movimiento, monto, fecha
         FROM public.cuenta_corriente_movimiento
        WHERE id_cliente = $1
          AND id_pedido IS NULL
          AND tipo = 'pago'
          AND fecha > $2
        LIMIT 1`,
      [pedido.id_cliente, factura.fecha],
    );

    if (pagosPosterioresRes.rowCount > 0) {
      throw new AppError(
        'No se puede anular esta factura porque el cliente tiene pagos posteriores de Cuenta Corriente que no están asociados a una factura específica.',
        409,
      );
    }

    // ============================================================
    // 5. OBTENER MOVIMIENTOS DE CUENTA CORRIENTE DE ESTA VENTA
    // ============================================================
    const ccRes = await client.query(
      `SELECT *
         FROM public.cuenta_corriente_movimiento
        WHERE id_pedido = $1
        ORDER BY fecha ASC, id_movimiento ASC
        FOR UPDATE`,
      [pedido.id_pedido],
    );

    const movimientosCC = ccRes.rows;

    const movimientosVenta = movimientosCC.filter(
      (m) => m.tipo === 'venta',
    );

    const movimientosPago = movimientosCC.filter(
      (m) => m.tipo === 'pago',
    );

    // ============================================================
    // 6. DETERMINAR DEUDA ORIGINAL
    // ============================================================
    const deudaOriginal = movimientosVenta.reduce(
      (sum, m) => sum + Number(m.monto),
      0,
    );

    const totalFactura = Number(factura.total);

    if (!Number.isFinite(totalFactura) || totalFactura < 0) {
      throw new AppError(
        'El total de la factura no es válido.',
        409,
      );
    }

    // ============================================================
    // 7. OBTENER DINERO REALMENTE INGRESADO A CAJA
    // ============================================================
    //
    // Esta es la fuente principal para determinar cuánto dinero
    // puede devolverse.
    //
    const cajaOriginalRes = await client.query(
      `SELECT
          forma_pago,
          COALESCE(SUM(monto), 0) AS monto
       FROM public.caja_movimiento
       WHERE origen = 'venta'
         AND id_referencia = $1
         AND tipo = 'ingreso'
       GROUP BY forma_pago
       ORDER BY SUM(monto) DESC`,
      [pedido.id_pedido],
    );

    const montoCajaOriginal = cajaOriginalRes.rows.reduce(
      (sum, movimiento) => sum + Number(movimiento.monto),
      0,
    );

    // ============================================================
    // 8. DETERMINAR MONTO EFECTIVAMENTE PAGADO
    // ============================================================
    //
    // Si existe movimiento de Caja, ese es el dinero realmente
    // ingresado al negocio.
    //
    // Si no existe Caja pero hay pagos registrados en Cuenta
    // Corriente asociados al pedido, utilizamos esos pagos.
    //
    // Si no existe deuda en Cuenta Corriente y tampoco hay
    // movimientos de Caja, la venta se considera totalmente
    // cobrada por el circuito de venta.
    //
    const pagadoCuentaCorriente = movimientosPago.reduce(
      (sum, m) => sum + Number(m.monto),
      0,
    );

    let montoPagado;

    if (montoCajaOriginal > 0) {
      montoPagado = montoCajaOriginal;
    } else if (pagadoCuentaCorriente > 0) {
      montoPagado = pagadoCuentaCorriente;
    } else if (deudaOriginal <= 0) {
      montoPagado = totalFactura;
    } else {
      montoPagado = 0;
    }

    // Nunca devolver/acreditar más que el total de la factura.
    montoPagado = Math.min(
      Math.max(Number(montoPagado), 0),
      totalFactura,
    );

    // ============================================================
    // 9. FORMA DE PAGO ORIGINAL
    // ============================================================
    const formaPagoDevolucion =
      cajaOriginalRes.rows[0]?.forma_pago ||
      factura.forma_pago ||
      'efectivo';

    // ============================================================
    // 10. OBTENER KARDEX ORIGINAL
    // ============================================================
    const kardexOriginales = await client.query(
      `SELECT
          id_kardex,
          id_producto,
          id_variante,
          cantidad
       FROM public.kardex
       WHERE origen_id = $1
         AND origen_tipo IN ('PEDIDO', 'VENTA_DIRECTA')
       ORDER BY id_kardex ASC`,
      [pedido.id_pedido],
    );

    // ============================================================
    // 11. DEVOLVER STOCK
    // ============================================================
    //
    // Se registra un NUEVO movimiento.
    // Nunca se elimina el Kardex original.
    //
    const tipoMovimientoAnulacion =
      stockService.TIPOS_MOVIMIENTO.DEVOLUCION_CLIENTE;

    if (!tipoMovimientoAnulacion) {
      throw new AppError(
        'El sistema de Stock no tiene definido DEVOLUCION_CLIENTE.',
        500,
      );
    }

    for (const detalle of detallesRes.rows) {
      const original = kardexOriginales.rows.find(
        (k) =>
          Number(k.id_producto) === Number(detalle.id_producto) &&
          Number(k.id_variante || 0) ===
            Number(detalle.id_variante || 0) &&
          Number(k.cantidad) === Number(detalle.cantidad),
      );

      await stockService.aplicarMovimientoStock({
        client,
        id_producto: detalle.id_producto,
        id_variante: detalle.id_variante || null,
        cantidad: Number(detalle.cantidad),
        operacion: stockService.OPERACIONES_STOCK.DEVOLUCION,
        tipoMovimiento: tipoMovimientoAnulacion,
        origen: {
          tipo: 'ANULACION_FACTURA',
          id: Number(id_factura),
        },
        metadata: {
          id_usuario,
          id_movimiento_relacionado:
            original?.id_kardex || null,
          motivo:
            motivo ||
            `Devolución por anulación de factura #${id_factura}`,
        },
      });
    }

    // ============================================================
    // 12. REVERTIR CUENTA CORRIENTE
    // ============================================================
    //
    // Movimiento original:
    // venta (+ deuda)
    //
    // Reversión:
    // pago (- deuda)
    //
    for (const movimiento of movimientosVenta) {
      await cuentaCorrienteModel.registrarMovimiento(client, {
        id_cliente: pedido.id_cliente,
        tipo: 'pago',
        monto: Number(movimiento.monto),
        id_pedido: pedido.id_pedido,
        forma_pago: movimiento.forma_pago,
        observaciones:
          `Reversión por anulación de factura #${id_factura}`,
        id_usuario,
      });
    }

    // Si hubo pagos iniciales registrados en Cuenta Corriente,
    // se genera la operación inversa.
    for (const movimiento of movimientosPago) {
      await cuentaCorrienteModel.registrarMovimiento(client, {
        id_cliente: pedido.id_cliente,
        tipo: 'venta',
        monto: Number(movimiento.monto),
        id_pedido: pedido.id_pedido,
        forma_pago: movimiento.forma_pago,
        observaciones:
          `Reversión del pago inicial por anulación de factura #${id_factura}`,
        id_usuario,
      });
    }

    // ============================================================
    // 13. DINERO O NOTA DE CRÉDITO
    // ============================================================
    let movimientoCaja = null;
    let notaCredito = null;

    // ------------------------------------------------------------
    // DEVOLUCIÓN DE DINERO
    // ------------------------------------------------------------
    if (tipo_reversion === 'dinero' && montoPagado > 0) {
      const cajaAbierta =
        await cajaModel.obtenerCajaAbierta(client);

      if (!cajaAbierta) {
        throw new AppError(
          'No hay una caja abierta para registrar la devolución de dinero.',
          409,
        );
      }

      movimientoCaja = await cajaModel.registrarMovimiento(
        client,
        {
          tipo: 'egreso',

          // Usamos un origen compatible con el circuito actual
          // de Caja. No agregamos un nuevo valor a la BD.
          origen: 'otro',

          forma_pago: formaPagoDevolucion,
          monto: montoPagado,
          id_referencia: Number(id_factura),
          observaciones:
            motivo ||
            `Devolución por anulación de factura #${id_factura}`,
          id_usuario,
        },
      );

      if (!movimientoCaja) {
        throw new AppError(
          'No se pudo registrar la devolución en Caja.',
          409,
        );
      }
    }

    // ------------------------------------------------------------
    // NOTA DE CRÉDITO
    // ------------------------------------------------------------
    //
    // El dinero NO sale de Caja.
    // El importe queda a favor del cliente.
    //
    if (
      tipo_reversion === 'nota_credito' &&
      montoPagado > 0
    ) {
      notaCredito = await notaCreditoModel.crear(client, {
        id_cliente: pedido.id_cliente,
        id_factura: Number(id_factura),
        monto: montoPagado,
        motivo:
          motivo ||
          `Nota de crédito por anulación de factura #${id_factura}`,
        id_usuario,
        detalles: detallesRes.rows,
      });
    }

    // ============================================================
    // 14. MARCAR FACTURA COMO ANULADA
    // ============================================================
    const resAnulada = await client.query(
      `UPDATE public.factura
          SET estado = 'anulada',
              motivo_anulacion = $1,
              fecha_anulacion = NOW(),
              id_usuario_anulacion = $2
        WHERE id_factura = $3
        RETURNING *`,
      [
        motivo,
        id_usuario,
        id_factura,
      ],
    );

    if (resAnulada.rowCount === 0) {
      throw new AppError(
        'No se pudo actualizar el estado de la factura.',
        409,
      );
    }

    // La factura anulada deja su pedido asociado en estado cancelado.
    // La devolución de stock y las reversiones económicas ya se realizaron
    // dentro de esta misma transacción.
    const pedidoAnuladoRes = await client.query(
      `UPDATE public.pedido
          SET estado = 'cancelado'
        WHERE id_pedido = $1
        RETURNING id_pedido`,
      [pedido.id_pedido],
    );

    if (pedidoAnuladoRes.rowCount === 0) {
      throw new AppError(
        'No se pudo actualizar el estado del pedido asociado.',
        409,
      );
    }

    // ============================================================
    // 15. CONFIRMAR TODA LA OPERACIÓN
    // ============================================================
    await client.query('COMMIT');

    return {
      factura: resAnulada.rows[0],

      stock_devuelto:
        detallesRes.rows.reduce(
          (sum, d) => sum + Number(d.cantidad),
          0,
        ),

      monto_pagado_devuelto_o_acreditado:
        montoPagado,

      movimiento_caja: movimientoCaja,

      nota_credito: notaCredito,

      forma_pago_original:
        formaPagoDevolucion,

      monto_caja_original:
        montoCajaOriginal,
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
module.exports = {
  crear,
  obtenerTodas,
  obtenerPorId,
  anularFactura,
};
