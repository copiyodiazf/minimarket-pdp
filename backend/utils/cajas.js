import Caja from '../models/Caja.js'
import Auditoria from '../models/Auditoria.js'

// Cada cajero trabaja con SU caja: la que abrió él y sigue abierta. Puede haber varias abiertas a la vez
// (una por usuario). Las ventas, los gastos y los cobros que carga un usuario quedan en su caja.
export function cajaDelUsuario(req, { transaction } = {}) {
  const usuario = req.admin?.usuario
  if (!usuario) return null
  return Caja.findOne({ where: { estado: 'abierta', usuario }, order: [['fecha_apertura', 'DESC']], transaction })
}

// ¿La fecha (YYYY-MM-DD) es hoy en Argentina? Lo que se carga con fecha de otro día no entra en la caja de hoy.
export function esHoy(fecha) {
  if (!fecha) return true
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  return String(fecha).slice(0, 10) === hoy
}

// Caja a la que va un movimiento de plata cargado hoy por este usuario (null si no tiene caja abierta)
export async function cajaParaHoy(req, fecha, opciones) {
  if (!esHoy(fecha)) return null
  const caja = await cajaDelUsuario(req, opciones)
  return caja?.id || null
}

export function registrar(req, datos, { transaction } = {}) {
  return Auditoria.create({
    usuario: req.admin?.usuario || null,
    ...datos,
    detalle: datos.detalle === undefined ? null : JSON.stringify(datos.detalle),
  }, { transaction })
}
