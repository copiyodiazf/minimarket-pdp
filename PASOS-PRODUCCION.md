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

## 3. Crear el servicio en Render con el Blueprint

1. Render → **New → Blueprint** → elegir el repositorio `minimarket-pdp`. Render lee `render.yaml`.
2. Render pide los valores secretos:
   - `DB_HOST`, `DB_PORT`, `DB_USER` y `DB_PASSWORD`: los mismos de Aiven del paso 2.
   - `ADMIN_USUARIO` y `ADMIN_CLAVE`: el primer administrador. La clave tiene que tener 8 caracteres o más.
   - `JWT_SECRET` lo genera Render solo.
3. **Apply**. El primer armado tarda unos 4 minutos.
4. El servicio tiene **autoDeploy apagado**, como los otros sistemas: cada cambio se publica con **Manual Deploy**.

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
