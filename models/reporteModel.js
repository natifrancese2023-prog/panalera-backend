const pool = require('../db');

const obtenerReporte = async ({ modulo, inicio, fin }) => {
  switch (modulo) {
    case 'ventas':
      return obtenerReporteVentas(inicio, fin);

    case 'rentabilidad':
      return obtenerReporteRentabilidad(inicio, fin);

    case 'productos':
      return obtenerReporteProductos(inicio, fin);

    case 'compras':
      return obtenerReporteCompras(inicio, fin);

    case 'gastos':
      return obtenerReporteGastos(inicio, fin);

    case 'caja':
      return obtenerReporteCaja(inicio, fin);

    case 'clientes':
      return obtenerReporteClientes(inicio, fin);

    case 'cuenta_corriente':
      return obtenerReporteCuentaCorriente(inicio, fin);

    case 'stock':
      return obtenerReporteStock(inicio, fin);

    case 'facturacion':
      return obtenerReporteFacturacion(inicio, fin);

    default:
      throw new Error('Módulo de reporte no implementado.');
  }
};

// Estos métodos los vamos a completar módulo por módulo.

const obtenerReporteVentas = async (inicio, fin) => {
  return {
    modulo: 'ventas',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteRentabilidad = async (inicio, fin) => {
  return {
    modulo: 'rentabilidad',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteProductos = async (inicio, fin) => {
  return {
    modulo: 'productos',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteCompras = async (inicio, fin) => {
  return {
    modulo: 'compras',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteGastos = async (inicio, fin) => {
  return {
    modulo: 'gastos',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteCaja = async (inicio, fin) => {
  return {
    modulo: 'caja',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteClientes = async (inicio, fin) => {
  return {
    modulo: 'clientes',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteCuentaCorriente = async (inicio, fin) => {
  return {
    modulo: 'cuenta_corriente',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteStock = async (inicio, fin) => {
  return {
    modulo: 'stock',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};

const obtenerReporteFacturacion = async (inicio, fin) => {
  return {
    modulo: 'facturacion',
    periodo: { inicio, fin },
    resumen: {},
    datos: [],
  };
};
const reporteVentas = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad_ventas,
      COALESCE(SUM(f.total), 0) AS total_vendido,
      COALESCE(AVG(f.total), 0) AS ticket_promedio
    FROM public.factura f
    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};
const reporteVentasPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(f.fecha) AS dia,
      COUNT(*)::INTEGER AS cantidad_ventas,
      COALESCE(SUM(f.total), 0) AS total_vendido
    FROM public.factura f
    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'
    GROUP BY DATE(f.fecha)
    ORDER BY DATE(f.fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteProductosVendidos = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      dp.id_producto,
      dp.id_variante,
      pr.nombre AS nombre_producto,
      pv.nombre_variante,
      SUM(dp.cantidad)::INTEGER AS cantidad_vendida,
      COALESCE(SUM(dp.subtotal), 0) AS importe_vendido
    FROM public.factura f
    JOIN public.pedido p
      ON p.id_pedido = f.id_pedido
    JOIN public.detallepedido dp
      ON dp.id_pedido = p.id_pedido
    JOIN public.producto pr
      ON pr.id_producto = dp.id_producto
    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dp.id_variante
    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'
    GROUP BY
      dp.id_producto,
      dp.id_variante,
      pr.nombre,
      pv.nombre_variante
    ORDER BY cantidad_vendida DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteFacturas = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS total_facturas,
      COUNT(*) FILTER (WHERE f.estado = 'emitida')::INTEGER AS facturas_emitidas,
      COUNT(*) FILTER (WHERE f.estado = 'anulada')::INTEGER AS facturas_anuladas,
      COALESCE(
        SUM(f.total) FILTER (WHERE f.estado = 'emitida'),
        0
      ) AS importe_facturado,
      COALESCE(
        SUM(f.total) FILTER (WHERE f.estado = 'anulada'),
        0
      ) AS importe_anulado
    FROM public.factura f
    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};
const reporteFacturasPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(f.fecha) AS dia,
      COUNT(*)::INTEGER AS total_facturas,
      COUNT(*) FILTER (
        WHERE f.estado <> 'anulada'
      )::INTEGER AS emitidas,
      COUNT(*) FILTER (
        WHERE f.estado = 'anulada'
      )::INTEGER AS anuladas,
      COALESCE(
        SUM(f.total) FILTER (WHERE f.estado <> 'anulada'),
        0
      ) AS importe
    FROM public.factura f
    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY DATE(f.fecha)
    ORDER BY DATE(f.fecha);
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteNotasCredito = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad,
      COALESCE(SUM(nc.monto_original), 0) AS monto_total,
      COALESCE(SUM(nc.saldo_disponible), 0) AS saldo_disponible,
      COALESCE(
        SUM(nc.monto_original - nc.saldo_disponible),
        0
      ) AS monto_utilizado
    FROM public.nota_credito nc
    WHERE nc.fecha >= $1::date
      AND nc.fecha < ($2::date + INTERVAL '1 day')
      AND nc.estado <> 'anulada'
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};
const reporteCompras = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad_compras,
      COALESCE(SUM(c.total), 0) AS total_comprado,
      COALESCE(AVG(c.total), 0) AS promedio_compra
    FROM public.compra c
    WHERE c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};
const reporteComprasPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(c.fecha) AS dia,
      COUNT(*)::INTEGER AS cantidad_compras,
      COALESCE(SUM(c.total), 0) AS total_comprado
    FROM public.compra c
    WHERE c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY DATE(c.fecha)
    ORDER BY DATE(c.fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteComprasPorProveedor = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      pr.id_proveedor,
      pr.nombre AS proveedor,
      COUNT(c.id_compra)::INTEGER AS cantidad_compras,
      COALESCE(SUM(c.total), 0) AS total_comprado
    FROM public.compra c
    JOIN public.proveedor pr
      ON pr.id_proveedor = c.id_proveedor
    WHERE c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY pr.id_proveedor, pr.nombre
    ORDER BY total_comprado DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteProductosComprados = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      dc.id_producto,
      dc.id_variante,
      p.nombre AS nombre_producto,
      pv.nombre_variante,
      SUM(dc.cantidad)::INTEGER AS cantidad_comprada,
      COALESCE(SUM(dc.subtotal), 0) AS importe_comprado
    FROM public.compra c
    JOIN public.detalle_compra dc
      ON dc.id_compra = c.id_compra
    JOIN public.producto p
      ON p.id_producto = dc.id_producto
    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dc.id_variante
    WHERE c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY
      dc.id_producto,
      dc.id_variante,
      p.nombre,
      pv.nombre_variante
    ORDER BY importe_comprado DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteGastos = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad_gastos,
      COALESCE(SUM(g.monto), 0) AS total_gastado,
      COALESCE(AVG(g.monto), 0) AS gasto_promedio
    FROM public.gasto g
    WHERE g.fecha >= $1::date
      AND g.fecha < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};

const reporteGastosPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(g.fecha) AS dia,
      COUNT(*)::INTEGER AS cantidad_gastos,
      COALESCE(SUM(g.monto), 0) AS total_gastado
    FROM public.gasto g
    WHERE g.fecha >= $1::date
      AND g.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY DATE(g.fecha)
    ORDER BY DATE(g.fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};

const reporteGastosPorCategoria = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COALESCE(NULLIF(TRIM(g.categoria), ''), 'Sin categoría') AS categoria,
      COUNT(*)::INTEGER AS cantidad_gastos,
      COALESCE(SUM(g.monto), 0) AS total_gastado
    FROM public.gasto g
    WHERE g.fecha >= $1::date
      AND g.fecha < ($2::date + INTERVAL '1 day')
    GROUP BY COALESCE(NULLIF(TRIM(g.categoria), ''), 'Sin categoría')
    ORDER BY total_gastado DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteCaja = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad_movimientos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      ) AS total_ingresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS total_egresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      )
      -
      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS saldo_neto

    FROM public.caja_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};


const reporteCajaPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(fecha) AS dia,

      COUNT(*)::INTEGER AS cantidad_movimientos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      ) AS ingresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS egresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      )
      -
      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS neto

    FROM public.caja_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')

    GROUP BY DATE(fecha)
    ORDER BY DATE(fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteCajaPorFormaPago = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      forma_pago,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      ) AS ingresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS egresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      )
      -
      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS neto

    FROM public.caja_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')

    GROUP BY forma_pago
    ORDER BY neto DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteCajaPorOrigen = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      origen,

      COUNT(*)::INTEGER AS cantidad_movimientos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      ) AS ingresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS egresos,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'ingreso'),
        0
      )
      -
      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'egreso'),
        0
      ) AS neto

    FROM public.caja_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')

    GROUP BY origen
    ORDER BY neto DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteMovimientosCaja = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      cm.id_movimiento,
      cm.fecha,
      cm.tipo,
      cm.origen,
      cm.forma_pago,
      cm.monto,
      cm.id_referencia,
      cm.observaciones
    FROM public.caja_movimiento cm
    WHERE cm.fecha >= $1::date
      AND cm.fecha < ($2::date + INTERVAL '1 day')
    ORDER BY cm.fecha DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteClientes = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(DISTINCT u.id_usuario)::INTEGER AS cantidad_clientes,
      COUNT(DISTINCT p.id_pedido)::INTEGER AS cantidad_compras,
      COALESCE(SUM(f.total), 0) AS total_vendido,
      COALESCE(AVG(f.total), 0) AS ticket_promedio
    FROM public.usuario u
    JOIN public.pedido p
      ON p.id_cliente = u.id_usuario
    JOIN public.factura f
      ON f.id_pedido = p.id_pedido
    WHERE u.rol = 'cliente'
      AND f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};


const reporteClientesDetalle = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      u.id_usuario AS id_cliente,
      u.nombre,
      u.apellido,
      u.dni,
      u.telefono,
      u.email,

      COUNT(DISTINCT p.id_pedido)::INTEGER AS cantidad_compras,

      COALESCE(SUM(f.total), 0) AS total_comprado,

      COALESCE(AVG(f.total), 0) AS ticket_promedio,

      MAX(f.fecha) AS ultima_compra

    FROM public.usuario u

    JOIN public.pedido p
      ON p.id_cliente = u.id_usuario

    JOIN public.factura f
      ON f.id_pedido = p.id_pedido

    WHERE u.rol = 'cliente'
      AND f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'

    GROUP BY
      u.id_usuario,
      u.nombre,
      u.apellido,
      u.dni,
      u.telefono,
      u.email

    ORDER BY total_comprado DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteClientesPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(f.fecha) AS dia,
      COUNT(DISTINCT p.id_cliente)::INTEGER AS clientes,
      COUNT(DISTINCT p.id_pedido)::INTEGER AS compras,
      COALESCE(SUM(f.total), 0) AS total_vendido

    FROM public.factura f

    JOIN public.pedido p
      ON p.id_pedido = f.id_pedido

    JOIN public.usuario u
      ON u.id_usuario = p.id_cliente

    WHERE u.rol = 'cliente'
      AND f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'

    GROUP BY DATE(f.fecha)

    ORDER BY DATE(f.fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteCuentaCorriente = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'venta'),
        0
      ) AS total_ventas,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'pago'),
        0
      ) AS total_pagos,

      COALESCE(
        SUM(
          CASE
            WHEN tipo = 'venta' THEN monto
            WHEN tipo = 'pago' THEN -monto
            ELSE 0
          END
        ),
        0
      ) AS saldo_periodo

    FROM public.cuenta_corriente_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};
const reporteCuentaCorrientePorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(fecha) AS dia,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'venta'),
        0
      ) AS ventas,

      COALESCE(
        SUM(monto) FILTER (WHERE tipo = 'pago'),
        0
      ) AS pagos,

      COALESCE(
        SUM(
          CASE
            WHEN tipo = 'venta' THEN monto
            WHEN tipo = 'pago' THEN -monto
            ELSE 0
          END
        ),
        0
      ) AS saldo

    FROM public.cuenta_corriente_movimiento
    WHERE fecha >= $1::date
      AND fecha < ($2::date + INTERVAL '1 day')
    GROUP BY DATE(fecha)
    ORDER BY DATE(fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteCuentaCorrientePorCliente = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      u.id_usuario AS id_cliente,
      CONCAT(u.nombre, ' ', u.apellido) AS cliente,

      COALESCE(
        SUM(cc.monto) FILTER (WHERE cc.tipo = 'venta'),
        0
      ) AS ventas,

      COALESCE(
        SUM(cc.monto) FILTER (WHERE cc.tipo = 'pago'),
        0
      ) AS pagos,

      COALESCE(
        SUM(
          CASE
            WHEN cc.tipo = 'venta' THEN cc.monto
            WHEN cc.tipo = 'pago' THEN -cc.monto
            ELSE 0
          END
        ),
        0
      ) AS saldo

    FROM public.cuenta_corriente_movimiento cc
    JOIN public.usuario u
      ON u.id_usuario = cc.id_cliente

    WHERE cc.fecha >= $1::date
      AND cc.fecha < ($2::date + INTERVAL '1 day')
      AND u.rol = 'cliente'

    GROUP BY
      u.id_usuario,
      u.nombre,
      u.apellido

    ORDER BY saldo DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteMovimientosCuentaCorriente = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      cc.id_movimiento,
      cc.fecha,
      cc.tipo,
      cc.monto,
      cc.forma_pago,
      cc.id_pedido,
      cc.observaciones,
      u.id_usuario AS id_cliente,
      CONCAT(u.nombre, ' ', u.apellido) AS cliente

    FROM public.cuenta_corriente_movimiento cc
    JOIN public.usuario u
      ON u.id_usuario = cc.id_cliente

    WHERE cc.fecha >= $1::date
      AND cc.fecha < ($2::date + INTERVAL '1 day')

    ORDER BY cc.fecha DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteStock = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE stock > 0) AS productos_con_stock,

      COALESCE(SUM(stock), 0) AS unidades_stock,

      COALESCE((
        SELECT SUM(ABS(cantidad))
        FROM public.kardex
        WHERE tipo_movimiento IN ('COMPRA', 'DEVOLUCION_CLIENTE')
          AND fecha_registro >= $1::date
          AND fecha_registro < ($2::date + INTERVAL '1 day')
      ), 0) AS total_entradas,

      COALESCE((
        SELECT SUM(ABS(cantidad))
        FROM public.kardex
        WHERE tipo_movimiento = 'VENTA'
          AND fecha_registro >= $1::date
          AND fecha_registro < ($2::date + INTERVAL '1 day')
      ), 0) AS total_salidas,

      COALESCE((
        SELECT SUM(ABS(cantidad))
        FROM public.kardex
        WHERE tipo_movimiento = 'ANULACION_FACTURA'
          AND fecha_registro >= $1::date
          AND fecha_registro < ($2::date + INTERVAL '1 day')
      ), 0) AS total_anulaciones

    FROM (
      SELECT
        pv.id_variante,
        COALESCE(pv.stock, 0) AS stock
      FROM public.producto_variantes pv
    ) stock_actual
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};

const reporteStockActual = async () => {
  const result = await pool.query(`
    SELECT
      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      COALESCE(pv.stock, 0) AS stock,

      COALESCE(pv.precio_compra, 0) AS precio_compra,
      COALESCE(pv.precio_venta, 0) AS precio_venta,

      COALESCE(pv.stock, 0) *
      COALESCE(pv.precio_compra, 0) AS valor_stock

    FROM public.producto p

    LEFT JOIN public.producto_variantes pv
      ON pv.id_producto = p.id_producto

    ORDER BY p.nombre, pv.nombre_variante
  `);

  return result.rows;
};

const reporteStockPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(fecha_registro) AS dia,

      COALESCE(
        SUM(
          CASE
            WHEN tipo_movimiento IN ('COMPRA', 'DEVOLUCION_CLIENTE')
            THEN ABS(cantidad)
            ELSE 0
          END
        ),
        0
      ) AS entradas,

      COALESCE(
        SUM(
          CASE
            WHEN tipo_movimiento = 'VENTA'
            THEN ABS(cantidad)
            ELSE 0
          END
        ),
        0
      ) AS salidas,

      COALESCE(
        SUM(
          CASE
            WHEN tipo_movimiento = 'ANULACION_FACTURA'
            THEN ABS(cantidad)
            ELSE 0
          END
        ),
        0
      ) AS anulaciones

    FROM public.kardex

    WHERE fecha_registro >= $1::date
      AND fecha_registro < ($2::date + INTERVAL '1 day')

    GROUP BY DATE(fecha_registro)

    ORDER BY DATE(fecha_registro)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
const reporteMovimientosStock = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      k.id_kardex,
      k.fecha_registro,

      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      k.tipo_movimiento,
      k.cantidad,
      k.stock_anterior,
      k.stock_nuevo,

      k.origen_tipo,
      k.origen_id,

      k.id_movimiento_relacionado,
      k.motivo_observacion,

      k.id_usuario

    FROM public.kardex k

    JOIN public.producto p
      ON p.id_producto = k.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = k.id_variante

    WHERE k.fecha_registro >= $1::date
      AND k.fecha_registro < ($2::date + INTERVAL '1 day')

    ORDER BY k.fecha_registro DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
// ============================================================
// RENTABILIDAD
// ============================================================

const reporteRentabilidad = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(DISTINCT f.id_factura)::INTEGER AS cantidad_ventas,

      COALESCE(SUM(dp.subtotal), 0) AS total_ventas,

      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS costo_mercaderia,

      COALESCE(SUM(dp.subtotal), 0)
      -
      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS ganancia_bruta,

      CASE
        WHEN COALESCE(SUM(dp.subtotal), 0) = 0 THEN 0
        ELSE (
          (
            COALESCE(SUM(dp.subtotal), 0)
            -
            COALESCE(SUM(
              dp.cantidad *
              COALESCE(
                costo_historial.costo,
                pv.precio_compra,
                0
              )
            ), 0)
          )
          /
          SUM(dp.subtotal)
        ) * 100
      END AS margen_porcentaje

    FROM public.factura f

    JOIN public.pedido p
      ON p.id_pedido = f.id_pedido

    JOIN public.detallepedido dp
      ON dp.id_pedido = p.id_pedido

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dp.id_variante

    LEFT JOIN LATERAL (
      SELECT
        CASE
          WHEN dp.id_variante IS NOT NULL THEN phc.costo_nuevo
          ELSE phcp.costo_nuevo
        END AS costo
      FROM public.producto_historial_costo phc

      LEFT JOIN public.producto_historial_costo phcp
        ON phcp.id_producto = dp.id_producto
        AND phcp.id_variante IS NULL
        AND phcp.fecha <= f.fecha

      WHERE
        (
          dp.id_variante IS NOT NULL
          AND phc.id_variante = dp.id_variante
          AND phc.fecha <= f.fecha
        )
        OR
        (
          dp.id_variante IS NULL
          AND phcp.id_producto = dp.id_producto
        )

      ORDER BY
        CASE
          WHEN dp.id_variante IS NOT NULL THEN phc.fecha
          ELSE phcp.fecha
        END DESC

      LIMIT 1
    ) costo_historial
      ON TRUE

    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};


const reporteRentabilidadPorProducto = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      dp.id_producto,
      p.nombre AS producto,

      dp.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      SUM(dp.cantidad)::INTEGER AS unidades_vendidas,

      COALESCE(SUM(dp.subtotal), 0) AS ventas,

      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS costo,

      COALESCE(SUM(dp.subtotal), 0)
      -
      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS ganancia,

      CASE
        WHEN COALESCE(SUM(dp.subtotal), 0) = 0 THEN 0
        ELSE (
          (
            COALESCE(SUM(dp.subtotal), 0)
            -
            COALESCE(SUM(
              dp.cantidad *
              COALESCE(
                costo_historial.costo,
                pv.precio_compra,
                0
              )
            ), 0)
          )
          /
          SUM(dp.subtotal)
        ) * 100
      END AS margen_porcentaje

    FROM public.factura f

    JOIN public.pedido pdo
      ON pdo.id_pedido = f.id_pedido

    JOIN public.detallepedido dp
      ON dp.id_pedido = pdo.id_pedido

    JOIN public.producto p
      ON p.id_producto = dp.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dp.id_variante

    LEFT JOIN LATERAL (
      SELECT
        phc.costo_nuevo AS costo
      FROM public.producto_historial_costo phc
      WHERE phc.id_producto = dp.id_producto
        AND (
          phc.id_variante = dp.id_variante
          OR (
            dp.id_variante IS NULL
            AND phc.id_variante IS NULL
          )
        )
        AND phc.fecha <= f.fecha
      ORDER BY phc.fecha DESC
      LIMIT 1
    ) costo_historial
      ON TRUE

    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'

    GROUP BY
      dp.id_producto,
      p.nombre,
      dp.id_variante,
      pv.nombre_variante,
      pv.sku

    ORDER BY ganancia DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteRentabilidadPorDia = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      DATE(f.fecha) AS dia,

      COALESCE(SUM(dp.subtotal), 0) AS ventas,

      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS costo,

      COALESCE(SUM(dp.subtotal), 0)
      -
      COALESCE(SUM(
        dp.cantidad *
        COALESCE(
          costo_historial.costo,
          pv.precio_compra,
          0
        )
      ), 0) AS ganancia

    FROM public.factura f

    JOIN public.pedido p
      ON p.id_pedido = f.id_pedido

    JOIN public.detallepedido dp
      ON dp.id_pedido = p.id_pedido

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dp.id_variante

    LEFT JOIN LATERAL (
      SELECT
        phc.costo_nuevo AS costo
      FROM public.producto_historial_costo phc
      WHERE phc.id_producto = dp.id_producto
        AND (
          phc.id_variante = dp.id_variante
          OR (
            dp.id_variante IS NULL
            AND phc.id_variante IS NULL
          )
        )
        AND phc.fecha <= f.fecha
      ORDER BY phc.fecha DESC
      LIMIT 1
    ) costo_historial
      ON TRUE

    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'

    GROUP BY DATE(f.fecha)
    ORDER BY DATE(f.fecha)
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// AJUSTES DE INVENTARIO
// ============================================================

const reporteAjustesInventario = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(DISTINCT ai.id_ajuste)::INTEGER AS cantidad_ajustes,

      COUNT(dai.id_detalle_ajuste)::INTEGER AS cantidad_detalles,

      COALESCE(
        SUM(
          CASE
            WHEN dai.tipo_ajuste = 'ENTRADA'
            THEN ABS(dai.cantidad_ajuste)
            ELSE 0
          END
        ),
        0
      ) AS unidades_entrada,

      COALESCE(
        SUM(
          CASE
            WHEN dai.tipo_ajuste = 'SALIDA'
            THEN ABS(dai.cantidad_ajuste)
            ELSE 0
          END
        ),
        0
      ) AS unidades_salida

    FROM public.ajuste_inventario ai

    LEFT JOIN public.detalle_ajuste_inventario dai
      ON dai.id_ajuste = ai.id_ajuste

    WHERE ai.fecha_registro >= $1::date
      AND ai.fecha_registro < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};


const reporteAjustesInventarioPorMotivo = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      am.id_motivo,
      am.descripcion,

      COUNT(DISTINCT ai.id_ajuste)::INTEGER AS cantidad_ajustes,

      COUNT(dai.id_detalle_ajuste)::INTEGER AS cantidad_detalles,

      COALESCE(
        SUM(ABS(dai.cantidad_ajuste)),
        0
      ) AS unidades_afectadas

    FROM public.ajuste_inventario ai

    JOIN public.ajuste_motivo am
      ON am.id_motivo = ai.id_motivo

    LEFT JOIN public.detalle_ajuste_inventario dai
      ON dai.id_ajuste = ai.id_ajuste

    WHERE ai.fecha_registro >= $1::date
      AND ai.fecha_registro < ($2::date + INTERVAL '1 day')

    GROUP BY
      am.id_motivo,
      am.descripcion

    ORDER BY cantidad_ajustes DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteDetalleAjustesInventario = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      ai.id_ajuste,
      ai.fecha_registro,

      am.descripcion AS motivo,
      ai.estado,
      ai.observacion,

      dai.id_detalle_ajuste,

      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      dai.stock_sistema,
      dai.stock_contado,
      dai.cantidad_ajuste,
      dai.tipo_ajuste,

      u.id_usuario,
      CONCAT(u.nombre, ' ', u.apellido) AS usuario

    FROM public.ajuste_inventario ai

    JOIN public.ajuste_motivo am
      ON am.id_motivo = ai.id_motivo

    JOIN public.detalle_ajuste_inventario dai
      ON dai.id_ajuste = ai.id_ajuste

    JOIN public.producto p
      ON p.id_producto = dai.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dai.id_variante

    LEFT JOIN public.usuario u
      ON u.id_usuario = ai.id_usuario

    WHERE ai.fecha_registro >= $1::date
      AND ai.fecha_registro < ($2::date + INTERVAL '1 day')

    ORDER BY ai.fecha_registro DESC, ai.id_ajuste DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// PRODUCTOS
// ============================================================

const reporteProductos = async () => {
  const result = await pool.query(`
    SELECT
      p.id_producto,
      p.nombre AS producto,
      c.id_categoria,
      c.nombre AS categoria,

      COUNT(pv.id_variante)::INTEGER AS cantidad_variantes,

      COALESCE(SUM(pv.stock), 0) AS stock_total,

      COALESCE(
        SUM(
          pv.stock * pv.precio_compra
        ),
        0
      ) AS valor_costo_stock,

      COALESCE(
        SUM(
          pv.stock * pv.precio_venta
        ),
        0
      ) AS valor_venta_stock

    FROM public.producto p

    LEFT JOIN public.categoria c
      ON c.id_categoria = p.id_categoria

    LEFT JOIN public.producto_variantes pv
      ON pv.id_producto = p.id_producto

    GROUP BY
      p.id_producto,
      p.nombre,
      c.id_categoria,
      c.nombre

    ORDER BY p.nombre
  `);

  return result.rows;
};


const reporteProductosPorCategoria = async () => {
  const result = await pool.query(`
    SELECT
      c.id_categoria,
      c.nombre AS categoria,

      COUNT(DISTINCT p.id_producto)::INTEGER AS cantidad_productos,

      COALESCE(SUM(pv.stock), 0) AS stock_total,

      COALESCE(
        SUM(pv.stock * pv.precio_compra),
        0
      ) AS valor_stock_costo,

      COALESCE(
        SUM(pv.stock * pv.precio_venta),
        0
      ) AS valor_stock_venta

    FROM public.categoria c

    LEFT JOIN public.producto p
      ON p.id_categoria = c.id_categoria

    LEFT JOIN public.producto_variantes pv
      ON pv.id_producto = p.id_producto

    GROUP BY
      c.id_categoria,
      c.nombre

    ORDER BY c.nombre
  `);

  return result.rows;
};


const reporteProductosSinStock = async () => {
  const result = await pool.query(`
    SELECT
      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      COALESCE(pv.stock, 0) AS stock

    FROM public.producto p

    LEFT JOIN public.producto_variantes pv
      ON pv.id_producto = p.id_producto

    WHERE COALESCE(pv.stock, 0) <= 0

    ORDER BY p.nombre, pv.nombre_variante
  `);

  return result.rows;
};


const reporteProductosSinVentas = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      COALESCE(pv.stock, 0) AS stock,

      COALESCE(pv.precio_venta, 0) AS precio_venta

    FROM public.producto p

    LEFT JOIN public.producto_variantes pv
      ON pv.id_producto = p.id_producto

    WHERE NOT EXISTS (
      SELECT 1
      FROM public.factura f

      JOIN public.pedido ped
        ON ped.id_pedido = f.id_pedido

      JOIN public.detallepedido dp
        ON dp.id_pedido = ped.id_pedido

      WHERE dp.id_producto = p.id_producto
        AND (
          dp.id_variante = pv.id_variante
          OR (
            dp.id_variante IS NULL
            AND pv.id_variante IS NULL
          )
        )
        AND f.fecha >= $1::date
        AND f.fecha < ($2::date + INTERVAL '1 day')
        AND f.estado <> 'anulada'
    )

    ORDER BY p.nombre, pv.nombre_variante
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// VENTAS POR CATEGORIA
// ============================================================

const reporteVentasPorCategoria = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      c.id_categoria,
      c.nombre AS categoria,

      COUNT(DISTINCT f.id_factura)::INTEGER AS cantidad_facturas,

      COALESCE(
        SUM(dp.cantidad),
        0
      ) AS unidades_vendidas,

      COALESCE(
        SUM(dp.subtotal),
        0
      ) AS total_vendido

    FROM public.factura f

    JOIN public.pedido ped
      ON ped.id_pedido = f.id_pedido

    JOIN public.detallepedido dp
      ON dp.id_pedido = ped.id_pedido

    JOIN public.producto p
      ON p.id_producto = dp.id_producto

    LEFT JOIN public.categoria c
      ON c.id_categoria = p.id_categoria

    WHERE f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')
      AND f.estado <> 'anulada'

    GROUP BY
      c.id_categoria,
      c.nombre

    ORDER BY total_vendido DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// HISTORIAL DE PRECIOS
// ============================================================

const reporteHistorialPrecios = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      hp.id_historial_precio,
      hp.fecha,

      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      hp.precio_anterior,
      hp.precio_nuevo,

      hp.precio_nuevo - COALESCE(hp.precio_anterior, 0)
        AS diferencia,

      CASE
        WHEN hp.precio_anterior IS NULL
          OR hp.precio_anterior = 0
        THEN NULL
        ELSE (
          (
            hp.precio_nuevo - hp.precio_anterior
          )
          /
          hp.precio_anterior
        ) * 100
      END AS variacion_porcentaje,

      u.id_usuario,
      CONCAT(u.nombre, ' ', u.apellido) AS usuario

    FROM public.producto_historial_precio hp

    JOIN public.producto_variantes pv
      ON pv.id_variante = hp.id_variante

    JOIN public.producto p
      ON p.id_producto = pv.id_producto

    LEFT JOIN public.usuario u
      ON u.id_usuario = hp.id_usuario

    WHERE hp.fecha >= $1::date
      AND hp.fecha < ($2::date + INTERVAL '1 day')

    ORDER BY hp.fecha DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// HISTORIAL DE COSTOS
// ============================================================

const reporteHistorialCostos = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      hc.id_historial_costo,
      hc.fecha,

      p.id_producto,
      p.nombre AS producto,

      hc.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      hc.costo_anterior,
      hc.costo_nuevo,

      hc.costo_nuevo - COALESCE(hc.costo_anterior, 0)
        AS diferencia,

      CASE
        WHEN hc.costo_anterior IS NULL
          OR hc.costo_anterior = 0
        THEN NULL
        ELSE (
          (
            hc.costo_nuevo - hc.costo_anterior
          )
          /
          hc.costo_anterior
        ) * 100
      END AS variacion_porcentaje,

      u.id_usuario,
      CONCAT(u.nombre, ' ', u.apellido) AS usuario

    FROM public.producto_historial_costo hc

    JOIN public.producto p
      ON p.id_producto = hc.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = hc.id_variante

    LEFT JOIN public.usuario u
      ON u.id_usuario = hc.id_usuario

    WHERE hc.fecha >= $1::date
      AND hc.fecha < ($2::date + INTERVAL '1 day')

    ORDER BY hc.fecha DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// PROVEEDORES
// ============================================================

const reporteProveedores = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      pr.id_proveedor,
      pr.nombre AS proveedor,

      COUNT(DISTINCT c.id_compra)::INTEGER AS cantidad_compras,

      COALESCE(
        SUM(c.total),
        0
      ) AS total_comprado,

      COUNT(DISTINCT dc.id_producto)::INTEGER
        AS productos_comprados

    FROM public.proveedor pr

    LEFT JOIN public.compra c
      ON c.id_proveedor = pr.id_proveedor
      AND c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')

    LEFT JOIN public.detalle_compra dc
      ON dc.id_compra = c.id_compra

    GROUP BY
      pr.id_proveedor,
      pr.nombre

    ORDER BY total_comprado DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteProductosPorProveedor = async () => {
  const result = await pool.query(`
    SELECT
      pr.id_proveedor,
      pr.nombre AS proveedor,

      p.id_producto,
      p.nombre AS producto,

      pp.id_variante,
      pv.nombre_variante AS variante,

      pp.codigo_producto_proveedor,
      pp.costo_referencial,
      pp.ultimo_precio_compra,
      pp.tiempo_entrega_dias,
      pp.compra_minima,
      pp.es_principal,
      pp.prioridad,
      pp.activo,
      pp.presentacion_compra,
      pp.cantidad_por_presentacion

    FROM public.producto_proveedor pp

    JOIN public.proveedor pr
      ON pr.id_proveedor = pp.id_proveedor

    JOIN public.producto p
      ON p.id_producto = pp.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = pp.id_variante

    ORDER BY
      pr.nombre,
      p.nombre,
      pv.nombre_variante
  `);

  return result.rows;
};


const reporteEvolucionCostoProveedor = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      pr.id_proveedor,
      pr.nombre AS proveedor,

      dc.id_producto,
      p.nombre AS producto,

      dc.id_variante,
      pv.nombre_variante AS variante,

      MIN(c.fecha) AS primera_compra,
      MAX(c.fecha) AS ultima_compra,

      MIN(dc.precio_unitario) AS costo_minimo,
      MAX(dc.precio_unitario) AS costo_maximo,

      (
        ARRAY_AGG(
          dc.precio_unitario
          ORDER BY c.fecha DESC
        )
      )[1] AS ultimo_costo,

      SUM(dc.cantidad)::INTEGER AS unidades_compradas,

      COALESCE(
        SUM(dc.subtotal),
        0
      ) AS total_comprado

    FROM public.compra c

    JOIN public.proveedor pr
      ON pr.id_proveedor = c.id_proveedor

    JOIN public.detalle_compra dc
      ON dc.id_compra = c.id_compra

    JOIN public.producto p
      ON p.id_producto = dc.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dc.id_variante

    WHERE c.fecha >= $1::date
      AND c.fecha < ($2::date + INTERVAL '1 day')

    GROUP BY
      pr.id_proveedor,
      pr.nombre,
      dc.id_producto,
      p.nombre,
      dc.id_variante,
      pv.nombre_variante

    ORDER BY ultima_compra DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// COMPRAS SUGERIDAS
// ============================================================

const reporteComprasSugeridas = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)::INTEGER AS cantidad_sugerencias,

      COUNT(*) FILTER (
        WHERE cs.estado = 'pendiente'
      )::INTEGER AS pendientes,

      COUNT(*) FILTER (
        WHERE cs.estado = 'registrada'
      )::INTEGER AS registradas,

      COALESCE(
        SUM(dcs.cantidad_sugerida_unidades),
        0
      ) AS unidades_sugeridas,

      COALESCE(
        SUM(dcs.cantidad_confirmada_unidades),
        0
      ) AS unidades_confirmadas

    FROM public.compra_sugerida cs

    LEFT JOIN public.detalle_compra_sugerida dcs
      ON dcs.id_compra_sugerida = cs.id_compra_sugerida

    WHERE cs.generado_en >= $1::date
      AND cs.generado_en < ($2::date + INTERVAL '1 day')
  `, [fechaDesde, fechaHasta]);

  return result.rows[0];
};


const reporteComprasSugeridasPendientes = async () => {
  const result = await pool.query(`
    SELECT
      cs.id_compra_sugerida,
      cs.generado_en,
      cs.estado,

      pr.id_proveedor,
      pr.nombre AS proveedor,

      cs.periodo_analisis_dias,
      cs.periodo_cobertura_dias,
      cs.observaciones,

      dcs.id_detalle_sugerido,

      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,
      pv.sku,

      dcs.cantidad_sugerida_unidades,
      dcs.cantidad_confirmada_unidades,

      dcs.presentacion_compra,
      dcs.cantidad_por_presentacion,
      dcs.costo_unitario_estimado

    FROM public.compra_sugerida cs

    JOIN public.proveedor pr
      ON pr.id_proveedor = cs.id_proveedor

    JOIN public.detalle_compra_sugerida dcs
      ON dcs.id_compra_sugerida = cs.id_compra_sugerida

    JOIN public.producto p
      ON p.id_producto = dcs.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = dcs.id_variante

    WHERE cs.estado = 'pendiente'

    ORDER BY
      cs.generado_en DESC,
      p.nombre
  `);

  return result.rows;
};


// ============================================================
// FACTURAS ANULADAS
// ============================================================

const reporteFacturasAnuladas = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      f.id_factura,
      f.fecha,
      f.total,
      f.forma_pago,

      f.fecha_anulacion,
      f.motivo_anulacion,

      f.id_usuario_anulacion,

      CONCAT(
        u.nombre,
        ' ',
        u.apellido
      ) AS usuario_anulacion

    FROM public.factura f

    LEFT JOIN public.usuario u
      ON u.id_usuario = f.id_usuario_anulacion

    WHERE f.estado = 'anulada'
      AND f.fecha >= $1::date
      AND f.fecha < ($2::date + INTERVAL '1 day')

    ORDER BY f.fecha_anulacion DESC NULLS LAST
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


// ============================================================
// NOTAS DE CRÉDITO
// ============================================================

const reporteNotasCreditoPorEstado = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      nc.estado,

      COUNT(*)::INTEGER AS cantidad,

      COALESCE(
        SUM(nc.monto_original),
        0
      ) AS monto_original,

      COALESCE(
        SUM(nc.saldo_disponible),
        0
      ) AS saldo_disponible,

      COALESCE(
        SUM(
          nc.monto_original - nc.saldo_disponible
        ),
        0
      ) AS monto_utilizado

    FROM public.nota_credito nc

    WHERE nc.fecha >= $1::date
      AND nc.fecha < ($2::date + INTERVAL '1 day')

    GROUP BY nc.estado

    ORDER BY nc.estado
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};


const reporteNotasCreditoDetalle = async (fechaDesde, fechaHasta) => {
  const result = await pool.query(`
    SELECT
      nc.id_nota_credito,
      nc.fecha,

      nc.estado,
      nc.monto_original,
      nc.saldo_disponible,

      (
        nc.monto_original - nc.saldo_disponible
      ) AS monto_utilizado,

      nc.motivo,

      nc.id_factura,

      nc.id_cliente,

      CONCAT(
        u.nombre,
        ' ',
        u.apellido
      ) AS cliente,

      ncd.id_detalle,

      p.id_producto,
      p.nombre AS producto,

      pv.id_variante,
      pv.nombre_variante AS variante,

      ncd.cantidad,
      ncd.precio_unitario,
      ncd.subtotal

    FROM public.nota_credito nc

    LEFT JOIN public.usuario u
      ON u.id_usuario = nc.id_cliente

    JOIN public.nota_credito_detalle ncd
      ON ncd.id_nota_credito = nc.id_nota_credito

    JOIN public.producto p
      ON p.id_producto = ncd.id_producto

    LEFT JOIN public.producto_variantes pv
      ON pv.id_variante = ncd.id_variante

    WHERE nc.fecha >= $1::date
      AND nc.fecha < ($2::date + INTERVAL '1 day')

    ORDER BY
      nc.fecha DESC,
      nc.id_nota_credito DESC
  `, [fechaDesde, fechaHasta]);

  return result.rows;
};
module.exports = {
  obtenerReporte,
    reporteVentas,
    reporteVentasPorDia,
    reporteProductosVendidos,
    reporteFacturas,
    reporteFacturasPorDia,
    reporteNotasCredito,
    reporteCompras,
    reporteComprasPorDia,
    reporteComprasPorProveedor,
    reporteProductosComprados,
    reporteGastos,
    reporteGastosPorDia,
    reporteGastosPorCategoria,
    reporteCaja,
    reporteCajaPorDia,
    reporteCajaPorFormaPago,
    reporteCajaPorOrigen,
    reporteMovimientosCaja,
    reporteClientes,
    reporteClientesDetalle,
    reporteClientesPorDia,
    reporteCuentaCorriente,
    reporteCuentaCorrientePorDia,
    reporteCuentaCorrientePorCliente,
    reporteMovimientosCuentaCorriente,
    reporteStock,
    reporteStockActual,
    reporteStockPorDia,
    reporteMovimientosStock,
    reporteRentabilidad,
    reporteRentabilidadPorProducto,
    reporteRentabilidadPorDia,
    reporteAjustesInventario,
    reporteAjustesInventarioPorMotivo,
    reporteDetalleAjustesInventario,
    reporteProductos,
    reporteProductosPorCategoria,
    reporteProductosSinStock,
    reporteProductosSinVentas,
    reporteVentasPorCategoria,
    reporteHistorialPrecios,
    reporteHistorialCostos,
    reporteProveedores,
    reporteProductosPorProveedor,
    reporteEvolucionCostoProveedor,
    reporteComprasSugeridas,
    reporteComprasSugeridasPendientes,
    reporteFacturasAnuladas,
    reporteNotasCreditoPorEstado,
    reporteNotasCreditoDetalle
};