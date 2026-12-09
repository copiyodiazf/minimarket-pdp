<template>
  <div class="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">

    <!-- Sin caja abierta no se cobra: cada venta entra en la caja del cajero -->
    <div v-if="cajaAbierta === false" role="alert"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-3">
      <p class="font-body text-sm text-amber-900"><b>No tenés la caja abierta.</b> Para cobrar, abrila primero: lo que cobres va a quedar en tu caja.</p>
      <RouterLink to="/admin/caja" class="px-4 py-2 rounded-xl bg-amber-500 text-white font-body text-sm font-semibold hover:bg-amber-600">Abrir mi caja →</RouterLink>
    </div>

    <!-- ══ Arriba: opciones ══ -->
    <header class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div class="min-w-0">
        <h1 class="font-display text-2xl sm:text-3xl font-bold text-gray-900">Caja</h1>
        <p class="font-body text-sm text-gray-500 first-letter:uppercase">{{ fechaHoyLarga }}<template v-if="usuario"> · {{ usuario }}</template></p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <!-- Ventas en espera -->
        <div class="relative">
          <button @click="verEspera = !verEspera" :class="[OPCION, enEspera.length ? 'border-oro bg-oro/20 text-gray-900' : '']" :aria-expanded="verEspera">
            ⏸ En espera<b v-if="enEspera.length" class="ml-1">({{ enEspera.length }})</b>
          </button>
          <div v-if="verEspera" class="fixed inset-0 z-20" @click="verEspera = false"></div>
          <div v-if="verEspera" class="absolute right-0 top-full mt-2 z-30 w-80 max-w-[calc(100vw-2rem)] bg-white border border-gray-200 rounded-xl shadow-lg p-2">
            <p v-if="!enEspera.length" class="p-3 font-body text-sm text-gray-500">
              No hay ventas en espera. Con <kbd :class="KBD">F8</kbd> guardás la venta actual para atender a otro cliente y después la retomás.
            </p>
            <div v-for="e in enEspera" :key="e.id" class="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-50">
              <div class="flex-1 min-w-0">
                <p class="font-body text-sm font-semibold text-gray-900">{{ formatHora(e.hora) }} · {{ pesos(e.total) }}</p>
                <p class="font-body text-xs text-gray-500 truncate">{{ e.items.length }} producto(s): {{ e.items.map(i => i.nombre).join(', ') }}</p>
              </div>
              <button @click="retomar(e)" class="px-3 py-1.5 bg-teal text-white rounded-lg font-body text-xs font-semibold hover:bg-teal/85">Retomar</button>
              <button @click="descartarEspera(e)" class="w-8 h-8 text-gray-400 hover:text-red-500" :aria-label="`Descartar la venta en espera de las ${formatHora(e.hora)}`">✕</button>
            </div>
          </div>
        </div>

        <button @click="alternarHistorial" :class="[OPCION, verHistorial ? 'border-teal text-teal' : '']">
          📋 Ventas de hoy <b class="tabular-nums">{{ resumenHoy.cantidad }}</b> · <span class="tabular-nums">{{ pesos(resumenHoy.total) }}</span>
        </button>

        <button v-if="ultimaVenta && !ventaOk" @click="imprimirTicket" :class="OPCION" title="Volver a imprimir el ticket de la última venta">
          🖨️ Ticket #{{ ultimaVenta.id }}
        </button>

        <button @click="sonido = !sonido" :class="OPCION" :title="sonido ? 'Sonido al escanear: prendido' : 'Sonido al escanear: apagado'" :aria-label="sonido ? 'Apagar el sonido' : 'Prender el sonido'">
          {{ sonido ? '🔊' : '🔇' }}
        </button>

        <button v-if="!impresoraConectada" @click="conectar" :class="OPCION">🖨️ Conectar impresora</button>
        <template v-else>
          <span :class="[OPCION, 'border-teal/40 text-teal cursor-default']">🖨️ Impresora lista</span>
          <label class="flex items-center gap-1.5 font-body text-xs text-gray-600 cursor-pointer select-none">
            <input v-model="autoImprimir" type="checkbox" class="accent-[#2F3172]" /> Imprimir al cobrar
          </label>
        </template>
      </div>
      <p v-if="impresoraError" class="w-full text-red-500 text-xs font-body">{{ impresoraError }}</p>
    </header>

    <!-- Venta recién cobrada: el vuelto bien a la vista -->
    <div v-if="ventaOk" class="mb-4 rounded-2xl border-2 border-teal bg-teal/5 p-4 flex flex-wrap items-center gap-x-6 gap-y-2" role="status">
      <p class="font-display text-lg font-bold text-teal">✓ Venta #{{ ventaOk.id }} cobrada</p>
      <p class="font-body text-gray-700">Total <b class="tabular-nums">{{ pesos(ventaOk.total) }}</b> ·
        <template v-if="ventaOk.metodo2"><span class="tabular-nums">{{ metodoLabel(ventaOk.metodo) }} {{ pesos(ventaOk.monto1) }} + {{ metodoLabel(ventaOk.metodo2) }} {{ pesos(ventaOk.monto2) }}</span></template>
        <template v-else>{{ metodoLabel(ventaOk.metodo) }}</template></p>
      <p v-if="ventaOk.vuelto > 0" class="font-body text-gray-900">Vuelto <b class="font-display text-2xl tabular-nums">{{ pesos(ventaOk.vuelto) }}</b></p>
      <div class="flex gap-2 sm:ml-auto">
        <button @click="imprimirTicket" class="px-4 py-2 bg-white border border-teal/40 text-teal rounded-xl font-body text-sm font-semibold hover:bg-teal/5">🖨️ Imprimir ticket</button>
        <button @click="ventaOk = null" class="w-9 h-9 text-gray-400 hover:text-gray-700" aria-label="Cerrar aviso">✕</button>
      </div>
    </div>

    <!-- ══ Carga de productos: lector o búsqueda ══ -->
    <section class="bg-white border border-gray-200 rounded-2xl p-3 sm:p-4 mb-4">
      <div class="flex gap-2 sm:gap-3">
        <div class="flex-1 min-w-0 relative">
          <label for="caja-buscar" class="block font-body text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1">
            <span class="sm:hidden">Producto</span><span class="hidden sm:inline">Código de barras o nombre del producto</span>
          </label>
          <input
            id="caja-buscar" ref="busquedaRef" v-model="busqueda"
            type="text" autocomplete="off" spellcheck="false"
            :placeholder="pantallaChica ? 'Escaneá o buscá' : 'Escaneá el código o escribí el nombre'"
            role="combobox" aria-controls="caja-sugerencias" :aria-expanded="mostrarSugerencias"
            :aria-activedescendant="mostrarSugerencias ? `sug-${resaltado}` : undefined"
            @input="alEscribir" @keydown="teclaBusqueda"
            @focus="buscadorConFoco = true" @blur="buscadorConFoco = false"
            class="w-full h-12 sm:h-14 px-4 font-body text-base sm:text-lg rounded-xl bg-white border-2 border-teal/30 text-gray-900
                   placeholder:text-gray-400 focus:outline-none focus:border-teal"
          />
          <ul v-if="mostrarSugerencias" id="caja-sugerencias" role="listbox"
              class="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden max-h-[60vh] overflow-y-auto">
            <template v-for="(o, i) in opciones" :key="o.clave">
              <li v-if="o.tipo === 'catalogo' && (i === 0 || opciones[i - 1].tipo !== 'catalogo')" role="presentation"
                  class="px-4 pt-2.5 pb-1 bg-gray-50 border-t border-gray-200 font-body text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                En el catálogo, todavía sin cargar
              </li>
              <li
                :id="`sug-${i}`" role="option" :aria-selected="i === resaltado"
                @mousedown.prevent="elegirOpcion(o)" @mouseenter="resaltado = i"
                class="flex items-center gap-3 px-4 py-2.5 cursor-pointer font-body"
                :class="i === resaltado ? 'bg-teal text-white' : 'text-gray-900'"
              >
                <span class="flex-1 min-w-0">
                  <span class="block text-sm font-medium truncate">{{ o.tipo === 'producto' ? o.p.nombre : o.c.descripcion }}</span>
                  <span class="block text-xs font-mono" :class="i === resaltado ? 'text-white/80' : 'text-gray-500'">
                    <template v-if="o.tipo === 'producto'">{{ o.p.codigo_barras || o.p.codigo }} · stock {{ o.p.stock }}</template>
                    <template v-else>{{ o.c.ean }}<span class="font-body"> · ＋ dar de alta</span></template>
                  </span>
                </span>
                <span class="text-sm font-semibold tabular-nums whitespace-nowrap">
                  <template v-if="o.tipo === 'producto'">{{ pesos(o.p.precio) }}</template>
                  <template v-else-if="o.c.precio_sugerido"><span class="font-normal text-xs opacity-80">ref. </span>{{ pesos(o.c.precio_sugerido) }}</template>
                </span>
              </li>
            </template>
          </ul>
        </div>
        <button
          @click="confirmarEntrada" aria-label="Agregar"
          class="self-end h-12 sm:h-14 w-12 sm:w-auto sm:px-6 bg-teal text-white rounded-xl font-body text-xl sm:text-base font-semibold hover:bg-teal/85 transition-colors"
        ><span class="sm:hidden" aria-hidden="true">＋</span><span class="hidden sm:inline">Agregar</span></button>
      </div>

      <p v-if="aviso" class="mt-2 font-body text-sm" :class="aviso.tipo === 'error' ? 'text-red-600' : 'text-gray-600'" role="alert">{{ aviso.texto }}</p>

      <!-- No está cargado pero figura en el catálogo de códigos de barras -->
      <div v-if="altaCatalogo" class="mt-3 bg-oro/15 border border-oro rounded-xl p-4">
        <p class="font-body text-xs text-gray-600 mb-1">No está cargado. En el catálogo figura como:</p>
        <p class="font-body text-sm font-semibold text-gray-900">{{ altaCatalogo.descripcion }}</p>
        <p class="font-body text-xs text-gray-600 mb-3">
          {{ altaCatalogo.ean }} · {{ altaCatalogo.categoria || 'Sin categoría' }}
          <span v-if="altaCatalogo.precio_ref_sgo"> · en Santiago se vende a {{ pesos(altaCatalogo.precio_ref_sgo) }}</span>
        </p>
        <template v-if="esAdmin">
          <!-- Mismo nombre y marca que uno ya cargado: casi seguro es el mismo con otro código de fábrica -->
          <div v-if="altaCatalogo.parecido" class="mb-3 rounded-xl bg-white border border-teal/40 p-3">
            <p class="font-body text-sm text-gray-900">
              ¿Es el mismo producto que <b>«{{ altaCatalogo.parecido.nombre }}»</b>, que ya está cargado con otro código?
            </p>
            <p class="font-body text-xs text-gray-600 mt-0.5">Pasa cuando la fábrica cambia el código: se asocia este código al que ya tenés y no se duplica.</p>
            <div class="flex flex-wrap gap-2 mt-2">
              <button @click="esElMismo" :disabled="altaCatalogo.guardando"
                class="px-4 py-2 bg-teal text-white rounded-xl font-body text-sm font-semibold hover:bg-teal/85 disabled:opacity-50">Sí, es el mismo</button>
              <button @click="altaCatalogo.parecido = null"
                class="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 font-body text-sm hover:border-gray-500">No, es otro</button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 max-w-md">
            <div>
              <label for="alta-precio" class="block font-body text-xs text-gray-600 mb-1">Precio de venta</label>
              <input id="alta-precio" ref="altaPrecioRef" v-model.number="altaCatalogo.precio" type="number" min="0" step="10"
                @keydown.enter.prevent="darDeAltaYAgregar"
                class="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-900 font-body text-sm focus:outline-none focus:border-teal" />
            </div>
            <div>
              <label for="alta-stock" class="block font-body text-xs text-gray-600 mb-1">¿Cuántas hay?</label>
              <input id="alta-stock" v-model.number="altaCatalogo.stock" type="number" min="1"
                @keydown.enter.prevent="darDeAltaYAgregar"
                class="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-900 font-body text-sm focus:outline-none focus:border-teal" />
            </div>
          </div>
          <div class="flex flex-wrap gap-2 mt-3">
            <button @click="darDeAltaYAgregar" :disabled="altaCatalogo.guardando"
              class="px-4 py-2 bg-teal text-white rounded-xl font-body text-sm font-semibold hover:bg-teal/85 disabled:opacity-50">
              {{ altaCatalogo.guardando ? 'Guardando…' : 'Dar de alta y agregar a la venta' }}</button>
            <button @click="cerrarAlta" class="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 font-body text-sm hover:border-gray-400">Cancelar</button>
          </div>
          <p v-if="altaCatalogo.error" class="text-red-600 text-xs mt-2 font-body">{{ altaCatalogo.error }}</p>
        </template>
        <div v-else class="flex flex-wrap items-center gap-3">
          <p class="font-body text-sm text-gray-800">Pedile al encargado que lo dé de alta para poder venderlo.</p>
          <button @click="cerrarAlta" class="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 font-body text-xs">Entendido</button>
        </div>
      </div>

      <!-- Código que no está en ninguna base: ¿es un producto que ya tenemos con otro código? -->
      <div v-if="asociar" class="mt-3 bg-gray-50 border border-gray-300 rounded-xl p-4">
        <p class="font-body text-sm text-gray-900"><b>No encontramos el código {{ asociar.codigo }}</b> en tus productos ni en el catálogo.</p>
        <p class="font-body text-xs text-gray-600 mb-2">¿Es un producto que ya tenés cargado con otro código? Buscalo y queda asociado: la próxima vez el lector lo reconoce solo.</p>
        <input ref="asociarRef" v-model="asociar.q" type="text" autocomplete="off" placeholder="Escribí el nombre: «levite pomelo», «alfajor guaymallen»…"
          aria-label="Buscar el producto para asociar el código"
          @keydown.enter.prevent="asociarOpciones[0] && asociarA(asociarOpciones[0])" @keydown.esc.prevent="cerrarAsociar"
          class="w-full max-w-xl px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-900 font-body text-sm focus:outline-none focus:border-teal" />
        <ul v-if="asociarOpciones.length" class="mt-2 max-w-xl divide-y divide-gray-100 bg-white border border-gray-200 rounded-xl overflow-hidden">
          <li v-for="p in asociarOpciones" :key="p.id">
            <button @click="asociarA(p)" :disabled="asociar.guardando"
              class="w-full flex items-center gap-3 px-3 py-2 text-left font-body text-sm hover:bg-teal/5 disabled:opacity-50">
              <span class="flex-1 min-w-0 truncate text-gray-900">{{ p.nombre }}</span>
              <span class="text-xs text-teal font-semibold whitespace-nowrap">Es este</span>
            </button>
          </li>
        </ul>
        <div class="flex flex-wrap items-center gap-3 mt-3">
          <button @click="cerrarAsociar" class="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 font-body text-xs">No es ninguno</button>
          <span class="font-body text-xs text-gray-500">Si es un producto nuevo, cargalo en Productos → «Nuevo producto».</span>
        </div>
        <p v-if="asociar.error" class="text-red-600 text-xs mt-2 font-body">{{ asociar.error }}</p>
      </div>

      <!-- Más vendidos: para lo que no tiene código (hielo, carbón, pan…) -->
      <div v-if="rapidos.length" class="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
        <span class="font-body text-xs text-gray-500 shrink-0">Más vendidos:</span>
        <button
          v-for="p in rapidos" :key="p.id"
          @click="agregarAlCarrito(p, 1)"
          class="shrink-0 px-3 py-1.5 rounded-full border border-gray-200 bg-gray-50 font-body text-xs text-gray-800 hover:border-teal hover:text-teal whitespace-nowrap"
        >{{ p.nombre }} · {{ pesos(p.precio) }}</button>
      </div>

      <p class="hidden md:flex flex-wrap gap-x-5 gap-y-1 mt-3 font-body text-xs text-gray-500">
        <span><kbd :class="KBD">F2</kbd> Buscar</span>
        <span>El código entra solo y el cursor pasa a la cantidad: <kbd :class="KBD">Enter</kbd> vuelve acá</span>
        <span>Buscador vacío + <kbd :class="KBD">Enter</kbd> → Dinero recibido</span>
        <span><kbd :class="KBD">F4</kbd> Cantidad</span>
        <span><kbd :class="KBD">3*</kbd> antes del código = 3 unidades</span>
        <span><kbd :class="KBD">↑</kbd><kbd :class="KBD">↓</kbd> Elegir</span>
        <span><kbd :class="KBD">F6</kbd> Descuento</span>
        <span><kbd :class="KBD">F8</kbd> En espera</span>
        <span><kbd :class="KBD">F9</kbd> Cobrar</span>
        <span><kbd :class="KBD">Esc</kbd> Cancelar</span>
      </p>
    </section>

    <!-- ══ Abajo: la venta, como una factura ══ -->
    <section class="bg-white border border-gray-200 rounded-2xl overflow-hidden" aria-labelledby="titulo-venta">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-gray-200 bg-gray-50">
        <h2 id="titulo-venta" class="font-display font-semibold text-gray-900">Venta en curso</h2>
        <div class="flex flex-wrap items-center gap-2">
          <button @click="ponerEnEspera" :disabled="!carrito.length"
            class="px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-body text-xs sm:text-sm text-gray-700 hover:border-oro disabled:opacity-40 disabled:cursor-not-allowed">
            ⏸ Dejar en espera</button>
          <template v-if="!confirmarVaciar">
            <button @click="confirmarVaciar = true" :disabled="!carrito.length"
              class="px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-body text-xs sm:text-sm text-gray-700 hover:border-red-300 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed">
              🗑 Vaciar</button>
          </template>
          <template v-else>
            <span class="font-body text-xs sm:text-sm text-gray-700">¿Vaciar la venta?</span>
            <button @click="vaciar" class="px-3 py-1.5 rounded-lg bg-red-600 text-white font-body text-xs sm:text-sm font-semibold">Sí, vaciar</button>
            <button @click="confirmarVaciar = false" class="px-3 py-1.5 rounded-lg border border-gray-300 bg-white font-body text-xs sm:text-sm text-gray-700">No</button>
          </template>
        </div>
      </div>

      <div ref="tablaRef" class="overflow-y-auto max-h-[55vh] min-h-[13rem]">
        <table class="w-full font-body text-sm">
          <thead class="sticky top-0 z-10 bg-white shadow-[0_1px_0_#e5e7eb]">
            <tr class="text-left text-[11px] uppercase tracking-wide text-gray-500">
              <th scope="col" class="py-2.5 pl-5 pr-2 w-12 font-semibold hidden sm:table-cell">#</th>
              <th scope="col" class="py-2.5 px-2 w-40 font-semibold hidden md:table-cell">Código</th>
              <th scope="col" class="py-2.5 pl-3 sm:pl-2 pr-2 font-semibold">Descripción</th>
              <th scope="col" class="py-2.5 px-1 sm:px-2 sm:w-40 font-semibold text-center">Cant.</th>
              <th scope="col" class="py-2.5 px-2 w-32 font-semibold text-right hidden sm:table-cell">P. unitario</th>
              <th scope="col" class="py-2.5 px-2 sm:w-32 font-semibold text-right">Total</th>
              <th scope="col" class="py-2.5 pr-2 sm:pr-3 w-8 sm:w-10"><span class="sr-only">Quitar</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!carrito.length">
              <td colspan="7" class="py-14 text-center text-gray-400">
                <p class="text-4xl mb-2" aria-hidden="true">🛒</p>
                <p>Escaneá un producto o buscalo por el nombre para empezar.</p>
              </td>
            </tr>
            <template v-for="(item, i) in carrito" :key="item.producto_id">
              <tr :data-pid="item.producto_id" class="border-t border-gray-100"
                  :class="item.producto_id === ultimoAgregado ? 'bg-oro/15' : (i % 2 ? 'bg-gray-50/60' : '')">
                <td class="py-2 pl-5 pr-2 text-gray-400 tabular-nums hidden sm:table-cell">{{ i + 1 }}</td>
                <td class="py-2 px-2 font-mono text-xs text-gray-500 whitespace-nowrap hidden md:table-cell">{{ item.codigo }}</td>
                <td class="py-2 pl-3 sm:pl-2 pr-2">
                  <p class="text-gray-900 leading-tight">{{ item.nombre }}</p>
                  <p class="md:hidden text-[11px] text-gray-500 font-mono break-all">{{ item.codigo }}</p>
                  <p class="sm:hidden text-[11px] text-gray-600 tabular-nums">{{ pesos(item.precio) }} c/u</p>
                  <!-- Se vende igual: solo avisa que falta cargar la compra -->
                  <p v-if="faltaStock(item)" class="text-[11px] text-amber-800">
                    Stock cargado: {{ stockDe(item) }} · queda en {{ stockDe(item) - item.cantidad }}
                  </p>
                </td>
                <td class="py-2 px-1 sm:px-2">
                  <div class="flex items-center justify-center gap-1">
                    <button @click="cambiarCantidad(item, -1)" :disabled="item.cantidad <= 1"
                      class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-gray-200 text-gray-600 hover:border-teal hover:text-teal disabled:opacity-30"
                      :aria-label="`Una menos de ${item.nombre}`">−</button>
                    <input v-model.number="item.cantidad" type="number" min="1" inputmode="numeric" :data-cant="item.producto_id"
                      @change="normalizarCantidad(item)" @focus="alEnfocarCantidad(item, $event)" @input="alEscribirCantidad(item, $event)"
                      @keydown.enter.prevent="terminarCantidad(item)" @keydown.esc.prevent="terminarCantidad(item)"
                      class="w-12 sm:w-14 h-7 sm:h-8 text-center rounded-lg border border-gray-200 bg-white tabular-nums focus:outline-none focus:border-teal focus:ring-2 focus:ring-oro
                             [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      :aria-label="`Cantidad de ${item.nombre}`" />
                    <button @click="cambiarCantidad(item, 1)"
                      class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-gray-200 text-gray-600 hover:border-teal hover:text-teal"
                      :aria-label="`Una más de ${item.nombre}`">+</button>
                  </div>
                </td>
                <td class="py-2 px-2 text-right whitespace-nowrap hidden sm:table-cell">
                  <input v-if="esAdmin" v-model.number="item.precio" type="number" min="0" step="10"
                    @keydown.enter.prevent="enfocarBusqueda"
                    class="w-24 h-8 px-2 text-right rounded-lg border border-gray-200 bg-white tabular-nums focus:outline-none focus:border-teal"
                    :aria-label="`Precio unitario de ${item.nombre}`" />
                  <span v-else class="tabular-nums text-gray-800">{{ pesos(item.precio) }}</span>
                  <p v-if="Number(item.precio) !== item.precio_lista && item.precio_lista > 0" class="text-[11px] text-gray-400 line-through tabular-nums">{{ pesos(item.precio_lista) }}</p>
                </td>
                <td class="py-2 px-2 text-right font-semibold text-gray-900 tabular-nums whitespace-nowrap">{{ pesos(lineaTotal(item)) }}</td>
                <td class="py-2 pr-2 sm:pr-3 text-right">
                  <button @click="quitar(i)" class="w-8 h-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50" :aria-label="`Quitar ${item.nombre}`">✕</button>
                </td>
              </tr>

              <!-- Sin precio no se puede vender: el admin lo pone acá mismo, el cajero avisa -->
              <tr v-if="problemaDe(item)" class="bg-red-50">
                <td colspan="7" class="px-3 sm:px-5 py-2.5">
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    <span class="text-red-700 font-medium">⚠️ {{ item.nombre }} no tiene precio.</span>
                    <template v-if="esAdmin">
                      <label :for="`fix-precio-${item.producto_id}`" class="text-gray-700">Precio de venta</label>
                      <input :id="`fix-precio-${item.producto_id}`" v-model.number="arreglo(item).precio" type="number" min="1" step="10"
                        @keydown.enter.prevent="guardarPrecio(item)"
                        class="w-28 h-8 px-2 text-right rounded-lg border border-red-200 bg-white tabular-nums focus:outline-none focus:border-teal" />
                      <button @click="guardarPrecio(item)" :disabled="arreglo(item).guardando"
                        class="px-3 h-8 rounded-lg bg-teal text-white text-xs font-semibold disabled:opacity-50">Guardar precio</button>
                    </template>
                    <span v-else class="text-gray-700">Pedile al encargado que le ponga precio.</span>
                    <span v-if="arreglo(item).error" class="text-red-700 text-xs w-full">{{ arreglo(item).error }}</span>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- Subtotal, descuento y total -->
      <div class="border-t-2 border-gray-200 grid gap-4 p-4 sm:p-5 lg:grid-cols-[1fr_minmax(20rem,26rem)] lg:items-end">
        <div class="font-body text-sm text-gray-600 space-y-1 order-2 lg:order-1">
          <p v-if="carrito.length">{{ carrito.length }} {{ carrito.length === 1 ? 'producto' : 'productos' }} · {{ unidades }} {{ unidades === 1 ? 'unidad' : 'unidades' }}</p>
          <p v-if="hayProblemas" class="text-red-700 font-medium">Hay productos sin precio: ponéselo arriba para poder cobrar.</p>
        </div>
        <div class="order-1 lg:order-2">
          <dl class="font-body space-y-1.5">
            <div class="flex justify-between gap-4 text-gray-700">
              <dt>Subtotal</dt><dd class="tabular-nums">{{ pesos(subtotal) }}</dd>
            </div>
            <div class="flex justify-between items-center gap-4 text-gray-700">
              <dt class="flex items-center gap-2">
                <label for="caja-desc">Descuento</label>
                <span class="relative">
                  <input id="caja-desc" ref="descuentoRef" v-model.number="descuentoPct" type="number" min="0" max="100"
                    @change="normalizarDescuento" @focus="$event.target.select()" @keydown.enter.prevent="enfocarBusqueda"
                    class="w-16 h-8 pl-2 pr-6 text-right rounded-lg border border-gray-200 bg-white tabular-nums focus:outline-none focus:border-teal" />
                  <span class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none">%</span>
                </span>
              </dt>
              <dd class="tabular-nums" :class="montoDescuento > 0 ? 'text-red-700' : 'text-gray-400'">− {{ pesos(montoDescuento) }}</dd>
            </div>
            <div class="flex justify-between items-baseline gap-4 pt-2 border-t border-gray-200">
              <dt class="font-display text-lg font-bold text-gray-900">TOTAL</dt>
              <dd class="font-display text-3xl sm:text-4xl font-bold text-teal tabular-nums">{{ pesos(totalFinal) }}</dd>
            </div>
          </dl>

          <!-- Efectivo: Enter con el buscador vacío trae el cursor acá; Enter de nuevo cobra -->
          <div class="mt-3 rounded-xl border-2 p-3 transition-colors"
               :class="pagaConFoco ? 'border-oro bg-oro/10' : 'border-gray-200 bg-gray-50'">
            <div class="flex items-center justify-between gap-3">
              <label for="caja-recibido" class="font-body font-semibold text-gray-900">💵 Dinero recibido</label>
              <input id="caja-recibido" ref="pagaConRef" :value="miles(pagaCon)" type="text" inputmode="numeric" autocomplete="off" placeholder="0"
                :disabled="!carrito.length"
                @focus="pagaConFoco = true; $event.target.select()" @blur="pagaConFoco = false" @input="alEscribirPagaCon"
                @keydown.enter.prevent="cobrarEfectivo" @keydown.esc.prevent="enfocarBusqueda"
                class="w-36 sm:w-40 h-11 px-3 text-right text-xl font-semibold tabular-nums rounded-xl bg-white border border-gray-300 text-gray-900
                       focus:outline-none focus:border-teal focus:ring-2 focus:ring-oro disabled:opacity-50" />
            </div>
            <div v-if="carrito.length && totalFinal > 0" class="flex flex-wrap justify-end gap-1.5 mt-2">
              <button v-for="b in billetes" :key="b" type="button" @click="pagaCon = b; pagaConRef?.focus()"
                class="px-2.5 py-1 rounded-lg bg-white border border-gray-300 font-body text-xs text-gray-800 hover:border-teal tabular-nums">
                {{ b === totalFinal ? 'Justo' : pesos(b) }}</button>
            </div>
            <div v-if="pagaConNum > 0" class="flex justify-between items-baseline mt-2" role="status" aria-live="polite">
              <span class="font-body text-gray-700">{{ vueltoCaja >= 0 ? 'Vuelto' : 'Faltan' }}</span>
              <span class="font-display text-3xl font-bold tabular-nums" :class="vueltoCaja >= 0 ? 'text-teal' : 'text-red-600'">{{ pesos(Math.abs(vueltoCaja)) }}</span>
            </div>
            <!-- Paga una parte en efectivo y el resto por transferencia -->
            <button v-if="faltaResto" ref="restoRef" type="button" @click="restoConTransferencia(pagaConNum)"
              class="mt-2 w-full py-2 rounded-xl border-2 border-teal bg-white text-teal font-body text-sm font-semibold hover:bg-teal/10 tabular-nums">
              🏦 Cobrar el resto ({{ pesos(-vueltoCaja) }}) con transferencia
            </button>
            <p class="font-body text-[11px] text-gray-500 mt-1.5">
              <kbd :class="KBD">Enter</kbd> cobra en efectivo · vacío + <kbd :class="KBD">Enter</kbd>: otras formas de pago
            </p>
            <p v-if="ventaErr && !modalCobro" class="text-red-600 text-sm font-body mt-1" role="alert">{{ ventaErr }}</p>
          </div>
          <button
            @click="abrirCobro" :disabled="!puedeCobrar"
            class="mt-4 w-full py-4 bg-oro text-gray-900 font-body font-bold text-lg rounded-xl hover:brightness-95 transition
                   disabled:opacity-40 disabled:cursor-not-allowed"
          >💵 Cobrar <kbd :class="[KBD, 'ml-1 hidden sm:inline-block bg-white/60 border-gray-900/20']">F9</kbd></button>
        </div>
      </div>
    </section>

    <!-- ══ Ventas del día ══ -->
    <section v-if="verHistorial" ref="historialRef" class="mt-6 bg-white border border-gray-200 rounded-2xl p-4 sm:p-6">
      <div class="flex items-center justify-between flex-wrap gap-3 mb-5">
        <h2 class="font-display text-lg font-semibold text-gray-900">
          Ventas — {{ filtroFechaLabel }}
          <span class="text-sm font-body text-gray-500 ml-2">({{ historialVentas.length }})</span>
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <input v-model="filtroFecha" type="date" @change="cargarHistorial" aria-label="Fecha"
            class="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal" />
          <button v-if="filtroFecha !== hoy()" @click="filtroFecha = hoy(); cargarHistorial()"
            class="px-3 py-2 rounded-xl bg-teal/10 text-teal font-body text-sm hover:bg-teal/20">Hoy</button>
          <button v-if="historialVentas.length" @click="descargarPDFVentas"
            class="px-4 py-2 bg-teal text-white rounded-xl font-body text-sm font-medium hover:bg-teal/85">📄 PDF</button>
          <button v-if="historialVentas.length" @click="descargarExcelVentas"
            class="px-4 py-2 bg-green-700 text-white rounded-xl font-body text-sm font-medium hover:bg-green-800">📊 Excel</button>
          <button @click="verHistorial = false" class="w-9 h-9 text-gray-400 hover:text-gray-700" aria-label="Cerrar las ventas del día">✕</button>
        </div>
      </div>
      <div v-if="historialVentas.length" class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div v-for="r in resumenMetodos" :key="r.metodo" class="bg-gray-50 rounded-xl px-4 py-3">
          <p class="font-body text-xs text-gray-500 mb-1">{{ r.label }}</p>
          <p class="font-display font-bold text-teal text-base tabular-nums">{{ pesos(r.total) }}</p>
        </div>
        <div class="bg-teal/10 rounded-xl px-4 py-3">
          <p class="font-body text-xs text-gray-600 mb-1">Total del día</p>
          <p class="font-display font-bold text-teal text-base tabular-nums">{{ pesos(totalDia) }}</p>
        </div>
      </div>
      <p v-if="!historialVentas.length" class="text-gray-500 font-body text-sm">Sin ventas para esta fecha.</p>
      <div v-else class="overflow-x-auto">
        <table class="w-full font-body text-sm">
          <thead>
            <tr class="text-left text-gray-500 border-b border-gray-200">
              <th scope="col" class="pb-3 pr-4 font-semibold">#</th>
              <th scope="col" class="pb-3 pr-4 font-semibold">Hora</th>
              <th scope="col" class="pb-3 pr-4 font-semibold">Productos</th>
              <th scope="col" class="pb-3 pr-4 font-semibold">Pago</th>
              <th scope="col" class="pb-3 pr-4 font-semibold">Cobró</th>
              <th scope="col" class="pb-3 text-right font-semibold">Total</th>
              <th scope="col" class="pb-3"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="v in historialVentas" :key="v.id" class="border-b border-gray-100 text-gray-700">
              <td class="py-3 pr-4 text-gray-500">#{{ v.id }}</td>
              <td class="py-3 pr-4 tabular-nums">{{ formatHora(v.fecha) }}</td>
              <td class="py-3 pr-4">{{ v.items?.length || 0 }}</td>
              <td class="py-3 pr-4 whitespace-nowrap">
                <span v-if="v.metodo_pago" class="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700">{{ metodoLabel(v.metodo_pago) }}</span>
                <span v-if="v.metodo_pago2" class="ml-1 px-2 py-0.5 rounded-full text-xs bg-teal/10 text-teal">+ {{ metodoLabel(v.metodo_pago2) }}</span>
                <span v-if="!v.metodo_pago" class="text-gray-400">—</span>
              </td>
              <td class="py-3 pr-4 text-xs text-gray-500 whitespace-nowrap">{{ (v.usuario || '—').split('@')[0] }}</td>
              <td class="py-3 text-right font-bold text-teal tabular-nums whitespace-nowrap">{{ pesos(v.total) }}</td>
              <td class="py-3 pl-4">
                <div class="flex gap-2 justify-end">
                  <button @click="ventaDetalle = v" class="px-3 py-1 rounded-lg border border-gray-200 text-gray-600 text-xs hover:border-teal hover:text-teal">Ver</button>
                  <button @click="ventaAAnular = v" class="px-3 py-1 rounded-lg border border-red-200 text-red-600 text-xs hover:bg-red-50">Anular</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- ══ Cobrar ══ -->
    <div v-if="modalCobro" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" @click.self="cerrarCobro">
      <div ref="cobroRef" role="dialog" aria-modal="true" aria-labelledby="titulo-cobro" tabindex="-1"
           class="bg-white rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-5 space-y-4 focus:outline-none">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 id="titulo-cobro" class="font-display text-lg font-bold text-gray-900">Cobrar</h2>
            <p class="font-body text-sm text-gray-500">{{ unidades }} {{ unidades === 1 ? 'unidad' : 'unidades' }}<template v-if="montoDescuento > 0"> · {{ descuentoNum }}% de descuento</template></p>
          </div>
          <p class="font-display text-3xl font-bold text-teal tabular-nums">{{ pesos(totalFinal) }}</p>
        </div>

        <div>
          <p class="font-body text-xs text-gray-600 mb-1.5">{{ pagoDoble ? '1° forma de pago' : 'Forma de pago' }} <span class="hidden sm:inline text-gray-400">(teclas 1 a 6)</span></p>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="(m, n) in metodosPago" :key="m.value" :ref="el => { if (n === 0) primerMetodoRef = el }"
              @click="elegirMetodo(m.value)"
              class="relative flex flex-col items-center gap-1 py-2.5 px-1 rounded-xl border-2 font-body text-xs transition-colors"
              :class="metodoPagoSeleccionado === m.value ? 'bg-teal border-teal text-white' : 'border-gray-200 text-gray-700 hover:border-teal/50'"
              :aria-pressed="metodoPagoSeleccionado === m.value"
            >
              <span class="absolute top-1 left-2 text-[10px] opacity-60" aria-hidden="true">{{ n + 1 }}</span>
              <span class="text-lg" aria-hidden="true">{{ m.icon }}</span>{{ m.label }}
            </button>
          </div>
        </div>

        <!-- Efectivo: con cuánto paga y el vuelto -->
        <div v-if="metodoPagoSeleccionado === 'efectivo' && !pagoDoble" class="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
          <label for="cobro-recibido" class="block font-body text-sm text-gray-700">💵 ¿Con cuánto paga?</label>
          <input id="cobro-recibido" ref="recibidoRef" :value="miles(dineroRecibido)" type="text" inputmode="numeric" autocomplete="off" placeholder="0"
            @input="escribirMiles($event, v => { dineroRecibido = v })" @keydown.enter.prevent="confirmarVenta"
            class="w-full h-12 px-3 text-xl font-semibold tabular-nums rounded-xl bg-white border border-amber-300 text-gray-900 focus:outline-none focus:border-teal" />
          <div class="flex flex-wrap gap-2">
            <button v-for="b in billetes" :key="b" @click="dineroRecibido = b"
              class="px-3 py-1.5 rounded-lg bg-white border border-amber-300 font-body text-sm text-gray-800 hover:border-teal tabular-nums">
              {{ b === totalFinal ? 'Justo' : pesos(b) }}</button>
          </div>
          <div v-if="dineroRecibido" class="flex justify-between items-baseline">
            <span class="font-body text-gray-700">Vuelto</span>
            <span class="font-display text-2xl font-bold tabular-nums" :class="vuelto >= 0 ? 'text-teal' : 'text-red-600'">{{ pesos(Math.max(vuelto, 0)) }}</span>
          </div>
          <template v-if="dineroRecibido && vuelto < 0">
            <p class="font-body text-xs text-red-600 tabular-nums">Faltan {{ pesos(-vuelto) }}.</p>
            <button type="button" @click="restoConTransferencia(Number(dineroRecibido))"
              class="w-full py-2 rounded-xl border-2 border-teal bg-white text-teal font-body text-sm font-semibold hover:bg-teal/10 tabular-nums">
              🏦 Cobrar el resto ({{ pesos(-vuelto) }}) con transferencia
            </button>
          </template>
        </div>

        <!-- Cliente: si cualquiera de los dos medios es cuenta corriente -->
        <div v-if="usaCuentaCorriente">
          <label for="cobro-cliente" class="block font-body text-xs text-gray-600 mb-1">Cliente de la cuenta corriente *</label>
          <select id="cobro-cliente" v-model="cuentaSeleccionada"
            class="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal">
            <option value="">Elegí el cliente…</option>
            <option v-for="c in clientesCta" :key="c.id" :value="c.id">{{ c.nombre }}</option>
          </select>
        </div>

        <!-- Pago dividido -->
        <button v-if="metodoPagoSeleccionado" @click="alternarPagoDoble"
          class="w-full py-2 rounded-xl border-2 font-body text-sm transition-colors"
          :class="pagoDoble ? 'border-teal bg-teal/10 text-teal font-semibold' : 'border-dashed border-gray-300 text-gray-600 hover:border-gray-400'">
          {{ pagoDoble ? '✓ Pago dividido en dos formas' : '＋ Dividir en dos formas de pago' }}
        </button>
        <div v-if="pagoDoble" class="space-y-2 bg-teal/5 border border-teal/20 rounded-xl p-3">
          <p class="font-body text-xs text-gray-600">2° forma de pago</p>
          <div class="grid grid-cols-3 gap-2">
            <button v-for="m in metodosPago.filter(x => x.value !== metodoPagoSeleccionado)" :key="m.value"
              @click="metodoPago2 = m.value"
              class="flex flex-col items-center gap-1 py-2 px-1 rounded-xl border-2 font-body text-xs transition-colors"
              :class="metodoPago2 === m.value ? 'bg-teal border-teal text-white' : 'border-gray-200 text-gray-700 hover:border-teal/50'"
              :aria-pressed="metodoPago2 === m.value">
              <span class="text-lg" aria-hidden="true">{{ m.icon }}</span>{{ m.label }}
            </button>
          </div>
          <div v-if="metodoPago2" class="space-y-2">
            <!-- Se escribe cualquiera de los dos montos y el otro se completa solo (suman el total) -->
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label for="cobro-monto1" class="block font-body text-xs text-gray-600 mb-1">{{ metodoLabel(metodoPagoSeleccionado) }}</label>
                <input id="cobro-monto1" :value="miles(montoPago1)" type="text" inputmode="numeric" autocomplete="off" placeholder="0"
                  @input="escribirMiles($event, v => { montoPago2 = v === '' ? '' : Math.max(redondear(totalFinal - v), 0) })"
                  class="w-full px-3 py-2 rounded-xl bg-white border border-teal/30 text-gray-800 font-body text-sm tabular-nums focus:outline-none focus:border-teal" />
              </div>
              <div>
                <label for="cobro-monto2" class="block font-body text-xs text-gray-600 mb-1">{{ metodoLabel(metodoPago2) }}</label>
                <input id="cobro-monto2" :value="miles(montoPago2)" type="text" inputmode="numeric" autocomplete="off" placeholder="0"
                  @input="escribirMiles($event, v => { montoPago2 = v })"
                  class="w-full px-3 py-2 rounded-xl bg-white border border-teal/30 text-gray-800 font-body text-sm tabular-nums focus:outline-none focus:border-teal" />
              </div>
            </div>
            <div class="flex items-center justify-between gap-2">
              <p class="font-body text-xs tabular-nums" :class="montoPago2 !== '' && (montoPago2 <= 0 || montoPago2 >= totalFinal) ? 'text-red-600' : 'text-gray-500'">
                {{ montoPago2 !== '' && (montoPago2 <= 0 || montoPago2 >= totalFinal) ? 'Cada parte tiene que ser mayor a $0' : 'Entre los dos: ' + pesos(totalFinal) }}
              </p>
              <button type="button" @click="montoPago2 = Math.round(totalFinal / 2)"
                class="px-3 py-1.5 rounded-xl border border-teal/40 text-teal font-body text-xs font-semibold hover:bg-teal/10">Mitad</button>
            </div>
            <!-- Si una parte es en efectivo: con cuánto paga esa parte y el vuelto -->
            <div v-if="parteEfectivo > 0" class="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="cobro-recibido2" class="font-body text-xs text-gray-700">💵 El efectivo lo paga con</label>
                <input id="cobro-recibido2" :value="miles(dineroRecibido)" type="text" inputmode="numeric" autocomplete="off" :placeholder="miles(parteEfectivo)"
                  @input="escribirMiles($event, v => { dineroRecibido = v })" @keydown.enter.prevent="confirmarVenta"
                  class="w-32 px-3 py-1.5 text-right rounded-xl bg-white border border-amber-300 text-gray-900 font-body text-sm font-semibold tabular-nums focus:outline-none focus:border-teal" />
              </div>
              <div v-if="dineroRecibido" class="flex justify-between items-baseline">
                <span class="font-body text-sm text-gray-700">{{ vueltoDoble >= 0 ? 'Vuelto' : 'Faltan' }}</span>
                <span class="font-display text-xl font-bold tabular-nums" :class="vueltoDoble >= 0 ? 'text-teal' : 'text-red-600'">{{ pesos(Math.abs(vueltoDoble)) }}</span>
              </div>
            </div>
          </div>
        </div>

        <details v-if="esAdmin" class="font-body text-sm" :open="fechaVenta !== hoy()">
          <summary class="cursor-pointer text-gray-500">Cargarla con otra fecha</summary>
          <input v-model="fechaVenta" type="date" aria-label="Fecha de la venta"
            class="mt-2 w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 text-sm focus:outline-none focus:border-teal" />
        </details>

        <p v-if="ventaErr" class="text-red-600 text-sm font-body" role="alert">{{ ventaErr }}</p>

        <div class="flex gap-3">
          <button @click="cerrarCobro"
            class="flex-1 py-3 rounded-xl border border-gray-200 text-gray-600 font-body text-sm hover:border-gray-400">
            Cancelar <kbd :class="[KBD, 'ml-1 hidden sm:inline']">Esc</kbd></button>
          <button ref="confirmarRef" @click="confirmarVenta" :disabled="!puedeConfirmar"
            class="flex-[1.4] py-3 bg-oro text-gray-900 font-body font-bold rounded-xl hover:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed">
            {{ enviandoVenta ? 'Guardando…' : 'Confirmar' }} <kbd :class="[KBD, 'ml-1 hidden sm:inline bg-white/60 border-gray-900/20']">Enter</kbd></button>
        </div>
      </div>
    </div>

    <!-- Detalle de una venta del historial -->
    <div v-if="ventaDetalle" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" @click.self="ventaDetalle = null">
      <div role="dialog" aria-modal="true" class="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div class="flex justify-between items-start mb-4">
          <div>
            <h2 class="font-display text-xl font-bold text-gray-900">Venta #{{ ventaDetalle.id }}</h2>
            <p class="font-body text-sm text-gray-500">
              {{ formatHora(ventaDetalle.fecha) }} · {{ metodoLabel(ventaDetalle.metodo_pago) }}
              <template v-if="ventaDetalle.metodo_pago2">+ {{ metodoLabel(ventaDetalle.metodo_pago2) }} ({{ pesos(ventaDetalle.monto_pago2) }})</template>
            </p>
          </div>
          <button @click="ventaDetalle = null" class="w-9 h-9 text-gray-400 hover:text-gray-700 text-xl" aria-label="Cerrar">✕</button>
        </div>
        <table class="w-full font-body text-sm mb-4">
          <thead>
            <tr class="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-200">
              <th scope="col" class="py-2 pr-2 font-semibold">Descripción</th>
              <th scope="col" class="py-2 px-2 font-semibold text-center">Cant.</th>
              <th scope="col" class="py-2 px-2 font-semibold text-right">P. unit.</th>
              <th scope="col" class="py-2 pl-2 font-semibold text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="it in ventaDetalle.items" :key="it.id" class="border-b border-gray-100">
              <td class="py-2 pr-2 text-gray-900">{{ it.producto?.nombre || '—' }}<span class="block text-[11px] font-mono text-gray-500">{{ it.producto?.codigo }}</span></td>
              <td class="py-2 px-2 text-center tabular-nums">{{ it.cantidad }}</td>
              <td class="py-2 px-2 text-right tabular-nums whitespace-nowrap">{{ pesos(it.precio_unit) }}</td>
              <td class="py-2 pl-2 text-right font-semibold tabular-nums whitespace-nowrap">{{ pesos(it.subtotal) }}</td>
            </tr>
          </tbody>
        </table>
        <dl class="font-body text-sm space-y-1">
          <div v-if="parseFloat(ventaDetalle.descuento) > 0" class="flex justify-between text-gray-700">
            <dt>Subtotal</dt><dd class="tabular-nums">{{ pesos(subtotalDe(ventaDetalle)) }}</dd>
          </div>
          <div v-if="parseFloat(ventaDetalle.descuento) > 0" class="flex justify-between text-red-700">
            <dt>Descuento ({{ parseFloat(ventaDetalle.descuento) }}%)</dt><dd class="tabular-nums">− {{ pesos(subtotalDe(ventaDetalle) * parseFloat(ventaDetalle.descuento) / 100) }}</dd>
          </div>
          <p v-if="ventaDetalle.nota" class="text-xs text-gray-500">📝 {{ ventaDetalle.nota }}</p>
          <div class="flex justify-between font-bold text-gray-900 pt-1">
            <dt>Total</dt><dd class="text-teal text-lg tabular-nums">{{ pesos(ventaDetalle.total) }}</dd>
          </div>
        </dl>
        <div class="flex flex-wrap gap-3 mt-5">
          <button @click="imprimirVentaHistorial(ventaDetalle)"
            class="flex-1 py-3 border border-gray-300 text-gray-700 font-body text-sm font-medium rounded-xl hover:border-teal hover:text-teal">🖨️ Reimprimir</button>
          <button @click="abrirEditarPago(ventaDetalle)"
            class="flex-1 py-3 border border-teal/40 text-teal font-body text-sm font-medium rounded-xl hover:bg-teal/5">✏️ Editar pago</button>
          <button @click="ventaAAnular = ventaDetalle; ventaDetalle = null"
            class="flex-1 py-3 border border-red-200 text-red-600 font-body text-sm font-medium rounded-xl hover:bg-red-50">Anular</button>
        </div>
      </div>
    </div>

    <!-- Editar forma de pago -->
    <div v-if="modalEditarPago" class="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" class="bg-white rounded-2xl p-6 w-full max-w-sm space-y-4">
        <h2 class="font-display text-lg font-bold text-gray-900">Editar forma de pago</h2>
        <p class="font-body text-xs text-gray-500">Venta #{{ ventaDetalle?.id }} · Total {{ pesos(ventaDetalle?.total) }}</p>
        <div>
          <p class="font-body text-xs text-gray-600 mb-1.5">Forma de pago principal</p>
          <div class="grid grid-cols-3 gap-2">
            <button v-for="m in metodosPago" :key="m.value"
              @click="editPago.metodo_pago = m.value; if (editPago.metodo_pago2 === m.value) { editPago.metodo_pago2 = ''; editPago.monto_pago2 = '' }"
              class="flex flex-col items-center gap-1 py-2 px-1 rounded-xl border-2 font-body text-xs transition-colors"
              :class="editPago.metodo_pago === m.value ? 'bg-teal border-teal text-white' : 'border-gray-200 text-gray-700 hover:border-teal/50'">
              <span class="text-lg" aria-hidden="true">{{ m.icon }}</span>{{ m.label }}
            </button>
          </div>
        </div>
        <div v-if="editPago.metodo_pago" class="space-y-2">
          <p class="font-body text-xs text-gray-600">2° forma de pago (opcional)</p>
          <div class="grid grid-cols-3 gap-2">
            <button v-for="m in metodosPago.filter(x => x.value !== editPago.metodo_pago)" :key="m.value"
              @click="editPago.metodo_pago2 = editPago.metodo_pago2 === m.value ? '' : m.value"
              class="flex flex-col items-center gap-1 py-2 px-1 rounded-xl border-2 font-body text-xs transition-colors"
              :class="editPago.metodo_pago2 === m.value ? 'bg-teal border-teal text-white' : 'border-gray-200 text-gray-700 hover:border-teal/50'">
              <span class="text-lg" aria-hidden="true">{{ m.icon }}</span>{{ m.label }}
            </button>
          </div>
          <input v-if="editPago.metodo_pago2" v-model.number="editPago.monto_pago2" type="number" min="1" placeholder="Monto de la 2° forma ($)"
            aria-label="Monto de la segunda forma de pago"
            class="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal" />
        </div>
        <div v-if="editPago.metodo_pago === 'cuenta_corriente' || editPago.metodo_pago2 === 'cuenta_corriente'">
          <label for="edit-cliente" class="block font-body text-xs text-gray-600 mb-1">Cliente de la cuenta corriente</label>
          <select id="edit-cliente" v-model="editPago.cuenta_id"
            class="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-body text-sm focus:outline-none focus:border-teal">
            <option value="">— El mismo de antes —</option>
            <option v-for="c in clientesCta" :key="c.id" :value="c.id">{{ c.nombre }}</option>
          </select>
          <p class="font-body text-xs text-gray-500 mt-1">La parte a cuenta se carga (o se corrige) en la cuenta de ese cliente.</p>
        </div>
        <p v-if="editPago.error" class="font-body text-xs text-red-600">{{ editPago.error }}</p>
        <div class="flex gap-3 pt-2">
          <button @click="modalEditarPago = false" class="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 font-body text-sm hover:border-gray-400">Cancelar</button>
          <button @click="guardarEditarPago" :disabled="!editPago.metodo_pago || editPago.guardando"
            class="flex-1 py-2.5 bg-teal text-white font-body text-sm font-semibold rounded-xl hover:bg-teal/85 disabled:opacity-40">
            {{ editPago.guardando ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      </div>
    </div>

    <!-- Confirmar anulación -->
    <div v-if="ventaAAnular" class="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div role="alertdialog" aria-modal="true" class="bg-white rounded-2xl p-6 w-full max-w-sm">
        <h2 class="font-display text-lg font-bold text-gray-900 mb-2">Anular venta #{{ ventaAAnular.id }}</h2>
        <p class="font-body text-sm text-gray-600 mb-1">Total: <b class="text-gray-900 tabular-nums">{{ pesos(ventaAAnular.total) }}</b></p>
        <p class="font-body text-sm text-red-600 mb-4">Vuelve al stock lo de {{ ventaAAnular.items?.length || 0 }} producto(s). No se puede deshacer.</p>
        <label class="block font-body text-sm font-medium text-gray-700 mb-1">¿Por qué se anula? *</label>
        <textarea v-model="motivoAnulacion" rows="2" maxlength="300"
          placeholder="Ej: el cliente se arrepintió, se cobró dos veces, error en el precio…"
          class="w-full mb-1 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 font-body text-sm focus:outline-none focus:border-red-400 resize-none"></textarea>
        <p class="font-body text-xs text-gray-400 mb-5">Queda registrado quién la anuló, cuándo y por qué. El dueño lo ve en el cierre de caja.</p>
        <div class="flex gap-3">
          <button @click="ventaAAnular = null" class="flex-1 py-3 rounded-xl border border-gray-200 text-gray-600 font-body text-sm hover:border-gray-400">Cancelar</button>
          <button @click="anularVenta" :disabled="anulando || motivoAnulacion.trim().length < 3"
            class="flex-1 py-3 bg-red-600 text-white font-body text-sm font-semibold rounded-xl hover:bg-red-700 disabled:opacity-50">
            {{ anulando ? 'Anulando…' : 'Anular' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import axios from 'axios'
import html2pdf from 'html2pdf.js'
import * as XLSX from 'xlsx'
import { conectarImpresora, imprimirTicketESCPOS, NEGOCIO } from '@/utils/printer.js'

const TZ = 'America/Argentina/Buenos_Aires'
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })   // YYYY-MM-DD

// Clases repetidas
const OPCION = 'inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 bg-white font-body text-sm text-gray-700 hover:border-teal hover:text-teal transition-colors whitespace-nowrap'
const KBD    = 'inline-block px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 font-mono text-[11px] leading-none text-gray-700'

// localStorage puede no estar (modo privado, bloqueado): nunca romper la caja por eso
const leer    = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } }
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sin almacenamiento */ } }

const sesion  = k => { try { return localStorage.getItem(k) || '' } catch { return '' } }
const usuario = sesion('ceketo_admin')
const esAdmin = ['admin', 'ventas'].includes(sesion('ceketo_rol') || 'admin')   // el cajero tiene permiso total

const metodosPago = [
  { value: 'efectivo',         label: 'Efectivo',       icon: '💵' },
  { value: 'transferencia',    label: 'Transferencia',  icon: '🏦' },
  { value: 'debito',           label: 'Débito',         icon: '💳' },
  { value: 'credito',          label: 'Crédito',        icon: '💳' },
  { value: 'qr',               label: 'QR',             icon: '📱' },
  { value: 'cuenta_corriente', label: 'Cta. corriente', icon: '🤝' },
]
const metodoLabel = v => metodosPago.find(m => m.value === v)?.label || v || '—'

const pesos = n => '$' + (Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })
const redondear = n => Math.round((Number(n) || 0) * 100) / 100
const normalizar = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const formatHora = f => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
const fechaHoyLarga = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })

// En el celular el buscador es angosto: texto de ayuda más corto
const consultaChica = window.matchMedia('(max-width: 639px)')
const pantallaChica = ref(consultaChica.matches)
const alCambiarPantalla = e => { pantallaChica.value = e.matches }

// ── Productos ────────────────────────────────────────────────────────────────
const productos = ref([])
const masVendidosIds = ref([])
let ultimaCarga = 0

// Códigos de barras: con o sin ceros adelante son el mismo (el paquete dice 77949677, la base 0000077949677).
// Cada producto puede tener varios: el principal y los "otros códigos" (la fábrica lo cambió y circulan los dos).
const codigoNorm = c => { const t = String(c ?? '').replace(/\*/g, '').trim(); return /^\d+$/.test(t) ? (t.replace(/^0+/, '') || '0') : t.toLowerCase() }
const codigosDe = p => [p.codigo, p.codigo_barras, ...(p.codigos_alt || [])].filter(Boolean)
const porId = computed(() => new Map(productos.value.map(p => [p.id, p])))
const porCodigo = computed(() => {
  const m = new Map()
  for (const p of productos.value) for (const c of codigosDe(p)) m.set(codigoNorm(c), p)
  return m
})
const indice = computed(() => productos.value.map(p => ({
  p, texto: normalizar(`${p.nombre} ${codigosDe(p).join(' ')}`),
})))
const rapidos = computed(() => masVendidosIds.value.map(id => porId.value.get(id)).filter(Boolean))

async function cargarProductos() {
  try {
    const { data } = await axios.get('/api/productos', { params: { limit: 5000 } })
    productos.value = data
    ultimaCarga = Date.now()
  } catch { /* se reintenta al volver a la pestaña */ }
}

async function cargarMasVendidos() {
  try {
    const { data } = await axios.get('/api/productos/mas-vendidos', { params: { limit: 10 } })
    masVendidosIds.value = data.filter(p => p.total_vendido > 0).map(p => p.id)
  } catch { masVendidosIds.value = [] }
}

// ── Venta en curso (queda guardada si se recarga la página) ─────────────────
const guardada = leer('mm_venta_actual', null)
const carrito        = ref(Array.isArray(guardada?.items) ? guardada.items : [])
const descuentoPct   = ref(Number(guardada?.descuento) || 0)
const ultimoAgregado = ref(null)
const confirmarVaciar = ref(false)
watch([carrito, descuentoPct], () => guardar('mm_venta_actual', { items: carrito.value, descuento: descuentoPct.value }), { deep: true })

const descuentoNum   = computed(() => Math.min(Math.max(Number(descuentoPct.value) || 0, 0), 100))
const lineaTotal     = i => redondear((Number(i.precio) || 0) * (Number(i.cantidad) || 0))
const subtotal       = computed(() => redondear(carrito.value.reduce((a, i) => a + lineaTotal(i), 0)))
const unidades       = computed(() => carrito.value.reduce((a, i) => a + (Number(i.cantidad) || 0), 0))
const montoDescuento = computed(() => redondear(subtotal.value * descuentoNum.value / 100))
const totalFinal     = computed(() => redondear(subtotal.value - montoDescuento.value))

const stockDe = item => porId.value.get(item.producto_id)?.stock ?? 0
// Sin precio no se cobra. Sin stock SÍ se vende (queda en negativo): solo se avisa en la línea.
const problemaDe = item => (Number(item.precio) > 0 ? null : 'precio')
const faltaStock = item => { const p = porId.value.get(item.producto_id); return !!p && p.stock < item.cantidad }
const hayProblemas = computed(() => carrito.value.some(problemaDe))
const puedeCobrar  = computed(() => carrito.value.length > 0 && !hayProblemas.value && totalFinal.value > 0)

function agregarAlCarrito(prod, cant = 1) {
  cant = Math.max(1, Math.round(Number(cant) || 1))
  asociar.value = null
  if (ventaOk.value && !carrito.value.length) ventaOk.value = null   // arrancó el próximo cliente
  confirmarVaciar.value = false
  const existente = carrito.value.find(i => i.producto_id === prod.id)
  if (existente) existente.cantidad += cant
  else carrito.value.push({
    producto_id:  prod.id,
    codigo:       prod.codigo_barras || prod.codigo,
    nombre:       prod.nombre,
    precio:       parseFloat(prod.precio) || 0,
    precio_lista: parseFloat(prod.precio) || 0,
    cantidad:     cant,
    categoria:    prod.categoria?.nombre || 'Otros',
  })
  ultimoAgregado.value = prod.id
  pitido(true)
  enfocarCantidad(prod.id)
}

// ── Cantidad en la línea ──
// Reconocido el producto, el cursor va a su cantidad; con Enter vuelve al buscador para el próximo.
let focoAutomatico = 0    // cuándo se movió el cursor solo: el Enter que el lector manda al final del código se ignora
let cantidadAntes = 1
function enfocarCantidad(pid) {
  nextTick(() => {
    const el = tablaRef.value?.querySelector(`input[data-cant="${pid}"]`)
    if (!el) { enfocarBusqueda(); return }
    el.closest('tr')?.scrollIntoView({ block: 'nearest' })
    focoAutomatico = Date.now()
    el.focus()
    el.select()
  })
}
function alEnfocarCantidad(item, e) {
  cantidadAntes = item.cantidad
  e.target.select()
}
// Si con el cursor en la cantidad se pasa otro producto por el lector, esos números son un código, no una cantidad
function alEscribirCantidad(item, e) {
  const v = String(e.target.value ?? '')
  if (v.replace(/\D/g, '').length < 6) return
  item.cantidad = cantidadAntes || 1
  e.target.value = item.cantidad
  busqueda.value = v
  busquedaRef.value?.focus()
  alEscribir()
}
function terminarCantidad(item) {
  if (Date.now() - focoAutomatico < 150) return
  normalizarCantidad(item)
  enfocarBusqueda()
}

function cambiarCantidad(item, delta) {
  item.cantidad = Math.max(1, (Number(item.cantidad) || 1) + delta)
  ultimoAgregado.value = item.producto_id
}
function normalizarCantidad(item) {
  item.cantidad = Math.max(1, Math.round(Number(item.cantidad) || 1))
}
function normalizarDescuento() {
  descuentoPct.value = descuentoNum.value
}
function quitar(i) {
  const [fuera] = carrito.value.splice(i, 1)
  if (fuera?.producto_id === ultimoAgregado.value) ultimoAgregado.value = null
  enfocarBusqueda()
}
function vaciar() {
  carrito.value = []
  descuentoPct.value = 0
  pagaCon.value = ''
  confirmarVaciar.value = false
  ultimoAgregado.value = null
  enfocarBusqueda()
}

// Precio que falta: el admin lo pone en la misma línea y queda guardado en el producto
const arreglos = ref({})
function arreglo(item) {
  if (!arreglos.value[item.producto_id]) arreglos.value[item.producto_id] = { precio: null, guardando: false, error: '' }
  return arreglos.value[item.producto_id]
}
async function guardarPrecio(item) {
  const a = arreglo(item)
  const precio = Number(a.precio)
  if (!(precio > 0)) { a.error = 'Poné un precio mayor a cero'; return }
  a.guardando = true; a.error = ''
  try {
    await axios.put(`/api/productos/${item.producto_id}`, { precio })
    const p = porId.value.get(item.producto_id)
    if (p) p.precio = precio
    item.precio = precio
    item.precio_lista = precio
    delete arreglos.value[item.producto_id]
    enfocarBusqueda()
  } catch (e) {
    a.error = e.response?.data?.error || 'No se pudo guardar el precio'
  } finally { a.guardando = false }
}
// ── Lector y búsqueda ───────────────────────────────────────────────────────
const busqueda         = ref('')
const resaltado        = ref(0)
const usoFlechas       = ref(false)
const buscadorConFoco  = ref(false)
const aviso            = ref(null)
const altaCatalogo     = ref(null)
const busquedaRef      = ref(null)
const descuentoRef     = ref(null)
const altaPrecioRef    = ref(null)
const tablaRef         = ref(null)
let timerEscaneo = null
let timerAviso   = null

// "3*7790895000997" o "3x coca" → 3 unidades
function parsearEntrada(txt) {
  const t = String(txt || '').trim()
  const m = t.match(/^(\d{1,3})\s*[*xX]\s*(.+)$/)
  if (m && parseInt(m[1]) > 0) return { cant: parseInt(m[1]), texto: m[2].trim() }
  return { cant: null, texto: t }
}
const textoBuscado = computed(() => parsearEntrada(busqueda.value).texto.replace(/\*/g, '').trim())

function buscarExacto(codigo) {
  return porCodigo.value.get(codigoNorm(codigo))
}

const sugerencias = computed(() => {
  const texto = textoBuscado.value
  const q = normalizar(texto)
  if (q.length < 2) return []
  const palabras = q.split(/\s+/).filter(Boolean)
  const exactos = [], empiezan = [], resto = []
  for (const { p, texto: t } of indice.value) {
    if (!palabras.every(w => t.includes(w))) continue
    if (buscarExacto(texto) === p) exactos.push(p)
    else if (normalizar(p.nombre).startsWith(palabras[0])) empiezan.push(p)
    else resto.push(p)
  }
  return [...exactos, ...empiezan, ...resto].slice(0, 8)
})

// Lo que todavía no está cargado pero existe en el catálogo de códigos de barras (se pide al servidor)
const sugCatalogo = ref([])
let timerCatalogo = null
let pedidoCatalogo = 0
function buscarEnCatalogo() {
  clearTimeout(timerCatalogo)
  const texto = textoBuscado.value
  if (texto.length < 3 || /^\d+$/.test(texto)) { sugCatalogo.value = []; return }
  const n = ++pedidoCatalogo
  timerCatalogo = setTimeout(async () => {
    try {
      const { data } = await axios.get('/api/catalogo', { params: { q: texto, sin_cargar: 1, limite: 5 } })
      if (n === pedidoCatalogo) sugCatalogo.value = data
    } catch { if (n === pedidoCatalogo) sugCatalogo.value = [] }
  }, 250)
}

const opciones = computed(() => [
  ...sugerencias.value.map(p => ({ tipo: 'producto', clave: `p${p.id}`, p })),
  ...sugCatalogo.value.map(c => ({ tipo: 'catalogo', clave: `c${c.ean}`, c })),
])
const mostrarSugerencias = computed(() => buscadorConFoco.value && opciones.value.length > 0 && !altaCatalogo.value)

function mostrarAviso(texto, tipo = 'error') {
  clearTimeout(timerAviso)
  aviso.value = { texto, tipo }
  timerAviso = setTimeout(() => { aviso.value = null }, 4500)
}

function alEscribir() {
  resaltado.value = 0
  usoFlechas.value = false
  aviso.value = null
  clearTimeout(timerEscaneo)
  // Código correcto de un producto cargado: entra solo, sin Enter (escrito a mano o con el lector)
  const texto = textoBuscado.value
  if (/^\d{6,14}$/.test(texto) && buscarExacto(texto)) {
    // 13 o 14 dígitos es un código completo: entra ya. Uno más corto puede ser el comienzo de otro más largo
    // que el lector todavía está escribiendo: entra si no llega otro dígito en 0,6 s (el lector tarda < 0,1 s).
    if (texto.length >= 13 && !hayCodigoMasLargo(texto)) { confirmarEntrada(); return }
    timerEscaneo = setTimeout(() => { if (buscarExacto(textoBuscado.value)) confirmarEntrada() }, 600)
    return
  }
  buscarEnCatalogo()
}

// ¿Hay algún código cargado más largo que empiece igual? (entonces todavía puede faltar escribir)
function hayCodigoMasLargo(t) {
  const n = codigoNorm(t)
  for (const k of porCodigo.value.keys()) if (k.length > n.length && k.startsWith(n)) return true
  return false
}

function teclaBusqueda(e) {
  const n = opciones.value.length
  if (e.key === 'ArrowDown' && n) {
    e.preventDefault(); usoFlechas.value = true
    resaltado.value = (resaltado.value + 1) % n
  } else if (e.key === 'ArrowUp' && n) {
    e.preventDefault(); usoFlechas.value = true
    resaltado.value = (resaltado.value - 1 + n) % n
  } else if (e.key === 'Enter') {
    e.preventDefault()
    // Buscador vacío + Enter = ya están todos los productos: el cursor pasa a "Dinero recibido"
    if (!busqueda.value.trim()) irADineroRecibido()
    else confirmarEntrada()
  } else if (e.key === 'Escape') {
    busqueda.value = ''
  }
}

function limpiarEntrada() {
  busqueda.value = ''
  resaltado.value = 0
  usoFlechas.value = false
  clearTimeout(timerCatalogo)
  pedidoCatalogo++
  sugCatalogo.value = []
}

function elegirOpcion(o, cantidad) {
  cantidad = cantidad || parsearEntrada(busqueda.value).cant || 1
  if (o.tipo === 'producto') {
    limpiarEntrada()
    agregarAlCarrito(o.p, cantidad)   // el cursor queda en su cantidad
  } else abrirAlta(o.c, cantidad)
}

// Producto del catálogo que el minimarket todavía no tiene: el admin lo da de alta ahí mismo
// Si ya hay uno cargado con el mismo nombre y marca ("parecido"), se pregunta si es el mismo con otro código.
function abrirAlta(c, cantidad, parecido) {
  pitido(false)
  asociar.value = null
  altaCatalogo.value = { ...c, precio: c.precio_sugerido || null, stock: Math.max(cantidad, 1), cantidad, parecido: parecido || null, error: '', guardando: false }
  limpiarEntrada()
  if (!esAdmin) return
  nextTick(() => { altaPrecioRef.value?.focus(); altaPrecioRef.value?.select() })
  if (parecido === undefined) {   // elegido desde la lista: se averigua si hay uno parecido
    axios.get(`/api/catalogo/ean/${c.ean}`).then(({ data }) => {
      if (altaCatalogo.value?.ean === c.ean && data.parecido) altaCatalogo.value.parecido = data.parecido
    }).catch(() => {})
  }
}

// "Este código también es este producto": queda asociado y la próxima vez el lector lo reconoce solo
async function asociarCodigo(producto, codigo, cantidad) {
  const { data } = await axios.post(`/api/productos/${producto.id}/codigos`, { codigo })
  const actual = porId.value.get(data.id)
  if (actual) actual.codigos_alt = data.codigos_alt
  else productos.value.push(data)
  agregarAlCarrito(porId.value.get(data.id) || data, cantidad || 1)
  mostrarAviso(`Listo: el código ${codigo} quedó asociado a «${data.nombre}».`, 'info')
}
async function esElMismo() {
  const a = altaCatalogo.value
  if (!a?.parecido || a.guardando) return
  a.guardando = true; a.error = ''
  try {
    await asociarCodigo(a.parecido, a.ean, a.cantidad)
    altaCatalogo.value = null
  } catch (e) {
    a.error = e.response?.data?.error || 'No se pudo asociar el código'
    a.guardando = false
  }
}

// Código que no está en ninguna base: el admin puede decir a qué producto ya cargado corresponde
const asociar = ref(null)   // { codigo, cantidad, q, guardando, error }
const asociarRef = ref(null)
const asociarOpciones = computed(() => {
  const palabras = normalizar(asociar.value?.q || '').split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  return indice.value.filter(({ texto }) => palabras.every(w => texto.includes(w))).slice(0, 6).map(x => x.p)
})
async function asociarA(p) {
  const a = asociar.value
  if (!a || a.guardando) return
  a.guardando = true; a.error = ''
  try {
    await asociarCodigo(p, a.codigo, a.cantidad)
    asociar.value = null
  } catch (e) {
    a.error = e.response?.data?.error || 'No se pudo asociar el código'
    a.guardando = false
  }
}
function cerrarAsociar() {
  asociar.value = null
  enfocarBusqueda()
}

async function confirmarEntrada() {
  clearTimeout(timerEscaneo)
  const { cant } = parsearEntrada(busqueda.value)
  const cantidad = cant || 1
  const codigo = textoBuscado.value
  if (!codigo) return
  const esCodigo = /^\d{4,}$/.test(codigo)

  // 1) Código exacto de un producto cargado · 2) lo elegido en la lista (o el primero, si escribió un nombre)
  const prod = buscarExacto(codigo)
  if (prod) { agregarAlCarrito(prod, cantidad); limpiarEntrada(); return }
  if (opciones.value.length && (!esCodigo || usoFlechas.value)) {
    elegirOpcion(opciones.value[resaltado.value] || opciones.value[0], cantidad)
    return
  }

  // 3) Puede estar cargado con otro formato de código: se pregunta al servidor
  try {
    const { data } = await axios.get(`/api/productos/barcode/${encodeURIComponent(codigo)}`)
    if (!porId.value.has(data.id)) productos.value.push(data)
    agregarAlCarrito(data, cantidad); limpiarEntrada(); return
  } catch { /* no es un producto del minimarket */ }

  // 4) ¿Está en el catálogo de códigos de barras?
  if (esCodigo) {
    try {
      const { data } = await axios.get(`/api/catalogo/ean/${codigo}`)
      if (data.producto && !data.producto.activo) {
        pitido(false); mostrarAviso(`«${data.producto.nombre}» está dado de baja. Se reactiva desde Productos.`); limpiarEntrada(); return
      }
      if (data.catalogo && !data.producto) { abrirAlta(data.catalogo, cantidad, data.parecido || null); return }
    } catch { /* tampoco está en el catálogo */ }
  }

  pitido(false)
  if (esCodigo && esAdmin) {   // código desconocido: ¿es un producto que ya tenemos con otro código?
    altaCatalogo.value = null
    asociar.value = { codigo, cantidad, q: '', guardando: false, error: '' }
    limpiarEntrada()
    nextTick(() => asociarRef.value?.focus())
    return
  }
  mostrarAviso(esCodigo
    ? `No encontramos el código ${codigo}. Probá buscarlo por el nombre.`
    : `No hay productos con «${codigo}».`)
  busquedaRef.value?.select()
}

async function darDeAltaYAgregar() {
  const a = altaCatalogo.value
  if (!a || a.guardando) return
  a.guardando = true; a.error = ''
  try {
    const { data } = await axios.post('/api/catalogo/alta', { ean: a.ean, precio: a.precio, stock: a.stock })
    productos.value.push(data)
    altaCatalogo.value = null
    agregarAlCarrito(data, a.cantidad || 1)
  } catch (e) {
    a.error = e.response?.data?.error || 'No se pudo dar de alta'
    a.guardando = false
  }
}
function cerrarAlta() {
  altaCatalogo.value = null
  enfocarBusqueda()
}

function enfocarBusqueda() {
  nextTick(() => busquedaRef.value?.focus())
}

// Pitido corto al escanear (y uno grave si no se encontró): el cajero no tiene que mirar la pantalla
const sonido = ref(leer('mm_caja_prefs', {}).sonido ?? true)
const autoImprimir = ref(leer('mm_caja_prefs', {}).autoImprimir ?? false)
watch([sonido, autoImprimir], () => guardar('mm_caja_prefs', { sonido: sonido.value, autoImprimir: autoImprimir.value }))
let audio = null
function pitido(ok) {
  if (!sonido.value) return
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)()
    const o = audio.createOscillator(), g = audio.createGain()
    o.type = ok ? 'sine' : 'square'
    o.frequency.value = ok ? 1250 : 220
    g.gain.value = ok ? 0.05 : 0.04
    o.connect(g); g.connect(audio.destination)
    o.start(); o.stop(audio.currentTime + (ok ? 0.07 : 0.25))
  } catch { /* sin audio */ }
}

// ── Ventas en espera ────────────────────────────────────────────────────────
const enEspera  = ref(leer('mm_ventas_espera', []))
const verEspera = ref(false)
watch(enEspera, v => guardar('mm_ventas_espera', v), { deep: true })

function ponerEnEspera() {
  if (!carrito.value.length) return
  enEspera.value.push({ id: Date.now(), hora: new Date().toISOString(), items: carrito.value, descuento: descuentoPct.value, total: totalFinal.value })
  carrito.value = []
  descuentoPct.value = 0
  pagaCon.value = ''
  ultimoAgregado.value = null
  confirmarVaciar.value = false
  mostrarAviso('La venta quedó en espera. La retomás desde «En espera», arriba.', 'info')
  enfocarBusqueda()
}
function retomar(e) {
  if (carrito.value.length) ponerEnEspera()   // la que estaba en pantalla pasa a espera
  enEspera.value = enEspera.value.filter(x => x.id !== e.id)
  carrito.value = e.items
  descuentoPct.value = e.descuento || 0
  pagaCon.value = ''
  verEspera.value = false
  enfocarBusqueda()
}
function descartarEspera(e) {
  enEspera.value = enEspera.value.filter(x => x.id !== e.id)
}

// ── Efectivo directo: "Dinero recibido" debajo del total ────────────────────
// Buscador vacío + Enter → acá; se escribe con cuánto paga, se ve el vuelto y Enter cobra en efectivo.
const pagaCon     = ref('')
const pagaConRef  = ref(null)
const pagaConFoco = ref(false)
const pagaConNum  = computed(() => Number(pagaCon.value) || 0)
const vueltoCaja  = computed(() => redondear(pagaConNum.value - totalFinal.value))
// No alcanza el efectivo: botón "Cobrar el resto con transferencia" (que se vea aunque la pantalla sea chica)
const faltaResto  = computed(() => pagaConNum.value > 0 && vueltoCaja.value < 0 && puedeCobrar.value)
const restoRef    = ref(null)
watch(faltaResto, si => { if (si) nextTick(() => restoRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) })

function irADineroRecibido() {
  if (!carrito.value.length) { mostrarAviso('Primero pasá los productos.', 'info'); return }
  nextTick(() => { pagaConRef.value?.focus(); pagaConRef.value?.select() })
}

async function cobrarEfectivo() {
  if (!pagaConNum.value || !puedeCobrar.value) { abrirCobro(); return }   // vacío: otra forma de pago (o el aviso de qué falta)
  if (vueltoCaja.value < 0) { pitido(false); return }                     // no alcanza: lo dice el cartel "Faltan"
  normalizarDescuento()
  carrito.value.forEach(normalizarCantidad)
  metodoPagoSeleccionado.value = 'efectivo'
  pagoDoble.value = false
  metodoPago2.value = ''
  montoPago2.value = ''
  dineroRecibido.value = pagaConNum.value
  fechaVenta.value = hoy()
  cuentaSeleccionada.value = ''
  ventaErr.value = ''
  await confirmarVenta()
}

// Un número de 8 cifras o más en "Dinero recibido" no es plata: es el lector con el próximo producto
function alEscribirPagaCon(e) {
  const digitos = String(e.target.value ?? '').replace(/\D/g, '')
  if (digitos.length < 8) { escribirMiles(e, v => { pagaCon.value = v }); return }
  pagaCon.value = ''
  e.target.value = ''
  busqueda.value = digitos
  busquedaRef.value?.focus()
  alEscribir()
}

// Campos de plata con puntos de miles mientras se escribe (26000 → 26.000). Se guarda el número, sin puntos.
const miles = n => (n === '' || n == null || !Number.isFinite(Number(n))) ? '' : Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })
function escribirMiles(e, asignar) {
  const el = e.target
  const pos = el.selectionStart ?? el.value.length
  const cifrasDerecha = el.value.slice(pos).replace(/\D/g, '').length   // para dejar el cursor donde estaba
  const digitos = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9)
  const valor = digitos ? Number(digitos) : ''
  asignar(valor)
  const texto = miles(valor)
  el.value = texto
  let i = texto.length
  for (let d = 0; i > 0 && d < cifrasDerecha; i--) if (/\d/.test(texto[i - 1])) d++
  el.setSelectionRange(i, i)
}

// ── Cobro ───────────────────────────────────────────────────────────────────
const modalCobro             = ref(false)
const metodoPagoSeleccionado = ref('')
const pagoDoble              = ref(false)
const metodoPago2            = ref('')
const montoPago2             = ref('')
const dineroRecibido         = ref(null)
const fechaVenta             = ref(hoy())
const clientesCta            = ref([])
const cuentaSeleccionada     = ref('')
const enviandoVenta          = ref(false)
const ventaErr               = ref('')
const ventaOk                = ref(null)
const ultimaVenta            = ref(null)
const cobroRef               = ref(null)
const recibidoRef            = ref(null)
const confirmarRef           = ref(null)
let primerMetodoRef = null

const usaCuentaCorriente = computed(() =>
  metodoPagoSeleccionado.value === 'cuenta_corriente' || (pagoDoble.value && metodoPago2.value === 'cuenta_corriente'))
const vuelto = computed(() => redondear((Number(dineroRecibido.value) || 0) - totalFinal.value))
// Pago dividido: la 1° forma es lo que falta para el total
const montoPago1 = computed(() => montoPago2.value === '' || montoPago2.value == null ? '' : redondear(totalFinal.value - Number(montoPago2.value)))
// Cuánto de la venta se paga en efectivo cuando está dividida (para el vuelto de esa parte)
const parteEfectivo = computed(() => {
  if (!pagoDoble.value || !metodoPago2.value || montoPago2.value === '') return 0
  if (metodoPagoSeleccionado.value === 'efectivo') return Math.max(Number(montoPago1.value) || 0, 0)
  if (metodoPago2.value === 'efectivo') return Number(montoPago2.value) || 0
  return 0
})
const vueltoDoble = computed(() => redondear((Number(dineroRecibido.value) || 0) - parteEfectivo.value))

// Montos redondos para el efectivo: justo, al próximo $500, $1.000, $5.000, $10.000 y $20.000
const billetes = computed(() => {
  const t = totalFinal.value
  if (!(t > 0)) return []
  const set = new Set([t])
  for (const paso of [500, 1000, 5000, 10000, 20000]) set.add(Math.ceil(t / paso) * paso)
  return [...set].filter(x => x >= t).sort((a, b) => a - b).slice(0, 5)
})

const puedeConfirmar = computed(() => {
  if (!metodoPagoSeleccionado.value || enviandoVenta.value) return false
  if (usaCuentaCorriente.value && !cuentaSeleccionada.value) return false
  if (pagoDoble.value && (!metodoPago2.value || !(montoPago2.value > 0) || montoPago2.value >= totalFinal.value)) return false
  if (metodoPagoSeleccionado.value === 'efectivo' && !pagoDoble.value && dineroRecibido.value && vuelto.value < 0) return false
  if (pagoDoble.value && parteEfectivo.value > 0 && dineroRecibido.value && vueltoDoble.value < 0) return false
  return true
})

function abrirCobro() {
  if (!puedeCobrar.value) {
    if (carrito.value.length && hayProblemas.value) mostrarAviso('Hay productos sin precio: ponéselo para poder cobrar.')
    else if (!carrito.value.length) mostrarAviso('Primero pasá los productos.', 'info')
    return
  }
  normalizarDescuento()
  carrito.value.forEach(normalizarCantidad)
  metodoPagoSeleccionado.value = ''
  pagoDoble.value   = false
  metodoPago2.value = ''
  montoPago2.value  = ''
  dineroRecibido.value = null
  fechaVenta.value = hoy()
  cuentaSeleccionada.value = ''
  ventaErr.value = ''
  // Si ya escribió con cuánto paga, el cobro abre en efectivo con ese monto
  if (pagaConNum.value > 0) {
    metodoPagoSeleccionado.value = 'efectivo'
    dineroRecibido.value = pagaConNum.value
  }
  modalCobro.value = true
  nextTick(() => (metodoPagoSeleccionado.value ? confirmarRef.value : (primerMetodoRef || cobroRef.value))?.focus())
}
function cerrarCobro() {
  if (enviandoVenta.value) return
  modalCobro.value = false
  enfocarBusqueda()
}
function elegirMetodo(v) {
  metodoPagoSeleccionado.value = v
  if (metodoPago2.value === v) metodoPago2.value = ''
  nextTick(() => {
    if (v === 'efectivo' && !pagoDoble.value) recibidoRef.value?.focus()
    else if (v !== 'cuenta_corriente') confirmarRef.value?.focus()
  })
}
function alternarPagoDoble() {
  pagoDoble.value = !pagoDoble.value
  metodoPago2.value = ''
  montoPago2.value = ''
  dineroRecibido.value = null
}
// "Te doy $5.000 en efectivo y el resto te lo transfiero": efectivo = lo que entrega, transferencia = lo que falta
function restoConTransferencia(efectivo) {
  if (!modalCobro.value) abrirCobro()
  if (!modalCobro.value) return
  metodoPagoSeleccionado.value = 'efectivo'
  pagoDoble.value = true
  metodoPago2.value = 'transferencia'
  montoPago2.value = redondear(totalFinal.value - efectivo)
  dineroRecibido.value = efectivo
  nextTick(() => confirmarRef.value?.focus())
}

async function confirmarVenta() {
  if (!puedeConfirmar.value) return
  enviandoVenta.value = true
  ventaErr.value = ''
  const items = carrito.value.map(i => ({ ...i, precio: Number(i.precio) }))
  const recibido = metodoPagoSeleccionado.value === 'efectivo' && !pagoDoble.value ? Number(dineroRecibido.value) || 0
    : parteEfectivo.value > 0 ? Number(dineroRecibido.value) || 0 : 0
  const parteEnEfectivo = pagoDoble.value ? parteEfectivo.value : null
  try {
    const { data } = await axios.post('/api/ventas', {
      tipo:         'local',
      metodo_pago:  metodoPagoSeleccionado.value,
      metodo_pago2: pagoDoble.value ? metodoPago2.value : undefined,
      monto_pago2:  pagoDoble.value ? montoPago2.value : undefined,
      descuento:    descuentoNum.value,
      fecha:        fechaVenta.value !== hoy() ? fechaVenta.value : undefined,
      cuenta_id:    usaCuentaCorriente.value ? (cuentaSeleccionada.value || undefined) : undefined,
      items:        items.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad, precio_unit: i.precio })),
    })
    ultimaVenta.value = {
      id: data.venta_id, fecha: new Date(), items,
      subtotal: subtotal.value, descuento: descuentoNum.value, total: data.total,
      metodo_pago: metodoPagoSeleccionado.value,
      metodo_pago2: pagoDoble.value ? metodoPago2.value : null,
      monto_pago2: pagoDoble.value ? Number(montoPago2.value) : null,
      recibido, vuelto: recibido ? redondear(recibido - (parteEnEfectivo ?? data.total)) : 0,
    }
    ventaOk.value = { id: data.venta_id, total: data.total, metodo: metodoPagoSeleccionado.value, vuelto: ultimaVenta.value.vuelto,
      metodo2: ultimaVenta.value.metodo_pago2, monto1: ultimaVenta.value.metodo_pago2 ? redondear(data.total - ultimaVenta.value.monto_pago2) : null,
      monto2: ultimaVenta.value.monto_pago2 }
    modalCobro.value = false
    carrito.value = []
    descuentoPct.value = 0
    pagaCon.value = ''
    ultimoAgregado.value = null
    arreglos.value = {}
    if (autoImprimir.value && impresoraConectada.value) imprimirTicket()
    enfocarBusqueda()
    cargarProductos()
    cargarHistorial()
  } catch (err) {
    ventaErr.value = err.response?.data?.error || 'No se pudo registrar la venta. Probá de nuevo.'
    if (/caja/i.test(ventaErr.value)) revisarCaja()
    cargarProductos()   // si fue por stock, la línea muestra el problema
  } finally {
    enviandoVenta.value = false
  }
}

// ── Teclado ─────────────────────────────────────────────────────────────────
const esEditable = t => !!t?.closest?.('input, textarea, select, [contenteditable="true"]')
const ventaDetalle    = ref(null)
const modalEditarPago = ref(false)
const ventaAAnular    = ref(null)
const hayOtroModal = computed(() => !!(ventaDetalle.value || modalEditarPago.value || ventaAAnular.value))

function teclaGlobal(e) {
  if (modalCobro.value) {
    if (e.key === 'Escape') { e.preventDefault(); cerrarCobro() }
    else if (e.key === 'F9') { e.preventDefault(); confirmarVenta() }
    else if (/^[1-6]$/.test(e.key) && !esEditable(e.target)) { e.preventDefault(); elegirMetodo(metodosPago[Number(e.key) - 1].value) }
    return
  }
  if (hayOtroModal.value) {
    if (e.key === 'Escape') {
      if (ventaAAnular.value) ventaAAnular.value = null
      else if (modalEditarPago.value) modalEditarPago.value = false
      else ventaDetalle.value = null
    }
    return
  }
  switch (e.key) {
    case 'F2': e.preventDefault(); enfocarBusqueda(); return
    case 'F4': {   // cantidad de la última línea agregada
      e.preventDefault()
      const pid = ultimoAgregado.value ?? carrito.value.at(-1)?.producto_id
      if (pid != null) enfocarCantidad(pid)
      return
    }
    case 'F6': e.preventDefault(); descuentoRef.value?.focus(); return
    case 'F8': e.preventDefault(); ponerEnEspera(); return
    case 'F9': e.preventDefault(); abrirCobro(); return
    case 'Escape':
      verEspera.value = false; confirmarVaciar.value = false
      if (altaCatalogo.value) cerrarAlta()
      if (asociar.value) cerrarAsociar()
      return
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); abrirCobro(); return }
  // Una tecla suelta fuera de un campo (por ejemplo el lector, después de tocar un botón) va al buscador
  if (!esEditable(e.target) && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') {
    e.preventDefault()
    busqueda.value += e.key
    busquedaRef.value?.focus()
    alEscribir()
  }
}

function alVolver() {
  if (document.visibilityState === 'visible' && Date.now() - ultimaCarga > 60_000) cargarProductos()
  if (document.visibilityState === 'visible') revisarCaja()
}

// ── Impresora y tickets ─────────────────────────────────────────────────────
const impresoraConectada = ref(false)
const impresoraError     = ref('')

async function conectar() {
  impresoraError.value = ''
  try {
    await conectarImpresora()
    impresoraConectada.value = true
  } catch (e) {
    impresoraError.value = e.message
    impresoraConectada.value = false
  }
}

async function imprimir(v) {
  try {
    await imprimirTicketESCPOS(v)
    impresoraConectada.value = true
  } catch (e) {
    if (impresoraConectada.value) impresoraError.value = e.message
    imprimirEnNavegador(v)
  }
}
const imprimirTicket = () => ultimaVenta.value && imprimir(ultimaVenta.value)

const subtotalDe = v => redondear((v.items || []).reduce((a, i) => a + (parseFloat(i.subtotal) || 0), 0))
function imprimirVentaHistorial(v) {
  imprimir({
    id: v.id, fecha: v.fecha,
    items: (v.items || []).map(i => ({ nombre: i.producto?.nombre || '—', cantidad: i.cantidad, precio: parseFloat(i.precio_unit) })),
    subtotal: subtotalDe(v), descuento: parseFloat(v.descuento) || 0, total: parseFloat(v.total),
    metodo_pago: v.metodo_pago, metodo_pago2: v.metodo_pago2, monto_pago2: v.monto_pago2 ? parseFloat(v.monto_pago2) : null,
  })
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// Ticket para impresoras comunes (sin la térmica conectada): el diálogo de impresión del navegador
function imprimirEnNavegador(v) {
  const f = new Date(v.fecha)
  const fecha = f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: TZ })
  const hora  = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
  const filas = (v.items || []).map(i => `
    <tr><td colspan="2" class="nom">${esc(i.nombre)}</td></tr>
    <tr><td class="det">${i.cantidad} x ${pesos(i.precio)}</td><td class="der">${pesos(i.precio * i.cantidad)}</td></tr>`).join('')
  const pago = esc(metodoLabel(v.metodo_pago)) + (v.metodo_pago2 ? ` (${pesos(Number(v.total) - Number(v.monto_pago2))}) + ${esc(metodoLabel(v.metodo_pago2))} (${pesos(v.monto_pago2)})` : '')
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Ticket ${v.id}</title><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Courier New',monospace;font-size:10px;width:48mm;padding:2mm 1mm;color:#000}
  .c{text-align:center} .t{font-size:14px;font-weight:bold} .s{border-top:1px dashed #000;margin:5px 0}
  table{width:100%;border-collapse:collapse} td{padding:1px 0;vertical-align:top}
  .nom{padding-top:3px} .det{padding-left:4px;color:#333} .der{text-align:right}
  .tot td{font-size:13px;font-weight:bold;padding-top:3px}
  @media print{@page{margin:0;size:58mm auto}}
</style></head><body>
  <div class="c t">${esc(NEGOCIO.nombre)}</div>
  <div class="c">${esc(NEGOCIO.lugar)}</div>
  <div class="s"></div>
  <div>Ticket #${v.id}</div>
  <div>Fecha: ${fecha} - ${hora} hs</div>
  <div class="s"></div>
  <table>${filas}
    <tr><td colspan="2"><div class="s"></div></td></tr>
    ${v.descuento > 0 ? `<tr><td>Subtotal</td><td class="der">${pesos(v.subtotal)}</td></tr>
    <tr><td>Descuento ${v.descuento}%</td><td class="der">- ${pesos(v.subtotal - v.total)}</td></tr>` : ''}
    <tr class="tot"><td>TOTAL</td><td class="der">${pesos(v.total)}</td></tr>
  </table>
  <div class="s"></div>
  <div>Pago: ${pago}</div>
  ${v.recibido ? `<div>Recibido: ${pesos(v.recibido)} - Vuelto: ${pesos(v.vuelto)}</div>` : ''}
  <div class="s"></div>
  <div class="c">¡Gracias por tu compra!</div>
  <div class="c">No válido como factura</div>
</body></html>`
  const win = window.open('', '_blank', 'width=350,height=600')
  if (!win) { impresoraError.value = 'El navegador bloqueó la ventana del ticket: permití las ventanas emergentes.'; return }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => { win.print(); win.close() }, 400)
}

// ── Ventas del día ──────────────────────────────────────────────────────────
const verHistorial    = ref(false)
const historialRef    = ref(null)
const historialVentas = ref([])
const filtroFecha     = ref(hoy())
const resumenHoy      = ref({ cantidad: 0, total: 0 })
const anulando        = ref(false)
const motivoAnulacion = ref('')
watch(ventaAAnular, v => { if (v) motivoAnulacion.value = '' })
// ¿Este usuario tiene su caja abierta? (null = todavía no se sabe)
const cajaAbierta = ref(null)
async function revisarCaja() {
  try { cajaAbierta.value = !!(await axios.get('/api/caja/actual')).data } catch { /* sin conexión: no se muestra el aviso */ }
}
const editPago        = ref({ metodo_pago: '', metodo_pago2: '', monto_pago2: '', cuenta_id: '', error: '', guardando: false })

const totalDia = computed(() => historialVentas.value.reduce((a, v) => a + (parseFloat(v.total) || 0), 0))
const resumenMetodos = computed(() => {
  const mapa = {}
  const sumar = (metodo, monto) => {
    if (!metodo || monto <= 0) return
    mapa[metodo] ??= { metodo, label: metodoLabel(metodo), total: 0 }
    mapa[metodo].total += monto
  }
  for (const v of historialVentas.value) {
    // Pago dividido: monto_pago2 va a la 2° forma; el resto, a la 1° (igual que el backend)
    const total  = parseFloat(v.total) || 0
    const monto2 = v.metodo_pago2 && v.monto_pago2 ? parseFloat(v.monto_pago2) : 0
    sumar(v.metodo_pago || 'sin_metodo', total - monto2)
    if (monto2 > 0) sumar(v.metodo_pago2, monto2)
  }
  return Object.values(mapa)
})
const filtroFechaLabel = computed(() => {
  if (filtroFecha.value === hoy()) return 'hoy'
  const [y, m, d] = filtroFecha.value.split('-')
  return `${d}/${m}/${y}`
})

async function cargarHistorial() {
  try {
    const { data } = await axios.get('/api/ventas', { params: { fecha: filtroFecha.value } })
    // Sin recortar: el total del día y el resumen por forma de pago salen de esta lista
    historialVentas.value = data.sort((a, b) => b.id - a.id)
    if (filtroFecha.value === hoy()) resumenHoy.value = { cantidad: data.length, total: totalDia.value }
  } catch { historialVentas.value = [] }
}

function alternarHistorial() {
  verHistorial.value = !verHistorial.value
  if (verHistorial.value) {
    if (filtroFecha.value !== hoy()) { filtroFecha.value = hoy(); cargarHistorial() }
    nextTick(() => historialRef.value?.scrollIntoView({ block: 'start' }))
  }
}

async function cargarClientesCta() {
  try {
    const { data } = await axios.get('/api/cuentas')
    clientesCta.value = data.filter(c => c.tipo === 'cliente')
  } catch { clientesCta.value = [] }
}

function abrirEditarPago(v) {
  editPago.value = {
    metodo_pago:  v.metodo_pago  || '',
    metodo_pago2: v.metodo_pago2 || '',
    monto_pago2:  v.monto_pago2 ? parseFloat(v.monto_pago2) : '',
    cuenta_id: '', error: '', guardando: false,
  }
  modalEditarPago.value = true
}

async function guardarEditarPago() {
  const v = ventaDetalle.value
  if (!editPago.value.metodo_pago || !v) return
  editPago.value.error = ''
  editPago.value.guardando = true
  try {
    await axios.patch(`/api/ventas/${v.id}`, {
      metodo_pago:  editPago.value.metodo_pago,
      metodo_pago2: editPago.value.metodo_pago2 || undefined,
      monto_pago2:  editPago.value.monto_pago2  || undefined,
      cuenta_id:    editPago.value.cuenta_id    || undefined,
    })
    v.metodo_pago  = editPago.value.metodo_pago
    v.metodo_pago2 = editPago.value.metodo_pago2 || null
    v.monto_pago2  = editPago.value.monto_pago2  || null
    modalEditarPago.value = false
  } catch (err) {
    editPago.value.error = err.response?.data?.error || 'No se pudo actualizar'
  } finally { editPago.value.guardando = false }
}

async function anularVenta() {
  if (!ventaAAnular.value) return
  anulando.value = true
  try {
    if (motivoAnulacion.value.trim().length < 3) { anulando.value = false; return mostrarAviso('Escribí por qué se anula la venta') }
    await axios.delete(`/api/ventas/${ventaAAnular.value.id}`, { data: { motivo: motivoAnulacion.value.trim() } })
    ventaAAnular.value = null
    await Promise.all([cargarHistorial(), cargarProductos()])
    mostrarAviso('Venta anulada: lo vendido volvió al stock.', 'info')
  } catch (err) {
    mostrarAviso(err.response?.data?.error || 'No se pudo anular la venta')
  } finally { anulando.value = false }
}

function descargarPDFVentas() {
  const hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
  const resumen = resumenMetodos.value.map(r =>
    `<div style="min-width:100px"><div style="font-size:10px;color:#555;margin-bottom:2px">${esc(r.label)}</div><div style="font-size:14px;font-weight:bold;color:#2F3172">${pesos(r.total)}</div></div>`).join('') +
    `<div style="min-width:100px"><div style="font-size:10px;color:#555;margin-bottom:2px">TOTAL</div><div style="font-size:14px;font-weight:bold;color:#111">${pesos(totalDia.value)}</div></div>`
  const filas = historialVentas.value.map((v, i) => `<tr style="background:${i % 2 ? '#f9fafb' : '#fff'}">
      <td>#${v.id}</td><td>${formatHora(v.fecha)}</td><td>${v.items?.length || 0}</td>
      <td>${esc(metodoLabel(v.metodo_pago))}${v.metodo_pago2 ? ' + ' + esc(metodoLabel(v.metodo_pago2)) : ''}</td>
      <td style="text-align:right;font-weight:bold;color:#2F3172">${pesos(v.total)}</td></tr>`).join('')
  const el = document.createElement('div')
  el.style.cssText = 'font-family:Arial,sans-serif;font-size:11px;color:#111;padding:20px;width:190mm'
  el.innerHTML = `
    <h1 style="font-size:20px;font-weight:bold;margin-bottom:2px">${esc(NEGOCIO.nombre)} — Ventas</h1>
    <p style="font-size:11px;color:#666;margin-bottom:14px">Fecha: ${filtroFechaLabel.value} · Generado a las ${hora} hs</p>
    <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px;background:#EEEFF8;padding:10px 14px;border-radius:8px;border:1px solid #d6d8ee">${resumen}</div>
    <table style="width:100%;border-collapse:collapse;font-size:11px">
      <thead><tr style="background:#2F3172;color:#fff">
        <th style="padding:7px 8px;text-align:left">#</th><th style="padding:7px 8px;text-align:left">Hora</th>
        <th style="padding:7px 8px;text-align:left">Productos</th><th style="padding:7px 8px;text-align:left">Forma de pago</th>
        <th style="padding:7px 8px;text-align:right">Total</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>`
  el.querySelectorAll('tbody td').forEach(td => { td.style.padding = '6px 8px' })
  document.body.appendChild(el)
  html2pdf().set({
    margin: [8, 8, 8, 8],
    filename: `ventas-minimarket-${filtroFecha.value}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, logging: false },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
  }).from(el).save().then(() => document.body.removeChild(el))
}

function descargarExcelVentas() {
  const resumen = resumenMetodos.value.map(r => ({ 'Forma de pago': r.label, 'Total ($)': r.total }))
  resumen.push({ 'Forma de pago': 'TOTAL', 'Total ($)': totalDia.value })
  const wsResumen = XLSX.utils.json_to_sheet(resumen)
  wsResumen['!cols'] = [{ wch: 22 }, { wch: 14 }]
  const wsDetalle = XLSX.utils.json_to_sheet(historialVentas.value.map(v => ({
    '#':               v.id,
    'Hora':            formatHora(v.fecha),
    'Productos':       v.items?.length || 0,
    'Forma de pago':   metodoLabel(v.metodo_pago),
    'Forma de pago 2': v.metodo_pago2 ? metodoLabel(v.metodo_pago2) : '',
    'Monto pago 2':    v.monto_pago2 ? parseFloat(v.monto_pago2) : '',
    'Descuento (%)':   parseFloat(v.descuento) || 0,
    'Total ($)':       parseFloat(v.total),
  })))
  wsDetalle['!cols'] = [{ wch: 6 }, { wch: 8 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 12 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen')
  XLSX.utils.book_append_sheet(wb, wsDetalle, 'Ventas')
  XLSX.writeFile(wb, `ventas-minimarket-${filtroFecha.value}.xlsx`)
}

onMounted(async () => {
  window.addEventListener('keydown', teclaGlobal)
  document.addEventListener('visibilitychange', alVolver)
  consultaChica.addEventListener('change', alCambiarPantalla)
  enfocarBusqueda()
  await Promise.all([cargarProductos(), cargarHistorial(), cargarClientesCta(), cargarMasVendidos(), revisarCaja()])
  // Reconectar la impresora si ya se había autorizado antes
  try {
    const devices = await navigator.usb?.getDevices()
    if (devices?.length) await conectar()
  } catch { /* sin WebUSB */ }
})

onUnmounted(() => {
  window.removeEventListener('keydown', teclaGlobal)
  document.removeEventListener('visibilitychange', alVolver)
  consultaChica.removeEventListener('change', alCambiarPantalla)
  clearTimeout(timerEscaneo)
  clearTimeout(timerAviso)
  clearTimeout(timerCatalogo)
})
</script>
