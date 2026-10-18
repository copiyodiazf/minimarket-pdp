<template>
  <div class="p-6 lg:p-8">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="font-display text-3xl font-bold text-gray-900">Reportes</h1>
        <p class="font-body text-gray-500 mt-1">Análisis integral del negocio</p>
      </div>
      <div class="flex gap-2">
        <button @click="exportarExcel" :disabled="exportando"
          class="px-4 py-2 bg-green-50 border border-green-200 text-green-700 rounded-xl font-body text-sm hover:bg-green-100 transition-colors disabled:opacity-50">
          {{ exportando ? 'Generando...' : '⬇ Excel' }}
        </button>
        <button @click="exportarPDF" :disabled="exportando"
          class="px-4 py-2 bg-red-50 border border-red-200 text-red-600 rounded-xl font-body text-sm hover:bg-red-100 transition-colors disabled:opacity-50">
          {{ exportando ? 'Generando...' : '⬇ PDF' }}
        </button>
      </div>
    </div>

    <!-- Filtros -->
    <div class="bg-white border border-gray-200 rounded-2xl p-5 mb-6">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div>
          <label class="block font-body text-xs text-gray-400 mb-1.5">Desde</label>
          <input type="date" v-model="filtroDesde"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 font-body text-sm focus:outline-none focus:border-teal" />
        </div>
        <div>
          <label class="block font-body text-xs text-gray-400 mb-1.5">Hasta</label>
          <input type="date" v-model="filtroHasta"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 font-body text-sm focus:outline-none focus:border-teal" />
        </div>
        <div>
          <label class="block font-body text-xs text-gray-400 mb-1.5">Categoría</label>
          <select v-model="filtroCategoriaId" @change="filtroProductoId = null"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 font-body text-sm focus:outline-none focus:border-teal">
            <option :value="null">— Todas —</option>
            <option v-for="c in categorias" :key="c.id" :value="c.id">{{ c.nombre }}</option>
          </select>
        </div>
        <div>
          <label class="block font-body text-xs text-gray-400 mb-1.5">Producto</label>
          <select v-model="filtroProductoId"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 font-body text-sm focus:outline-none focus:border-teal">
            <option :value="null">— Todos —</option>
            <option v-for="p in productosFiltrados" :key="p.id" :value="p.id">{{ p.nombre }}</option>
          </select>
        </div>
      </div>
      <div class="flex gap-3">
        <button @click="cargar" :disabled="loading"
          class="px-5 py-2 bg-teal text-white rounded-xl font-body text-sm hover:bg-teal/80 transition-colors disabled:opacity-50">
          {{ loading ? 'Cargando...' : 'Filtrar' }}
        </button>
        <button @click="limpiar"
          class="px-5 py-2 bg-gray-50 border border-gray-200 text-gray-500 rounded-xl font-body text-sm hover:bg-gray-100 transition-colors">
          Limpiar
        </button>
      </div>
    </div>

    <div v-if="loading" class="text-center py-16 text-gray-400 font-body">Cargando reporte...</div>

    <template v-else>
      <!-- KPI Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div class="bg-white border border-gray-200 rounded-2xl p-5">
          <p class="font-body text-xs text-gray-400 mb-1">Total ingresos</p>
          <p class="font-display text-2xl font-bold text-teal">${{ fmt(totalIngresos) }}</p>
          <p v-if="kpis.total_envios > 0" class="font-body text-xs text-gray-400 mt-1">Productos ${{ fmt(kpis.total) }} + Envíos <span class="text-blue-500">${{ fmt(kpis.total_envios) }}</span></p>
        </div>
        <div class="bg-white border border-gray-200 rounded-2xl p-5">
          <p class="font-body text-xs text-gray-400 mb-1">Total gastos</p>
          <p class="font-display text-2xl font-bold text-red-500">${{ fmt(totalGastos) }}</p>
          <p class="font-body text-xs text-gray-400 mt-1">{{ gastos.length }} comprobante{{ gastos.length !== 1 ? 's' : '' }}</p>
        </div>
        <div class="bg-white border border-gray-200 rounded-2xl p-5">
          <p class="font-body text-xs text-gray-400 mb-1">Resultado neto</p>
          <p class="font-display text-2xl font-bold" :class="resultadoNeto >= 0 ? 'text-green-600' : 'text-red-600'">
            {{ resultadoNeto >= 0 ? '+' : '' }}${{ fmt(resultadoNeto) }}
          </p>
          <p class="font-body text-xs mt-1" :class="resultadoNeto >= 0 ? 'text-green-500' : 'text-red-400'">
            {{ resultadoNeto >= 0 ? '▲ Ganancia' : '▼ Pérdida' }}
          </p>
        </div>
        <div class="bg-white border border-gray-200 rounded-2xl p-5">
          <p class="font-body text-xs text-gray-400 mb-1">Operaciones</p>
          <p class="font-display text-2xl font-bold text-gray-900">{{ kpis.n_operaciones }}</p>
          <p class="font-body text-xs text-gray-400 mt-1">Ticket prom: ${{ fmt(kpis.ticket_promedio) }}</p>
        </div>
      </div>

      <!-- Tabs -->
      <div class="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div class="flex border-b border-gray-200 overflow-x-auto">
          <button v-for="t in tabs" :key="t.id" @click="cambiarTab(t.id)"
            class="px-5 py-4 font-body text-sm whitespace-nowrap border-b-2 transition-all"
            :class="tabActivo === t.id ? 'border-teal text-teal font-semibold' : 'border-transparent text-gray-500 hover:text-gray-700'">
            {{ t.label }}
          </button>
        </div>

        <!-- ═══ TAB: VENTAS ══════════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'ventas'" ref="tablaRef" class="overflow-x-auto">
          <table class="w-full font-body text-sm">
            <thead>
              <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                <th class="text-left px-4 py-3">#</th>
                <th class="text-left px-4 py-3">Fecha</th>
                <th class="text-left px-4 py-3">Origen</th>
                <th class="text-left px-4 py-3">Cliente</th>
                <th class="text-left px-4 py-3">Pago</th>
                <th class="text-left px-4 py-3">Entrega</th>
                <th class="text-left px-4 py-3">Observación</th>
                <th class="text-right px-4 py-3">Desc.</th>
                <th class="text-right px-4 py-3">Envío</th>
                <th class="text-right px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="operaciones.length === 0"><td colspan="10" class="text-center py-12 text-gray-400">Sin datos</td></tr>
              <tr v-for="op in operaciones" :key="op.id" class="border-b border-gray-100 hover:bg-gray-50"
                :class="op.descuento > 0 ? 'bg-orange-50/30' : ''">
                <td class="px-4 py-3 font-mono text-xs text-gray-400">{{ op.id }}</td>
                <td class="px-4 py-3 text-xs text-gray-500">{{ formatFecha(op.fecha) }}</td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded-full text-xs font-medium"
                    :class="op.origen === 'Online' ? 'bg-blue-50 text-blue-600' : 'bg-gray-100 text-gray-600'">
                    {{ op.origen }}
                  </span>
                </td>
                <td class="px-4 py-3 text-gray-700">{{ op.cliente }}</td>
                <td class="px-4 py-3 text-xs text-gray-500 capitalize">{{ metodoOp(op) }}</td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded-full text-xs font-medium"
                    :class="op.entrega === 'Delivery' ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-600'">
                    {{ op.entrega }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-gray-500 max-w-[160px] truncate">{{ op.nota || '—' }}</td>
                <td class="px-4 py-3 text-right">
                  <span v-if="op.descuento > 0" class="px-2 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-600">-{{ op.descuento }}%</span>
                  <span v-else class="text-gray-300 text-xs">—</span>
                </td>
                <td class="px-4 py-3 text-right text-xs text-blue-500">
                  <span v-if="op.costo_envio > 0">${{ fmt(op.costo_envio) }}</span>
                  <span v-else class="text-gray-300">—</span>
                </td>
                <td class="px-4 py-3 text-right font-bold text-teal">${{ fmt(op.total) }}</td>
              </tr>
            </tbody>
            <tfoot v-if="operaciones.length > 0">
              <tr class="bg-teal/10 border-t-2 border-teal/30">
                <td colspan="8" class="px-4 py-3 font-semibold text-gray-700 text-sm">TOTAL</td>
                <td class="px-4 py-3 text-right font-semibold text-blue-600 text-sm">${{ fmt(kpis.total_envios) }}</td>
                <td class="px-4 py-3 text-right font-display font-bold text-teal text-base">${{ fmt(totalIngresos) }}</td>
              </tr>
              <tr v-if="kpis.total_envios > 0" class="bg-teal/5">
                <td colspan="10" class="px-4 py-2 text-right text-xs text-gray-500">
                  Productos ${{ fmt(kpis.total) }} + Envíos ${{ fmt(kpis.total_envios) }} = <b class="text-teal">${{ fmt(totalIngresos) }}</b>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- ═══ TAB: RESULTADO ═══════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'resultado'" ref="tablaRef" class="p-6">
          <!-- Resumen grande -->
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
            <div class="bg-teal/10 border border-teal/30 rounded-2xl p-6 text-center">
              <p class="font-body text-sm text-gray-500 mb-1">↑ Ingresos totales</p>
              <p class="font-display text-3xl font-bold text-teal">${{ fmt(totalIngresos) }}</p>
              <p v-if="kpis.total_envios > 0" class="font-body text-xs text-gray-400 mt-1">Productos ${{ fmt(kpis.total) }} · Envíos ${{ fmt(kpis.total_envios) }}</p>
              <p class="font-body text-xs text-gray-400 mt-1">{{ kpis.n_operaciones }} operaciones</p>
            </div>
            <div class="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
              <p class="font-body text-sm text-gray-500 mb-1">↓ Gastos totales</p>
              <p class="font-display text-3xl font-bold text-red-500">${{ fmt(totalGastos) }}</p>
              <p class="font-body text-xs text-gray-400 mt-2">{{ gastos.length }} comprobantes</p>
            </div>
            <div :class="resultadoNeto >= 0 ? 'bg-green-50 border-green-300' : 'bg-red-50 border-red-300'"
              class="border-2 rounded-2xl p-6 text-center">
              <p class="font-body text-sm text-gray-500 mb-1">= Resultado neto</p>
              <p class="font-display text-3xl font-bold" :class="resultadoNeto >= 0 ? 'text-green-600' : 'text-red-600'">
                {{ resultadoNeto >= 0 ? '+' : '' }}${{ fmt(resultadoNeto) }}
              </p>
              <p class="font-body text-xs mt-2" :class="resultadoNeto >= 0 ? 'text-green-600' : 'text-red-500'">
                {{ resultadoNeto >= 0 ? '▲ Ganancia del período' : '▼ Pérdida del período' }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- Ingresos por método de pago -->
            <div>
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-3">Ingresos por método de pago</h3>
              <div class="space-y-2">
                <div v-for="(monto, metodo) in ventasPorMetodo" :key="metodo"
                  class="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                  <div class="flex items-center gap-2">
                    <span class="text-lg">{{ iconMetodo(metodo) }}</span>
                    <span class="font-body text-sm text-gray-700 capitalize">{{ labelMetodo(metodo) }}</span>
                  </div>
                  <div class="text-right">
                    <span class="font-body font-bold text-teal">${{ fmt(monto) }}</span>
                    <span class="font-body text-xs text-gray-400 ml-2">({{ totalIngresos > 0 ? Math.round(monto/totalIngresos*100) : 0 }}%)</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Gastos por categoría -->
            <div>
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-3">Gastos por categoría</h3>
              <div class="space-y-2">
                <div v-for="(data, cat) in gastosPorCategoria" :key="cat"
                  class="flex items-center justify-between bg-red-50 rounded-xl px-4 py-3">
                  <span class="font-body text-sm text-gray-700">{{ cat }}</span>
                  <div class="text-right">
                    <span class="font-body font-bold text-red-500">${{ fmt(data.total) }}</span>
                    <span class="font-body text-xs text-gray-400 ml-2">({{ totalGastos > 0 ? Math.round(data.total/totalGastos*100) : 0 }}%)</span>
                  </div>
                </div>
                <div v-if="!Object.keys(gastosPorCategoria).length" class="text-center text-gray-400 py-4 font-body text-sm">Sin gastos en el período</div>
              </div>
              <div v-if="ivaTotal > 0" class="mt-3 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 flex justify-between">
                <span class="font-body text-xs text-orange-700 font-semibold">IVA discriminado (crédito fiscal)</span>
                <span class="font-body text-sm font-bold text-orange-700">${{ fmt(ivaTotal) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ TAB: MÉTODOS DE PAGO ═════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'metodos'" ref="tablaRef" class="p-6">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-4">Ingresos por método</h3>
              <div class="space-y-3">
                <div v-for="(monto, metodo) in ventasPorMetodo" :key="metodo"
                  class="bg-gray-50 rounded-xl px-5 py-4">
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-2">
                      <span class="text-xl">{{ iconMetodo(metodo) }}</span>
                      <span class="font-body font-semibold text-gray-800 capitalize">{{ labelMetodo(metodo) }}</span>
                    </div>
                    <span class="font-display font-bold text-teal text-lg">${{ fmt(monto) }}</span>
                  </div>
                  <div class="w-full bg-gray-200 rounded-full h-2">
                    <div class="bg-teal h-2 rounded-full transition-all" :style="{ width: Math.min(totalIngresos > 0 ? monto/totalIngresos*100 : 0, 100) + '%' }"></div>
                  </div>
                  <p class="font-body text-xs text-gray-400 mt-1 text-right">
                    {{ totalIngresos > 0 ? (monto/totalIngresos*100).toFixed(1) : 0 }}% del total
                  </p>
                </div>
                <div v-if="!Object.keys(ventasPorMetodo).length" class="text-center text-gray-400 py-8 font-body text-sm">Sin datos</div>
              </div>
            </div>

            <div>
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-4">Resumen del período</h3>
              <div class="space-y-3">
                <div class="bg-teal/10 rounded-xl px-5 py-4 flex justify-between">
                  <span class="font-body text-sm text-gray-600">Total operaciones</span>
                  <span class="font-body font-bold text-teal">{{ kpis.n_operaciones }}</span>
                </div>
                <div class="bg-gray-50 rounded-xl px-5 py-4 flex justify-between">
                  <span class="font-body text-sm text-gray-600">Ticket promedio</span>
                  <span class="font-body font-bold text-gray-800">${{ fmt(kpis.ticket_promedio) }}</span>
                </div>
                <div class="bg-gray-50 rounded-xl px-5 py-4 flex justify-between">
                  <span class="font-body text-sm text-gray-600">Unidades vendidas</span>
                  <span class="font-body font-bold text-gray-800">{{ kpis.unidades }}</span>
                </div>
                <div v-if="kpis.total_envios > 0" class="bg-blue-50 rounded-xl px-5 py-4 flex justify-between">
                  <span class="font-body text-sm text-blue-600">Total costos de envío</span>
                  <span class="font-body font-bold text-blue-700">${{ fmt(kpis.total_envios) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ TAB: GASTOS ══════════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'gastos'" ref="tablaRef" class="overflow-x-auto">
          <div class="p-4 flex flex-wrap gap-3 border-b border-gray-100">
            <div v-for="(data, cat) in gastosPorCategoria" :key="cat"
              class="bg-red-50 border border-red-100 rounded-xl px-4 py-2 text-center min-w-[110px]">
              <p class="font-body text-xs text-gray-500">{{ cat }}</p>
              <p class="font-body font-bold text-red-600">${{ fmt(data.total) }}</p>
            </div>
            <div class="bg-red-100 border border-red-200 rounded-xl px-4 py-2 text-center min-w-[110px]">
              <p class="font-body text-xs text-gray-600 font-semibold">TOTAL</p>
              <p class="font-body font-bold text-red-700 text-lg">${{ fmt(totalGastos) }}</p>
            </div>
          </div>
          <table class="w-full font-body text-sm">
            <thead>
              <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                <th class="text-left px-4 py-3">Fecha</th>
                <th class="text-left px-4 py-3">Categoría</th>
                <th class="text-left px-4 py-3">Descripción</th>
                <th class="text-left px-4 py-3">Proveedor</th>
                <th class="text-left px-4 py-3">Método</th>
                <th class="text-center px-4 py-3">Factura</th>
                <th class="text-right px-4 py-3">IVA</th>
                <th class="text-right px-4 py-3">Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="gastos.length === 0"><td colspan="8" class="text-center py-12 text-gray-400">Sin gastos en el período</td></tr>
              <tr v-for="(g, i) in gastos" :key="g.id" class="border-b border-gray-100 hover:bg-gray-50"
                :class="i % 2 === 1 ? 'bg-gray-50/50' : ''">
                <td class="px-4 py-3 text-xs text-gray-500">{{ g.fecha }}</td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">{{ g.categoria }}</span>
                </td>
                <td class="px-4 py-3 text-gray-800 max-w-[200px] truncate">{{ g.descripcion }}</td>
                <td class="px-4 py-3 text-gray-500 text-xs">{{ g.proveedor || '—' }}</td>
                <td class="px-4 py-3 text-gray-500 text-xs capitalize">{{ g.metodo_pago || '—' }}</td>
                <td class="px-4 py-3 text-center">
                  <span v-if="g.es_factura" class="text-green-600 text-xs font-semibold">✓ A{{ g.alicuota_iva }}%</span>
                  <span v-else class="text-gray-300 text-xs">—</span>
                </td>
                <td class="px-4 py-3 text-right text-xs text-orange-600">
                  <span v-if="g.iva_monto > 0">${{ fmt(g.iva_monto) }}</span>
                  <span v-else class="text-gray-300">—</span>
                </td>
                <td class="px-4 py-3 text-right font-bold text-red-500">${{ fmt(g.monto) }}</td>
              </tr>
            </tbody>
            <tfoot v-if="gastos.length > 0">
              <tr class="bg-red-50 border-t-2 border-red-200">
                <td colspan="7" class="px-4 py-3 font-semibold text-gray-700 text-sm">TOTAL GASTOS</td>
                <td class="px-4 py-3 text-right font-display font-bold text-red-600 text-base">${{ fmt(totalGastos) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- ═══ TAB: PRODUCCIÓN ══════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'produccion'" ref="tablaRef">
          <div class="p-4 border-b border-gray-100 flex items-center gap-6">
            <div class="bg-purple-50 border border-purple-100 rounded-xl px-5 py-3 text-center">
              <p class="font-body text-xs text-gray-500">Lotes producidos</p>
              <p class="font-display font-bold text-purple-700 text-xl">{{ lotes.length }}</p>
            </div>
            <div class="bg-purple-50 border border-purple-100 rounded-xl px-5 py-3 text-center">
              <p class="font-body text-xs text-gray-500">Unidades totales</p>
              <p class="font-display font-bold text-purple-700 text-xl">{{ totalUnidadesProducidas }}</p>
            </div>
          </div>

          <!-- Resumen por producto -->
          <div class="p-4 border-b border-gray-100">
            <h3 class="font-body text-sm font-semibold text-gray-700 mb-3">Productos más producidos</h3>
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div v-for="p in produccionPorProducto.slice(0, 8)" :key="p.producto"
                class="bg-gray-50 rounded-xl px-4 py-3">
                <p class="font-body text-xs text-gray-500 truncate">{{ p.producto }}</p>
                <p class="font-body text-sm font-bold text-gray-800">{{ p.cantidad }} u.</p>
                <p class="font-body text-xs text-purple-500">{{ p.categoria }}</p>
              </div>
            </div>
          </div>

          <!-- Lotes detalle -->
          <div class="overflow-x-auto">
            <table class="w-full font-body text-sm">
              <thead>
                <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                  <th class="text-left px-4 py-3">Fecha</th>
                  <th class="text-left px-4 py-3">Lote ID</th>
                  <th class="text-left px-4 py-3">Productos</th>
                  <th class="text-right px-4 py-3">Total unidades</th>
                  <th class="text-left px-4 py-3">Nota</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="lotes.length === 0"><td colspan="5" class="text-center py-12 text-gray-400">Sin producción en el período</td></tr>
                <tr v-for="(lote, i) in lotes" :key="lote.lote_id" class="border-b border-gray-100 hover:bg-gray-50"
                  :class="i % 2 === 1 ? 'bg-gray-50/50' : ''">
                  <td class="px-4 py-3 text-xs text-gray-500">{{ lote.fecha }}</td>
                  <td class="px-4 py-3 font-mono text-xs text-purple-600">{{ lote.lote_id?.slice(0, 8) || '—' }}</td>
                  <td class="px-4 py-3 text-xs text-gray-700">
                    <span v-for="item in lote.items" :key="item.producto" class="mr-2">
                      {{ item.producto }} ({{ item.cantidad }})
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right font-bold text-purple-700">{{ lote.total_unidades }}</td>
                  <td class="px-4 py-3 text-xs text-gray-400">{{ lote.nota || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- ═══ TAB: STOCK ════════════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'stock'" ref="tablaRef">
          <div class="p-4 border-b border-gray-100 flex flex-wrap gap-4">
            <!-- El sistema no guarda precio de costo: se valoriza solo a precio de venta -->
            <div class="bg-gray-50 border border-gray-200 rounded-xl px-5 py-3 text-center">
              <p class="font-body text-xs text-gray-500">Productos activos</p>
              <p class="font-display font-bold text-gray-800 text-xl">{{ stock.length }}</p>
            </div>
            <div class="bg-red-50 border border-red-100 rounded-xl px-5 py-3 text-center">
              <p class="font-body text-xs text-gray-500">Sin stock</p>
              <p class="font-display font-bold text-red-600 text-xl">{{ stock.filter(p => Number(p.stock) <= 0).length }}</p>
            </div>
            <div class="bg-teal/10 border border-teal/30 rounded-xl px-5 py-3 text-center">
              <p class="font-body text-xs text-gray-500">Valor a precio de venta</p>
              <p class="font-display font-bold text-teal text-xl">${{ fmt(stockValorVenta) }}</p>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full font-body text-sm">
              <thead>
                <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                  <th class="text-left px-4 py-3">Categoría</th>
                  <th class="text-left px-4 py-3">Producto</th>
                  <th class="text-left px-4 py-3">Código</th>
                  <th class="text-right px-4 py-3">Stock</th>
                  <th class="text-right px-4 py-3">P. Venta</th>
                  <th class="text-right px-4 py-3">Valor</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="stock.length === 0"><td colspan="6" class="text-center py-12 text-gray-400">Sin productos</td></tr>
                <tr v-for="(p, i) in stock" :key="p.id" class="border-b border-gray-100 hover:bg-gray-50"
                  :class="i % 2 === 1 ? 'bg-gray-50/50' : ''">
                  <td class="px-4 py-2.5 text-xs text-gray-500">{{ p.categoria?.nombre || '—' }}</td>
                  <td class="px-4 py-2.5 text-gray-800 font-medium">{{ p.nombre }}</td>
                  <td class="px-4 py-2.5 font-mono text-xs text-gray-400">{{ p.codigo }}</td>
                  <td class="px-4 py-2.5 text-right font-bold" :class="p.stock <= 0 ? 'text-red-500' : 'text-gray-800'">{{ p.stock }}</td>
                  <td class="px-4 py-2.5 text-right text-gray-600">${{ fmt(p.precio) }}</td>
                  <td class="px-4 py-2.5 text-right text-teal font-bold">${{ fmt(Math.max(Number(p.stock), 0) * Number(p.precio)) }}</td>
                </tr>
              </tbody>
              <tfoot v-if="stock.length > 0">
                <tr class="bg-teal/10 border-t-2 border-teal/30">
                  <td colspan="5" class="px-4 py-3 font-semibold text-gray-700 text-sm">TOTAL STOCK A PRECIO DE VENTA</td>
                  <td class="px-4 py-3 text-right font-bold text-teal">${{ fmt(stockValorVenta) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- ═══ TAB: CAJA ═════════════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'caja'" ref="tablaRef" class="p-6 space-y-6">

          <!-- Resumen del período -->
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

            <!-- Ventas por método -->
            <div class="bg-gray-50 rounded-2xl p-5">
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-4">💰 Ventas por método de pago</h3>
              <div class="space-y-1.5">
                <!-- Detalle por método -->
                <div v-for="(monto, metodo) in ventasPorMetodo" :key="metodo"
                  class="flex justify-between font-body text-xs text-gray-500 pl-2">
                  <span class="capitalize">{{ labelMetodo(metodo) }}</span>
                  <span>${{ fmt(monto) }}</span>
                </div>

                <!-- Subtotales por medio -->
                <div class="pt-2 mt-1 border-t border-gray-200 space-y-1.5">
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-700 font-semibold">💵 Total efectivo</span>
                    <span class="font-bold text-teal">${{ fmt(ventasEfectivo) }}</span>
                  </div>
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-700 font-semibold">📲 Total billetera</span>
                    <span class="font-bold text-blue-600">${{ fmt(ventasBilletera) }}</span>
                  </div>
                </div>

                <!-- Gran total -->
                <div class="flex justify-between font-body text-sm font-bold border-t border-gray-300 pt-2 mt-1">
                  <span class="text-gray-800">TOTAL VENTAS</span>
                  <span class="text-teal text-base">${{ fmt(totalIngresos) }}</span>
                </div>
              </div>
            </div>

            <!-- Gastos por método -->
            <div class="bg-red-50 rounded-2xl p-5">
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-4">💸 Gastos por categoría</h3>
              <div class="space-y-1.5">
                <!-- Detalle por categoría -->
                <div v-for="(data, cat) in gastosPorCategoria" :key="cat"
                  class="flex justify-between font-body text-xs text-gray-500 pl-2">
                  <span>{{ cat }}</span>
                  <span>-${{ fmt(data.total) }}</span>
                </div>

                <!-- Subtotales por medio -->
                <div class="pt-2 mt-1 border-t border-red-200 space-y-1.5">
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-700 font-semibold">💵 Total efectivo</span>
                    <span class="font-bold text-red-500">-${{ fmt(gastosPorMedio.efectivo) }}</span>
                  </div>
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-700 font-semibold">📲 Total billetera</span>
                    <span class="font-bold text-red-400">-${{ fmt(gastosPorMedio.digital) }}</span>
                  </div>
                </div>

                <!-- Gran total -->
                <div class="flex justify-between font-body text-sm font-bold border-t border-red-300 pt-2 mt-1">
                  <span class="text-gray-800">TOTAL GASTOS</span>
                  <span class="text-red-600 text-base">-${{ fmt(totalGastos) }}</span>
                </div>
              </div>
            </div>

            <!-- Movimientos manuales -->
            <div class="bg-blue-50 rounded-2xl p-5">
              <h3 class="font-body text-sm font-semibold text-gray-700 mb-4">🔄 Movimientos manuales</h3>
              <div class="space-y-3">
                <!-- Efectivo -->
                <div class="bg-white/70 rounded-xl px-4 py-3">
                  <p class="font-body text-xs text-gray-500 font-semibold mb-2">💵 Efectivo</p>
                  <div class="flex justify-between font-body text-sm mb-1">
                    <span class="text-gray-600">Ingresos</span>
                    <span class="font-bold text-teal">+${{ fmt(resumenMovimientos.ingresos_efectivo) }}</span>
                  </div>
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-600">Egresos</span>
                    <span class="font-bold text-red-500">-${{ fmt(resumenMovimientos.egresos_efectivo) }}</span>
                  </div>
                </div>
                <!-- Billetera -->
                <div class="bg-white/70 rounded-xl px-4 py-3">
                  <p class="font-body text-xs text-gray-500 font-semibold mb-2">📲 Billetera</p>
                  <div class="flex justify-between font-body text-sm mb-1">
                    <span class="text-gray-600">Ingresos</span>
                    <span class="font-bold text-teal">+${{ fmt(resumenMovimientos.ingresos_billetera) }}</span>
                  </div>
                  <div class="flex justify-between font-body text-sm">
                    <span class="text-gray-600">Egresos</span>
                    <span class="font-bold text-red-500">-${{ fmt(resumenMovimientos.egresos_billetera) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Detalle de movimientos manuales del período -->
          <div v-if="resumenMovimientos.detalle?.length">
            <h3 class="font-body text-sm font-semibold text-gray-700 mb-3">Detalle movimientos manuales</h3>
            <div class="overflow-x-auto">
              <table class="w-full font-body text-sm">
                <thead>
                  <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                    <th class="text-left px-4 py-3">Fecha/Hora</th>
                    <th class="text-left px-4 py-3">Caja #</th>
                    <th class="text-left px-4 py-3">Concepto</th>
                    <th class="text-left px-4 py-3">Medio</th>
                    <th class="text-left px-4 py-3">Tipo</th>
                    <th class="text-right px-4 py-3">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(m, i) in resumenMovimientos.detalle" :key="m.id"
                    class="border-b border-gray-100 hover:bg-gray-50"
                    :class="i % 2 === 1 ? 'bg-gray-50/50' : ''">
                    <td class="px-4 py-2.5 text-xs text-gray-500">{{ formatFecha(m.fecha) }}</td>
                    <td class="px-4 py-2.5 text-xs text-gray-400">#{{ m.caja_id }}</td>
                    <td class="px-4 py-2.5 text-gray-800">{{ m.concepto }}</td>
                    <td class="px-4 py-2.5 text-xs">
                      <span class="px-2 py-0.5 rounded-full"
                        :class="m.medio === 'billetera' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'">
                        {{ m.medio === 'billetera' ? '📲 Billetera' : '💵 Efectivo' }}
                      </span>
                    </td>
                    <td class="px-4 py-2.5">
                      <span class="px-2 py-0.5 rounded-full text-xs font-medium"
                        :class="m.tipo === 'ingreso' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                        {{ m.tipo }}
                      </span>
                    </td>
                    <td class="px-4 py-2.5 text-right font-bold"
                      :class="m.tipo === 'ingreso' ? 'text-teal' : 'text-red-500'">
                      {{ m.tipo === 'ingreso' ? '+' : '-' }}${{ fmt(m.monto) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Lista de cajas del período -->
          <div>
            <h3 class="font-body text-sm font-semibold text-gray-700 mb-3">Cajas del período ({{ cajas.length }})</h3>
            <div class="overflow-x-auto">
              <table class="w-full font-body text-sm">
                <thead>
                  <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                    <th class="text-left px-4 py-3">#</th>
                    <th class="text-left px-4 py-3">Apertura</th>
                    <th class="text-left px-4 py-3">Cierre</th>
                    <th class="text-left px-4 py-3">Usuario</th>
                    <th class="text-right px-4 py-3">Saldo inicial</th>
                    <th class="text-right px-4 py-3">Arqueo efectivo</th>
                    <th class="text-right px-4 py-3">Arqueo billetera</th>
                    <th class="text-center px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="cajas.length === 0"><td colspan="8" class="text-center py-8 text-gray-400">Sin cajas en el período</td></tr>
                  <tr v-for="(c, i) in cajas" :key="c.id" class="border-b border-gray-100 hover:bg-gray-50"
                    :class="i % 2 === 1 ? 'bg-gray-50/50' : ''">
                    <td class="px-4 py-3 text-xs text-gray-400">{{ c.id }}</td>
                    <td class="px-4 py-3 text-xs text-gray-600">{{ formatFechaCorta(c.fecha_apertura) }}</td>
                    <td class="px-4 py-3 text-xs text-gray-600">{{ c.fecha_cierre ? formatFechaCorta(c.fecha_cierre) : '—' }}</td>
                    <td class="px-4 py-3 text-gray-700">{{ c.usuario || '—' }}</td>
                    <td class="px-4 py-3 text-right">${{ fmt(c.saldo_inicial) }}</td>
                    <td class="px-4 py-3 text-right font-medium text-teal">
                      <span v-if="c.arqueo_efectivo !== null">${{ fmt(c.arqueo_efectivo) }}</span>
                      <span v-else class="text-gray-300">—</span>
                    </td>
                    <td class="px-4 py-3 text-right font-medium text-blue-600">
                      <span v-if="c.arqueo_billetera !== null">${{ fmt(c.arqueo_billetera) }}</span>
                      <span v-else class="text-gray-300">—</span>
                    </td>
                    <td class="px-4 py-3 text-center">
                      <span class="px-2 py-0.5 rounded-full text-xs font-medium"
                        :class="c.estado === 'abierta' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'">
                        {{ c.estado }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- ═══ TAB: DETALLE PRODUCTOS ═══════════════════════════════════════════ -->
        <div v-if="tabActivo === 'detalle'" ref="tablaRef" class="overflow-x-auto">
          <table class="w-full font-body text-sm">
            <thead>
              <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                <th class="text-left px-4 py-3">Operación</th>
                <th class="text-left px-4 py-3">Fecha</th>
                <th class="text-left px-4 py-3">Categoría</th>
                <th class="text-left px-4 py-3">Producto</th>
                <th class="text-left px-4 py-3">Código</th>
                <th class="text-right px-4 py-3">Cant.</th>
                <th class="text-right px-4 py-3">P. Unit.</th>
                <th class="text-right px-4 py-3">Desc.</th>
                <th class="text-right px-4 py-3">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="detalle.length === 0"><td colspan="9" class="text-center py-12 text-gray-400">Sin datos</td></tr>
              <tr v-for="(d, i) in detalle" :key="i" class="border-b border-gray-100 hover:bg-gray-50"
                :class="d.descuento_pct > 0 ? 'bg-orange-50/30' : ''">
                <td class="px-4 py-2.5 font-mono text-xs text-gray-400">{{ d.operacion_id }}</td>
                <td class="px-4 py-2.5 text-xs text-gray-500">{{ formatFecha(d.fecha) }}</td>
                <td class="px-4 py-2.5 text-xs text-gray-500">{{ d.categoria }}</td>
                <td class="px-4 py-2.5 text-gray-800">{{ d.producto }}</td>
                <td class="px-4 py-2.5 font-mono text-xs text-gray-400">{{ d.codigo }}</td>
                <td class="px-4 py-2.5 text-right font-bold text-gray-700">{{ d.cantidad }}</td>
                <td class="px-4 py-2.5 text-right text-gray-500">${{ fmt(d.precio_unit) }}</td>
                <td class="px-4 py-2.5 text-right">
                  <span v-if="d.descuento_pct > 0" class="px-1.5 py-0.5 rounded text-xs font-semibold bg-orange-100 text-orange-600">-{{ d.descuento_pct }}%</span>
                  <span v-else class="text-gray-300 text-xs">—</span>
                </td>
                <td class="px-4 py-2.5 text-right font-bold text-teal">${{ fmt(d.subtotal) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- ═══ TAB: RESUMEN PRODUCTO ════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'resumen'" ref="tablaRef" class="overflow-x-auto">
          <table class="w-full font-body text-sm">
            <thead>
              <tr class="bg-gray-50 text-gray-400 text-xs border-b border-gray-200">
                <th class="text-left px-4 py-3">Categoría</th>
                <th class="text-left px-4 py-3">Producto</th>
                <th class="text-left px-4 py-3">Código</th>
                <th class="text-right px-4 py-3">Unidades</th>
                <th class="text-right px-4 py-3">P. Unit.</th>
                <th class="text-right px-4 py-3">Total</th>
                <th class="text-right px-4 py-3 w-40">% Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="resumen.length === 0"><td colspan="7" class="text-center py-12 text-gray-400">Sin datos</td></tr>
              <tr v-for="(r, i) in resumen" :key="i" class="border-b border-gray-100 hover:bg-gray-50">
                <td class="px-4 py-2.5 text-xs text-gray-500">{{ r.categoria }}</td>
                <td class="px-4 py-2.5 text-gray-800 font-medium">{{ r.producto }}</td>
                <td class="px-4 py-2.5 font-mono text-xs text-gray-400">{{ r.codigo }}</td>
                <td class="px-4 py-2.5 text-right font-bold text-gray-700">{{ r.cantidad }}</td>
                <td class="px-4 py-2.5 text-right text-gray-500">${{ fmt(r.precio_unit) }}</td>
                <td class="px-4 py-2.5 text-right font-bold text-teal">${{ fmt(r.total) }}</td>
                <td class="px-4 py-2.5 text-right">
                  <div class="flex items-center justify-end gap-2">
                    <div class="w-20 bg-gray-100 rounded-full h-1.5">
                      <div class="bg-teal h-1.5 rounded-full" :style="{ width: Math.min(r.pct, 100) + '%' }"></div>
                    </div>
                    <span class="text-xs text-gray-500 w-10 text-right">{{ r.pct }}%</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- ═══ TAB: GRÁFICOS ════════════════════════════════════════════════════ -->
        <div v-if="tabActivo === 'graficos'" class="p-6">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div class="bg-gray-50 rounded-2xl p-4">
              <h3 class="font-body text-sm font-semibold text-gray-600 mb-4">Ingresos vs Gastos por día</h3>
              <div class="relative" style="height:260px"><canvas ref="chartBarRef"></canvas></div>
            </div>
            <div class="bg-gray-50 rounded-2xl p-4">
              <h3 class="font-body text-sm font-semibold text-gray-600 mb-4">Distribución ingresos por categoría</h3>
              <div class="relative" style="height:260px"><canvas ref="chartDoughnutRef"></canvas></div>
            </div>
            <div class="bg-gray-50 rounded-2xl p-4">
              <h3 class="font-body text-sm font-semibold text-gray-600 mb-4">Top 10 productos</h3>
              <div class="relative" style="height:300px"><canvas ref="chartTopRef"></canvas></div>
            </div>
            <div class="bg-gray-50 rounded-2xl p-4">
              <h3 class="font-body text-sm font-semibold text-gray-600 mb-4">Gastos por categoría</h3>
              <div class="relative" style="height:300px"><canvas ref="chartGastosRef"></canvas></div>
            </div>
          </div>
        </div>

      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { generarExcelReporte } from '@/utils/excelReporte'
import html2pdf from 'html2pdf.js'
import { Chart, registerables } from 'chart.js'
Chart.register(...registerables)

// ── Estado ─────────────────────────────────────────────────────────────────
const loading           = ref(false)
const exportando        = ref(false)
const categorias        = ref([])
const productos         = ref([])
const filtroDesde       = ref('')
const filtroHasta       = ref('')
const filtroCategoriaId = ref(null)
const filtroProductoId  = ref(null)
const tabActivo         = ref('ventas')
const tablaRef          = ref(null)

// Ventas
const kpis           = ref({ total: 0, total_con_envios: 0, total_envios: 0, n_operaciones: 0, ticket_promedio: 0, unidades: 0 })
const operaciones    = ref([])
const detalle        = ref([])
const resumen        = ref([])
const por_categoria  = ref([])
const por_dia        = ref([])
const ventasPorMetodo = ref({})

// Extras
const gastos                = ref([])
const gastosPorCategoria    = ref({})
const gastosPorDia          = ref([])
const totalGastos           = ref(0)
const ivaTotal              = ref(0)
const lotes                 = ref([])
const produccionPorProducto = ref([])
const totalUnidadesProducidas = ref(0)
const stock                 = ref([])
const stockValorCosto       = ref(0)
const stockValorVenta       = ref(0)
const cajas                 = ref([])
const resumenMovimientos    = ref({ ingresos_efectivo: 0, egresos_efectivo: 0, ingresos_billetera: 0, egresos_billetera: 0, detalle: [] })
const gastosPorMedio        = ref({ efectivo: 0, digital: 0, sin_metodo: 0 })
const compras               = ref([])

// Charts
const chartBarRef      = ref(null)
const chartDoughnutRef = ref(null)
const chartTopRef      = ref(null)
const chartGastosRef   = ref(null)
let chartBar = null, chartDoughnut = null, chartTop = null, chartGastos = null

const tabs = [
  { id: 'ventas',     label: '📋 Ventas' },
  { id: 'resultado',  label: '📊 Resultado' },
  { id: 'metodos',    label: '💳 Métodos de pago' },
  { id: 'gastos',     label: '💸 Gastos' },
  { id: 'produccion', label: '🏭 Producción' },
  { id: 'stock',      label: '📦 Stock' },
  { id: 'caja',       label: '💵 Caja' },
  { id: 'detalle',    label: '🔍 Detalle productos' },
  { id: 'resumen',    label: '📈 Resumen producto' },
  { id: 'graficos',   label: '📉 Gráficos' },
]

const COLORES = ['2DD4BF','F97316','6366F1','EC4899','EAB308','10B981','3B82F6','A855F7','EF4444','14B8A6']

// ── Computeds ──────────────────────────────────────────────────────────────
const productosFiltrados = computed(() =>
  filtroCategoriaId.value
    ? productos.value.filter(p => p.categoria?.id === filtroCategoriaId.value)
    : productos.value
)

const totalIngresos = computed(() => kpis.value.total_con_envios || 0) // productos + envíos (lo realmente cobrado)
const resultadoNeto = computed(() => (kpis.value.total_con_envios || 0) - (totalGastos.value || 0))

const METODOS_DIGITALES_SET = new Set(['transferencia', 'qr', 'debito', 'credito'])

const ventasEfectivo = computed(() => ventasPorMetodo.value['efectivo'] || 0)
const ventasBilletera = computed(() =>
  Object.entries(ventasPorMetodo.value)
    .filter(([m]) => METODOS_DIGITALES_SET.has(m))
    .reduce((s, [, v]) => s + v, 0)
)

// Libro unificado de movimientos: ventas + gastos + movimientos manuales de caja
const movimientosUnificados = computed(() => {
  const items = []
  operaciones.value.forEach(op => {
    items.push({
      fecha: op.fecha,
      tipo: 'Venta',
      origen: op.origen || '',
      concepto: `Venta #${op.id}${op.cliente ? ' — ' + op.cliente : ''}`,
      medio: labelMetodo(op.metodo_pago),
      ingreso: Number(op.total) || 0,
      egreso: 0,
    })
  })
  gastos.value.forEach(g => {
    items.push({
      fecha: g.fecha,
      tipo: 'Gasto',
      origen: g.categoria || '',
      concepto: g.descripcion || g.categoria || 'Gasto',
      medio: g.metodo_pago ? labelMetodo(g.metodo_pago) : '—',
      ingreso: 0,
      egreso: Number(g.monto) || 0,
    })
  })
  ;(resumenMovimientos.value.detalle || []).forEach(m => {
    const monto = Number(m.monto) || 0
    items.push({
      fecha: m.fecha,
      tipo: 'Mov. manual',
      origen: m.tipo || '',
      concepto: m.concepto || 'Movimiento de caja',
      medio: m.medio === 'billetera' ? 'Billetera' : 'Efectivo',
      ingreso: m.tipo === 'ingreso' ? monto : 0,
      egreso: m.tipo === 'egreso' ? monto : 0,
    })
  })
  items.sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
  return items
})

// ── Helpers ────────────────────────────────────────────────────────────────
const fmt = n => Math.round(n || 0).toLocaleString('es-AR')

const METODOS_LABEL = {
  efectivo: 'Efectivo', transferencia: 'Transferencia', debito: 'Débito',
  credito: 'Crédito', qr: 'QR', cuenta_corriente: 'Cta. Corriente', sin_metodo: 'Sin método',
}
const METODOS_ICON = {
  efectivo: '💵', transferencia: '🏦', debito: '💳', credito: '💳',
  qr: '📱', cuenta_corriente: '🤝', sin_metodo: '❓',
}
const labelMetodo = m => METODOS_LABEL[m] || m
const iconMetodo  = m => METODOS_ICON[m]  || '💰'
// Método(s) de una operación, mostrando el 2º cuando es pago dividido
function metodoOp(op) {
  if (!op || !op.metodo_pago) return '—'
  let s = labelMetodo(op.metodo_pago)
  if (op.metodo_pago2 && op.monto_pago2) s += ' + ' + labelMetodo(op.metodo_pago2)
  return s
}

function formatFecha(f) {
  if (!f) return '—'
  return new Date(f).toLocaleString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}
function formatFechaCorta(f) {
  if (!f) return '—'
  return new Date(f).toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}

// ── Carga ──────────────────────────────────────────────────────────────────
async function cargar() {
  loading.value = true
  try {
    const params = new URLSearchParams()
    if (filtroDesde.value)       params.set('fecha_desde',  filtroDesde.value)
    if (filtroHasta.value)       params.set('fecha_hasta',  filtroHasta.value)
    if (filtroCategoriaId.value) params.set('categoria_id', filtroCategoriaId.value)
    if (filtroProductoId.value)  params.set('producto_id',  filtroProductoId.value)

    const [ventasResult, extrasResult] = await Promise.allSettled([
      // Períodos largos traen muchos datos: se les da más tiempo que al resto del sistema
      axios.get(`/api/admin/reportes?${params}`, { timeout: 90000 }),
      axios.get(`/api/admin/reportes/extras?${params}`, { timeout: 90000 }),
    ])

    // Ventas — independiente de extras
    if (ventasResult.status === 'fulfilled') {
      const v = ventasResult.value.data
      kpis.value            = v.kpis
      operaciones.value     = v.operaciones
      detalle.value         = v.detalle
      resumen.value         = v.resumen
      por_categoria.value   = v.por_categoria
      por_dia.value         = v.por_dia
      ventasPorMetodo.value = v.ventasPorMetodo || {}
    } else {
      console.error('reportes/ventas:', ventasResult.reason?.message)
    }

    // Extras — independiente de ventas
    if (extrasResult.status === 'fulfilled') {
      const e = extrasResult.value.data
      gastos.value                  = e.gastos || []
      gastosPorCategoria.value      = e.gastosPorCategoria || {}
      gastosPorDia.value            = e.gastosPorDia || []
      totalGastos.value             = e.totalGastos || 0
      ivaTotal.value                = e.ivaTotal || 0
      lotes.value                   = e.lotes || []
      produccionPorProducto.value   = e.produccionPorProducto || []
      totalUnidadesProducidas.value  = e.totalUnidadesProducidas || 0
      stock.value                   = e.stock || []
      stockValorCosto.value         = e.stockValorCosto || 0
      stockValorVenta.value         = e.stockValorVenta || 0
      cajas.value                   = e.cajas || []
      resumenMovimientos.value      = e.resumenMovimientos || { ingresos_efectivo: 0, egresos_efectivo: 0, ingresos_billetera: 0, egresos_billetera: 0, detalle: [] }
      gastosPorMedio.value          = e.gastosPorMedio || { efectivo: 0, digital: 0, sin_metodo: 0 }
      compras.value                 = e.compras || []
    } else {
      console.error('reportes/extras:', extrasResult.reason?.message)
    }

    if (tabActivo.value === 'graficos') setTimeout(crearGraficos, 100)
  } catch (err) {
    console.error(err)
  } finally {
    loading.value = false
  }
}

function limpiar() {
  filtroDesde.value = ''; filtroHasta.value = ''
  filtroCategoriaId.value = null; filtroProductoId.value = null
  cargar()
}

function cambiarTab(id) {
  tabActivo.value = id
  if (id === 'graficos') setTimeout(crearGraficos, 150)
}

// ── Gráficos ───────────────────────────────────────────────────────────────
function crearGraficos() {
  // Barras ingresos vs gastos por día
  if (chartBarRef.value) {
    if (chartBar) chartBar.destroy()

    // Merge días de ventas y gastos
    const diasSet = new Set([...por_dia.value.map(d => d.dia), ...gastosPorDia.value.map(d => d.dia)])
    const dias = Array.from(diasSet).sort()
    const ventasDia = dias.map(d => por_dia.value.find(x => x.dia === d)?.total || 0)
    const gastosDia = dias.map(d => gastosPorDia.value.find(x => x.dia === d)?.total || 0)

    chartBar = new Chart(chartBarRef.value, {
      type: 'bar',
      data: {
        labels: dias.map(d => { const [,m,day] = d.split('-'); return `${day}/${m}` }),
        datasets: [
          { label: 'Ingresos', data: ventasDia, backgroundColor: '#2DD4BF', borderRadius: 4 },
          { label: 'Gastos',   data: gastosDia, backgroundColor: '#F87171', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { font: { size: 11 } } } },
        scales: {
          y: { ticks: { callback: v => '$' + Math.round(v/1000) + 'K' }, grid: { color: '#F3F4F6' } },
          x: { grid: { display: false } },
        },
      },
    })
  }

  // Torta categorías de venta
  if (chartDoughnutRef.value) {
    if (chartDoughnut) chartDoughnut.destroy()
    chartDoughnut = new Chart(chartDoughnutRef.value, {
      type: 'doughnut',
      data: {
        labels: por_categoria.value.map(c => c.categoria),
        datasets: [{ data: por_categoria.value.map(c => c.total), backgroundColor: COLORES.map(c => '#' + c), borderWidth: 2, borderColor: '#fff' }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { font: { size: 11 }, boxWidth: 12 } },
          tooltip: { callbacks: { label: ctx => ` $${Math.round(ctx.raw).toLocaleString('es-AR')} (${por_categoria.value[ctx.dataIndex]?.pct}%)` } },
        },
      },
    })
  }

  // Top 10 productos
  if (chartTopRef.value) {
    if (chartTop) chartTop.destroy()
    const top10 = resumen.value.slice(0, 10)
    chartTop = new Chart(chartTopRef.value, {
      type: 'bar',
      data: {
        labels: top10.map(r => r.producto.length > 32 ? r.producto.slice(0, 32) + '…' : r.producto),
        datasets: [{ label: 'Total $', data: top10.map(r => r.total), backgroundColor: COLORES.map(c => '#' + c), borderRadius: 6 }],
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { callback: v => '$' + Math.round(v/1000) + 'K' }, grid: { color: '#F3F4F6' } },
          y: { grid: { display: false }, ticks: { font: { size: 11 } } },
        },
      },
    })
  }

  // Torta gastos por categoría
  if (chartGastosRef.value) {
    if (chartGastos) chartGastos.destroy()
    const cats   = Object.keys(gastosPorCategoria.value)
    const totals = cats.map(c => gastosPorCategoria.value[c].total)
    chartGastos = new Chart(chartGastosRef.value, {
      type: 'doughnut',
      data: {
        labels: cats,
        datasets: [{ data: totals, backgroundColor: ['#F87171','#FB923C','#FBBF24','#A3E635','#34D399','#22D3EE','#818CF8','#F472B6'], borderWidth: 2, borderColor: '#fff' }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { font: { size: 11 }, boxWidth: 12 } },
          tooltip: { callbacks: { label: ctx => ` $${Math.round(ctx.raw).toLocaleString('es-AR')}` } },
        },
      },
    })
  }
}

// ── Exportar Excel (libro completo: ver src/utils/excelReporte.js) ─────────
async function exportarExcel() {
  exportando.value = true
  try {
    await generarExcelReporte({
      filtros: {
        desde: filtroDesde.value, hasta: filtroHasta.value,
        categoria: categorias.value.find(c => c.id === filtroCategoriaId.value)?.nombre || '',
        producto:  productos.value.find(p => p.id === filtroProductoId.value)?.nombre || '',
      },
      kpis: kpis.value, operaciones: operaciones.value, detalle: detalle.value, resumen: resumen.value,
      por_categoria: por_categoria.value, por_dia: por_dia.value, ventasPorMetodo: ventasPorMetodo.value,
      gastos: gastos.value, gastosPorCategoria: gastosPorCategoria.value, gastosPorMedio: gastosPorMedio.value,
      gastosPorDia: gastosPorDia.value, totalGastos: totalGastos.value, ivaTotal: ivaTotal.value,
      lotes: lotes.value, stock: stock.value, cajas: cajas.value, resumenMovimientos: resumenMovimientos.value,
      compras: compras.value,
    })
  } catch (err) {
    console.error(err)
    alert('Error al generar Excel: ' + err.message)
  } finally {
    exportando.value = false
  }
}

// ── Exportar PDF (informe completo, todas las secciones) ─────────────────────
async function exportarPDF() {
  exportando.value = true
  try {
    const hoy   = new Date().toLocaleDateString('es-AR')
    const rango = [filtroDesde.value, filtroHasta.value].filter(Boolean).join(' al ') || 'Período completo'
    const money = n => '$' + fmt(n)

    // Estilos reutilizables (inline para html2canvas)
    const TH    = 'background:#1A5F5A;color:#fff;padding:5px 6px;font-size:9px;text-align:left;border:0.5px solid #145049'
    const THR   = 'background:#991B1B;color:#fff;padding:5px 6px;font-size:9px;text-align:left;border:0.5px solid #7f1d1d'
    const TD    = 'padding:4px 6px;font-size:9px;border:0.5px solid #E5E7EB'
    const TFOOT = 'padding:5px 6px;font-size:9px;font-weight:bold;background:#E6FFFE;border:0.5px solid #2DD4BF'

    function tabla(headers, rows, opts = {}) {
      const aligns  = opts.aligns || headers.map(() => 'left')
      const thStyle = opts.rojo ? THR : TH
      const head = headers.map((h, i) => `<th style="${thStyle};text-align:${aligns[i]}">${h}</th>`).join('')
      const body = rows.length
        ? rows.map(r => `<tr>${r.map((c, i) => `<td style="${TD};text-align:${aligns[i]}">${c ?? ''}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${headers.length}" style="${TD};text-align:center;color:#9CA3AF">Sin datos</td></tr>`
      const foot = opts.foot
        ? `<tfoot><tr>${opts.foot.map((c, i) => `<td style="${TFOOT};text-align:${aligns[i]}">${c ?? ''}</td>`).join('')}</tr></tfoot>`
        : ''
      return `<table style="width:100%;border-collapse:collapse;margin-bottom:6px">
        <thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table>`
    }

    function seccion(titulo, contenido, nuevaPagina = true) {
      return `<div style="${nuevaPagina ? 'page-break-before:always;' : ''}margin-bottom:14px">
        <h3 style="font-size:13px;color:#1A5F5A;border-bottom:1.5px solid #2DD4BF;padding-bottom:4px;margin:0 0 8px">${titulo}</h3>
        ${contenido}
      </div>`
    }

    let html = `
      <div style="border-bottom:2.5px solid #2a9d8f;padding-bottom:10px;margin-bottom:12px">
        <h1 style="font-size:18px;font-weight:bold;color:#1A5F5A;margin:0">Reporte Integral — Minimarket Parque de Príncipes</h1>
        <p style="font-size:10px;color:#6B7280;margin:4px 0 0">Período: ${rango} &nbsp;·&nbsp; Generado: ${hoy}</p>
      </div>`

    // Resumen ejecutivo
    html += seccion('Resumen ejecutivo', tabla(
      ['Concepto', 'Valor'],
      [
        ['Total ingresos (productos + envíos)', money(kpis.value.total_con_envios)],
        ['— Productos (mercadería)', money(kpis.value.total)],
        ['— Envíos cobrados', money(kpis.value.total_envios)],
        ['Total gastos', money(totalGastos.value)],
        ['— IVA discriminado (crédito fiscal)', money(ivaTotal.value)],
        ['Resultado neto', money(resultadoNeto.value)],
        ['Operaciones', kpis.value.n_operaciones],
        ['Ticket promedio', money(kpis.value.ticket_promedio)],
        ['Unidades vendidas', kpis.value.unidades],
      ],
      { aligns: ['left', 'right'] }
    ), false)

    // Movimientos del período (todos)
    let ti = 0, te = 0
    const movRows = movimientosUnificados.value.map(m => {
      ti += m.ingreso; te += m.egreso
      return [formatFechaCorta(m.fecha), m.tipo, m.concepto, m.medio,
              m.ingreso ? money(m.ingreso) : '—', m.egreso ? money(m.egreso) : '—']
    })
    html += seccion('Movimientos del período (todos)', tabla(
      ['Fecha', 'Tipo', 'Concepto', 'Medio', 'Ingreso', 'Egreso'],
      movRows,
      { aligns: ['left', 'left', 'left', 'left', 'right', 'right'],
        foot: ['', '', '', 'TOTALES', money(ti), money(te)] }
    ))

    // Ventas
    html += seccion('Ventas', tabla(
      ['#', 'Fecha', 'Origen', 'Cliente', 'Pago', 'Entrega', 'Desc.', 'Envío', 'Total'],
      operaciones.value.map(op => [
        op.id, formatFechaCorta(op.fecha), op.origen, op.cliente || '—',
        metodoOp(op), op.entrega,
        op.descuento > 0 ? `-${op.descuento}%` : '—',
        op.costo_envio > 0 ? money(op.costo_envio) : '—',
        money(op.total),
      ]),
      { aligns: ['left', 'left', 'left', 'left', 'left', 'left', 'right', 'right', 'right'],
        foot: ['', '', '', '', '', 'Productos ' + money(kpis.value.total), 'TOTAL', money(kpis.value.total_envios), money(kpis.value.total_con_envios)] }
    ))

    // Detalle de items vendidos
    if (detalle.value.length) {
      html += seccion('Detalle de items vendidos', tabla(
        ['Op.', 'Fecha', 'Categoría', 'Producto', 'Código', 'Cant.', 'P. Unit.', 'Desc.', 'Subtotal'],
        detalle.value.map(d => [
          d.operacion_id, formatFechaCorta(d.fecha), d.categoria, d.producto, d.codigo,
          d.cantidad, money(d.precio_unit), d.descuento_pct > 0 ? `-${d.descuento_pct}%` : '—', money(d.subtotal),
        ]),
        { aligns: ['left', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right'] }
      ))
    }

    // Resumen por producto
    if (resumen.value.length) {
      html += seccion('Resumen por producto', tabla(
        ['Categoría', 'Producto', 'Código', 'Unidades', 'P. Unit.', 'Total', '% Total'],
        resumen.value.map(r => [r.categoria, r.producto, r.codigo, r.cantidad, money(r.precio_unit), money(r.total), r.pct + '%']),
        { aligns: ['left', 'left', 'left', 'right', 'right', 'right', 'right'] }
      ))
    }

    // Gastos
    html += seccion('Gastos', tabla(
      ['Fecha', 'Categoría', 'Descripción', 'Proveedor', 'Método', 'Factura', 'IVA', 'Monto'],
      gastos.value.map(g => [
        g.fecha, g.categoria, g.descripcion, g.proveedor || '—', g.metodo_pago || '—',
        g.es_factura ? `A ${g.alicuota_iva}%` : '—', g.iva_monto > 0 ? money(g.iva_monto) : '—', money(g.monto),
      ]),
      { aligns: ['left', 'left', 'left', 'left', 'left', 'left', 'right', 'right'], rojo: true,
        foot: ['', '', '', '', '', '', 'TOTAL', money(totalGastos.value)] }
    ))

    // Resultado (P&L) y métodos de pago
    const metodoRows = Object.entries(ventasPorMetodo.value).map(([m, v]) =>
      [labelMetodo(m), money(v), (kpis.value.total_con_envios > 0 ? Math.round(v / kpis.value.total_con_envios * 100) : 0) + '%'])
    const gastoCatRows = Object.entries(gastosPorCategoria.value).map(([c, d]) =>
      [c, money(d.total), (totalGastos.value > 0 ? Math.round(d.total / totalGastos.value * 100) : 0) + '%'])
    html += seccion('Resultado (P&L) y métodos de pago',
      `<div style="display:flex;gap:12px">
        <div style="flex:1">
          <p style="font-size:10px;font-weight:bold;margin:0 0 4px">Ingresos por método de pago</p>
          ${tabla(['Método', 'Monto', '%'], metodoRows, { aligns: ['left', 'right', 'right'] })}
        </div>
        <div style="flex:1">
          <p style="font-size:10px;font-weight:bold;margin:0 0 4px">Gastos por categoría</p>
          ${tabla(['Categoría', 'Monto', '%'], gastoCatRows, { aligns: ['left', 'right', 'right'], rojo: true })}
        </div>
      </div>
      <table style="width:55%;border-collapse:collapse;margin-top:8px">
        <tr><td style="${TFOOT}">Ingresos (productos + envíos)</td><td style="${TFOOT};text-align:right">${money(kpis.value.total_con_envios)}</td></tr>
        <tr><td style="${TFOOT}">Gastos</td><td style="${TFOOT};text-align:right">-${money(totalGastos.value)}</td></tr>
        <tr><td style="${TFOOT}">Resultado neto</td><td style="${TFOOT};text-align:right">${money(resultadoNeto.value)}</td></tr>
      </table>`
    )

    // Producción
    if (lotes.value.length) {
      // Un producto por fila, agrupado por día (con el total de cada día)
      const DIAS_SEM = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
      const porDia = {}
      for (const l of lotes.value) {
        const f = String(l.fecha).slice(0, 10)
        const d = porDia[f] ||= {}
        for (const it of l.items || []) {
          const k = `${it.categoria || ''}|${it.producto}`
          d[k] = d[k] || { categoria: it.categoria || '—', producto: it.producto, cantidad: 0 }
          d[k].cantidad += Number(it.cantidad) || 0
        }
      }
      const filasProd = []
      for (const f of Object.keys(porDia).sort()) {
        const items = Object.values(porDia[f]).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.producto.localeCompare(b.producto))
        const tot = items.reduce((a, it) => a + it.cantidad, 0)
        const dia = `${DIAS_SEM[new Date(f + 'T12:00:00Z').getUTCDay()]} ${f.split('-').reverse().join('/')}`
        filasProd.push([`<b style="color:#885784">${dia}</b>`, '', '', ''])
        items.forEach(it => filasProd.push(['', it.categoria, it.producto, it.cantidad]))
        filasProd.push(['', '', `<b>Total del día</b>`, `<b>${tot}</b>`])
      }
      html += seccion('Producción', tabla(
        ['Día', 'Categoría', 'Producto', 'Cantidad'],
        filasProd,
        { aligns: ['left', 'left', 'left', 'right'],
          foot: ['', '', 'TOTAL DEL PERÍODO', totalUnidadesProducidas.value] }
      ))
    }

    // Stock valorizado
    if (stock.value.length) {
      html += seccion('Stock valorizado', tabla(
        ['Categoría', 'Producto', 'Código', 'Stock', 'P. Venta', 'Valor'],
        stock.value.map(p => [
          p.categoria?.nombre || '—', p.nombre, p.codigo, p.stock,
          money(p.precio), money(Math.max(Number(p.stock), 0) * Number(p.precio)),
        ]),
        { aligns: ['left', 'left', 'left', 'right', 'right', 'right'],
          foot: ['', 'TOTAL', '', '', '', money(stockValorVenta.value)] }
      ))
    }

    // Cajas del período
    if (cajas.value.length) {
      html += seccion('Cajas del período', tabla(
        ['#', 'Apertura', 'Cierre', 'Usuario', 'Saldo inicial', 'Arqueo efectivo', 'Arqueo billetera', 'Estado'],
        cajas.value.map(c => [
          c.id, formatFechaCorta(c.fecha_apertura),
          c.fecha_cierre ? formatFechaCorta(c.fecha_cierre) : '—',
          c.usuario || '—', money(c.saldo_inicial),
          c.arqueo_efectivo != null ? money(c.arqueo_efectivo) : '—',
          c.arqueo_billetera != null ? money(c.arqueo_billetera) : '—',
          c.estado,
        ]),
        { aligns: ['left', 'left', 'left', 'left', 'right', 'right', 'right', 'left'] }
      ))
    }

    // Movimientos manuales de caja (detalle)
    if (resumenMovimientos.value.detalle?.length) {
      html += seccion('Movimientos manuales de caja', tabla(
        ['Fecha', 'Caja', 'Concepto', 'Medio', 'Tipo', 'Monto'],
        resumenMovimientos.value.detalle.map(m => [
          formatFechaCorta(m.fecha), `#${m.caja_id}`, m.concepto,
          m.medio === 'billetera' ? 'Billetera' : 'Efectivo', m.tipo,
          (m.tipo === 'ingreso' ? '+' : '-') + money(m.monto),
        ]),
        { aligns: ['left', 'left', 'left', 'left', 'left', 'right'] }
      ), false)
    }

    const wrap = document.createElement('div')
    wrap.style.cssText = 'font-family:Arial,Helvetica,sans-serif;color:#111;font-size:10px;width:100%'
    wrap.innerHTML = html

    await html2pdf().set({
      margin: [8, 8, 10, 8],
      filename: `ceketo_reporte_completo_${hoy.replace(/\//g, '-')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] },
    }).from(wrap).save()
  } catch (err) {
    console.error(err)
    alert('Error al generar PDF: ' + err.message)
  } finally {
    exportando.value = false
  }
}

// ── Init ───────────────────────────────────────────────────────────────────
onMounted(async () => {
  const [catRes, prodRes] = await Promise.all([
    axios.get('/api/categorias'),
    axios.get('/api/productos?limit=5000'),
  ])
  categorias.value = catRes.data
  productos.value  = prodRes.data
  // Arranca con el mes en curso (todo el historial es mucho para cargar de entrada)
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  filtroDesde.value = hoy.slice(0, 8) + '01'
  filtroHasta.value = hoy
  await cargar()
})
</script>
