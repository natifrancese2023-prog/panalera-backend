const pool = require('../db');
const cajaModel = require('./cajaModel');
const { AppError } = require('./errors');

const obtenerTodos = async () => {
  const result = await pool.query(
    'SELECT * FROM gasto ORDER BY fecha DESC'
  );
  return result.rows;
};

// FIX/INTEGRACIÓN (Fase 3 -- Caja): antes era un pool.query suelto.
// Ahora corre dentro de una transacción para poder registrar, en el
// mismo commit, el egreso correspondiente en la caja abierta -- mismo
// patrón que ya usan ventaModel y cuentaCorrienteModel.
//
// Si el gasto tiene forma de pago, debe existir una caja abierta.
// Se bloquea la fila de caja durante la transacción para evitar que el
// cierre ocurra entre la validación y el registro del egreso.
const insertar = async ({ descripcion, categoria, monto, forma_pago, fecha }, id_usuario = null) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (forma_pago) {
      const cajaAbierta = await client.query(
        `SELECT id_caja
           FROM caja_apertura
          WHERE estado = 'abierta'
          LIMIT 1
          FOR UPDATE`
      );
      if (cajaAbierta.rowCount === 0) {
        throw new AppError(
          'No hay una caja abierta. Abrí la caja antes de registrar un gasto con forma de pago.',
          409
        );
      }
    }

    const result = await client.query(
      `INSERT INTO gasto (descripcion, categoria, monto, forma_pago, fecha)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [descripcion, categoria || null, monto, forma_pago || null, fecha || new Date()]
    );
    const gasto = result.rows[0];

    if (forma_pago) {
      await cajaModel.registrarMovimiento(client, {
        tipo: 'egreso',
        origen: 'gasto',
        forma_pago,
        monto,
        id_referencia: gasto.id_gasto,
        observaciones: descripcion,
        id_usuario,
      });
    }

    await client.query('COMMIT');
    return gasto;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Mantiene sincronizado el movimiento de caja del gasto (si existe):
// si cambia el monto o la forma de pago, se refleja también ahí. Si
// el gasto no tenía movimiento de caja (no tenía forma_pago, o no
// había caja abierta cuando se cargó) y ahora sí tiene forma_pago,
// NO se crea uno nuevo retroactivo -- solo se sincroniza el que ya
// existía, para no alterar el historial de una caja que quizás ya
// cerró. Si necesitás reflejar el cambio, hacelo desde Caja.
const actualizar = async (id, { descripcion, categoria, monto, forma_pago, fecha }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const gastoActualRes = await client.query(
      `SELECT id_gasto FROM gasto WHERE id_gasto = $1 FOR UPDATE`,
      [id]
    );
    if (gastoActualRes.rowCount === 0) {
      await client.query('COMMIT');
      return null;
    }

    // Bloquear el movimiento y su caja antes de modificar el gasto.
    // Un gasto asociado a una caja cerrada forma parte de un cierre
    // histórico y no puede alterarse ni eliminarse.
    const movimientoRes = await client.query(
      `SELECT cm.id_caja, ca.estado
         FROM caja_movimiento cm
         JOIN caja_apertura ca ON ca.id_caja = cm.id_caja
        WHERE cm.origen = 'gasto'
          AND cm.id_referencia = $1
        FOR UPDATE OF cm, ca`,
      [id]
    );
    if (movimientoRes.rows.some((movimiento) => movimiento.estado === 'cerrada')) {
      throw new AppError(
        'No se puede modificar un gasto asociado a una caja cerrada.',
        409
      );
    }

    const result = await client.query(
      `UPDATE gasto SET descripcion=$1, categoria=$2, monto=$3, forma_pago=$4, fecha=$5
       WHERE id_gasto=$6 RETURNING *`,
      [descripcion, categoria || null, monto, forma_pago || null, fecha, id]
    );
    const gasto = result.rows[0];

    await client.query(
      `UPDATE caja_movimiento
          SET monto = $2, forma_pago = $3, observaciones = $4
        WHERE origen = 'gasto' AND id_referencia = $1`,
      [id, monto, forma_pago || null, descripcion]
    );

    await client.query('COMMIT');
    return gasto;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Si el gasto tenía movimiento de caja asociado, se elimina junto con
// él -- no debería quedar un egreso "huérfano" en caja por un gasto
// que ya no existe.
const eliminar = async (id) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const gastoRes = await client.query(
      `SELECT id_gasto FROM gasto WHERE id_gasto = $1 FOR UPDATE`,
      [id]
    );
    if (gastoRes.rowCount === 0) {
      await client.query('COMMIT');
      return null;
    }

    const movimientoRes = await client.query(
      `SELECT cm.id_caja, ca.estado
         FROM caja_movimiento cm
         JOIN caja_apertura ca ON ca.id_caja = cm.id_caja
        WHERE cm.origen = 'gasto'
          AND cm.id_referencia = $1
        FOR UPDATE OF cm, ca`,
      [id]
    );
    if (movimientoRes.rows.some((movimiento) => movimiento.estado === 'cerrada')) {
      throw new AppError(
        'No se puede eliminar un gasto asociado a una caja cerrada.',
        409
      );
    }

    await client.query(
      `DELETE FROM caja_movimiento WHERE origen = 'gasto' AND id_referencia = $1`,
      [id]
    );

    const result = await client.query(
      'DELETE FROM gasto WHERE id_gasto=$1 RETURNING *',
      [id]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  obtenerTodos,
  insertar,
  actualizar,
  eliminar
};