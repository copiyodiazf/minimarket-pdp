<template>
  <div class="p-8">
    <div class="mb-8 flex items-center justify-between">
      <div>
        <h1 class="font-display text-3xl font-bold text-gray-900">Gestión de Productos</h1>
        <p class="font-body text-gray-500 mt-1">Crear, editar y eliminar productos</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button
          @click="descargarPDF"
          class="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-body text-sm font-medium hover:bg-gray-200 transition-colors"
        >📄 PDF</button>
        <button
          @click="descargarExcel"
          class="flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-body text-sm font-medium hover:bg-green-700 transition-colors"
        >📊 Excel</button>
        <button
          v-if="esAdmin"
          @click="precargarSurtido"
          class="flex items-center gap-2 px-5 py-2.5 bg-oro text-gray-900 rounded-xl font-body text-sm font-medium hover:brightness-95 transition-all"
          title="Da de alta, con stock 0, unos 1.800 productos: todas las presentaciones de las marcas más vendidas de cada rubro"
        >📦 Precargar surtido</button>
        <button
          v-if="esAdmin"
          @click="abrirCatalogo"
          class="flex items-center gap-2 px-5 py-2.5 bg-white border border-teal/40 text-teal rounded-xl font-body text-sm font-medium hover:bg-teal/5 transition-all"
          title="Buscar entre los 80.000 productos con código de barras y cargar los que elijas"
        >🔎 Agregar desde el catálogo</button>
        <button
          @click="abrirModalNuevo"
          class="flex items-center gap-2 px-5 py-2.5 bg-teal text-white rounded-xl font-body text-sm hover:bg-teal/80 transition-all"
        >+ Nuevo producto</button>
      </div>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap gap-3 mb-6">
      <button
        v-for="f in ['Todos', ...categoriasFiltro]"
        :key="f"
        @click="filtroCategoria = f === 'Todos' ? '' : f"
        class="badge py-1.5 px-4 text-xs font-medium border transition-all"
        :class="(filtroCategoria === '' && f === 'Todos') || filtroCategoria === f
          ? 'bg-teal border-teal text-white'
          : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-teal'"
      >{{ f }}</button>
      <select v-model="verEstado"
        class="ml-auto px-3 py-2 rounded-full bg-gray-50 border border-gray-200 text-gray-700 text-sm font-body focus:outline-none focus:border-teal">
        <option value="activos">Activos</option>
        <option value="inactivos">Desactivados ({{ productos.filter(p => !p.activo).length }})</option>
        <option value="todos">Todos</option>
      </select>
      <input
        v-model="busqueda"
        type="text"
        placeholder="Buscar..."
        class="px-4 py-2 rounded-full bg-gray-50 border border-gray-200 text-gray-900 text-sm font-body
               focus:outline-none focus:border-teal transition-colors placeholder-gray-400"
      />
    </div>

    <!-- Tabla -->
    <div class="bg-white border border-gray-200 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full font-body text-sm">
          <thead>
            <tr class="text-gray-400 border-b border-gray-200 bg-gray-50">
              <th class="text-left px-4 py-4 w-16">Imagen</th>
              <th class="text-left px-4 py-4">Producto</th>
              <th class="text-left px-4 py-4">Categoría</th>
              <th class="text-right px-4 py-4">Precio</th>
              <th v-if="esAdmin" class="text-right px-4 py-4" title="Costo de la última compra y margen sobre el precio de venta">Costo · margen</th>
              <th class="text-right px-4 py-4">Stock</th>
              <th class="text-center px-4 py-4">Activo</th>
              <th class="text-center px-4 py-4">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in productosFiltrados"
              :key="p.id"
              class="border-b border-gray-100 hover:bg-gray-50 transition-colors"
            >
              <!-- Imagen -->
              <td class="px-4 py-3">
                <div class="w-10 h-10 rounded-lg overflow-hidden bg-gray-50 flex items-center justify-center">
                  <img v-if="p.imagen" :src="p.imagen" class="w-full h-full object-cover" :alt="p.nombre" />
                  <span v-else class="text-gray-300 text-lg">📷</span>
                </div>
              </td>
              <!-- Nombre + código -->
              <td class="px-4 py-3">
                <p class="text-gray-900">{{ p.nombre }}</p>
                <p class="text-gray-500 font-mono text-xs">{{ p.codigo_barras || p.codigo }}<template v-if="p.codigo_barras && p.codigo !== p.codigo_barras"> · {{ p.codigo }}</template></p>
                <!-- Otros códigos del mismo producto (la fábrica lo cambió o se unificó un repetido) -->
                <p v-if="p.codigos_alt?.length" class="flex flex-wrap items-center gap-1 mt-0.5 text-xs text-gray-500">
                  <span>También:</span>
                  <span v-for="c in p.codigos_alt" :key="c" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 font-mono">
                    {{ c }}
                    <button v-if="esAdmin" @click="quitarCodigo(p, c)" class="text-gray-400 hover:text-red-500" :aria-label="`Quitar el código ${c}`" title="Quitar este código">✕</button>
                  </span>
                </p>
              </td>
              <td class="px-4 py-3 text-gray-500">{{ p.categoria?.nombre }}</td>
              <td class="px-4 py-3 text-right text-gray-600">
                ${{ parseFloat(p.precio).toLocaleString('es-AR') }}
              </td>
              <!-- Costo (última compra) y margen: solo lo ve el admin -->
              <td v-if="esAdmin" class="px-4 py-3 text-right whitespace-nowrap">
                <template v-if="costos[p.id]">
                  <span class="text-gray-600">${{ Number(costos[p.id]).toLocaleString('es-AR') }}</span>
                  <span class="ml-1.5 text-xs font-semibold" :class="margen(p) < 0.2 ? 'text-red-500' : 'text-teal'">{{ Math.round(margen(p) * 100) }}%</span>
                </template>
                <span v-else class="text-gray-300">—</span>
              </td>
              <!-- Stock -->
              <td class="px-4 py-3 text-right font-bold"
                :class="p.stock === 0 ? 'text-red-400' : p.stock < 5 ? 'text-yellow-400' : 'text-teal'">
                {{ p.stock }}
              </td>
              <!-- Toggle activo -->
              <td class="px-4 py-3 text-center">
                <button
                  @click="toggleActivo(p)"
                  class="w-10 h-5 rounded-full transition-all duration-300 relative"
                  :class="p.activo ? 'bg-teal' : 'bg-gray-100'"
                >
                  <span class="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all duration-300"
                    :class="p.activo ? 'left-5' : 'left-0.5'"></span>
                </button>
              </td>
              <!-- Acciones -->
              <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-2">
                  <button
                    @click="abrirModalEditar(p)"
                    title="Editar producto"
                    class="px-3 py-1 bg-gray-50 text-gray-500 rounded-lg text-xs hover:bg-teal/20 hover:text-teal transition-colors"
                  >✏ Editar</button>
                  <label title="Cambiar imagen" class="px-3 py-1 bg-gray-50 text-gray-500 rounded-lg text-xs hover:bg-gray-100 transition-colors cursor-pointer">
                    📷 Imagen
                    <input type="file" accept="image/*" class="hidden" @change="uploadImagen($event, p)" />
                  </label>
                  <button
                    @click="confirmarEliminar(p)"
                    title="Eliminar producto"
                    class="px-3 py-1 bg-gray-50 text-gray-500 rounded-lg text-xs hover:bg-red-500/20 hover:text-red-400 transition-colors"
                  >🗑 Eliminar</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Agregar desde el catálogo de códigos de barras -->
    <div v-if="cat.abierto" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" @click.self="cat.abierto = false">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-catalogo"
           class="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="p-5 border-b border-gray-200 space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="titulo-catalogo" class="font-display text-xl font-bold text-gray-900">Agregar desde el catálogo</h2>
              <p class="font-body text-xs text-gray-500">Más de 80.000 productos con código de barras (Precios Claros y Open Food Facts). Se cargan con stock 0 y el precio de referencia.</p>
            </div>
            <button @click="cat.abierto = false" class="w-9 h-9 text-gray-400 hover:text-gray-700 text-xl" aria-label="Cerrar">✕</button>
          </div>
          <input ref="catBuscarRef" v-model="cat.q" @input="buscarCatalogo" type="search" autocomplete="off"
            placeholder="Buscá por nombre, marca o código: «coca 2.5», «alfajor jorgito», «fernet»"
            aria-label="Buscar en el catálogo"
            class="w-full h-11 px-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-900 font-body text-sm focus:outline-none focus:border-teal" />
          <div class="flex flex-wrap items-center gap-2">
            <button v-for="r in [{ categoria: '', total: null }, ...cat.rubros]" :key="r.categoria || 'todos'"
              @click="cat.rubro = r.categoria; buscarCatalogo()"
              class="px-3 py-1 rounded-full border font-body text-xs transition-colors"
              :class="cat.rubro === r.categoria ? 'bg-teal border-teal text-white' : 'border-gray-200 text-gray-600 hover:border-teal'">
              {{ r.categoria || 'Todos los rubros' }}<span v-if="r.total" class="opacity-70"> · {{ r.total.toLocaleString('es-AR') }}</span>
            </button>
            <label class="ml-auto flex items-center gap-1.5 font-body text-xs text-gray-600 cursor-pointer select-none">
              <input v-model="cat.soloNuevos" type="checkbox" @change="buscarCatalogo" class="accent-[#2F3172]" /> Solo los que no tengo cargados
            </label>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto">
          <p v-if="cat.cargando" class="p-6 font-body text-sm text-gray-500">Buscando…</p>
          <p v-else-if="!cat.resultados.length" class="p-6 font-body text-sm text-gray-500">
            {{ cat.q || cat.rubro ? 'No hay productos con esa búsqueda.' : 'Escribí algo para buscar o elegí un rubro.' }}
          </p>
          <table v-else class="w-full font-body text-sm">
            <thead class="sticky top-0 bg-white shadow-[0_1px_0_#e5e7eb]">
              <tr class="text-left text-[11px] uppercase tracking-wide text-gray-500">
                <th scope="col" class="py-2 pl-5 pr-2 w-10">
                  <input type="checkbox" :checked="todosMarcados" @change="marcarTodos($event.target.checked)" class="accent-[#2F3172]" aria-label="Marcar todos" />
                </th>
                <th scope="col" class="py-2 px-2 font-semibold">Producto</th>
                <th scope="col" class="py-2 px-2 font-semibold hidden sm:table-cell">Rubro</th>
                <th scope="col" class="py-2 px-2 pr-5 font-semibold text-right">Precio ref.</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in cat.resultados" :key="c.ean" class="border-t border-gray-100" :class="c.cargado ? 'opacity-50' : 'hover:bg-gray-50 cursor-pointer'"
                  @click="!c.cargado && alternarMarca(c.ean)">
                <td class="py-2 pl-5 pr-2">
                  <input type="checkbox" :checked="cat.marcados.has(c.ean)" :disabled="c.cargado" @click.stop @change="alternarMarca(c.ean)"
                    class="accent-[#2F3172]" :aria-label="`Elegir ${c.descripcion}`" />
                </td>
                <td class="py-2 px-2">
                  <p class="text-gray-900 leading-tight">{{ c.descripcion }}</p>
                  <p class="text-[11px] text-gray-500"><span class="font-mono">{{ c.ean }}</span><template v-if="c.marca"> · {{ c.marca }}</template>
                    <span v-if="c.cargado" class="ml-1 font-semibold text-teal">· ya cargado</span>
                    <span v-else-if="c.fuente === 'OFF'" class="ml-1" title="Viene de Open Food Facts: no trae precio de referencia">· Open Food Facts</span>
                  </p>
                </td>
                <td class="py-2 px-2 text-gray-600 text-xs hidden sm:table-cell">{{ c.categoria || '—' }}</td>
                <td class="py-2 px-2 pr-5 text-right tabular-nums whitespace-nowrap text-gray-800">
                  {{ c.precio_sugerido ? '$' + c.precio_sugerido.toLocaleString('es-AR') : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="cat.resultados.length >= 200" class="p-4 font-body text-xs text-gray-500">Se muestran los 200 más comunes. Escribí más palabras para afinar.</p>
        </div>

        <div class="p-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <p class="font-body text-sm text-gray-600">{{ cat.marcados.size }} {{ cat.marcados.size === 1 ? 'elegido' : 'elegidos' }}</p>
          <div class="flex gap-2">
            <button @click="cat.abierto = false" class="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 font-body text-sm hover:border-gray-400">Cerrar</button>
            <button @click="agregarMarcados" :disabled="!cat.marcados.size || cat.guardando"
              class="px-5 py-2.5 bg-teal text-white rounded-xl font-body text-sm font-semibold hover:bg-teal/85 disabled:opacity-40">
              {{ cat.guardando ? 'Cargando…' : `Cargar ${cat.marcados.size || ''} al minimarket` }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal crear / editar -->
    <div v-if="modal.abierto" class="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div class="bg-white border border-gray-200 rounded-2xl p-8 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <h2 class="font-display text-xl font-bold text-gray-900 mb-6">
          {{ modal.modo === 'crear' ? 'Nuevo producto' : 'Editar producto' }}
        </h2>

        <div class="space-y-4">
          <!-- Nombre -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Nombre <span class="text-red-400">*</span></label>
            <input v-model="modal.form.nombre" type="text" placeholder="Gaseosa cola 500 ml"
              class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal transition-colors" />
          </div>

          <!-- Código + Código de barras -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Código <span class="text-red-400">*</span></label>
              <input v-model="modal.form.codigo" type="text" placeholder="Igual al de barras"
                class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-mono text-sm focus:outline-none focus:border-teal transition-colors" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Código de barras</label>
              <input v-model="modal.form.codigo_barras" type="text" placeholder="Escaneá el código" @change="completarDesdeCatalogo" @keydown.enter.prevent="completarDesdeCatalogo"
                class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-mono text-sm focus:outline-none focus:border-teal transition-colors" />
            </div>
          </div>

          <p v-if="modal.catalogo" class="font-body text-xs rounded-xl px-3 py-2"
             :class="modal.catalogo.tipo === 'ok' ? 'bg-oro/15 text-gray-800' : 'bg-gray-100 text-gray-600'">{{ modal.catalogo.texto }}</p>

          <!-- Categoría -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Categoría</label>
            <select v-model="modal.form.categoria_id"
              class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal transition-colors">
              <option value="">Sin categoría</option>
              <option v-for="c in categoriasLista" :key="c.id" :value="c.id">{{ c.nombre }} ({{ c.codigo }})</option>
            </select>
          </div>

          <!-- Precio + Stock (+ costo, solo admin) -->
          <div class="grid gap-3" :class="esAdmin ? 'grid-cols-3' : 'grid-cols-2'">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Precio ($)</label>
              <input v-model.number="modal.form.precio" type="number" min="0" step="0.01" placeholder="0"
                class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal transition-colors" />
            </div>
            <div v-if="esAdmin">
              <label class="block font-body text-xs text-gray-500 mb-1" title="Se actualiza solo con cada compra; acá se puede corregir">Costo ($)</label>
              <input v-model.number="modal.form.precio_costo" type="number" min="0" step="0.01" placeholder="—"
                class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal transition-colors" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">{{ modal.modo === 'crear' ? 'Stock inicial' : 'Stock' }}</label>
              <input v-model.number="modal.form.stock" type="number" min="0" placeholder="0"
                class="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal transition-colors" />
            </div>
          </div>

          <!-- Editar: si cambia el stock, se guarda como ajuste con motivo (igual que en la pantalla Stock) -->
          <div v-if="cambiaStock" class="rounded-xl border border-oro bg-oro/10 p-3 space-y-2">
            <p class="font-body text-xs text-gray-700">
              El stock pasa de <b>{{ modal.stockOriginal }}</b> a <b>{{ modal.form.stock }}</b>
              ({{ difStock > 0 ? '+' : '' }}{{ difStock }}). ¿Por qué cambia? <span class="text-red-400">*</span>
            </p>
            <div class="grid grid-cols-2 gap-2">
              <button v-for="(txt, k) in motivosAjuste" :key="k" type="button" @click="modal.motivo = k"
                class="px-3 py-2 rounded-xl border-2 text-left font-body text-xs font-semibold transition-colors"
                :class="modal.motivo === k ? 'border-teal bg-teal/10 text-teal' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'">
                {{ txt }}
              </button>
            </div>
            <input v-model="modal.observacion" type="text"
              :placeholder="modal.motivo === 'otro' ? 'Escribí qué pasó (obligatorio)' : 'Observación (opcional)'"
              class="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-800 font-body text-xs focus:outline-none focus:border-teal transition-colors" />
          </div>

          <!-- Activo -->
          <div class="flex items-center gap-3">
            <button
              @click="modal.form.activo = !modal.form.activo"
              class="w-10 h-5 rounded-full transition-all duration-300 relative flex-shrink-0"
              :class="modal.form.activo ? 'bg-teal' : 'bg-gray-100'"
            >
              <span class="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all duration-300"
                :class="modal.form.activo ? 'left-5' : 'left-0.5'"></span>
            </button>
            <span class="font-body text-sm text-gray-500">Producto activo (se puede vender)</span>
          </div>

          <!-- Imagen del producto -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Imagen del producto</label>
            <div class="flex items-center gap-4">
              <div class="w-20 h-20 rounded-xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center flex-shrink-0">
                <img v-if="modal.imagenPreview || modal.imagenActual" :src="modal.imagenPreview || modal.imagenActual" class="w-full h-full object-cover" alt="preview" />
                <span v-else class="text-gray-300 text-2xl">📷</span>
              </div>
              <label class="px-4 py-2 bg-gray-50 border border-gray-200 text-gray-600 rounded-xl font-body text-sm cursor-pointer hover:border-teal transition-colors">
                {{ modal.imagenFile ? 'Cambiar imagen' : 'Elegir imagen' }}
                <input type="file" accept="image/*" class="hidden" @change="seleccionarImagen" />
              </label>
              <button v-if="modal.imagenFile" type="button" @click="quitarImagen" class="text-xs text-red-400 hover:underline">Quitar</button>
            </div>
            <p class="text-gray-300 text-xs mt-1">JPG, PNG o WEBP · máx 5MB. Se sube sola al guardar.</p>
          </div>

          <p v-if="modal.error" class="text-red-400 text-sm font-body">{{ modal.error }}</p>
        </div>

        <div class="flex gap-3 mt-6">
          <button @click="modal.abierto = false"
            class="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 font-body text-sm hover:border-gray-400 transition-colors">
            Cancelar
          </button>
          <button @click="guardarModal" :disabled="modal.guardando"
            class="flex-1 py-3 bg-teal text-gray-800 font-body font-semibold rounded-xl hover:bg-teal/80 transition-all disabled:opacity-50">
            {{ modal.guardando ? 'Guardando...' : (modal.modo === 'crear' ? 'Crear producto' : 'Guardar cambios') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal confirmar eliminar -->
    <div v-if="eliminarModal.abierto" class="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div class="bg-white border border-red-500/30 rounded-2xl p-8 w-full max-w-sm text-center">
        <p class="text-4xl mb-4">🗑️</p>
        <h2 class="font-display text-xl font-bold text-gray-900 mb-2">Eliminar producto</h2>
        <p class="font-body text-gray-500 text-sm mb-1">¿Estás seguro que querés eliminar?</p>
        <p class="font-body text-gray-900 font-semibold mb-6">{{ eliminarModal.producto?.nombre }}</p>
        <p class="font-body text-yellow-400 text-xs mb-6">Esta acción no se puede deshacer.</p>
        <div class="flex gap-3">
          <button @click="eliminarModal.abierto = false"
            class="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 font-body text-sm hover:border-gray-400 transition-colors">
            Cancelar
          </button>
          <button @click="eliminarProducto" :disabled="eliminarModal.cargando"
            class="flex-1 py-3 bg-red-500 text-gray-800 font-body font-semibold rounded-xl hover:bg-red-600 transition-all disabled:opacity-50">
            {{ eliminarModal.cargando ? 'Eliminando...' : 'Eliminar' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <Transition name="fade">
      <div v-if="toast" class="fixed bottom-6 right-6 bg-teal text-white px-5 py-3 rounded-xl font-body text-sm shadow-xl">
        {{ toast }}
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import axios from 'axios'
import html2pdf from 'html2pdf.js'
import * as XLSX from 'xlsx'

const productos       = ref([])
// Los activos y también los desactivados: si no, un producto desactivado desaparecía y no se podía reactivar
async function traerProductos() {
  const [{ data: activos }, inactivos] = await Promise.all([
    axios.get('/api/productos?limit=5000'),
    axios.get('/api/productos/inactivos').then(r => r.data).catch(() => []),
  ])
  return [...activos, ...inactivos.map(p => ({ ...p, codigos_alt: p.codigos_alt || [] }))]
}
const verEstado = ref('activos')   // activos | inactivos | todos
const categoriasLista = ref([])
const filtroCategoria = ref('')
const busqueda        = ref('')
const toast           = ref('')

const FORM_VACIO = () => ({ nombre: '', codigo: '', codigo_barras: '', categoria_id: '', precio: 0, precio_costo: null, stock: 0, activo: true })

// Costo de compra (solo admin; no viene en las rutas públicas de productos)
const esAdmin = ['admin', 'ventas'].includes(localStorage.getItem('ceketo_rol') || 'admin')   // el cajero tiene permiso total
const costos  = ref({})
const margen  = p => { const pr = Number(p.precio); return pr ? (pr - Number(costos.value[p.id])) / pr : 0 }
async function cargarCostos() {
  if (!esAdmin) return
  try {
    const { data } = await axios.get('/api/productos/costos')
    costos.value = Object.fromEntries(data.filter(c => c.precio_costo != null).map(c => [c.id, Number(c.precio_costo)]))
  } catch { /* sin costos */ }
}

const modal = ref({ abierto: false, modo: 'crear', productoId: null, form: FORM_VACIO(), error: '', guardando: false, imagenFile: null, imagenPreview: '', imagenActual: '' })
const eliminarModal = ref({ abierto: false, producto: null, cargando: false })

// Cambiar el stock desde "Editar" = un ajuste de stock con motivo (antes el número se descartaba sin avisar)
const motivosAjuste = ref({})
const cambiaStock = computed(() => modal.value.modo === 'editar' && modal.value.form.stock !== ''
  && Number(modal.value.form.stock) !== Number(modal.value.stockOriginal))
const difStock = computed(() => Number(modal.value.form.stock) - Number(modal.value.stockOriginal))

const categoriasFiltro = computed(() => {
  const set = new Set(productos.value.map(p => p.categoria?.nombre).filter(Boolean))
  return [...set].sort()
})

// Busca por nombre o por cualquiera de sus códigos (principal, interno u otros)
const coincide = (p, q) => {
  q = q.toLowerCase()
  return p.nombre.toLowerCase().includes(q) || [p.codigo, p.codigo_barras, ...(p.codigos_alt || [])].some(c => c && c.toLowerCase().includes(q))
}
const productosFiltrados = computed(() =>
  productos.value.filter(p => {
    const matchCat  = !filtroCategoria.value || p.categoria?.nombre === filtroCategoria.value
    const matchEstado = verEstado.value === 'todos' || (verEstado.value === 'activos' ? p.activo : !p.activo)
    return matchCat && matchEstado && (!busqueda.value || coincide(p, busqueda.value))
  })
)

async function quitarCodigo(p, codigo) {
  if (!confirm(`¿Quitar el código ${codigo} de «${p.nombre}»? El lector deja de reconocerlo.`)) return
  try {
    await axios.delete(`/api/productos/${p.id}/codigos/${codigo}`)
    p.codigos_alt = p.codigos_alt.filter(c => c !== codigo)
    mostrarToast('✓ Código quitado')
  } catch (e) { mostrarToast(e.response?.data?.error || 'No se pudo quitar') }
}

function abrirModalNuevo() {
  modal.value = { abierto: true, modo: 'crear', productoId: null, form: FORM_VACIO(), error: '', guardando: false, imagenFile: null, imagenPreview: '', imagenActual: '' }
}

function abrirModalEditar(p) {
  modal.value = {
    abierto: true,
    modo: 'editar',
    productoId: p.id,
    form: {
      nombre:        p.nombre,
      codigo:        p.codigo,
      codigo_barras: p.codigo_barras || '',
      categoria_id:  p.categoria_id || '',
      precio:        parseFloat(p.precio),
      precio_costo:  costos.value[p.id] ?? null,
      stock:         p.stock,
      activo:        p.activo,
    },
    error: '',
    guardando: false,
    imagenFile: null,
    imagenPreview: '',
    imagenActual: p.imagen || '',
    stockOriginal: p.stock,
    motivo: '',
    observacion: '',
  }
}

function seleccionarImagen(event) {
  const file = event.target.files[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    modal.value.error = 'La imagen supera los 5MB'
    event.target.value = ''
    return
  }
  modal.value.error = ''
  modal.value.imagenFile = file
  modal.value.imagenPreview = URL.createObjectURL(file)
}

function quitarImagen() {
  modal.value.imagenFile = null
  modal.value.imagenPreview = ''
}

async function subirImagenCloudinary(id, file, token) {
  const form = new FormData()
  form.append('imagen', file)
  const { data } = await axios.post(`/api/uploads/producto/${id}`, form, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
  })
  return data.imagen + '?t=' + Date.now()
}

async function guardarModal() {
  modal.value.error = ''
  if (!modal.value.form.nombre.trim() || !modal.value.form.codigo.trim()) {
    modal.value.error = 'Nombre y código son obligatorios'
    return
  }
  const ajustarStock = cambiaStock.value
  if (ajustarStock) {
    const s = Number(modal.value.form.stock)
    if (!Number.isInteger(s) || s < 0) { modal.value.error = 'El stock tiene que ser un número entero, 0 o más'; return }
    if (!modal.value.motivo) { modal.value.error = 'Elegí por qué cambia el stock'; return }
    if (modal.value.motivo === 'otro' && !modal.value.observacion?.trim()) { modal.value.error = 'Con "Otro", escribí qué pasó'; return }
  }
  modal.value.guardando = true
  try {
    const token = localStorage.getItem('ceketo_token')
    const body = {
      ...modal.value.form,
      categoria_id: modal.value.form.categoria_id || null,
      codigo_barras: modal.value.form.codigo_barras || null,
    }
    if (!esAdmin) delete body.precio_costo
    else if (body.precio_costo === '' || body.precio_costo === undefined) body.precio_costo = null
    if (modal.value.modo === 'crear') {
      const { data } = await axios.post('/api/productos', body, { headers: { Authorization: `Bearer ${token}` } })
      // Si se eligió imagen, subirla automáticamente a Cloudinary
      if (modal.value.imagenFile) {
        data.imagen = await subirImagenCloudinary(data.id, modal.value.imagenFile, token)
      }
      productos.value.unshift(data)
      mostrarToast('✓ Producto creado')
    } else {
      const { stock: _stock, ...bodySinStock } = body
      await axios.put(`/api/productos/${modal.value.productoId}`, bodySinStock, { headers: { Authorization: `Bearer ${token}` } })
      // El stock va por la ruta de ajustes, así queda registrado quién lo cambió y por qué
      if (ajustarStock) {
        await axios.put(`/api/productos/${modal.value.productoId}/ajuste-stock`, {
          stock_nuevo: Number(modal.value.form.stock),
          motivo: modal.value.motivo,
          observacion: modal.value.observacion?.trim() || null,
        }, { headers: { Authorization: `Bearer ${token}` } })
      }
      // Si se eligió una imagen nueva, subirla automáticamente a Cloudinary
      if (modal.value.imagenFile) {
        await subirImagenCloudinary(modal.value.productoId, modal.value.imagenFile, token)
      }
      const idx = productos.value.findIndex(p => p.id === modal.value.productoId)
      if (idx !== -1) {
        // Recargar producto con categoría incluida
        const { data } = await axios.get(`/api/productos/${modal.value.productoId}`)
        productos.value[idx] = data
      }
      mostrarToast(ajustarStock ? '✓ Producto actualizado y stock ajustado' : '✓ Producto actualizado')
    }
    if (esAdmin) await cargarCostos()
    modal.value.abierto = false
  } catch (err) {
    modal.value.error = err.response?.data?.error || 'Error al guardar'
  } finally {
    modal.value.guardando = false
  }
}

function confirmarEliminar(p) {
  eliminarModal.value = { abierto: true, producto: p, cargando: false }
}

async function eliminarProducto() {
  eliminarModal.value.cargando = true
  try {
    const token = localStorage.getItem('ceketo_token')
    await axios.delete(`/api/productos/${eliminarModal.value.producto.id}`, { headers: { Authorization: `Bearer ${token}` } })
    productos.value = productos.value.filter(p => p.id !== eliminarModal.value.producto.id)
    eliminarModal.value.abierto = false
    mostrarToast('✓ Producto eliminado')
  } catch (err) {
    mostrarToast('✗ ' + (err.response?.data?.error || 'Error al eliminar'))
    eliminarModal.value.abierto = false
  }
}

async function toggleActivo(p) {
  try {
    const token = localStorage.getItem('ceketo_token')
    await axios.put(`/api/productos/${p.id}`, { activo: !p.activo }, { headers: { Authorization: `Bearer ${token}` } })
    p.activo = !p.activo
    mostrarToast(p.activo ? '✓ Producto activado' : '✓ Producto desactivado: lo encontrás en «Desactivados»')
  } catch { mostrarToast('✗ Error') }
}

async function uploadImagen(event, p) {
  const file = event.target.files[0]
  if (!file) return
  const form = new FormData()
  form.append('imagen', file)
  try {
    const token = localStorage.getItem('ceketo_token')
    const { data } = await axios.post(`/api/uploads/producto/${p.id}`, form, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
    })
    p.imagen = data.imagen + '?t=' + Date.now()
    mostrarToast('✓ Imagen actualizada')
  } catch { mostrarToast('✗ Error al subir imagen') }
}

function productosFiltradosExport() {
  return productosFiltrados.value
}

function descargarPDF() {
  const lista = productosFiltradosExport()
  const fecha = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
  const filas = lista.map((p, i) => {
    const stockColor = p.stock === 0 ? '#ef4444' : p.stock < 5 ? '#eab308' : '#2a9d8f'
    const bg = i % 2 === 0 ? '#ffffff' : '#f9fafb'
    return `<tr style="background:${bg}">
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb;font-family:monospace;font-size:10px">${p.codigo}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb">${p.nombre}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb;color:#555">${p.categoria?.nombre || '—'}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb;text-align:right">$${parseFloat(p.precio).toLocaleString('es-AR')}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:bold;color:${stockColor}">${p.stock}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e5e7eb;text-align:center">${p.activo ? 'Sí' : 'No'}</td>
    </tr>`
  }).join('')

  const el = document.createElement('div')
  el.style.cssText = 'font-family:Arial,sans-serif;font-size:11px;color:#111;padding:20px;width:190mm'
  el.innerHTML = `
    <h1 style="font-size:20px;font-weight:bold;margin-bottom:2px">Minimarket Parque de Príncipes — Productos</h1>
    <p style="font-size:11px;color:#666;margin-bottom:16px">Generado el ${fecha}${filtroCategoria.value ? ' · Categoría: ' + filtroCategoria.value : ''} · ${lista.length} productos</p>
    <table style="width:100%;border-collapse:collapse;font-size:11px">
      <thead><tr style="background:#2a9d8f;color:white">
        <th style="padding:7px 8px;text-align:left">Código</th>
        <th style="padding:7px 8px;text-align:left">Nombre</th>
        <th style="padding:7px 8px;text-align:left">Categoría</th>
        <th style="padding:7px 8px;text-align:right">Precio</th>
        <th style="padding:7px 8px;text-align:right">Stock</th>
        <th style="padding:7px 8px;text-align:center">Activo</th>
      </tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <p style="margin-top:16px;font-size:10px;color:#999;text-align:right">Minimarket Parque de Príncipes</p>
  `
  document.body.appendChild(el)
  html2pdf().set({
    margin: [8, 8, 8, 8],
    filename: `productos-minimarket-${fecha.replace(/\//g, '-')}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, logging: false },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
  }).from(el).save().then(() => document.body.removeChild(el))
}

function descargarExcel() {
  const lista = productosFiltradosExport()
  const fecha = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
  const filas = lista.map(p => ({
    'Código':     p.codigo,
    'Nombre':     p.nombre,
    'Categoría':  p.categoria?.nombre || '—',
    'Precio ($)': parseFloat(p.precio),
    'Stock':      p.stock,
    'Estado':     p.stock === 0 ? 'Sin stock' : p.stock < 5 ? 'Stock bajo' : 'OK',
    'Activo':     p.activo ? 'Sí' : 'No',
  }))
  const ws = XLSX.utils.json_to_sheet(filas)
  ws['!cols'] = [{ wch: 12 }, { wch: 35 }, { wch: 18 }, { wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 7 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Productos')
  XLSX.writeFile(wb, `productos-minimarket-${fecha.replace(/\//g, '-')}.xlsx`)
}

// Escanear en "Nuevo producto": completa nombre, código, precio sugerido y categoría desde el catálogo
async function completarDesdeCatalogo() {
  const ean = String(modal.value.form.codigo_barras || '').replace(/\D/g, '')
  modal.value.catalogo = null
  if (ean.length < 8) return
  try {
    const { data } = await axios.get(`/api/catalogo/ean/${ean}`)
    if (data.producto) {
      modal.value.catalogo = { tipo: 'info', texto: `Ya está cargado como "${data.producto.nombre}".` }
      return
    }
    const c = data.catalogo
    const f = modal.value.form
    if (!f.nombre) f.nombre = c.descripcion
    if (!f.codigo) f.codigo = c.ean
    if (!Number(f.precio) && c.precio_sugerido) f.precio = c.precio_sugerido
    const cat = categoriasLista.value.find(x => x.nombre === c.categoria)
    if (cat && !f.categoria_id) f.categoria_id = cat.id
    modal.value.catalogo = { tipo: 'ok', texto: `Encontrado en el catálogo: ${c.descripcion}${c.precio_ref_sgo ? ` · en Santiago se vende a $${c.precio_ref_sgo.toLocaleString('es-AR')}` : ''}.` }
  } catch {
    modal.value.catalogo = { tipo: 'info', texto: 'No está en el catálogo: completalo a mano.' }
  }
}

// ── Agregar desde el catálogo: buscar, marcar y cargar de una vez ──
const cat = ref({ abierto: false, q: '', rubro: '', soloNuevos: true, rubros: [], resultados: [], marcados: new Set(), cargando: false, guardando: false })
const catBuscarRef = ref(null)
let timerCat = null
let pedidoCat = 0

async function abrirCatalogo() {
  cat.value.abierto = true
  nextTick(() => catBuscarRef.value?.focus())
  if (!cat.value.rubros.length) {
    try { cat.value.rubros = (await axios.get('/api/catalogo/rubros')).data } catch { /* sin filtros por rubro */ }
  }
}
function buscarCatalogo() {
  clearTimeout(timerCat)
  const c = cat.value
  if (!c.q.trim() && !c.rubro) { c.resultados = []; return }
  const n = ++pedidoCat
  c.cargando = true
  timerCat = setTimeout(async () => {
    try {
      const { data } = await axios.get('/api/catalogo', { params: { q: c.q.trim() || undefined, categoria: c.rubro || undefined, sin_cargar: c.soloNuevos ? 1 : undefined, limite: 200 } })
      if (n === pedidoCat) c.resultados = data
    } catch { if (n === pedidoCat) c.resultados = [] }
    finally { if (n === pedidoCat) c.cargando = false }
  }, 250)
}
const libres = computed(() => cat.value.resultados.filter(c => !c.cargado))
const todosMarcados = computed(() => libres.value.length > 0 && libres.value.every(c => cat.value.marcados.has(c.ean)))
function alternarMarca(ean) {
  const m = cat.value.marcados
  m.has(ean) ? m.delete(ean) : m.add(ean)
}
function marcarTodos(si) {
  for (const c of libres.value) si ? cat.value.marcados.add(c.ean) : cat.value.marcados.delete(c.ean)
}
async function agregarMarcados() {
  const c = cat.value
  if (!c.marcados.size) return
  c.guardando = true
  try {
    const eans = [...c.marcados]
    const { data } = await axios.post('/api/catalogo/precargar', { eans })
    const [prods, { data: cats }] = await Promise.all([traerProductos(), axios.get('/api/categorias')])
    productos.value = prods
    categoriasLista.value = cats
    for (const r of c.resultados) if (c.marcados.has(r.ean)) r.cargado = true
    c.marcados.clear()
    mostrarToast(`✓ Se cargaron ${data.creados} producto(s). Revisales el precio y cargales el stock.`)
  } catch (e) {
    mostrarToast(e.response?.data?.error || 'No se pudieron cargar')
  } finally { c.guardando = false }
}

async function precargarSurtido() {
  if (!confirm('Se van a dar de alta, con stock 0, unos 1.800 productos: todas las presentaciones de las marcas más vendidas de cada rubro (bebidas, golosinas, snacks, almacén, lácteos, asado…). Los que ya están no se tocan. ¿Seguimos?')) return
  try {
    const { data } = await axios.post('/api/catalogo/precargar', {})
    const [prods, { data: cats }] = await Promise.all([traerProductos(), axios.get('/api/categorias')])
    productos.value = prods
    categoriasLista.value = cats
    mostrarToast(data.creados ? `Se agregaron ${data.creados} productos. Ahora cargales el stock.` : 'El surtido ya estaba cargado.')
  } catch (e) {
    mostrarToast(e.response?.data?.error || 'No se pudo precargar')
  }
}

function mostrarToast(msg) {
  toast.value = msg
  setTimeout(() => { toast.value = '' }, 3000)
}

onMounted(async () => {
  const [prods, { data: cats }] = await Promise.all([
    traerProductos(),
    axios.get('/api/categorias'),
  ])
  productos.value      = prods
  categoriasLista.value = cats
  cargarCostos()
  axios.get('/api/productos/motivos-ajuste', { headers: { Authorization: `Bearer ${localStorage.getItem('ceketo_token')}` } })
    .then(r => { motivosAjuste.value = r.data }).catch(() => {})
})
</script>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.3s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
