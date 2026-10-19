// Copia los productos cargados en la base de esta compu a la base de producción (Aiven).
//   node scripts/copiar-a-produccion.mjs                 → usa ../produccion.env (no se sube a git)
//   node scripts/copiar-a-produccion.mjs --env=otro.env  → otro archivo con los datos del destino
//   node scripts/copiar-a-produccion.mjs --reemplazar    → si el destino ya tiene datos, los borra y copia de nuevo
//
// Copia: rubros, productos (con su stock y precio), otros códigos, catálogo de códigos de barras y ajustes de stock.
// NO copia usuarios: el administrador de producción se crea con ADMIN_USUARIO / ADMIN_CLAVE de Render.
// NO copia ventas, caja ni cuentas: producción arranca sin movimientos.
// Nunca muestra la clave de la base.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'
import mysql from 'mysql2/promise'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=')
const reemplazar = process.argv.includes('--reemplazar')
const TABLAS = ['categorias', 'productos', 'producto_codigos', 'catalogo_productos', 'ajustes_stock']
const LOTE = 1000

function leerEnv(ruta) {
  if (!fs.existsSync(ruta)) { console.error(`✗ No existe ${ruta}. Copiá produccion.env.example como produccion.env y completalo.`); process.exit(1) }
  return dotenv.parse(fs.readFileSync(ruta))
}
const conexion = (e, conBase = true) => ({
  host: e.DB_HOST, port: Number(e.DB_PORT || 3306), user: e.DB_USER, password: e.DB_PASSWORD || undefined,
  ...(conBase ? { database: e.DB_NAME } : {}),
  ...(e.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
  connectTimeout: 30000, supportBigNumbers: true, dateStrings: true,
})

const origen = leerEnv(path.join(aqui, '..', '.env'))
const destino = leerEnv(arg('env') ? path.resolve(arg('env')) : path.join(aqui, '..', '..', 'produccion.env'))
for (const k of ['DB_HOST', 'DB_USER', 'DB_NAME']) if (!destino[k]) { console.error(`✗ Falta ${k} en el archivo del destino`); process.exit(1) }
if (destino.DB_HOST === origen.DB_HOST && destino.DB_NAME === origen.DB_NAME && String(destino.DB_PORT || 3306) === String(origen.DB_PORT || 3306)) {
  console.error('✗ El destino es la misma base que el origen'); process.exit(1)
}
if (!/^[A-Za-z0-9_]+$/.test(destino.DB_NAME)) { console.error('✗ Nombre de base inválido'); process.exit(1) }

console.log(`Origen:  ${origen.DB_HOST} / ${origen.DB_NAME}`)
console.log(`Destino: ${destino.DB_HOST} / ${destino.DB_NAME}${reemplazar ? '  (REEMPLAZAR lo que haya)' : ''}\n`)

const src = await mysql.createConnection(conexion(origen))
// La base del destino se crea si no existe (en Aiven, el usuario avnadmin puede)
const srv = await mysql.createConnection(conexion(destino, false))
await srv.query(`CREATE DATABASE IF NOT EXISTS \`${destino.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
await srv.end()
const dst = await mysql.createConnection(conexion(destino))
await dst.query('SET FOREIGN_KEY_CHECKS = 0')

let error = false
for (const tabla of TABLAS) {
  try {
    const [[{ 'Create Table': crear }]] = await src.query(`SHOW CREATE TABLE \`${tabla}\``)
    await dst.query(crear.replace(/^CREATE TABLE/, 'CREATE TABLE IF NOT EXISTS'))
    const [[{ n: hay }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${tabla}\``)
    if (hay > 0 && !reemplazar) { console.log(`• ${tabla}: el destino ya tiene ${hay.toLocaleString('es-AR')} filas, no se toca (usá --reemplazar para pisarlas)`); continue }
    if (hay > 0) await dst.query(`DELETE FROM \`${tabla}\``)
    const [[{ n: total }]] = await src.query(`SELECT COUNT(*) AS n FROM \`${tabla}\``)
    const [cols] = await src.query(`SHOW COLUMNS FROM \`${tabla}\``)
    const nombres = cols.map(c => `\`${c.Field}\``).join(', ')
    const clave = cols.find(c => c.Key === 'PRI')?.Field || cols[0].Field
    let copiadas = 0
    for (let desde = 0; desde < total; desde += LOTE) {
      const [filas] = await src.query(`SELECT ${nombres} FROM \`${tabla}\` ORDER BY \`${clave}\` LIMIT ? OFFSET ?`, [LOTE, desde])
      if (!filas.length) break
      await dst.query(`INSERT INTO \`${tabla}\` (${nombres}) VALUES ?`, [filas.map(f => cols.map(c => f[c.Field]))])
      copiadas += filas.length
      process.stdout.write(`\r• ${tabla}: ${copiadas.toLocaleString('es-AR')} de ${total.toLocaleString('es-AR')}`)
    }
    const [[{ n: quedo }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${tabla}\``)
    console.log(`\r${quedo === total ? '✓' : '✗'} ${tabla}: ${quedo.toLocaleString('es-AR')} de ${total.toLocaleString('es-AR')} filas`)
    if (quedo !== total) error = true
  } catch (e) {
    error = true
    console.log(`\n✗ ${tabla}: ${e.code === 'ER_NO_SUCH_TABLE' ? 'no existe en esta compu' : e.message}`)
  }
}
await dst.query('SET FOREIGN_KEY_CHECKS = 1')
await src.end()
await dst.end()
console.log(error ? '\n✗ Hubo problemas: revisá los mensajes de arriba.' : '\n✓ Listo. Al arrancar en Render, el servidor crea el resto de las tablas y el administrador.')
process.exitCode = error ? 1 : 0
