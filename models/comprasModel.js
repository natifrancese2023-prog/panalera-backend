const pool = require('../db');
const stockService = require('../services/stockService');

const AbastecimientoService = require('../services/AbastecimientoService');
const cajaModel = require('./cajaModel');
const { AppError } = require("./errors");
const insertar = async ({ id_proveedor, forma_pago, estado_pago, observaciones, productos, id_usuario = null }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const estadoPagoFinal = estado_pago || 'pendiente';

    if (!['pendiente', 'pagado'].includes(estadoPagoFinal)) {
      throw new AppError('Estado de pago inválido.', 400);
    }

    // Una compra creada como pagada debe poder registrar su egreso
    // en la caja dentro de esta misma transacción.
    if (estadoPagoFinal === 'pagado') {
      if (!forma_pago) {
        throw new AppError(
          'Debe indicar una forma de pago para registrar una compra pagada.',
          400
        );
      }
      await cajaModel.exigirCajaAbierta(client);
    }

    // 1. Crear la cabecera de la compra
    const compraRes = await client.query(
      `INSERT INTO compra (id_proveedor, forma_pago, estado_pago, observaciones, total)
       VALUES ($1, $2, $3, $4, 0) RETURNING *`,
      [id_proveedor, forma_pago || null, estadoPagoFinal, observaciones || null]
    );
    
    const compra = compraRes.rows[0];
    let totalAcumulado = 0;
    for (const p of productos) {
      let idVariante = p.id_variante || null;

      // El inventario se administra en producto_variantes. Para productos
      // simples sin variantes, crear/reutilizar una variante técnica Único
      // permite usar el mismo servicio centralizado y registrar Kardex.
      if (!idVariante) {
        const productoRes = await client.query(
          `SELECT id_producto
             FROM public.producto
            WHERE id_producto = $1
            FOR UPDATE`,
          [p.id_producto]
        );

        if (productoRes.rowCount === 0) {
          throw new AppError(`Producto ID ${p.id_producto} no encontrado.`, 404);
        }

        const variantesRes = await client.query(
          `SELECT id_variante, nombre_variante
             FROM public.producto_variantes
            WHERE id_producto = $1
            ORDER BY id_variante
            FOR UPDATE`,
          [p.id_producto]
        );

        if (variantesRes.rowCount === 0) {
          const varianteRes = await client.query(
            `INSERT INTO public.producto_variantes
               (id_producto, nombre_variante, stock, precio_compra, precio_venta, codigo_barras)
             VALUES ($1, 'Único', 0, $2, 0, NULL)
             RETURNING id_variante`,
            [p.id_producto, p.precio_unitario]
          );
          idVariante = varianteRes.rows[0].id_variante;
        } else if (
          variantesRes.rowCount === 1 &&
          variantesRes.rows[0].nombre_variante === 'Único'
        ) {
          // Permite que futuras compras del mismo producto simple reutilicen
          // la variante técnica creada en la primera compra.
          idVariante = variantesRes.rows[0].id_variante;
        } else {
          throw new AppError(
            `El producto ID ${p.id_producto} tiene variantes. Debe indicar cuál comprar.`,
            400
          );
        }
      }

      const cantidad = Number(p.cantidad);
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new Error(`Cantidad inválida para el producto ID ${p.id_producto}.`);
      }

      const subtotal = cantidad * p.precio_unitario;
      totalAcumulado += subtotal;

      // Registrar renglón en el detalle de la compra
      await client.query(
        `INSERT INTO detalle_compra (id_compra, id_producto, id_variante, cantidad, precio_unitario, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [compra.id_compra, p.id_producto, idVariante, cantidad, p.precio_unitario, subtotal]
      );

      await stockService.aplicarMovimientoStock({
        client,
        id_producto: p.id_producto,
        id_variante: idVariante,
        cantidad,
        operacion: stockService.OPERACIONES_STOCK.COMPRA,
        tipoMovimiento: stockService.TIPOS_MOVIMIENTO.COMPRA,
        origen: { tipo: 'COMPRA', id: compra.id_compra },
        metadata: { id_usuario, motivo: 'Ingreso por compra a proveedor' },
      });
      
      await AbastecimientoService.registrarUltimaCompra(
        id_proveedor,
        p.id_producto,
        p.id_variante || null,
        p.precio_unitario,
        compra.fecha || new Date(),
        client
      );

      // --- ACTUALIZACIÓN DE PRECIO DE COSTO E HISTORIAL DE COSTOS ---
      if (p.id_variante) {
        const costoActual = await client.query(
          `SELECT precio_compra FROM producto_variantes WHERE id_variante = $1 FOR UPDATE`,
          [p.id_variante]
        );

        const varianteActualizada = await client.query(
          `UPDATE producto_variantes
           SET precio_compra = $1
           WHERE id_variante = $2
           RETURNING precio_compra`,
          [p.precio_unitario, p.id_variante]
        );

        if (
          costoActual.rowCount > 0 &&
          varianteActualizada.rowCount > 0 &&
          Number(costoActual.rows[0].precio_compra) !== Number(varianteActualizada.rows[0].precio_compra)
        ) {
          await client.query(
            `INSERT INTO producto_historial_costo
               (id_producto, id_variante, costo_anterior, costo_nuevo, id_usuario)
             VALUES ($1, $2, $3, $4, $5)`,
            [p.id_producto, p.id_variante, costoActual.rows[0].precio_compra, varianteActualizada.rows[0].precio_compra, id_usuario]
          );
        }
      } else {
        const costoActual = await client.query(
          `SELECT precio_compra FROM producto WHERE id_producto = $1 FOR UPDATE`,
          [p.id_producto]
        );

        const productoActualizado = await client.query(
          `UPDATE producto
           SET precio_compra = $1
           WHERE id_producto = $2
           RETURNING precio_compra`,
          [p.precio_unitario, p.id_producto]
        );

        if (
          costoActual.rowCount > 0 &&
          productoActualizado.rowCount > 0 &&
          Number(costoActual.rows[0].precio_compra) !== Number(productoActualizado.rows[0].precio_compra)
        ) {
          await client.query(
            `INSERT INTO producto_historial_costo
               (id_producto, id_variante, costo_anterior, costo_nuevo, id_usuario)
             VALUES ($1, $2, $3, $4, $5)`,
            [p.id_producto, null, costoActual.rows[0].precio_compra, productoActualizado.rows[0].precio_compra, id_usuario]
          );
        }
      }
    }

    // 3. Actualizar el total final en la compra
    await client.query('UPDATE compra SET total = $1 WHERE id_compra = $2', [totalAcumulado, compra.id_compra]);

    // Si se creó como pagada, el egreso y la compra se confirman juntos.
    if (estadoPagoFinal === 'pagado') {
      const movimiento = await cajaModel.registrarMovimiento(client, {
        tipo: 'egreso',
        origen: 'compra',
        forma_pago,
        monto: totalAcumulado,
        id_referencia: compra.id_compra,
        observaciones: `Pago compra #${compra.id_compra}`,
        id_usuario,
      });

      if (!movimiento) {
        throw new AppError(
          'No hay una caja abierta para registrar el pago de la compra.',
          409
        );
      }
    }

    await client.query('COMMIT');
    return { ...compra, total: totalAcumulado };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
const obtenerDetalle = async (id_compra) => {
  const result = await pool.query(`
    SELECT 
      dc.*, 
      p.nombre AS producto_nombre, 
      pv.nombre_variante AS variante_nombre
    FROM detalle_compra dc
    JOIN producto p ON dc.id_producto = p.id_producto
    LEFT JOIN producto_variantes pv ON dc.id_variante = pv.id_variante
    WHERE dc.id_compra = $1
  `, [id_compra]);
  return result.rows;
};

const obtenerTodas = async () => {
  const result = await pool.query(`
    SELECT c.*, prov.nombre AS proveedor_nombre
    FROM compra c
    JOIN proveedor prov ON c.id_proveedor = prov.id_proveedor
    ORDER BY c.fecha DESC
  `);
  return result.rows;
};

const actualizarEstadoPago = async (
  id,
  estado_pago,
  forma_pago,
  id_usuario = null
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Buscar y bloquear la compra
    const compraRes = await client.query(
      `
      SELECT
        id_compra,
        total,
        estado_pago,
        forma_pago
      FROM compra
      WHERE id_compra = $1
      FOR UPDATE
      `,
      [id]
    );

    if (compraRes.rowCount === 0) {
      throw new AppError("Compra no encontrada.", 404);
    }

    const compra = compraRes.rows[0];

    const estadoAnterior = compra.estado_pago;

    // =========================================================
    // VALIDACIONES
    // =========================================================

    if (!["pendiente", "pagado"].includes(estado_pago)) {
      throw new AppError("Estado de pago inválido.", 400);
    }

    if (estado_pago === "pagado" && !forma_pago) {
      throw new AppError(
        "Debe indicar una forma de pago para marcar la compra como pagada.",
        400
      );
    }

    // =========================================================
    // PENDIENTE → PAGADO
    // =========================================================

    if (
      estadoAnterior !== "pagado" &&
      estado_pago === "pagado"
    ) {
      await cajaModel.exigirCajaAbierta(client);

      const movimientoExistente = await client.query(
        `
        SELECT id_movimiento
        FROM caja_movimiento
        WHERE origen = 'compra'
          AND id_referencia = $1
          AND tipo = 'egreso'
        LIMIT 1
        `,
        [id]
      );

      // Solo registrar el egreso una vez
      if (movimientoExistente.rowCount === 0) {
        const movimientoPago = await cajaModel.registrarMovimiento(client, {
          tipo: 'egreso',
          origen: 'compra',
          forma_pago,
          monto: compra.total,
          id_referencia: id,
          observaciones: `Pago compra #${id}`,
          id_usuario,
        });

        if (!movimientoPago) {
          throw new AppError(
            'No hay una caja abierta para registrar el pago. La compra continúa pendiente.',
            409
          );
        }
      }
    }

    // =========================================================
    // PAGADO → PENDIENTE
    // =========================================================

    if (
      estadoAnterior === "pagado" &&
      estado_pago !== "pagado"
    ) {
      const movimiento = await client.query(
        `
        SELECT *
        FROM caja_movimiento
        WHERE origen = 'compra'
          AND id_referencia = $1
          AND tipo = 'egreso'
        ORDER BY fecha DESC
        LIMIT 1
        `,
        [id]
      );

      if (movimiento.rowCount === 0) {
        throw new AppError(
          'No se encontró el egreso original en Caja. No se puede revertir el pago de la compra.',
          409
        );
      }

      const mov = movimiento.rows[0];
      const movimientoReversion = await cajaModel.registrarMovimiento(client, {
        tipo: 'ingreso',
        origen: 'compra',
        forma_pago: mov.forma_pago,
        monto: mov.monto,
        id_referencia: id,
        observaciones: `Reversión pago compra #${id}`,
        id_usuario,
      });

      if (!movimientoReversion) {
        throw new AppError(
          'No hay una caja abierta para registrar la reversión. La compra continúa pagada.',
          409
        );
      }
    }

    // =========================================================
    // ACTUALIZAR ESTADO DE LA COMPRA
    // =========================================================

    const result = await client.query(
      `
      UPDATE compra
      SET
        estado_pago = $1,
        forma_pago = $2
      WHERE id_compra = $3
      RETURNING *;
      `,
      [
        estado_pago,
        forma_pago || null,
        id,
      ]
    );

    await client.query("COMMIT");

    return result.rows[0];

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
module.exports = {
  insertar,
  obtenerDetalle,
  obtenerTodas,
  actualizarEstadoPago
};
