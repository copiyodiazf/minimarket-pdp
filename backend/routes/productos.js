import { Router } from 'express'
import { Op, QueryTypes } from 'sequelize'
import { sequelize } from '../database.js'
import Producto from '../models/Producto.js'
import Categoria from '../models/Categoria.js'
import VentaItem from '../models/VentaItem.js'
import AjusteStock from '../models/AjusteStock.js'
import ProductoCodigo from '../models/ProductoCodigo.js'
import { requireAuth } from './auth.js'
import { tienePermisoTotal } from '../middleware/roles.js'
import { MOTIVOS_AJUSTE } from '../utils/motivosAjuste.js'
import { normalizar, productoConCodigo, alternativosPorProducto } from '../utils/codigos.js'

// ¿Ese código ya es de otro producto? (principal, interno o alternativo, con o sin ceros adelante)
async function codigoOcupado(codigo, excepto) {
  if (!codigo) return null
  return productoConCodigo(codigo, { excepto })
}

const router = Router()

// GET /api/productos
router.get('/', async (req, res) => {
  try {
    const { categoria, search, featured, limit = 100 } = req.query
    const where = { activo: true }

    if (categoria && categoria !== 'todos') {
      // buscar por código de categoría o id
      const cat = await Categoria.findOne({ where: { codigo: categoria.toUpperCase() } })
      if (cat) where.categoria_id = cat.id
    }

    if (search) {
      where[Op.or] = [
        { nombre:        { [Op.like]: `%${search}%` } },
        { codigo:        { [Op.like]: `%${search}%` } },
        { codigo_barras: { [Op.like]: `%${search}%` } },
      ]
    }

    const productos = await Producto.findAll({
      where,
      include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }],
      limit: parseInt(limit),
      order: [['nombre', 'ASC']],
    })

    // Para "featured" devolver solo los primeros 6
    if (featured) return res.json(productos.slice(0, 6))
    // Con cada producto van sus otros códigos de barras (la caja los reconoce al escanear)
    const alt = await alternativosPorProducto(productos.map(p => p.id))
    res.json(productos.map(p => ({ ...p.toJSON(), codigos_alt: alt[p.id] || [] })))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/mas-vendidos?limit=6  (público - "Lo más elegido")
// Best-sellers REALES: suma de cantidades vendidas por producto, excluyendo Market (MKT).
// Si hay pocos productos con ventas, rellena con productos activos para completar el limit.
router.get('/mas-vendidos', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 6
    const tVi   = VentaItem.getTableName()
    const tProd = Producto.getTableName()
    const tCat  = Categoria.getTableName()

    const filas = await sequelize.query(
      `SELECT p.id, p.codigo, p.nombre, p.precio, p.stock, p.activo, p.imagen, p.categoria_id,
              c.id AS cat_id, c.codigo AS cat_codigo, c.nombre AS cat_nombre,
              SUM(vi.cantidad) AS total_vendido
       FROM \`${tVi}\` vi
       JOIN \`${tProd}\` p ON p.id = vi.producto_id
       JOIN \`${tCat}\` c ON c.id = p.categoria_id
       WHERE p.activo = 1 AND c.codigo <> 'MKT'
       GROUP BY p.id, p.codigo, p.nombre, p.precio, p.stock, p.activo, p.imagen, p.categoria_id, c.id, c.codigo, c.nombre
       ORDER BY total_vendido DESC
       LIMIT :limit`,
      { replacements: { limit }, type: QueryTypes.SELECT }
    )

    let masVendidos = filas.map(r => ({
      id: r.id, codigo: r.codigo, nombre: r.nombre, precio: r.precio,
      stock: r.stock, activo: !!r.activo, imagen: r.imagen, categoria_id: r.categoria_id,
      categoria: { id: r.cat_id, codigo: r.cat_codigo, nombre: r.cat_nombre },
      total_vendido: Number(r.total_vendido),
    }))

    // Si faltan para completar el limit, rellenar con productos activos (no MKT)
    if (masVendidos.length < limit) {
      const yaIds = masVendidos.map(p => p.id)
      const relleno = await Producto.findAll({
        where: { activo: true, ...(yaIds.length ? { id: { [Op.notIn]: yaIds } } : {}) },
        include: [{
          model: Categoria, as: 'categoria',
          attributes: ['id', 'codigo', 'nombre'],
          where: { codigo: { [Op.ne]: 'MKT' } },
          required: true,
        }],
        order: [['nombre', 'ASC']],
        limit: limit - masVendidos.length,
      })
      masVendidos = masVendidos.concat(relleno.map(p => p.toJSON()))
    }

    res.json(masVendidos)
  } catch (err) {
    console.error('mas-vendidos:', err)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/costos  (solo admin) — precio de costo de cada producto (no sale en las rutas públicas)
router.get('/costos', requireAuth, async (req, res) => {
  try {
    if (!tienePermisoTotal(req)) return res.status(403).json({ error: 'Tu usuario no ve los costos' })
    const costos = await Producto.unscoped().findAll({ attributes: ['id', 'precio_costo'] })
    res.json(costos)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/barcode/:codigo  (admin)
router.get('/barcode/:codigo', requireAuth, async (req, res) => {
  try {
    // Con o sin ceros adelante, y también por sus códigos alternativos
    const producto = await productoConCodigo(req.params.codigo, { soloActivos: true })
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    const alt = await alternativosPorProducto([producto.id])
    res.json({ ...producto.toJSON(), codigos_alt: alt[producto.id] || [] })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/inactivos — los desactivados, para poder volver a activarlos desde Productos
router.get('/inactivos', requireAuth, async (req, res) => {
  try {
    const productos = await Producto.findAll({
      where: { activo: false },
      include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }],
      order: [['nombre', 'ASC']],
    })
    res.json(productos)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/motivos-ajuste — los motivos que se ofrecen al ajustar stock
router.get('/motivos-ajuste', requireAuth, (req, res) => res.json(MOTIVOS_AJUSTE))

// GET /api/productos/ajustes/resumen?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
// Ajustes del período agrupados por motivo: unidades y cuánta plata representan (al costo; si no hay, al precio)
router.get('/ajustes/resumen', requireAuth, async (req, res) => {
  try {
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
    const desde = /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde || '') ? req.query.desde : hoy.slice(0, 8) + '01'
    const hasta = /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta || '') ? req.query.hasta : hoy
    const filas = await sequelize.query(`
      SELECT COALESCE(a.motivo, 'sin_motivo') AS motivo, COUNT(*) AS ajustes,
             SUM(CASE WHEN a.diferencia < 0 THEN -a.diferencia ELSE 0 END) AS unidades_menos,
             SUM(CASE WHEN a.diferencia > 0 THEN a.diferencia ELSE 0 END) AS unidades_mas,
             SUM(CASE WHEN a.diferencia < 0 THEN -a.diferencia * COALESCE(p.precio_costo, p.precio, 0) ELSE 0 END) AS valor_menos,
             SUM(CASE WHEN a.diferencia < 0 AND p.precio_costo IS NULL THEN 1 ELSE 0 END) AS sin_costo
      FROM ajustes_stock a JOIN productos p ON p.id = a.producto_id
      WHERE DATE(CONVERT_TZ(a.createdAt, '+00:00', '-03:00')) BETWEEN :desde AND :hasta
      GROUP BY COALESCE(a.motivo, 'sin_motivo') ORDER BY valor_menos DESC`,
      { replacements: { desde, hasta }, type: QueryTypes.SELECT })
    res.json({ desde, hasta, motivos: MOTIVOS_AJUSTE, filas: filas.map(f => ({ ...f, ajustes: Number(f.ajustes), unidades_menos: Number(f.unidades_menos), unidades_mas: Number(f.unidades_mas), valor_menos: Number(f.valor_menos), sin_costo: Number(f.sin_costo) })) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/:id
router.get('/:id', async (req, res) => {
  try {
    const producto = await Producto.findByPk(req.params.id, {
      include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }],
    })
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    res.json(producto)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT /api/productos/:id/stock  (admin)
router.put('/:id/stock', requireAuth, async (req, res) => {
  try {
    const { delta } = req.body  // positivo = entrada, negativo = salida
    const producto = await Producto.findByPk(req.params.id)
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    const nuevoStock = producto.stock + parseInt(delta)
    if (nuevoStock < 0) return res.status(400).json({ error: 'Stock insuficiente' })
    await producto.update({ stock: nuevoStock })
    res.json(producto)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/productos  (admin - crear producto)
router.post('/', requireAuth, async (req, res) => {
  try {
    const { codigo, nombre, categoria_id, codigo_barras, precio, stock, activo } = req.body
    if (!codigo || !nombre) return res.status(400).json({ error: 'Código y nombre son obligatorios' })
    for (const c of [codigo_barras, codigo]) {
      const otro = await codigoOcupado(c)
      if (otro) return res.status(409).json({ error: `El código ${c} ya es de «${otro.nombre}»`, producto: otro })
    }
    const producto = await Producto.create({
      codigo,
      nombre,
      categoria_id: categoria_id || null,
      codigo_barras: codigo_barras || null,
      precio:  precio  ?? 0,
      stock:   stock   ?? 0,
      activo:  activo  ?? true,
      ...(tienePermisoTotal(req) && req.body.precio_costo != null && req.body.precio_costo !== ''
        ? { precio_costo: Number(req.body.precio_costo) } : {}),
    })
    const productoConCat = await Producto.findByPk(producto.id, {
      include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }],
    })
    res.status(201).json(productoConCat)
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: `El código "${req.body.codigo}" ya existe` })
    }
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/productos/:id  (admin - soft-delete: desactiva sin borrar historial)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const producto = await Producto.findByPk(req.params.id)
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    await producto.update({ activo: false })
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT /api/productos/:id  (admin - editar producto)
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const producto = await Producto.findByPk(req.params.id)
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    const { nombre, precio, activo, codigo, codigo_barras, categoria_id } = req.body
    for (const c of [codigo_barras, codigo]) {
      const otro = c ? await codigoOcupado(c, producto.id) : null
      if (otro) return res.status(409).json({ error: `El código ${c} ya es de «${otro.nombre}»` })
    }
    const updates = {}
    if (nombre        !== undefined) updates.nombre        = nombre
    if (precio        !== undefined) updates.precio        = precio
    if (activo        !== undefined) updates.activo        = activo
    if (codigo        !== undefined) updates.codigo        = codigo
    if (codigo_barras !== undefined) updates.codigo_barras = codigo_barras
    if (categoria_id  !== undefined) updates.categoria_id  = categoria_id
    // costo: solo el admin (las compras lo actualizan solas; esto es para corregirlo a mano)
    if (req.body.precio_costo !== undefined && tienePermisoTotal(req)) {
      updates.precio_costo = req.body.precio_costo === '' || req.body.precio_costo === null ? null : Number(req.body.precio_costo)
    }
    // stock NO se actualiza aquí — solo via /ajuste-stock o produccion
    await producto.update(updates)
    res.json(producto)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/productos/:id/codigos { codigo } → "este código también es este producto" (solo admin, por el candado de roles)
// Se usa cuando la fábrica cambió el código: se escanea el nuevo y se lo asocia al producto que ya estaba.
router.post('/:id/codigos', requireAuth, async (req, res) => {
  try {
    const producto = await Producto.findByPk(req.params.id, { include: [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }] })
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })
    const codigo = normalizar(req.body?.codigo)
    if (!/^\d{6,14}$/.test(codigo)) return res.status(400).json({ error: 'Código de barras inválido' })
    const otro = await codigoOcupado(codigo)
    if (otro && otro.id !== producto.id) return res.status(409).json({ error: `El código ${codigo} ya es de «${otro.nombre}»` })
    if (!otro) await ProductoCodigo.create({ codigo, producto_id: producto.id, origen: `Asociado por ${req.admin?.usuario || 'el admin'}` })
    const alt = await alternativosPorProducto([producto.id])
    res.status(201).json({ ...producto.toJSON(), codigos_alt: alt[producto.id] || [] })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/productos/:id/codigos/:codigo → saca un código alternativo (el principal no se toca)
router.delete('/:id/codigos/:codigo', requireAuth, async (req, res) => {
  try {
    const n = await ProductoCodigo.destroy({ where: { producto_id: req.params.id, codigo: normalizar(req.params.codigo) } })
    if (!n) return res.status(404).json({ error: 'Ese código no estaba asociado' })
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// PUT /api/productos/:id/ajuste-stock — edición manual de stock con registro
router.put('/:id/ajuste-stock', requireAuth, async (req, res) => {
  try {
    const producto = await Producto.findByPk(req.params.id)
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' })

    const { stock_nuevo, observacion, motivo } = req.body
    // Quién hizo el ajuste: el usuario con el que inició sesión (viene en el token, no lo manda la pantalla)
    const usuario = req.admin?.usuario || null
    if (stock_nuevo === undefined || stock_nuevo === null || stock_nuevo === '')
      return res.status(400).json({ error: 'stock_nuevo es requerido' })
    if (!MOTIVOS_AJUSTE[motivo]) return res.status(400).json({ error: 'Elegí el motivo del ajuste' })
    if (motivo === 'otro' && !String(observacion || '').trim()) return res.status(400).json({ error: 'Con "Otro", escribí qué pasó' })

    const stockAnterior = producto.stock
    const stockNuevo    = parseInt(stock_nuevo)
    const diferencia    = stockNuevo - stockAnterior

    await producto.update({ stock: stockNuevo })

    const ajuste = await AjusteStock.create({
      producto_id:    producto.id,
      stock_anterior: stockAnterior,
      stock_nuevo:    stockNuevo,
      diferencia,
      motivo,
      observacion:    observacion || null,
      usuario,
    })

    res.json({ ok: true, ajuste, stock: stockNuevo })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/:id/ajustes — historial de ajustes de un producto
router.get('/:id/ajustes', requireAuth, async (req, res) => {
  try {
    const ajustes = await AjusteStock.findAll({
      where: { producto_id: req.params.id },
      order: [['createdAt', 'DESC']],
      limit: 50,
    })
    res.json(ajustes)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/productos/ajustes/todos — historial global de ajustes
router.get('/ajustes/todos', requireAuth, async (req, res) => {
  try {
    const ajustes = await AjusteStock.findAll({
      include: [{ model: Producto, as: 'producto', attributes: ['id', 'codigo', 'nombre'] }],
      order: [['createdAt', 'DESC']],
      limit: 100,
    })
    res.json(ajustes)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
