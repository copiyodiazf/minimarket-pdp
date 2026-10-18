import { Router } from 'express'
import { Op } from 'sequelize'
import CatalogoProducto from '../models/CatalogoProducto.js'
import Producto from '../models/Producto.js'
import Categoria from '../models/Categoria.js'
import { requireAuth } from './auth.js'
import { normalizar, variantes, productoConCodigo, codigosCargados } from '../utils/codigos.js'

// El código puede venir con o sin ceros adelante: se busca por todas sus formas (usa la clave primaria)
const enCatalogo = codigo => CatalogoProducto.findOne({ where: { ean: variantes(codigo) } })

// Un producto ya cargado con el mismo nombre y la misma marca que este del catálogo: probablemente el mismo
// con otro código (la fábrica lo cambió). No se une solo: la caja pregunta "¿es el mismo?".
async function parecidoCargado(cat) {
  if (!cat?.descripcion || !cat.marca || /^sin marca$/i.test(cat.marca.trim())) return null
  const [filas] = await CatalogoProducto.sequelize.query(
    `SELECT p.id FROM productos p JOIN catalogo_productos c ON c.ean = p.codigo_barras
     WHERE p.activo = 1 AND c.ean <> :ean AND LOWER(TRIM(c.descripcion)) = LOWER(TRIM(:d)) AND LOWER(TRIM(c.marca)) = LOWER(TRIM(:m)) LIMIT 1`,
    { replacements: { ean: cat.ean, d: cat.descripcion, m: cat.marca } })
  return filas[0] ? Producto.findByPk(filas[0].id, { include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }] }) : null
}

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
  'Almacén': 'ALM', 'Lácteos': 'LAC', 'Fiambres y congelados': 'FYC', 'Helados': 'HEL',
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
    const [cat, propio] = await Promise.all([enCatalogo(ean), productoConCodigo(ean)])
    if (!cat && !propio) return res.status(404).json({ error: 'Ese código no está en el catálogo. Cargalo a mano.' })
    const parecido = !propio && cat ? await parecidoCargado(cat) : null
    res.json({ catalogo: cat ? conSugerido(cat) : null, producto: propio, parecido })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// GET /api/catalogo?q=&categoria=&sugerido=1&sin_cargar=1&limite=
// Buscar en el catálogo: cada palabra tiene que estar en el nombre, la marca o el código ("coca 2.5", "alfajor jorgito").
// Cada resultado dice si el minimarket ya lo tiene cargado.
router.get('/', requireAuth, async (req, res) => {
  try {
    const palabras = String(req.query.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6)
    const where = {}
    if (palabras.length) where[Op.and] = palabras.map(p => {
      const like = `%${p.replace(/[%_\\]/g, '\\$&')}%`
      return { [Op.or]: [{ descripcion: { [Op.like]: like } }, { marca: { [Op.like]: like } }, { ean: { [Op.like]: like } }] }
    })
    if (req.query.categoria) where.categoria = req.query.categoria
    if (req.query.sugerido) where.sugerido = true
    const limite = Math.min(Number(req.query.limite) || 30, 500)
    // Con "sin_cargar" se piden de más para que, sacando los ya cargados, igual se llene la lista
    const filas = await CatalogoProducto.findAll({ where, order: [['sucursales', 'DESC'], ['descripcion', 'ASC']], limit: req.query.sin_cargar ? limite * 4 : limite })
    const cargados = filas.length ? await codigosCargados() : new Set()   // incluye códigos alternativos y sin ceros
    let lista = filas.map(f => ({ ...conSugerido(f), cargado: cargados.has(normalizar(f.ean)) }))
    if (req.query.sin_cargar) lista = lista.filter(f => !f.cargado)
    res.json(lista.slice(0, limite))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// GET /api/catalogo/rubros → cuántos productos hay en cada rubro (para los filtros)
router.get('/rubros', requireAuth, async (req, res) => {
  try {
    // <> '' también deja afuera los NULL
    const [filas] = await CatalogoProducto.sequelize.query(
      "SELECT categoria, COUNT(*) AS total FROM catalogo_productos WHERE categoria <> '' GROUP BY categoria ORDER BY total DESC")
    res.json(filas.map(f => ({ categoria: f.categoria, total: Number(f.total) })))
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
    // Ya cargados: también por sus códigos alternativos (un producto unificado no se vuelve a crear con el código viejo)
    const yaEstan = await codigosCargados()
    const cache = {}
    const nuevos = []
    for (const c of fuente) {
      if (yaEstan.has(normalizar(c.ean))) continue
      yaEstan.add(normalizar(c.ean))
      const cat = await categoriaPara(c.categoria, cache)
      nuevos.push({ codigo: c.ean, codigo_barras: c.ean, nombre: c.descripcion.slice(0, 200), categoria_id: cat.id, precio: sugerido(c) || 0, stock: 0, activo: true })
    }
    // De a tandas: con ~2.000 productos, uno por uno contra una base remota tarda demasiado
    for (let i = 0; i < nuevos.length; i += 500) await Producto.bulkCreate(nuevos.slice(i, i + 500))
    res.json({ creados: nuevos.length, yaExistian: fuente.length - nuevos.length, total: fuente.length })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/catalogo/alta { ean, nombre?, precio?, stock?, precio_costo? } → alta rápida al escanear
// un producto que el minimarket todavía no tiene. Solo admin (el candado por rol).
router.post('/alta', requireAuth, async (req, res) => {
  try {
    const c = await enCatalogo(String(req.body?.ean || '').replace(/\D/g, ''))
    if (!c) return res.status(404).json({ error: 'Ese código no está en el catálogo' })
    const ean = c.ean
    const ya = await productoConCodigo(ean)
    if (ya) return res.status(409).json({ error: `Ya está cargado como «${ya.nombre}»`, producto: ya })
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
