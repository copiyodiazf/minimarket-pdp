import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'
import Producto from './Producto.js'

// Otros códigos de barras del MISMO producto: la fábrica cambió el código y en la calle circulan los dos
// (Levité, Frigor, Pepsi…), o el mismo producto quedó cargado dos veces y se unificó.
// El código principal sigue en productos.codigo_barras. Acá se guarda sin ceros adelante.
const ProductoCodigo = sequelize.define('ProductoCodigo', {
  codigo:      { type: DataTypes.STRING(50), primaryKey: true },
  producto_id: { type: DataTypes.INTEGER, allowNull: false },
  origen:      { type: DataTypes.STRING(160) },   // por qué se agregó ("Unificado: era #123 …", "Asociado desde la caja")
}, {
  tableName: 'producto_codigos', timestamps: true, updatedAt: false,
  indexes: [{ fields: ['producto_id'] }],
})

ProductoCodigo.belongsTo(Producto, { foreignKey: 'producto_id', as: 'producto' })
Producto.hasMany(ProductoCodigo,   { foreignKey: 'producto_id', as: 'codigos' })

export default ProductoCodigo
