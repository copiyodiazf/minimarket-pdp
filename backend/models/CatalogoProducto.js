import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Catálogo de referencia con códigos de barras: Precios Claros / SEPA (licencia CC BY 4.0)
// más lo que suma Open Food Facts (licencia ODbL) de productos que no están en SEPA.
// NO es la mercadería del minimarket (eso es la tabla productos): sirve para dar de alta
// un producto con solo escanearlo, con nombre, marca, presentación y un precio sugerido.
const CatalogoProducto = sequelize.define('CatalogoProducto', {
  ean:             { type: DataTypes.STRING(14), primaryKey: true },
  descripcion:     { type: DataTypes.STRING(200), allowNull: false },
  marca:           { type: DataTypes.STRING(120) },
  presentacion:    { type: DataTypes.STRING(60) },
  categoria:       { type: DataTypes.STRING(60) },
  precio_ref_sgo:  { type: DataTypes.INTEGER },   // mediana en sucursales de Santiago del Estero
  precio_ref_pais: { type: DataTypes.INTEGER },   // mediana en todo el país
  sucursales:      { type: DataTypes.INTEGER, defaultValue: 0 },   // qué tan común es
  sugerido:        { type: DataTypes.BOOLEAN, defaultValue: false }, // del surtido inicial sugerido
  fuente:          { type: DataTypes.STRING(10), defaultValue: 'SEPA' }, // SEPA u OFF (Open Food Facts)
}, {
  tableName: 'catalogo_productos', timestamps: false,
  indexes: [{ fields: ['categoria'] }, { fields: ['sugerido'] }],
})

export default CatalogoProducto
