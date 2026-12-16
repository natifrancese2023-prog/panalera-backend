const pool = require('../db');
const reporteModel = require('../models/reporteModel');

// Devuelve la fecha actual según la zona horaria del negocio.
function obtenerFechaActual() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Cordoba',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const valores = Object.fromEntries(
    partes
      .filter((parte) => parte.type !== 'literal')
      .map((parte) => [parte.type, parte.value]),
  );

  return `${valores.year}-${valores.month}-${valores.day}`;
}

exports.obtenerMetricas = async (req, res) => {
  const { inicio, fin } = req.query;
  const hoy = obtenerFechaActual();
  const primerDiaMes = `${hoy.slice(0, 7)}-01`;

  // Si no se envía rango, toma desde el primer día del mes hasta hoy.
  // Si se envía solo uno de los extremos, completa el faltante con el mes actual.
  const fInicio = inicio || primerDiaMes;
  const fFin = fin || hoy;

  try {
    // 1. Ventas registradas (se excluyen pedidos cancelados).
    const ventasRes = await pool.query(
      `SELECT COALESCE(SUM(total), 0) AS total, COUNT(*) AS cantidad
       FROM pedido
       WHERE fecha >= $1::date
         AND fecha < ($2::date + INTERVAL '1 day')
         AND estado <> 'cancelado'`,
      [fInicio, fFin],
    );

    // 2. Gastos operativos: se descuentan para calcular ganancia neta.
    const gastosRes = await pool.query(
      `SELECT COALESCE(SUM(monto), 0) AS total
       FROM gasto
       WHERE fecha >= $1::date
         AND fecha < ($2::date + INTERVAL '1 day')`,
      [fInicio, fFin],
    );

    // 3. Compras registradas: forman parte de egresos informativos/Balance,
    // pero NO se descuentan de la ganancia. El CMV se obtiene de rentabilidad.
    const comprasRes = await pool.query(
      `SELECT COALESCE(SUM(total), 0) AS total
       FROM compra
       WHERE fecha >= $1::date
         AND fecha < ($2::date + INTERVAL '1 day')`,
      [fInicio, fFin],
    );

    // 4. CMV calculado con la lógica centralizada del reporte de rentabilidad.
    const rentabilidad = await reporteModel.reporteRentabilidad(fInicio, fFin);

    // 5. Stock crítico.
    const stockCriticoRes = await pool.query(
      `SELECT p.nombre, pv.nombre_variante, pv.stock
       FROM producto_variantes pv
       JOIN producto p ON p.id_producto = pv.id_producto
       WHERE pv.stock < 5
       ORDER BY pv.stock ASC
       LIMIT 10`,
    );

    // 6. Productos más vendidos.
    const masVendidosRes = await pool.query(
      `SELECT p.nombre, pv.nombre_variante, SUM(dp.cantidad) AS total_vendido
       FROM detallepedido dp
       JOIN producto p ON p.id_producto = dp.id_producto
       LEFT JOIN producto_variantes pv ON pv.id_variante = dp.id_variante
       JOIN pedido pe ON pe.id_pedido = dp.id_pedido
       WHERE pe.fecha >= $1::date
         AND pe.fecha < ($2::date + INTERVAL '1 day')
         AND pe.estado <> 'cancelado'
       GROUP BY p.nombre, pv.nombre_variante
       ORDER BY total_vendido DESC
       LIMIT 5`,
      [fInicio, fFin],
    );

    // 7. Evolución diaria: egresos registrados = gastos + compras registradas.
    const graficoRes = await pool.query(
      `SELECT TO_CHAR(fecha, 'DD/MM') AS dia,
              SUM(CASE WHEN origen = 'pedido' THEN total ELSE 0 END) AS ventas,
              SUM(CASE WHEN origen IN ('gasto', 'compra') THEN total ELSE 0 END) AS egresos
       FROM (
         SELECT fecha, total, 'pedido' AS origen
           FROM pedido
          WHERE fecha >= $1::date
            AND fecha < ($2::date + INTERVAL '1 day')
            AND estado <> 'cancelado'
         UNION ALL
         SELECT fecha, monto AS total, 'gasto' AS origen
           FROM gasto
          WHERE fecha >= $1::date
            AND fecha < ($2::date + INTERVAL '1 day')
         UNION ALL
         SELECT fecha, total, 'compra' AS origen
           FROM compra
          WHERE fecha >= $1::date
            AND fecha < ($2::date + INTERVAL '1 day')
       ) sub
       GROUP BY dia
       ORDER BY MIN(fecha)`,
      [fInicio, fFin],
    );

    const totalVentas = Number(ventasRes.rows[0]?.total || 0);
    const totalGastos = Number(gastosRes.rows[0]?.total || 0);
    const totalCompras = Number(comprasRes.rows[0]?.total || 0);
    const costoMercaderia = Number(rentabilidad?.costo_mercaderia || 0);
    const cantidad = Number.parseInt(ventasRes.rows[0]?.cantidad || 0, 10);

    // Balance operativo solicitado: ventas menos egresos registrados.
    const totalEgresos = totalGastos + totalCompras;
    const balance = totalVentas - totalEgresos;

    // Rentabilidad: ventas menos CMV; luego se descuentan gastos operativos.
    const gananciaBruta = totalVentas - costoMercaderia;
    const gananciaNeta = gananciaBruta - totalGastos;

    res.json({
      periodo: { inicio: fInicio, fin: fFin },
      totales: {
        ingresos: totalVentas,
        egresos: totalEgresos,
        balance,
        gananciaNeta,
        gananciaProductos: gananciaBruta,
        costoMercaderia,
        gastosOperativos: totalGastos,
        cantidadFacturas: cantidad,
        ticketPromedio: cantidad > 0 ? Number((totalVentas / cantidad).toFixed(2)) : 0,
      },
      alertas: {
        stockCritico: stockCriticoRes.rows,
      },
      topProductos: masVendidosRes.rows,
      grafico: graficoRes.rows,
      mediosPago: [],
    });
  } catch (err) {
    console.error('Error en obtenerMetricas:', err);
    res.status(500).json({
      totales: {
        ingresos: 0,
        egresos: 0,
        balance: 0,
        gananciaNeta: 0,
        gananciaProductos: 0,
        costoMercaderia: 0,
        gastosOperativos: 0,
        cantidadFacturas: 0,
        ticketPromedio: 0,
      },
      alertas: { stockCritico: [] },
      grafico: [],
      topProductos: [],
      mediosPago: [],
    });
  }
};
