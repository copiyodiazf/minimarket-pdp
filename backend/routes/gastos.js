import { Router } from 'express'
import { Op } from 'sequelize'
import multer from 'multer'
import { sequelize } from '../database.js'
import Gasto from '../models/Gasto.js'
import GastoArchivo from '../models/GastoArchivo.js'
import { requireAuth } from './auth.js'
import { cajaParaHoy } from '../utils/cajas.js'

const router = Router()
router.use(requireAuth)

// Rubros del minimarket. 'Materia Prima' y 'Packaging' (de la fábrica) siguen existiendo en la base
// para no romper registros viejos, pero no se ofrecen ni se aceptan en gastos nuevos.
const CATEGORIAS = [
  'Mercadería para reventa', 'Alquiler', 'Servicios', 'Sueldos', 'Mantenimiento', 'Otros',
]

// Comprobantes: en memoria y a la base (gasto_archivos). El disco de Render se borra en cada reinicio.
const urlComprobante = id => `/api/gastos/${id}/comprobante`
async function guardarArchivo(gastoId, file, transaction) {
  await GastoArchivo.destroy({ where: { gasto_id: gastoId }, transaction })
  await GastoArchivo.create({ gasto_id: gastoId, mime: file.mimetype, nombre: (file.originalname || '').slice(0, 200), datos: file.buffer }, { transaction })
}
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const ok = /image\/(jpeg|png|webp)|application\/pdf/.test(file.mimetype)
    ok ? cb(null, true) : cb(new Error('Solo imágenes o PDF'))
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
})

// ── GET /api/gastos ─────────────────────────────────────────────
// Query: mes=2025-03, categoria=Alquiler
router.get('/', async (req, res) => {
  try {
    const { mes, categoria } = req.query
    const where = {}
    if (mes) {
      const [y, m] = mes.split('-')
      const from = `${y}-${m}-01`
      const daysInMonth = new Date(y, m, 0).getDate()
      const to   = `${y}-${m}-${daysInMonth}`
      where.fecha = { [Op.between]: [from, to] }
    }
    if (categoria) where.categoria = categoria

    const gastos = await Gasto.findAll({
      where,
      order: [['fecha', 'DESC'], ['id', 'DESC']],
    })
    res.json(gastos)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/gastos/:id/comprobante ──────────────────────────────
router.get('/:id/comprobante', async (req, res) => {
  try {
    const a = await GastoArchivo.findByPk(req.params.id)
    if (!a) return res.status(404).json({ error: 'Este gasto no tiene comprobante guardado' })
    res.set('Content-Type', a.mime)
    res.set('Content-Disposition', `inline; filename="${(a.nombre || 'comprobante').replace(/[^\w.-]/g, '_')}"`)
    res.send(a.datos)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/gastos/categorias ───────────────────────────────────
router.get('/categorias', (req, res) => {
  res.json(CATEGORIAS)
})

// ── GET /api/gastos/resumen ──────────────────────────────────────
// Totales por categoría del mes actual
router.get('/resumen', async (req, res) => {
  try {
    const { mes } = req.query
    const hoy = new Date()
    const y = mes ? mes.split('-')[0] : hoy.getFullYear()
    const m = mes ? mes.split('-')[1] : String(hoy.getMonth() + 1).padStart(2, '0')
    const daysInMonth = new Date(y, m, 0).getDate()
    const from = `${y}-${m}-01`
    const to   = `${y}-${m}-${daysInMonth}`

    const gastos = await Gasto.findAll({
      where: { fecha: { [Op.between]: [from, to] } },
      attributes: ['categoria', 'monto'],
    })

    const totales = {}
    let totalMes = 0
    for (const g of gastos) {
      totales[g.categoria] = (totales[g.categoria] || 0) + Number(g.monto)
      totalMes += Number(g.monto)
    }
    res.json({ totales, totalMes, mes: `${y}-${m}` })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/gastos ─────────────────────────────────────────────
router.post('/', upload.single('comprobante'), async (req, res) => {
  try {
    const { fecha, categoria, descripcion, monto, proveedor, es_factura, alicuota_iva, metodo_pago } = req.body
    if (!fecha || !categoria || !descripcion || !monto)
      return res.status(400).json({ error: 'Faltan campos obligatorios' })
    if (!CATEGORIAS.includes(categoria))
      return res.status(400).json({ error: 'Categoría inválida' })

    const montoNum     = parseFloat(monto)
    const esFactura    = es_factura === 'true' || es_factura === true
    const alicuota     = esFactura && alicuota_iva ? parseFloat(alicuota_iva) : null
    const ivaMonto     = alicuota ? parseFloat((montoNum * alicuota / (100 + alicuota)).toFixed(2)) : null

    const METODOS_VALIDOS = ['efectivo', 'transferencia', 'debito', 'credito', 'qr']
    const t = await sequelize.transaction()
    try {
      // Si se paga hoy y quien lo carga tiene la caja abierta, la plata sale de su caja
      const caja_id = await cajaParaHoy(req, fecha, { transaction: t })
      const gasto = await Gasto.create({
        fecha, categoria, descripcion,
        monto: montoNum,
        proveedor: proveedor || null,
        comprobante: null,
        metodo_pago: metodo_pago && METODOS_VALIDOS.includes(metodo_pago) ? metodo_pago : null,
        es_factura: esFactura,
        alicuota_iva: alicuota,
        iva_monto: ivaMonto,
        caja_id, usuario: req.admin?.usuario || null,
      }, { transaction: t })
      if (req.file) {
        await guardarArchivo(gasto.id, req.file, t)
        await gasto.update({ comprobante: urlComprobante(gasto.id) }, { transaction: t })
      }
      await t.commit()
      res.status(201).json(gasto)
    } catch (e) { await t.rollback(); throw e }
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── PUT /api/gastos/:id ──────────────────────────────────────────
router.put('/:id', upload.single('comprobante'), async (req, res) => {
  try {
    const gasto = await Gasto.findByPk(req.params.id)
    if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado' })
    if (gasto.compra_id) return res.status(400).json({ error: `Este gasto es de la compra #${gasto.compra_id}: se corrige desde Compras (anulándola y cargándola de nuevo)` })

    const { fecha, categoria, descripcion, monto, proveedor, es_factura, alicuota_iva, metodo_pago } = req.body
    if (categoria && !CATEGORIAS.includes(categoria))
      return res.status(400).json({ error: 'Categoría inválida' })
    const METODOS_VALIDOS = ['efectivo', 'transferencia', 'debito', 'credito', 'qr']

    if (req.file) await guardarArchivo(gasto.id, req.file)

    const montoNum  = monto ? parseFloat(monto) : gasto.monto
    const esFactura = es_factura !== undefined ? (es_factura === 'true' || es_factura === true) : gasto.es_factura
    const alicuota  = esFactura && alicuota_iva ? parseFloat(alicuota_iva) : (esFactura ? gasto.alicuota_iva : null)
    const ivaMonto  = alicuota ? parseFloat((montoNum * alicuota / (100 + alicuota)).toFixed(2)) : null

    await gasto.update({
      fecha:        fecha       || gasto.fecha,
      categoria:    categoria   || gasto.categoria,
      descripcion:  descripcion || gasto.descripcion,
      monto:        montoNum,
      proveedor:    proveedor !== undefined ? (proveedor || null) : gasto.proveedor,
      comprobante:  req.file ? urlComprobante(gasto.id) : gasto.comprobante,
      metodo_pago:  metodo_pago !== undefined ? (METODOS_VALIDOS.includes(metodo_pago) ? metodo_pago : null) : gasto.metodo_pago,
      es_factura:   esFactura,
      alicuota_iva: alicuota,
      iva_monto:    ivaMonto,
    })
    res.json(gasto)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE /api/gastos/:id ───────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const gasto = await Gasto.findByPk(req.params.id)
    if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado' })
    if (gasto.compra_id) return res.status(400).json({ error: `Este gasto es de la compra #${gasto.compra_id}: se borra anulando la compra en Compras` })

    await GastoArchivo.destroy({ where: { gasto_id: gasto.id } })
    await gasto.destroy()
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
