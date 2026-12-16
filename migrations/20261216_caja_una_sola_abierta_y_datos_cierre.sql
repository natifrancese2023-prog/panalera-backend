-- Mimitos: asegurar una sola caja abierta y registrar datos del cierre.
-- Idempotente: puede ejecutarse más de una vez.

ALTER TABLE public.caja_apertura
  ADD COLUMN IF NOT EXISTS id_usuario_cierre INTEGER,
  ADD COLUMN IF NOT EXISTS justificacion_cierre TEXT;

-- La expresión constante hace que todas las filas con estado='abierta'
-- compitan por la misma clave única; las cajas cerradas no se ven afectadas.
CREATE UNIQUE INDEX IF NOT EXISTS ux_caja_apertura_una_sola_abierta
  ON public.caja_apertura ((1))
  WHERE estado = 'abierta';
