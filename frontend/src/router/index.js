import { createRouter, createWebHistory } from 'vue-router'

const FABRICA_ALLOWED = ['/admin/produccion', '/admin/stock', '/admin/insumos', '/admin/configuracion']
const VENTAS_ALLOWED  = ['/admin/ventas', '/admin/cuentas', '/admin/stock', '/admin/compras', '/admin/configuracion']
// Community manager: solo Productos (y su propia clave en Configuración)
const CONTENIDO_ALLOWED = ['/admin/productos', '/admin/configuracion']

function requireAdmin(to, from, next) {
  const token = localStorage.getItem('ceketo_token')
  if (!token) return next('/admin/login')

  const rol = localStorage.getItem('ceketo_rol')
  if (rol === 'fabrica') {
    const allowed = FABRICA_ALLOWED.some(p => to.path.startsWith(p))
    if (!allowed) return next('/admin/produccion')
  }
  if (rol === 'ventas') {
    const allowed = VENTAS_ALLOWED.some(p => to.path.startsWith(p))
    if (!allowed) return next('/admin/ventas')
  }
  if (rol === 'contenido') {
    const allowed = CONTENIDO_ALLOWED.some(p => to.path.startsWith(p))
    if (!allowed) return next('/admin/productos')
  }
  next()
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // El minimarket no tiene tienda web: todo entra por el login
    { path: '/', redirect: '/admin' },

    // Admin
    { path: '/admin/login', name: 'admin-login', component: () => import('../views/admin/LoginView.vue') },
    {
      path: '/admin',
      component: () => import('../views/admin/AdminLayout.vue'),
      beforeEnter: requireAdmin,
      children: [
        { path: '',            redirect: '/admin/dashboard' },
        { path: 'dashboard',   name: 'admin-dashboard',   component: () => import('../views/admin/DashboardView.vue') },
        { path: 'ventas',      name: 'admin-ventas',      component: () => import('../views/admin/VentasView.vue') },
        { path: 'productos',   name: 'admin-productos',   component: () => import('../views/admin/ProductosAdminView.vue') },
        { path: 'movimientos', name: 'admin-movimientos', component: () => import('../views/admin/MovimientosView.vue') },
        { path: 'stock',       name: 'admin-stock',       component: () => import('../views/admin/StockView.vue') },
        { path: 'gastos',      name: 'admin-gastos',      component: () => import('../views/admin/GastosView.vue') },
        { path: 'compras',     name: 'admin-compras',     component: () => import('../views/admin/ComprasView.vue') },
        { path: 'categorias',  name: 'admin-categorias',  component: () => import('../views/admin/CategoriasView.vue') },
        { path: 'reportes',    name: 'admin-reportes',    component: () => import('../views/admin/ReportesView.vue') },
        { path: 'cuentas',     name: 'admin-cuentas',     component: () => import('../views/admin/CuentasCorrientesView.vue') },
        { path: 'caja',        name: 'admin-caja',        component: () => import('../views/admin/CajaView.vue') },
        { path: 'proveedores', name: 'admin-proveedores', component: () => import('../views/admin/ProveedoresView.vue') },
        { path: 'configuracion',   name: 'admin-configuracion',   component: () => import('../views/admin/ConfiguracionView.vue') },
      ],
    },
  ],
  scrollBehavior(to) {
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0, behavior: 'smooth' }
  },
})

// DEMO de diseño: el panel admin no se puede abrir (apunta a la base real)
if (import.meta.env.VITE_DEMO) {
  router.beforeEach(to => (to.path.startsWith('/admin') ? '/' : true))
}

export default router

// Cualquier dirección desconocida vuelve al sistema
router.addRoute({ path: '/:pathMatch(.*)*', redirect: '/admin' })
