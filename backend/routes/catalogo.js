import { Router } from 'express'
import { Op } from 'sequelize'
import CatalogoProducto from '../models/CatalogoProducto.js'
import Producto from '../models/Producto.js'
import Categoria from '../models/Categoria.js'
import { requireAuth } from './auth.js'

const router = Router()

// Precio sugerido: el de Santiago del Estero si hay, si no el del país, redondeado a $10.
const sugerido = c => {
  const p = c.precio_ref_sgo || c.precio_ref_pais
  return p ? Math.round(p / 10) * 10 : null
}
const conSugerido = c => ({ ...c.toJSON(), precio_sugerido: sugerido(c) })

// Código corto de categoría (la tabla lo pide único, hasta 10 letras)
const CODIGOS = {
  'Bebidas': 'BEB', 'Cervezas y bebidas alcohólicas': 'ALC', 'Golosinas': 'GOL', 'Snacks': 'SNK', 'Galletitas': 'GAL',
  'Asado': 'ASA', 'Descartables': 'DES', 'Panificados': 'PAN', 'Hielo': 'HIE', 'Higiene y botiquín': 'HIG', 'Varios': 'VAR',
}
async function categoriaPara(nombre, cache) {
  nombre = nombre || 'Varios'
  if (cache[nombre]) return cache[nombre]
  let cat = await Categoria.findOne({ where: { nombre } })
  if (!cat) {
    let codigo = CODIGOS[nombre] || nombre.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CAT'
    for (let i = 2; await Categoria.findOne({ where: { codigo } }); i++) codigo = codigo.slice(0, 3) + i
    cat = await Categoria.create({ nombre, codigo })
  }
  return (cache[nombre] = cat)
}

// GET /api/catalogo/ean/:ean → al escanear un código: ¿ya es un producto del minimarket? ¿está en el catálogo?
router.get('/ean/:ean', requireAuth, async (req, res) => {
  try {
    const ean = String(req.params.ean).replace(/\D/g, '')
    const [cat, propio] = await Promise.all([
      CatalogoProducto.findByPk(ean),
      Producto.findOne({ where: { [Op.or]: [{ codigo_barras: ean }, { codigo: ean }] } }),
    ])
    if (!cat && !propio) return res.status(404).json({ error: 'Ese código no está en el catálogo. Cargalo a mano.' })
    res.json({ catalogo: cat ? conSugerido(cat) : null, producto: propio })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// GET /api/catalogo?q=&categoria=&sugerido=1 → buscar en el catálogo por nombre, marca o código
router.get('/', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim()
    const where = {}
    if (q) where[Op.or] = [{ descripcion: { [Op.like]: `%${q}%` } }, { marca: { [Op.like]: `%${q}%` } }, { ean: q }]
    if (req.query.categoria) where.categoria = req.query.categoria
    if (req.query.sugerido) where.sugerido = true
    const filas = await CatalogoProducto.findAll({ where, order: [['sucursales', 'DESC']], limit: Math.min(Number(req.query.limite) || 30, 500) })
    res.json(filas.map(conSugerido))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/catalogo/precargar { eans?: [...] } → da de alta (con stock 0) el surtido sugerido o los productos elegidos.
// Lo que ya existe no se toca. Solo admin (el candado por rol no se lo deja a los demás).
router.post('/precargar', requireAuth, async (req, res) => {
  try {
    const eans = Array.isArray(req.body?.eans) && req.body.eans.length ? req.body.eans.map(String) : null
    const fuente = await CatalogoProducto.findAll({ where: eans ? { ean: eans } : { sugerido: true }, order: [['categoria', 'ASC'], ['sucursales', 'DESC']] })
    const yaEstan = new Set((await Producto.unscoped().findAll({
      attributes: ['codigo', 'codigo_barras'], where: { [Op.or]: [{ codigo: fuente.map(c => c.ean) }, { codigo_barras: fuente.map(c => c.ean) }] },
    })).flatMap(p => [p.codigo, p.codigo_barras]))
    const cache = {}
    let creados = 0
    for (const c of fuente) {
      if (yaEstan.has(c.ean)) continue
      const cat = await categoriaPara(c.categoria, cache)
      await Producto.create({ codigo: c.ean, codigo_barras: c.ean, nombre: c.descripcion.slice(0, 200), categoria_id: cat.id, precio: sugerido(c) || 0, stock: 0, activo: true })
      creados++
    }
    res.json({ creados, yaExistian: fuente.length - creados, total: fuente.length })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/catalogo/alta { ean, nombre?, precio?, stock?, precio_costo? } → alta rápida al escanear
// un producto que el minimarket todavía no tiene. Solo admin (el candado por rol).
router.post('/alta', requireAuth, async (req, res) => {
  try {
    const ean = String(req.body?.ean || '').replace(/\D/g, '')
    const c = await CatalogoProducto.findByPk(ean)
    if (!c) return res.status(404).json({ error: 'Ese código no está en el catálogo' })
    const ya = await Producto.findOne({ where: { [Op.or]: [{ codigo_barras: ean }, { codigo: ean }] } })
    if (ya) return res.status(409).json({ error: 'Ese producto ya está cargado', producto: ya })
    const precio = Number(req.body.precio) || sugerido(c) || 0
    if (!(precio > 0)) return res.status(400).json({ error: 'Poné el precio de venta' })
    const cat = await categoriaPara(c.categoria, {})
    const p = await Producto.create({
      codigo: ean, codigo_barras: ean, nombre: String(req.body.nombre || c.descripcion).trim().slice(0, 200),
      categoria_id: cat.id, precio, stock: Math.max(0, Math.round(Number(req.body.stock) || 0)), activo: true,
      ...(Number(req.body.precio_costo) > 0 ? { precio_costo: Number(req.body.precio_costo) } : {}),
    })
    res.status(201).json(await Producto.findByPk(p.id, { include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }] }))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router
