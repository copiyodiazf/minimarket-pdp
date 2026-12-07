import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Registro de lo que no tiene que pasar sin dejar rastro: anular una venta, cambiarle el medio de pago,
// borrar un movimiento de caja o una venta a cuenta. Guarda quién, cuándo, por qué y una foto de cómo era
// (detalle en JSON), así el dueño puede revisarlo aunque el registro original ya no exista.
const Auditoria = sequelize.define('Auditoria', {
  id:         { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  usuario:    { type: DataTypes.STRING(100), allowNull: true },
  accion:     { type: DataTypes.STRING(40), allowNull: false },    // venta_anulada, venta_medio_pago, movimiento_caja_borrado…
  entidad:    { type: DataTypes.STRING(30), allowNull: false },    // venta, movimiento_caja, movimiento_cuenta
  entidad_id: { type: DataTypes.INTEGER, allowNull: true },
  caja_id:    { type: DataTypes.INTEGER, allowNull: true },        // la caja en la que había entrado (para el cierre)
  motivo:     { type: DataTypes.STRING(300), allowNull: true },
  monto:      { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  detalle:    { type: DataTypes.TEXT, allowNull: true },           // JSON con cómo estaba antes
}, {
  tableName: 'auditoria', timestamps: true, updatedAt: false,
  indexes: [{ fields: ['caja_id'] }, { fields: ['accion', 'createdAt'] }],
})

export default Auditoria
