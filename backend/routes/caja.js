import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Caja from '../models/Caja.js'
import MovimientoCaja from '../models/MovimientoCaja.js'
import Venta from '../models/Venta.js'
import Gasto from '../models/Gasto.js'
import MovimientoCuenta from '../models/MovimientoCuenta.js'
import CuentaCorriente from '../models/CuentaCorriente.js'
import Auditoria from '../models/Auditoria.js'
import { requireAuth } from './auth.js'
import { cajaDelUsuario, registrar } from '../utils/cajas.js'

const router = Router()
router.use(requireAuth)

// ── GET /api/caja/actual ─────────────────────────────────────────
// La caja abierta DEL USUARIO que pregunta (cada cajero trabaja con la suya), con su resumen
router.get('/actual', async (req, res) => {
  try {
    const caja = await cajaDelUsuario(req)
    if (!caja) return res.json(null)

    const resumen = await _resumenCaja(caja)
    res.json({ caja, ...resumen })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/caja/historial ──────────────────────────────────────
router.get('/historial', async (req, res) => {
  try {
    const cajas = await Caja.findAll({
      order: [['fecha_apertura', 'DESC']],
      limit: 30,
    })
    res.json(cajas)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/caja/abiertas ───────────────────────────────────────
// Todas las cajas abiertas en este momento (una por cajero), con lo que lleva cada una
router.get('/abiertas', async (req, res) => {
  try {
    const cajas = await Caja.findAll({ where: { estado: 'abierta' }, order: [['fecha_apertura', 'ASC']] })
    const lista = []
    for (const caja of cajas) {
      const r = await _resumenCaja(caja)
      lista.push({ caja, ventas: r.ventas, totalVentas: r.totalVentas, saldoTeorico: r.saldoTeorico, anuladas: r.anulaciones.length })
    }
    res.json(lista)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/caja/:id ────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const caja = await Caja.findByPk(req.params.id)
    if (!caja) return res.status(404).json({ error: 'Caja no encontrada' })
    const resumen = await _resumenCaja(caja)
    res.json({ caja, ...resumen })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/caja/abrir ─────────────────────────────────────────
router.post('/abrir', async (req, res) => {
  try {
    // Cada usuario tiene su propia caja: puede haber varias abiertas (una por cajero), nunca dos del mismo
    const usuario = req.admin?.usuario
    if (!usuario) return res.status(400).json({ error: 'Iniciá sesión para abrir la caja' })
    const abierta = await cajaDelUsuario(req)
    if (abierta) return res.status(400).json({ error: 'Ya tenés una caja abierta', caja_id: abierta.id })

    const { saldo_inicial = 0, saldo_billetera_inicial = 0 } = req.body
    const caja = await Caja.create({
      saldo_inicial:           parseFloat(saldo_inicial) || 0,
      saldo_billetera_inicial: parseFloat(saldo_billetera_inicial) || 0,
      usuario,
      estado:                  'abierta',
    })
    res.status(201).json(caja)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/caja/:id/movimiento ────────────────────────────────
router.post('/:id/movimiento', async (req, res) => {
  try {
    const caja = await Caja.findByPk(req.params.id)
    if (!caja) return res.status(404).json({ error: 'Caja no encontrada' })
    if (caja.estado === 'cerrada') return res.status(400).json({ error: 'La caja ya está cerrada' })

    const { tipo, concepto, monto, medio, fecha } = req.body
    if (!tipo || !concepto || !monto) return res.status(400).json({ error: 'Faltan campos' })
    if (!['ingreso', 'egreso'].includes(tipo)) return res.status(400).json({ error: 'Tipo inválido' })
    if (medio && !['efectivo', 'billetera'].includes(medio)) return res.status(400).json({ error: 'Medio inválido' })

    const mov = await MovimientoCaja.create({
      caja_id:  caja.id,
      tipo,
      concepto,
      monto: parseFloat(monto),
      medio: medio || 'efectivo',
      fecha: fecha || new Date().toISOString().split('T')[0],
      usuario: req.admin?.usuario || null,
    })
    res.status(201).json(mov)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE /api/caja/:id/movimiento/:movId ───────────────────────
router.delete('/:id/movimiento/:movId', async (req, res) => {
  try {
    const mov = await MovimientoCaja.findOne({
      where: { id: req.params.movId, caja_id: req.params.id }
    })
    if (!mov) return res.status(404).json({ error: 'Movimiento no encontrado' })
    const caja = await Caja.findByPk(mov.caja_id)
    if (caja?.estado === 'cerrada') return res.status(400).json({ error: 'La caja ya está cerrada' })
    await registrar(req, {
      accion: 'movimiento_caja_borrado', entidad: 'movimiento_caja', entidad_id: mov.id, caja_id: mov.caja_id,
      motivo: String(req.body?.motivo || '').trim().slice(0, 300) || null, monto: mov.monto,
      detalle: { tipo: mov.tipo, concepto: mov.concepto, medio: mov.medio, cargado_por: mov.usuario, cargado_el: mov.createdAt },
    })
    await mov.destroy()
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/caja/:id/cerrar ────────────────────────────────────
router.post('/:id/cerrar', async (req, res) => {
  try {
    const caja = await Caja.findByPk(req.params.id)
    if (!caja) return res.status(404).json({ error: 'Caja no encontrada' })
    if (caja.estado === 'cerrada') return res.status(400).json({ error: 'La caja ya está cerrada' })

    const { arqueo_efectivo, nota_cierre } = req.body

    const resumen = await _resumenCaja(caja)
    const { arqueo_billetera } = req.body
    await caja.update({
      estado:           'cerrada',
      fecha_cierre:     new Date(),
      arqueo_efectivo:  arqueo_efectivo !== undefined ? parseFloat(arqueo_efectivo) : null,
      arqueo_billetera: arqueo_billetera !== undefined ? parseFloat(arqueo_billetera) : null,
      nota_cierre:      nota_cierre || null,
      cerrada_por:      req.admin?.usuario || null,
    })

    res.json({ ok: true, caja, resumen })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── Helper interno ───────────────────────────────────────────────
// Todo lo de una caja se busca por caja_id (no por horario): así dos cajeros con la caja abierta
// al mismo tiempo no se mezclan, y un gasto de la tarde no aparece en el turno de la mañana.
async function _resumenCaja(caja) {
  // Ventas cobradas en esta caja
  const ventas = await Venta.findAll({
    where: { caja_id: caja.id },
    attributes: ['metodo_pago', 'metodo_pago2', 'monto_pago2', 'total'],
  })

  // Agrupar ventas por método de pago (soporta pago dividido en 2 métodos)
  const ventasPorMetodo = {}
  let totalVentas = 0
  for (const v of ventas) {
    const total  = parseFloat(v.total)
    const monto2 = v.metodo_pago2 && v.monto_pago2 ? parseFloat(v.monto_pago2) : 0
    const monto1 = total - monto2
    const m1 = v.metodo_pago || 'sin_metodo'
    ventasPorMetodo[m1] = (ventasPorMetodo[m1] || 0) + monto1
    if (monto2 > 0) {
      ventasPorMetodo[v.metodo_pago2] = (ventasPorMetodo[v.metodo_pago2] || 0) + monto2
    }
    totalVentas += total
  }

  // Gastos pagados con plata de esta caja
  const gastos = await Gasto.findAll({ where: { caja_id: caja.id }, attributes: ['metodo_pago', 'monto'] })
  const gastosPorMetodo = {}
  let totalGastos = 0
  for (const g of gastos) {
    const m = g.metodo_pago || 'sin_metodo'
    gastosPorMetodo[m] = (gastosPorMetodo[m] || 0) + parseFloat(g.monto)
    totalGastos += parseFloat(g.monto)
  }

  // Cobros de deudas de clientes (fiado) que entraron en esta caja.
  // ⚠️ Van APARTE de las ventas: la venta a cuenta ya se contó el día que se hizo; si el cobro también
  // sumara en "ventas", la misma plata se contaba dos veces.
  const cobros = await MovimientoCuenta.findAll({
    where: { caja_id: caja.id, tipo: 'pago', metodo_pago: { [Op.not]: null } },
    include: [{ model: CuentaCorriente, as: 'cuenta', attributes: ['tipo'], where: { tipo: 'cliente' } }],
    attributes: ['metodo_pago', 'monto'],
  })
  const cobrosPorMetodo = {}
  let totalCobros = 0
  for (const c of cobros) {
    cobrosPorMetodo[c.metodo_pago] = (cobrosPorMetodo[c.metodo_pago] || 0) + parseFloat(c.monto)
    totalCobros += parseFloat(c.monto)
  }

  // Movimientos manuales de caja
  const movimientos = await MovimientoCaja.findAll({
    where: { caja_id: caja.id },
    order: [['createdAt', 'ASC']],
  })

  // Separar por medio (default 'efectivo' para registros anteriores)
  const movEfectivo  = movimientos.filter(m => !m.medio || m.medio === 'efectivo')
  const movBilletera = movimientos.filter(m => m.medio === 'billetera')

  const totalIngresos          = movEfectivo.filter(m => m.tipo === 'ingreso').reduce((acc, m) => acc + parseFloat(m.monto), 0)
  const totalEgresos           = movEfectivo.filter(m => m.tipo === 'egreso').reduce((acc, m) => acc + parseFloat(m.monto), 0)
  const totalIngresosBilletera = movBilletera.filter(m => m.tipo === 'ingreso').reduce((acc, m) => acc + parseFloat(m.monto), 0)
  const totalEgresosBilletera  = movBilletera.filter(m => m.tipo === 'egreso').reduce((acc, m) => acc + parseFloat(m.monto), 0)

  // Saldo teórico en efectivo
  const efectivoVentas = ventasPorMetodo['efectivo'] || 0
  const efectivoCobros = cobrosPorMetodo['efectivo'] || 0
  const efectivoGastos = gastosPorMetodo['efectivo'] || 0
  const saldoTeorico = parseFloat(caja.saldo_inicial) + efectivoVentas + efectivoCobros - efectivoGastos + totalIngresos - totalEgresos

  // Saldo teórico billetera virtual (todos los métodos digitales + movimientos billetera)
  const METODOS_DIGITALES = ['transferencia', 'qr', 'debito', 'credito']
  const billeteraVentas = METODOS_DIGITALES.reduce((acc, m) => acc + (ventasPorMetodo[m] || 0) + (cobrosPorMetodo[m] || 0), 0)
  const billeteraGastos = METODOS_DIGITALES.reduce((acc, m) => acc + (gastosPorMetodo[m] || 0), 0)
  const saldoBilleteraFinal = parseFloat(caja.saldo_billetera_inicial) + billeteraVentas - billeteraGastos + totalIngresosBilletera - totalEgresosBilletera

  // Lo que se anuló o se borró en este turno (para controlar en el cierre)
  const anulaciones = await Auditoria.findAll({
    where: { caja_id: caja.id },
    order: [['createdAt', 'ASC']],
    attributes: ['id', 'accion', 'entidad_id', 'usuario', 'motivo', 'monto', 'detalle', 'createdAt'],
  })

  return {
    ventas: ventas.length,
    totalVentas,
    ventasPorMetodo,
    cobrosPorMetodo,
    totalCobros,
    gastosPorMetodo,
    totalGastos,
    movimientos,
    totalIngresos,
    totalEgresos,
    totalIngresosBilletera,
    totalEgresosBilletera,
    saldoTeorico,
    saldoBilleteraFinal,
    billeteraVentas,
    billeteraGastos,
    anulaciones: anulaciones.map(a => ({ ...a.toJSON(), detalle: a.detalle ? JSON.parse(a.detalle) : null })),
  }
}

export default router
