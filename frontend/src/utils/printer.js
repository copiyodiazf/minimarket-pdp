// WebUSB + ESC/POS para Xprinter XP-58 (58mm)
// Se conecta directo al puerto USB sin diálogo de Windows

const ESC = 0x1B
const GS  = 0x1D
const LF  = 0x0A

let device   = null
let endpoint = null

// Normaliza caracteres especiales del español al code page de la impresora
function normalizar(str) {
  return String(str)
    .replace(/á/g, 'a').replace(/Á/g, 'A')
    .replace(/é/g, 'e').replace(/É/g, 'E')
    .replace(/í/g, 'i').replace(/Í/g, 'I')
    .replace(/ó/g, 'o').replace(/Ó/g, 'O')
    .replace(/ú/g, 'u').replace(/Ú/g, 'U')
    .replace(/ü/g, 'u').replace(/Ü/g, 'U')
    .replace(/ñ/g, 'n').replace(/Ñ/g, 'N')
    .replace(/¡/g, '!').replace(/¿/g, '?')
}

function txt(str) {
  const s = normalizar(str)
  return new TextEncoder().encode(s)
}

function bytes(...args) {
  return new Uint8Array(args)
}

function concat(...arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0)
  const out   = new Uint8Array(total)
  let offset  = 0
  for (const a of arrays) {
    out.set(a, offset)
    offset += a.length
  }
  return out
}

// Línea de texto con padding derecho para alinear precios
// col1: texto izquierda, col2: texto derecha, width: 32 chars
function lineaCols(col1, col2, width = 32) {
  const c1 = normalizar(String(col1))
  const c2 = normalizar(String(col2))
  const spaces = Math.max(1, width - c1.length - c2.length)
  return txt(c1 + ' '.repeat(spaces) + c2 + '\n')
}

function linea(str) {
  return txt(normalizar(str) + '\n')
}

function separador(char = '-', width = 32) {
  return txt(char.repeat(width) + '\n')
}

export async function conectarImpresora() {
  if (!navigator.usb) throw new Error('WebUSB no soportado en este navegador. Usá Chrome o Edge.')

  // Si ya hay un dispositivo conectado intentar reconectar
  const devices = await navigator.usb.getDevices()
  const saved   = devices.find(d => d.opened || true)
  device = saved || await navigator.usb.requestDevice({ filters: [] })

  await device.open()
  if (device.configuration === null) await device.selectConfiguration(1)

  // Buscar interfaz de impresora (clase 7) o la primera disponible
  let iface = null
  for (const cfg of device.configurations) {
    for (const i of cfg.interfaces) {
      for (const alt of i.alternates) {
        if (alt.interfaceClass === 7 || alt.interfaceClass === 0xFF) {
          iface = i
          break
        }
      }
      if (iface) break
    }
    if (iface) break
  }
  if (!iface) iface = device.configuration.interfaces[0]

  await device.claimInterface(iface.interfaceNumber)

  // Buscar endpoint bulk OUT
  const alt = iface.alternates[0]
  for (const ep of alt.endpoints) {
    if (ep.direction === 'out' && ep.type === 'bulk') {
      endpoint = ep.endpointNumber
      break
    }
  }
  if (endpoint === null) throw new Error('No se encontró endpoint de impresión')

  return true
}

async function enviar(data) {
  if (!device || !device.opened) await conectarImpresora()
  await device.transferOut(endpoint, data)
}

// Encabezado de los tickets (térmica y navegador)
export const NEGOCIO = { nombre: 'Minimarket Parque de Príncipes', corto: 'MINIMARKET', lugar: 'Parque de Príncipes' }

const METODOS = {
  efectivo: 'Efectivo', transferencia: 'Transferencia', debito: 'Debito',
  credito: 'Credito', qr: 'QR', cuenta_corriente: 'Cta. corriente',
}
const plata = n => `$${(Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`

// items = [{ nombre, cantidad, precio }] en el orden en que se pasaron por la caja
export async function imprimirTicketESCPOS({ id, items, subtotal, total, descuento, metodo_pago, metodo_pago2, monto_pago2, recibido, vuelto, fecha }) {
  const tz = 'America/Argentina/Buenos_Aires'
  const fechaStr = new Date(fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: tz })
  const horaStr  = new Date(fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: tz })

  const partes = [
    bytes(ESC, 0x40),             // inicializar
    bytes(ESC, 0x61, 0x01),       // centrar
    bytes(ESC, 0x21, 0x30),       // doble tamaño (16 caracteres por línea)
    linea(NEGOCIO.corto),
    bytes(ESC, 0x21, 0x00),       // normal
    linea(NEGOCIO.lugar),
    separador('-'),
    bytes(ESC, 0x61, 0x00),       // izquierda
    linea(`Ticket #${id}`),
    linea(`Fecha: ${fechaStr} ${horaStr} hs`),
    separador('-'),
  ]

  for (const item of (items || [])) {
    const nombre   = item.nombre || item.producto?.nombre || '-'
    const precio   = parseFloat(item.precio ?? item.precio_unit ?? 0)
    const cantidad = item.cantidad || 1
    partes.push(linea(normalizar(nombre).substring(0, 32)))
    partes.push(lineaCols(`  ${cantidad} x ${plata(precio)}`, plata(precio * cantidad)))
  }

  partes.push(separador('-'))
  if (descuento > 0) {
    partes.push(lineaCols('Subtotal', plata(subtotal)))
    partes.push(lineaCols(`Descuento ${descuento}%`, `-${plata(subtotal - total)}`))
  }

  // Total en doble tamaño
  partes.push(bytes(ESC, 0x21, 0x30))
  partes.push(lineaCols('TOTAL', plata(total), 16))
  partes.push(bytes(ESC, 0x21, 0x00))

  partes.push(separador('-'))
  partes.push(linea(`Pago: ${METODOS[metodo_pago] || metodo_pago || '-'}${metodo_pago2 ? `: ${plata(Number(total) - Number(monto_pago2))}` : ''}`))
  if (metodo_pago2) partes.push(linea(`  + ${METODOS[metodo_pago2] || metodo_pago2}: ${plata(monto_pago2)}`))
  if (recibido > 0) partes.push(lineaCols(`Recibido ${plata(recibido)}`, `Vuelto ${plata(vuelto)}`))

  partes.push(separador('-'))
  partes.push(bytes(ESC, 0x61, 0x01)) // centrar
  partes.push(linea('Gracias por tu compra!'))
  partes.push(linea('No valido como factura'))
  partes.push(linea(''))
  partes.push(linea(''))
  partes.push(linea(''))

  // Cortar papel
  partes.push(bytes(GS, 0x56, 0x01))

  const data = concat(...partes)
  await enviar(data)
}
