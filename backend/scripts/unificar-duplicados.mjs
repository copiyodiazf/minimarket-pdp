// Unifica productos cargados dos (o más) veces.
//   node scripts/unificar-duplicados.mjs            → solo muestra qué haría
//   node scripts/unificar-duplicados.mjs --aplicar  → lo hace (en una transacción: o todo o nada)
//
// Se consideran el MISMO producto:
//   1) los que tienen el mismo código de barras (con o sin ceros adelante);
//   2) los que tienen el mismo nombre y la misma marca en el catálogo (la fábrica cambió el código:
//      Levité, Frigor, Pepsi…). "Sin marca" no cuenta: ahí el mismo nombre suele ser de fabricantes distintos.
// Queda uno (el que tiene ventas o compras; si no, el código más común) con TODOS los códigos: los otros pasan a
// "otros códigos" y el lector los sigue reconociendo. Se suman el stock y se pasan ventas, compras y ajustes.
// Los que se llaman igual pero son de otra marca no se unen: se les agrega la marca y la presentación al nombre.
import { sequelize } from '../database.js'
import Producto from '../models/Producto.js'
import AjusteStock from '../models/AjusteStock.js'
import ProductoCodigo from '../models/ProductoCodigo.js'
import { normalizar } from '../utils/codigos.js'

const aplicar = process.argv.includes('--aplicar')
const clave = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const TABLAS = ['venta_items', 'compra_items', 'ajustes_stock', 'pedido_items', 'producciones']

await sequelize.authenticate()
await ProductoCodigo.sync()
const [filas] = await sequelize.query(`
  SELECT p.id, p.codigo, p.codigo_barras, p.nombre, p.stock, p.precio, p.precio_costo, p.activo,
         c.marca, c.presentacion, COALESCE(c.sucursales, 0) AS sucursales,
         (SELECT COUNT(*) FROM venta_items v WHERE v.producto_id = p.id) + (SELECT COUNT(*) FROM compra_items ci WHERE ci.producto_id = p.id) AS historia
  FROM productos p LEFT JOIN catalogo_productos c ON c.ean = p.codigo_barras`)

// Grupos: unión de "mismo código" y "mismo nombre + misma marca"
const padre = new Map(filas.map(f => [f.id, f.id]))
const raiz = id => { while (padre.get(id) !== id) id = padre.get(id); return id }
const unir = (a, b) => { const ra = raiz(a), rb = raiz(b); if (ra !== rb) padre.set(rb, ra) }
const porCodigo = new Map(), porNombre = new Map()
for (const f of filas) {
  for (const c of new Set([f.codigo_barras, f.codigo].filter(Boolean).map(normalizar))) {
    if (porCodigo.has(c)) unir(porCodigo.get(c), f.id); else porCodigo.set(c, f.id)
  }
  if (f.marca && !/^sin marca$/i.test(f.marca.trim())) {
    const k = clave(f.nombre) + '|' + clave(f.marca)
    if (porNombre.has(k)) unir(porNombre.get(k), f.id); else porNombre.set(k, f.id)
  }
}
const grupos = new Map()
for (const f of filas) { const r = raiz(f.id); grupos.set(r, [...(grupos.get(r) || []), f]) }
const aUnir = [...grupos.values()].filter(g => g.length > 1)

// Mismo nombre pero distinta marca (o sin marca): no se unen, se aclara el nombre
const mismoNombre = new Map()
for (const f of filas) mismoNombre.set(clave(f.nombre), [...(mismoNombre.get(clave(f.nombre)) || []), f])
const aRenombrar = [...mismoNombre.values()]
  .filter(g => g.length > 1 && new Set(g.map(f => raiz(f.id))).size > 1)
  .flat()
  .filter(f => f.marca && !clave(f.nombre).includes(clave(f.marca)))

console.log(`${aplicar ? 'UNIFICANDO' : 'VISTA PREVIA (para hacerlo: --aplicar)'}\n`)
console.log(`Productos repetidos: ${aUnir.length} grupos, ${aUnir.reduce((n, g) => n + g.length - 1, 0)} sobran\n`)
const plan = aUnir.map(g => {
  const [queda, ...sobran] = [...g].sort((a, b) => b.historia - a.historia || b.sucursales - a.sucursales || a.id - b.id)
  console.log(`✓ Queda #${queda.id} «${queda.nombre}» (${queda.codigo_barras || queda.codigo})`)
  for (const s of sobran) console.log(`    + #${s.id} ${s.codigo_barras || s.codigo} pasa a ser otro código · stock ${s.stock} se suma${s.historia ? ` · ${s.historia} movimiento(s) se pasan` : ''}`)
  return { queda, sobran }
})
if (aRenombrar.length) {
  console.log(`\nMismo nombre, distinta marca (no se unen; se aclara el nombre):`)
  for (const f of aRenombrar) console.log(`    #${f.id} «${f.nombre}» → «${f.nombre} ${f.marca}${f.presentacion && !/^1 (uni|ea)$/i.test(f.presentacion) ? ' ' + f.presentacion : ''}»`)
}

if (aplicar) {
  const t = await sequelize.transaction()
  try {
    for (const { queda, sobran } of plan) {
      let stock = Number(queda.stock)
      for (const s of sobran) {
        // Sus códigos (y los alternativos que ya tuviera) pasan al que queda
        for (const c of new Set([s.codigo_barras, s.codigo].filter(Boolean).map(normalizar))) {
          if (c !== normalizar(queda.codigo_barras) && c !== normalizar(queda.codigo) && /^\d+$/.test(c))
            await ProductoCodigo.upsert({ codigo: c, producto_id: queda.id, origen: `Unificado: era #${s.id} «${s.nombre}»`.slice(0, 160) }, { transaction: t })
        }
        await ProductoCodigo.update({ producto_id: queda.id }, { where: { producto_id: s.id }, transaction: t })
        for (const tabla of TABLAS) {
          try { await sequelize.query(`UPDATE ${tabla} SET producto_id = :q WHERE producto_id = :s`, { replacements: { q: queda.id, s: s.id }, transaction: t }) }
          catch (e) { if (e.original?.code !== 'ER_NO_SUCH_TABLE') throw e }
        }
        if (Number(s.stock)) {
          await AjusteStock.create({ producto_id: queda.id, stock_anterior: stock, stock_nuevo: stock + Number(s.stock), diferencia: Number(s.stock),
            observacion: `Unificado con #${s.id} (código ${s.codigo_barras || s.codigo}): se suma su stock`, usuario: 'unificar' }, { transaction: t })
          stock += Number(s.stock)
        }
        await Producto.destroy({ where: { id: s.id }, transaction: t })
      }
      await Producto.update({ stock, ...(queda.precio_costo == null && sobran.find(s => s.precio_costo != null) ? { precio_costo: sobran.find(s => s.precio_costo != null).precio_costo } : {}) },
        { where: { id: queda.id }, transaction: t })
    }
    for (const f of aRenombrar) {
      const pres = f.presentacion && !/^1 (uni|ea)$/i.test(f.presentacion) ? ' ' + f.presentacion : ''
      await Producto.update({ nombre: `${f.nombre} ${f.marca}${pres}`.slice(0, 200) }, { where: { id: f.id }, transaction: t })
    }
    await t.commit()
    console.log(`\n✓ Listo: ${plan.reduce((n, p) => n + p.sobran.length, 0)} productos unificados, ${aRenombrar.length} renombrados`)
  } catch (e) {
    await t.rollback()
    console.error('✗ No se cambió nada:', e.message)
    process.exitCode = 1
  }
}
await sequelize.close()
