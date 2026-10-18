// Carga el catálogo de códigos de barras (Precios Claros / SEPA + Open Food Facts) en la base.
//   node scripts/importar-catalogo.mjs <catalogo-completo.csv> [surtido-inicial-sugerido.csv]
// Se puede repetir: actualiza lo que ya estaba (precios de referencia, nombres, rubro y surtido).
import fs from 'fs'
import { sequelize } from '../database.js'
import CatalogoProducto from '../models/CatalogoProducto.js'

const [archivoTodo, archivoSurtido] = process.argv.slice(2)
if (!archivoTodo) { console.error('Uso: node scripts/importar-catalogo.mjs <catalogo-sepa.csv> [surtido.csv]'); process.exit(1) }

// CSV con ";" y comillas (como lo escribe Python): soporta ";" y comillas dentro de un campo.
function leerCsv(ruta) {
  const texto = fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '')
  const filas = []
  let fila = [], campo = '', comillas = false
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++ }
      else if (ch === '"') comillas = false
      else campo += ch
    } else if (ch === '"') comillas = true
    else if (ch === ';') { fila.push(campo); campo = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++
      fila.push(campo); campo = ''
      if (fila.length > 1 || fila[0]) filas.push(fila)
      fila = []
    } else campo += ch
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila) }
  const [cab, ...datos] = filas
  return datos.map(f => Object.fromEntries(cab.map((c, i) => [c, f[i]])))
}

const num = v => (v === '' || v == null ? null : Number(v))
const sugeridos = new Set(archivoSurtido ? leerCsv(archivoSurtido).map(r => r.ean) : [])
const filas = leerCsv(archivoTodo).map(r => ({
  ean: r.ean, descripcion: (r.descripcion || '').slice(0, 200), marca: (r.marca || '').slice(0, 120) || null,
  presentacion: (r.presentacion || '').slice(0, 60) || null, categoria: r.categoria_sugerida || null,
  precio_ref_sgo: num(r.precio_mediana_sgo), precio_ref_pais: num(r.precio_mediana_pais),
  sucursales: num(r.sucursales) || 0, sugerido: sugeridos.has(r.ean), fuente: r.fuente || 'SEPA',
})).filter(r => r.ean && r.descripcion)

await sequelize.authenticate()
await CatalogoProducto.sync()
try {   // bases anteriores a la columna "fuente" (el servidor también la agrega al arrancar)
  await sequelize.query("ALTER TABLE catalogo_productos ADD COLUMN fuente VARCHAR(10) NULL DEFAULT 'SEPA'")
} catch (e) { if (e.original?.code !== 'ER_DUP_FIELDNAME') throw e }
const LOTE = 2000
for (let i = 0; i < filas.length; i += LOTE) {
  await CatalogoProducto.bulkCreate(filas.slice(i, i + LOTE), {
    updateOnDuplicate: ['descripcion', 'marca', 'presentacion', 'categoria', 'precio_ref_sgo', 'precio_ref_pais', 'sucursales', 'sugerido', 'fuente'],
  })
  process.stdout.write(`\r${Math.min(i + LOTE, filas.length).toLocaleString('es-AR')} de ${filas.length.toLocaleString('es-AR')}`)
}
console.log(`\n✓ Catálogo cargado: ${filas.length.toLocaleString('es-AR')} productos (${sugeridos.size} en el surtido sugerido)`)
await sequelize.close()
