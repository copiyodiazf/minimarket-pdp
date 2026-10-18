// Stock de MUESTRA para mostrar el sistema (no es stock real).
//   node scripts/stock-muestra.mjs poner    → a todo lo que tiene stock 0 le pone una cantidad según el rubro
//                                            (y un precio estimado a lo que no tiene precio)
//   node scripts/stock-muestra.mjs quitar   → vuelve a 0 lo que tenía stock de muestra (antes de empezar a vender en serio)
// Cada cambio queda en el historial de ajustes de stock con la observación "Stock de muestra".
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Producto from '../models/Producto.js'
import Categoria from '../models/Categoria.js'
import AjusteStock from '../models/AjusteStock.js'

const OBS = 'Stock de muestra'
const accion = process.argv[2]
if (!['poner', 'quitar'].includes(accion)) { console.error('Uso: node scripts/stock-muestra.mjs poner|quitar'); process.exit(1) }

// Cantidades razonables para un minimarket, por rubro (mínimo y máximo)
const RANGO = {
  'Bebidas': [12, 48], 'Cervezas y bebidas alcohólicas': [6, 36], 'Golosinas': [10, 60], 'Snacks': [8, 30],
  'Galletitas': [8, 30], 'Almacén': [6, 18], 'Lácteos': [6, 18], 'Fiambres y congelados': [6, 15], 'Helados': [10, 30],
  'Asado': [6, 20], 'Descartables': [10, 40], 'Panificados': [6, 15], 'Hielo': [10, 30], 'Higiene y botiquín': [6, 12],
}
// Siempre la misma cantidad para el mismo producto (se puede repetir y da igual)
function azar(semilla) {
  let t = (semilla * 2654435761) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const mediana = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }

await sequelize.authenticate()
const t = await sequelize.transaction()
try {
  if (accion === 'poner') {
    const productos = await Producto.unscoped().findAll({
      where: { activo: true }, include: [{ model: Categoria, as: 'categoria', attributes: ['nombre'] }], transaction: t,
    })
    // Precio estimado para lo que no tiene: la mediana de su marca en el catálogo (o de su rubro)
    const [marcas] = await sequelize.query('SELECT p.id, cp.marca FROM productos p JOIN catalogo_productos cp ON cp.ean = p.codigo_barras', { transaction: t })
    const marcaDe = new Map(marcas.map(m => [m.id, (m.marca || '').toLowerCase()]))
    const preciosMarca = new Map(), preciosRubro = new Map()
    for (const p of productos) {
      const precio = Number(p.precio)
      if (!(precio > 0)) continue
      const m = marcaDe.get(p.id), r = p.categoria?.nombre
      if (m) preciosMarca.set(m, [...(preciosMarca.get(m) || []), precio])
      if (r) preciosRubro.set(r, [...(preciosRubro.get(r) || []), precio])
    }
    let conStock = 0, conPrecio = 0
    const ajustes = []
    for (const p of productos) {
      const cambios = {}
      if (!(Number(p.precio) > 0)) {
        const estimado = mediana(preciosMarca.get(marcaDe.get(p.id)) || []) ?? mediana(preciosRubro.get(p.categoria?.nombre) || [])
        if (estimado) { cambios.precio = Math.round(estimado / 10) * 10; conPrecio++ }
      }
      if (p.stock === 0) {
        const [min, max] = RANGO[p.categoria?.nombre] || [6, 20]
        cambios.stock = min + Math.floor(azar(p.id) * (max - min + 1))
        ajustes.push({ producto_id: p.id, stock_anterior: 0, stock_nuevo: cambios.stock, diferencia: cambios.stock, observacion: OBS, usuario: 'muestra' })
        conStock++
      }
      if (Object.keys(cambios).length) await p.update(cambios, { transaction: t })
    }
    for (let i = 0; i < ajustes.length; i += 500) await AjusteStock.bulkCreate(ajustes.slice(i, i + 500), { transaction: t })
    await t.commit()
    console.log(`✓ Stock de muestra: ${conStock} productos · precio estimado: ${conPrecio}`)
  } else {
    const ajustes = await AjusteStock.findAll({ where: { observacion: OBS }, attributes: ['producto_id'], transaction: t })
    const ids = [...new Set(ajustes.map(a => a.producto_id))]
    if (ids.length) {
      await Producto.unscoped().update({ stock: 0 }, { where: { id: { [Op.in]: ids } }, transaction: t })
      await AjusteStock.destroy({ where: { observacion: OBS }, transaction: t })
    }
    await t.commit()
    console.log(`✓ Stock de muestra quitado: ${ids.length} productos vuelven a 0`)
  }
} catch (e) {
  await t.rollback()
  console.error('✗', e.message)
  process.exitCode = 1
}
await sequelize.close()
