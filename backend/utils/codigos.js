// Códigos de barras: el mismo código puede llegar con o sin ceros adelante.
// El paquete de un Kinder dice 77949677 (EAN-8) y una cadena lo informa como 0000077949677;
// un UPC de 12 dígitos el lector lo puede mandar con 12 o con 13. Para comparar se usan sin ceros.
import { Op } from 'sequelize'
import Producto from '../models/Producto.js'
import Categoria from '../models/Categoria.js'
import ProductoCodigo from '../models/ProductoCodigo.js'

const limpio = c => String(c ?? '').replace(/\*/g, '').trim()

// Forma canónica: los numéricos sin ceros adelante; los internos ("BEB001") tal cual
export function normalizar(c) {
  const t = limpio(c)
  return /^\d+$/.test(t) ? (t.replace(/^0+/, '') || '0') : t
}

// Todas las formas en que puede estar guardado (para buscar con IN y usar el índice)
export function variantes(c) {
  const t = limpio(c)
  if (!t) return []
  if (!/^\d+$/.test(t)) return [t]
  const s = normalizar(t)
  return [...new Set([t, s, ...[8, 12, 13, 14].filter(n => n >= s.length).map(n => s.padStart(n, '0'))])]
}

const conCategoria = [{ model: Categoria, as: 'categoria', attributes: ['id', 'codigo', 'nombre'] }]

// El producto que tiene ese código: como principal, como código interno o como código alternativo
export async function productoConCodigo(codigo, { soloActivos = false, transaction, excepto } = {}) {
  const vs = variantes(codigo)
  if (!vs.length) return null
  const filtro = soloActivos ? { activo: true } : {}
  const directo = await Producto.findOne({
    where: { [Op.or]: [{ codigo: vs }, { codigo_barras: vs }], ...filtro, ...(excepto ? { id: { [Op.ne]: excepto } } : {}) },
    include: conCategoria, transaction,
  })
  if (directo) return directo
  const alt = await ProductoCodigo.findByPk(normalizar(codigo), { transaction })
  if (!alt || (excepto && Number(alt.producto_id) === Number(excepto))) return null
  return Producto.findOne({ where: { id: alt.producto_id, ...filtro }, include: conCategoria, transaction })
}

// Todos los códigos ya usados, normalizados (para saber rápido si algo del catálogo ya está cargado)
export async function codigosCargados({ transaction } = {}) {
  const [prods, alts] = await Promise.all([
    Producto.unscoped().findAll({ attributes: ['codigo', 'codigo_barras'], transaction, raw: true }),
    ProductoCodigo.findAll({ attributes: ['codigo'], transaction, raw: true }),
  ])
  const set = new Set()
  for (const p of prods) { if (p.codigo) set.add(normalizar(p.codigo)); if (p.codigo_barras) set.add(normalizar(p.codigo_barras)) }
  for (const a of alts) set.add(normalizar(a.codigo))
  return set
}

// Los códigos alternativos de cada producto, para mandarlos con la lista ({ id: ['7798062547863', …] })
export async function alternativosPorProducto(ids) {
  if (!ids.length) return {}
  const filas = await ProductoCodigo.findAll({ where: { producto_id: ids }, attributes: ['codigo', 'producto_id'], raw: true })
  const mapa = {}
  for (const f of filas) (mapa[f.producto_id] ||= []).push(f.codigo)
  return mapa
}
