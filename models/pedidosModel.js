// models/pedidosModel.js
const pool = require("../db");
const stockService = require("../services/stockService");
const insertar = async ({ id_cliente, productos }) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    let totalPedido = 0;

    // 1. Validar productos y obtener precios reales
    const productosNormalizados = [];

    for (const p of productos) {

      if (!p.id_producto || !p.id_variante) {
        throw new Error(
          "Todos los productos deben indicar producto y variante."
        );
      }

      const cantidad = Number(p.cantidad);

      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new Error(
          `Cantidad inválida para el producto ${p.id_producto}.`
        );
      }

      // El precio se obtiene exclusivamente de PostgreSQL
      const varianteRes = await client.query(
        `
        SELECT
          id_producto,
          id_variante,
          precio_venta
        FROM public.producto_variantes
        WHERE id_variante = $1
          AND id_producto = $2
        FOR SHARE
        `,
        [p.id_variante, p.id_producto]
      );

      if (varianteRes.rowCount === 0) {
        throw new Error(
          `La variante ${p.id_variante} no pertenece al producto ${p.id_producto}.`
        );
      }

      const precioUnitario = Number(
        varianteRes.rows[0].precio_venta
      );

      if (
        !Number.isFinite(precioUnitario) ||
        precioUnitario <= 0
      ) {
        throw new Error(
          `El producto ${p.id_producto} no tiene un precio válido.`
        );
      }

      const subtotal = cantidad * precioUnitario;

      totalPedido += subtotal;

      productosNormalizados.push({
        id_producto: p.id_producto,
        id_variante: p.id_variante,
        cantidad,
        precio_unitario: precioUnitario,
        subtotal
      });
    }

    // 2. Crear cabecera
    const resPedido = await client.query(
      `
      INSERT INTO public.pedido
        (id_cliente, total, estado, fecha)
      VALUES ($1, $2, 'pendiente', NOW())
      RETURNING id_pedido
      `,
      [id_cliente, totalPedido]
    );

    const id_pedido = resPedido.rows[0].id_pedido;

    // 3. Registrar detalles y reservar stock
    for (const p of productosNormalizados) {

      await client.query(
        `
        INSERT INTO public.detallepedido
          (
            id_pedido,
            id_producto,
            id_variante,
            cantidad,
            precio_unitario,
            subtotal
          )
        VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          id_pedido,
          p.id_producto,
          p.id_variante,
          p.cantidad,
          p.precio_unitario,
          p.subtotal
        ]
      );

      await stockService.aplicarMovimientoStock({
        client,
        id_producto: p.id_producto,
        id_variante: p.id_variante,
        cantidad: p.cantidad,
        operacion: stockService.OPERACIONES_STOCK.DESCUENTO,
        tipoMovimiento: stockService.TIPOS_MOVIMIENTO.PEDIDO_RESERVA,
        origen: {
          tipo: 'PEDIDO',
          id: id_pedido
        }
      });
    }

    await client.query("COMMIT");

    return {
      id_pedido,
      total: totalPedido
    };

  } catch (error) {

    await client.query("ROLLBACK");
    throw error;

  } finally {

    client.release();

  }
};

const actualizarEstado = async (id_pedido, nuevoEstado) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Bloquear cabecera de pedido para evitar lecturas/escrituras concurrentes
    const resPedido = await client.query(
      `SELECT id_pedido, estado FROM public.pedido WHERE id_pedido = $1 FOR UPDATE`,
      [id_pedido]
    );

    if (resPedido.rowCount === 0) {
      throw new Error("Pedido no encontrado");
    }

    const estadoActual = resPedido.rows[0].estado;
   if (estadoActual === nuevoEstado) {

    await client.query("COMMIT");

    return resPedido.rows[0];

}

    // Un Pedido solamente puede llegar a facturado mediante la
    // concreción económica de Venta Directa. No permitir esta transición
    // por el endpoint genérico de estados.
    if (nuevoEstado === "facturado") {
      throw new Error("El Pedido debe ser cobrado mediante Venta Directa para pasar a facturado");
    }

    // 2. Validar regla de transición de estado
    stockService.validarTransicionEstado(estadoActual, nuevoEstado);

    // 3. Evaluar devolución si pasa a 'cancelado' y antes no lo estaba
    if (nuevoEstado === "cancelado" && estadoActual !== "cancelado") {
      // Bloqueo explícito en detallepedido durante la lectura para reversión
      const detalles = await client.query(
        `SELECT id_producto, id_variante, cantidad 
         FROM public.detallepedido 
         WHERE id_pedido = $1 
         FOR UPDATE`,
        [id_pedido]
      );
      for (const item of detalles.rows) {
        if (!item.id_variante) {
          throw new Error(`El detalle del pedido (producto ID ${item.id_producto}) no tiene variante asociada; no se puede devolver stock de forma segura.`);
        }

        const cantidad = Number(item.cantidad);
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
          throw new Error(`Cantidad inválida al devolver stock del producto ID ${item.id_producto}.`);
        }

        await stockService.aplicarMovimientoStock({
          client,
          id_producto: item.id_producto,
          id_variante: item.id_variante,
          cantidad,
          operacion: stockService.OPERACIONES_STOCK.DEVOLUCION,
          tipoMovimiento: stockService.TIPOS_MOVIMIENTO.PEDIDO_CANCELACION,
          origen: { tipo: 'PEDIDO', id: id_pedido },
        });
      }
    }
    // 4. Actualización del estado
    const resActualizar = await client.query(
      `UPDATE public.pedido SET estado = $1 WHERE id_pedido = $2 RETURNING *`,
      [nuevoEstado, id_pedido]
    );

    await client.query("COMMIT");
    return resActualizar.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const obtenerTodos = async () => {
  const query = `
    SELECT p.*, u.nombre AS cliente_nombre, u.apellido AS cliente_apellido, u.email AS cliente_email
    FROM public.pedido p
    JOIN public.usuario u ON p.id_cliente = u.id_usuario
    ORDER BY p.fecha DESC
  `;
  const res = await pool.query(query);
  return res.rows;
};

const obtenerDetalle = async (id_pedido) => {
  const query = `
    SELECT dp.*, prod.nombre as nombre_producto, v.nombre_variante
    FROM public.detallepedido dp
    JOIN public.producto prod ON dp.id_producto = prod.id_producto
    LEFT JOIN public.producto_variantes v ON dp.id_variante = v.id_variante
    WHERE dp.id_pedido = $1
  `;
  const res = await pool.query(query, [id_pedido]);
  return res.rows;
};

const obtenerPorCliente = async (id_cliente) => {
  const res = await pool.query(
    "SELECT * FROM public.pedido WHERE id_cliente = $1 ORDER BY fecha DESC",
    [id_cliente]
  );
  return res.rows;
};

module.exports = {
  insertar,
  obtenerTodos,
  obtenerDetalle,
  actualizarEstado,
  obtenerPorCliente,
};