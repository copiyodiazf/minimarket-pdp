import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Foto o PDF del comprobante de un gasto, guardado EN LA BASE (igual que compra_archivos):
// en Render el disco se borra en cada deploy y en cada reinicio, y el archivo se perdía.
const GastoArchivo = sequelize.define('GastoArchivo', {
  gasto_id: { type: DataTypes.INTEGER, primaryKey: true },
  mime:     { type: DataTypes.STRING(100), allowNull: false },
  nombre:   { type: DataTypes.STRING(200), allowNull: true },
  datos:    { type: DataTypes.BLOB('medium'), allowNull: false },
}, { tableName: 'gasto_archivos', timestamps: true, updatedAt: false })

export default GastoArchivo
