import jwt from 'jsonwebtoken'

/**
 * Candado por rol.
 *
 * ⚠️ POR QUÉ EXISTE: las rutas usan `requireAuth` pero no miran el rol, así que
 * cualquier usuario logueado podía llamar a /api/caja o /api/reportes directo desde
 * el navegador aunque el menú de Vue no se lo mostrara. Esconder el menú NO alcanza.
 *
 * `admin` no tiene restricciones. Los demás roles solo llegan a lo que su pantalla
 * realmente usa — la lista salió de leer las llamadas a la API de cada vista, no
 * de suponer. Si mañana una pantalla necesita algo más, se agrega ACÁ.
 */

// Rutas que puede usar cualquiera que haya iniciado sesión
const COMUNES = [
  // Loguearse siempre se puede, aunque el navegador mande la sesión vieja de otro usuario con otro rol
  { metodos: ['POST'], ruta: /^\/auth\/login$/ },
  { metodos: ['GET'], ruta: /^\/auth\/me$/ },
  { metodos: ['GET'], ruta: /^\/admin\/stock-bajo\// },        // el contador del menú
  // La pantalla de Configuración. `usuarios.js` ya decide por su cuenta
  // que solo un admin liste o cree, y que cada uno edite lo suyo.
  { metodos: ['GET', 'POST'], ruta: /^\/usuarios$/ },
  { metodos: ['PUT'],         ruta: /^\/usuarios\/\d+$/ },
]

const PERMISOS = {
  // Community manager: Productos y nada más.
  contenido: [
    { metodos: ['GET', 'POST', 'PUT', 'DELETE'], ruta: /^\/productos(\/|$|\?)/ },
    { metodos: ['GET'],  ruta: /^\/categorias(\/|$|\?)/ },
    { metodos: ['POST'], ruta: /^\/uploads\/producto\/\d+$/ },
  ],

  // Fábrica: producción y stock.
  fabrica: [
    { metodos: ['GET'], ruta: /^\/productos(\/|$|\?)/ },
    { metodos: ['PUT'], ruta: /^\/productos\/\d+\/(ajuste-stock|stock)$/ },
    { metodos: ['GET'], ruta: /^\/categorias(\/|$|\?)/ },
    { metodos: ['GET', 'POST', 'PUT', 'DELETE'], ruta: /^\/produccion(\/|$|\?)/ },
    // El código del lote es un UUID (letras, números y guiones), no un número
    { metodos: ['GET', 'POST'], ruta: /^\/lote-costos\/[A-Za-z0-9-]+$/ },
    { metodos: ['GET'], ruta: /^\/insumos(\/|$|\?)/ },
    { metodos: ['POST'], ruta: /^\/insumos$/ },   // crear un insumo nuevo (sin costo: eso lo pone la compra)
    { metodos: ['POST'], ruta: /^\/insumos\/conteo$/ },   // carga inicial / conteo físico (solo cantidades)
  ],

  // Ventas (cajero): en el minimarket tiene permiso de TODO, como el administrador (decisión de José, 07/12/2026),
  // así que no figura acá. Lo único que le queda vedado es manejar usuarios: eso lo frena routes/usuarios.js.
}

// Roles que ven y hacen todo (costos, anular, reportes…). Manejar usuarios sigue siendo solo de 'admin'.
export const PERMISO_TOTAL = ['admin', 'ventas']
export const tienePermisoTotal = req => !req.admin?.rol || PERMISO_TOTAL.includes(req.admin.rol)

export function candadoPorRol(req, res, next) {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) return next()   // sin token: que decida cada ruta

  let payload
  try {
    payload = jwt.verify(auth.slice(7), process.env.JWT_SECRET)
  } catch {
    return next()   // token inválido: lo rechaza requireAuth con su propio mensaje
  }

  const permitido = PERMISOS[payload.rol]
  if (!permitido) return next()   // admin, o un rol que todavía no limitamos

  const ruta = req.path   // sin el /api, porque el middleware va montado ahí
  const puede = [...COMUNES, ...permitido]
    .some(p => p.metodos.includes(req.method) && p.ruta.test(ruta))

  if (puede) return next()
  return res.status(403).json({ error: 'Tu usuario no tiene acceso a esta sección' })
}

// Nombre viejo, por si quedó alguna importación
export const candadoContenido = candadoPorRol
export default candadoPorRol
