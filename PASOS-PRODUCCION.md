# Subir el minimarket a producción (Render + Aiven)

Es **un solo servicio** en Render: el servidor también entrega las pantallas. Ocupa 1 de los 25 del plan Hobby.

La base va en **Aiven**, en el mismo servidor que ya usan Rítmica y Bellatrix, como una base nueva (`minimarket_pdp`). No se crea otro servicio en Aiven.

## 1. Subir el código a GitHub (privado)

Crear el repositorio **privado** `minimarket-pdp` en GitHub, vacío y sin README. Después, en esta carpeta (`sistema/`):

```
git remote add origin https://github.com/copidiaz17/minimarket-pdp.git
git push -u origin main
```

El `.env` y `produccion.env` no se suben: están en `.gitignore`.

## 2. Copiar los productos a Aiven

1. Copiar `produccion.env.example` como `produccion.env` y completarlo con los datos del servidor de Aiven. Son los mismos que usa Bellatrix en Render: host, puerto, usuario y clave. `DB_NAME` queda en `minimarket_pdp`.
2. Correr:
   ```
   cd backend
   node scripts/copiar-a-produccion.mjs
   ```
   - **Qué hace:** crea la base `minimarket_pdp` y copia rubros, productos con stock y precio, otros códigos, el catálogo de 80.556 códigos de barras y los ajustes de stock. Tarda unos minutos.
   - **Qué no copia:** usuarios ni ventas.
   - **Si lo corrés dos veces,** no pisa nada; para pisarlo hay que agregar `--reemplazar`.
   - **Nunca muestra la clave.**

## 3. Crear el Web Service en Render

Render → **New → Web Service** → conectar el repositorio `minimarket-pdp` y completar así:

| Campo | Valor |
|---|---|
| Name | `minimarket-pdp` |
| Branch | `main` |
| Region | Oregon (la misma que Bellatrix) |
| Root Directory | *(vacío)* |
| Language | Node |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Instance Type | Free para mostrarlo · **Starter para el uso real** |

**Environment Variables:**

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` | los de Aiven, los mismos del paso 2 |
| `DB_NAME` | `minimarket_pdp` |
| `DB_SSL` | `true` |
| `JWT_SECRET` | botón **Generate** (una clave al azar) |
| `ADMIN_USUARIO` | el usuario del primer administrador |
| `ADMIN_CLAVE` | su clave, de 8 caracteres o más |

**Advanced:**
- Health Check Path: `/api/health`
- Auto-Deploy: **No**. Cada cambio se publica con **Manual Deploy**, como en los otros sistemas.

**Create Web Service.** El primer armado tarda unos 4 minutos.

*(Alternativa: **New → Blueprint** crea el mismo servicio leyendo `render.yaml`, y solo pide los valores secretos.)*

## 4. Primer ingreso

1. Abrir `https://minimarket-pdp.onrender.com` y entrar con `ADMIN_USUARIO` / `ADMIN_CLAVE`.
2. En **Configuración**, cambiar la contraseña y crear los usuarios de los cajeros (rol "ventas").
3. En Render → Environment, **borrar `ADMIN_CLAVE`**. Solo se usa la primera vez: el administrador ya quedó guardado en la base.

## 5. Antes de que el minimarket venda en serio

1. **Sacar el stock de muestra.** Vuelve todo a 0, para que el dueño cargue el stock real. Desde esta compu:
   ```
   cd backend
   node --env-file=../produccion.env scripts/stock-muestra.mjs quitar
   ```
2. **Pasar el servicio a plan Starter** (unos US$7 por mes). En el plan free se duerme a los 15 minutos sin uso y el cajero espera cerca de un minuto cada vez que vuelve a abrir la caja.
3. **Dominio propio (opcional):** la receta está en la memoria "Dominio .ar → Render".
