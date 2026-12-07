import express from 'express'
import cors from 'cors'
import compression from 'compression'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import dotenv from 'dotenv'
dotenv.config()

if (!process.env.JWT_SECRET) {
  console.error('✗ JWT_SECRET no definido. El servidor no puede arrancar de forma segura.')
  process.exit(1)
}

import { sequelize } from './database.js'

// Modelos
import './models/Categoria.js'
import './models/Producto.js'
import './models/Produccion.js'
import './models/Venta.js'
import './models/VentaItem.js'
import './models/Pedido.js'
import './models/PedidoItem.js'
import './models/Gasto.js'
import './models/CuentaCorriente.js'
import './models/MovimientoCuenta.js'
import './models/Caja.js'
import './models/MovimientoCaja.js'
import './models/AjusteStock.js'
import './models/Proveedor.js'
import './models/Insumo.js'
import './models/LoteInsumo.js'
import './models/LoteHoras.js'
import './models/MovimientoInsumo.js'
import './models/Compra.js'
import './models/CompraItem.js'
import './models/CompraArchivo.js'
import './models/GastoArchivo.js'
import './models/Auditoria.js'
import Usuario from './models/Usuario.js'

// Rutas
import productosRouter   from './routes/productos.js'
import categoriasRouter  from './routes/categorias.js'
import ventasRouter      from './routes/ventas.js'
import authRouter        from './routes/auth.js'
import adminRouter       from './routes/admin.js'
import uploadsRouter     from './routes/uploads.js'
import gastosRouter      from './routes/gastos.js'
import cuentasRouter     from './routes/cuentas.js'
import cajaRouter          from './routes/caja.js'
import proveedoresRouter   from './routes/proveedores.js'
import reportesRouter      from './routes/reportes.js'
import usuariosRouter      from './routes/usuarios.js'
import comprasRouter       from './routes/compras.js'
import catalogoRouter      from './routes/catalogo.js'
import './models/CatalogoProducto.js'
import './models/ProductoCodigo.js'
import { candadoPorRol } from './middleware/roles.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3000

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : true   // true = cualquier origen (solo en desarrollo)

app.set('trust proxy', 1)
app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(compression())   // gzip: el JSON de Reportes baja de ~9 MB a menos de 1 MB
app.use(express.json())

// Archivos subidos (persistentes)
app.use('/uploads', express.static(join(__dirname, 'public/uploads')))

// Rate limit global para API: 600 req/min por IP. CEKETO usaba 100 (tenía tienda pública); en el minimarket
// la caja, la PC del dueño y los celulares salen por el mismo WiFi del complejo y comparten el límite, y con
// mucha gente 100 se pasaba. El login tiene su propio límite, más estricto (routes/auth.js).
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones. Intentá en un minuto.' },
}))

// Cada rol solo llega a lo que su pantalla usa (ver middleware/roles.js).
// Va ANTES de las rutas para que no dependa de que el menú lo esconda.
app.use('/api', candadoPorRol)

// API
app.use('/api/productos',  productosRouter)
app.use('/api/categorias', categoriasRouter)
app.use('/api/ventas',     ventasRouter)
app.use('/api/auth',       authRouter)
app.use('/api/admin',      adminRouter)
app.use('/api/uploads',    uploadsRouter)
app.use('/api/gastos',     gastosRouter)
app.use('/api/cuentas',   cuentasRouter)
app.use('/api/caja',        cajaRouter)
app.use('/api/proveedores', proveedoresRouter)
app.use('/api/admin/reportes', reportesRouter)
app.use('/api/usuarios',      usuariosRouter)
app.use('/api/compras',       comprasRouter)
app.use('/api/catalogo',      catalogoRouter)

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Minimarket Parque de Príncipes' })
})

// Las pantallas (frontend ya compilado) las sirve este mismo servidor: todo el sistema es UN servicio en Render
// (el plan Hobby tiene 25 en total) y no hace falta CORS porque pantallas y API están en la misma dirección.
const pantallas = join(__dirname, '..', 'frontend', 'dist')
if (fs.existsSync(join(pantallas, 'index.html'))) {
  app.use(express.static(pantallas, { index: false, maxAge: '1h' }))
  app.use('/assets', (req, res) => res.status(404).end())   // un archivo que no existe no devuelve la página
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(join(pantallas, 'index.html')))
}

// Conectar a MySQL y arrancar
async function start() {
  try {
    await sequelize.authenticate()
    console.log('✓ MySQL conectado')
    await sequelize.sync()
    console.log('✓ Tablas sincronizadas')

    // Migraciones manuales: agregar columnas/tablas nuevas sin alter
    try {
      await sequelize.query(`
        ALTER TABLE movimientos_caja
        ADD COLUMN medio ENUM('efectivo','billetera') NOT NULL DEFAULT 'efectivo'
      `)
      console.log('✓ Columna medio agregada a movimientos_caja')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna medio ya existe')
      } else {
        console.warn('⚠ medio:', e.message)
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE movimientos_caja
        ADD COLUMN fecha DATE NOT NULL DEFAULT (CURDATE())
      `)
      console.log('✓ Columna fecha agregada a movimientos_caja')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna fecha ya existe en movimientos_caja')
      } else {
        console.warn('⚠ fecha movimientos_caja:', e.message)
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE ventas
        ADD COLUMN costo_envio DECIMAL(10,2) NOT NULL DEFAULT 0
      `)
      console.log('✓ Columna costo_envio agregada a ventas')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna costo_envio ya existe')
      } else {
        console.warn('⚠ costo_envio:', e.message)
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE pedidos
        ADD COLUMN tipo_entrega ENUM('retiro','envio') NOT NULL DEFAULT 'retiro'
      `)
      console.log('✓ Columna tipo_entrega agregada a pedidos')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna tipo_entrega ya existe')
      } else {
        console.warn('⚠ tipo_entrega:', e.message)
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE pedidos
        ADD COLUMN venta_id INT NULL
      `)
      console.log('✓ Columna venta_id agregada a pedidos')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna venta_id ya existe')
      } else {
        console.warn('⚠ venta_id pedidos:', e.message)
      }
    }

    // Pedidos web: si ya llegó el WhatsApp del cliente. Los pedidos existentes quedan en 1
    // (ya fueron atendidos); los nuevos del checkout nacen en 0 (ver routes/pedidos.js).
    try {
      await sequelize.query(`
        ALTER TABLE pedidos
        ADD COLUMN whatsapp_recibido TINYINT(1) NOT NULL DEFAULT 1
      `)
      console.log('✓ Columna whatsapp_recibido agregada a pedidos')
    } catch (e) {
      if (e.original?.code === 'ER_DUP_FIELDNAME') {
        console.log('✓ Columna whatsapp_recibido ya existe')
      } else {
        console.warn('⚠ whatsapp_recibido pedidos:', e.message)
      }
    }

    // Encargos con seña: fecha de entrega, seña y venta de la seña (pedidos) + seña aplicada (ventas)
    for (const [tabla, col, def] of [
      ['pedidos', 'fecha_entrega', 'DATE NULL'],
      ['pedidos', 'sena_monto', 'DECIMAL(10,2) NULL'],
      ['pedidos', 'sena_venta_id', 'INT NULL'],
      ['ventas', 'sena_aplicada', 'DECIMAL(10,2) NOT NULL DEFAULT 0'],
    ]) {
      try {
        await sequelize.query(`ALTER TABLE ${tabla} ADD COLUMN ${col} ${def}`)
        console.log(`✓ Columna ${col} agregada a ${tabla}`)
      } catch (e) {
        if (e.original?.code === 'ER_DUP_FIELDNAME') console.log(`✓ Columna ${col} ya existe en ${tabla}`)
        else console.warn(`⚠ ${col} ${tabla}:`, e.message)
      }
    }

    // Compras: stock de insumos, costo de productos y vínculos de gastos/cuentas con la compra
    for (const [tabla, col, def] of [
      ['insumos', 'stock', 'DECIMAL(12,3) NOT NULL DEFAULT 0'],
      ['insumos', 'stock_minimo', 'DECIMAL(12,3) NOT NULL DEFAULT 0'],
      ['lote_insumos', 'descontado', 'TINYINT(1) NOT NULL DEFAULT 0'],
      ['productos', 'precio_costo', 'DECIMAL(12,2) NULL'],
      ['gastos', 'compra_id', 'INT NULL'],
      ['movimientos_cuenta', 'compra_id', 'INT NULL'],
      // Control (07/12/2026): quién vendió y en qué caja, quién cargó gastos y movimientos, cobros por caja, motivo de ajuste
      ['ventas', 'usuario', 'VARCHAR(100) NULL'],
      ['ventas', 'caja_id', 'INT NULL'],
      ['cajas', 'cerrada_por', 'VARCHAR(100) NULL'],
      ['movimientos_caja', 'usuario', 'VARCHAR(100) NULL'],
      ['gastos', 'caja_id', 'INT NULL'],
      ['gastos', 'usuario', 'VARCHAR(100) NULL'],
      ['movimientos_cuenta', 'caja_id', 'INT NULL'],
      ['ajustes_stock', 'motivo', 'VARCHAR(30) NULL'],
      // Catálogo de códigos de barras: de qué base viene cada producto (SEPA u Open Food Facts)
      ['catalogo_productos', 'fuente', "VARCHAR(10) NULL DEFAULT 'SEPA'"],
    ]) {
      try {
        await sequelize.query(`ALTER TABLE ${tabla} ADD COLUMN ${col} ${def}`)
        console.log(`✓ Columna ${col} agregada a ${tabla}`)
      } catch (e) {
        if (e.original?.code === 'ER_DUP_FIELDNAME') console.log(`✓ Columna ${col} ya existe en ${tabla}`)
        else console.warn(`⚠ ${col} ${tabla}:`, e.message)
      }
    }
    // Rubro de gasto nuevo para lo que se compra para revender (sync() no amplía los ENUM)
    try {
      await sequelize.query(`
        ALTER TABLE gastos MODIFY COLUMN categoria
        ENUM('Materia Prima','Alquiler','Servicios','Sueldos','Mantenimiento','Packaging','Mercadería para reventa','Otros')
        NOT NULL
      `)
      console.log('✓ Rubro "Mercadería para reventa" disponible en gastos')
    } catch (e) {
      console.warn('⚠ rubro mercadería:', e.message)
    }

    // Rol 'contenido' para la community manager. sync() no toca los ENUM,
    // así que hay que ampliarlo a mano. Es idempotente: repetirlo no rompe nada.
    try {
      await sequelize.query(`
        ALTER TABLE usuarios
        MODIFY COLUMN rol ENUM('admin','fabrica','ventas','contenido')
        NOT NULL DEFAULT 'fabrica'
      `)
      console.log('✓ Rol contenido disponible')
    } catch (e) {
      console.warn('⚠ rol contenido:', e.message)
    }


    // Primer administrador: sale del .env (ADMIN_USUARIO / ADMIN_CLAVE), nunca de una clave escrita en el código.
    // Solo se crea si todavía no hay ningún admin; después se cambia la clave desde Configuración.
    const hayAdmin = await Usuario.count({ where: { rol: 'admin' } })
    if (!hayAdmin) {
      const usuario = (process.env.ADMIN_USUARIO || '').trim().toLowerCase()
      const clave = process.env.ADMIN_CLAVE || ''
      if (usuario && clave.length >= 8) {
        await Usuario.create({ usuario, password: await bcrypt.hash(clave, 10), rol: 'admin', activo: true })
        console.log(`✓ Administrador ${usuario} creado (cambiá la clave al entrar y borrá ADMIN_CLAVE del .env)`)
      } else {
        console.warn('⚠ No hay ningún administrador: definí ADMIN_USUARIO y ADMIN_CLAVE (8 caracteres o más) en el .env')
      }
    }

    app.listen(PORT, () => {
      console.log(`Minimarket Parque de Príncipes: http://localhost:${PORT}`)
    })
  } catch (err) {
    console.error('✗ Error al iniciar:', err.message)
    process.exit(1)
  }
}

// Heartbeat: cada 4 minutos ejecuta un SELECT 1 para mantener la conexión viva en Aiven
setInterval(async () => {
  try {
    await sequelize.query('SELECT 1')
  } catch (err) {
    console.warn('Heartbeat DB falló, reconectando...', err.message)
  }
}, 4 * 60 * 1000)

start()
