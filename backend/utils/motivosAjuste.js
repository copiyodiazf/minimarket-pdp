// Motivos de un ajuste de stock. Separan lo que es control (conteo) de lo que es pérdida
// (rotura, vencido, faltante) y de lo que se consume adentro del complejo (personal, árbitros, eventos).
export const MOTIVOS_AJUSTE = {
  conteo:          'Conteo / inventario',
  rotura:          'Rotura',
  vencido:         'Vencido',
  consumo_interno: 'Consumo interno',
  faltante:        'Faltante (no aparece)',
  devolucion:      'Devolución al proveedor',
  otro:            'Otro',
}
