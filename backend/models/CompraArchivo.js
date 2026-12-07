import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Foto o PDF del remito/factura de una compra, guardado EN LA BASE.
// ⚠️ POR QUÉ: en Render el disco del servidor se borra en cada deploy y en cada reinicio (el plan free se
// duerme y se reinicia seguido), así que un archivo en public/uploads se perdía. En la base queda para siempre.
// Va en su propia tabla para que listar compras no arrastre los archivos.
const CompraArchivo = sequelize.define('CompraArchivo', {
  compra_id: { type: DataTypes.INTEGER, primaryKey: true },
  mime:      { type: DataTypes.STRING(100), allowNull: false },
  nombre:    { type: DataTypes.STRING(200), allowNull: true },
  datos:     { type: DataTypes.BLOB('medium'), allowNull: false },   // hasta 16 MB; las fotos llegan comprimidas
}, { tableName: 'compra_archivos', timestamps: true, updatedAt: false })

export default CompraArchivo
