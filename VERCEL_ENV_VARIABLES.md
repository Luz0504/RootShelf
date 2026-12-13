# Variables de Entorno para Vercel — RootShelf

Esta guía documenta **todas las variables de entorno leídas actualmente en el código fuente de RootShelf** (`app/`, `src/` y `next.config.mjs`), junto con sus criterios de seguridad y configuración para los entornos **Preview (TEST)** y **Production** en Vercel.

> **Nota de seguridad:** Ninguna variable marcada como **Secreta** debe llevar el prefijo `NEXT_PUBLIC_`, ya que Next.js expone al navegador cualquier variable que comience con `NEXT_PUBLIC_`.

---

## Resumen rápido de variables utilizadas en el código

| Variable | Obligatoriedad | Visibilidad | Preview | Production | ¿Cambia entre TEST y PROD? |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Obligatoria | Pública | Sí | Sí | Solo si usás proyectos Supabase distintos |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Obligatoria *(o `NEXT_PUBLIC_SUPABASE_ANON_KEY`)* | Pública | Sí | Sí | Solo si usás proyectos Supabase distintos |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Opcional *(respaldo de la anterior)* | Pública | Solo si no usás `PUBLISHABLE_KEY` | Solo si no usás `PUBLISHABLE_KEY` | Solo si usás proyectos Supabase distintos |
| `SUPABASE_SERVICE_ROLE_KEY` | Obligatoria *(o `SUPABASE_SECRET_KEY`)* | **Secreta** | Sí | Sí | Solo si usás proyectos Supabase distintos |
| `SUPABASE_SECRET_KEY` | Opcional *(respaldo de la anterior)* | **Secreta** | Solo si no usás `SERVICE_ROLE_KEY` | Solo si no usás `SERVICE_ROLE_KEY` | Solo si usás proyectos Supabase distintos |
| `MP_ACCESS_TOKEN` | Obligatoria | **Secreta** | Sí (TEST) | Sí (PROD) | **Sí** |
| `MP_WEBHOOK_SECRET` | Obligatoria | **Secreta** | Sí (TEST) | Sí (PROD) | **Sí** |
| `MP_ENVIRONMENT` | Opcional *(default `'test'`, recomendada)* | Servidor (no pública) | `test` | `production` | **Sí** |
| `MP_PREMIUM_MONTHLY_AMOUNT` | Opcional *(default `3500`)* | Servidor (no pública) | Sí | Sí | Normalmente no |
| `MP_CURRENCY` | Opcional *(default `'ARS'`)* | Servidor (no pública) | Sí | Sí | Normalmente no |
| `MP_TEST_PAYER_EMAIL` | Opcional *(solo para TEST)* | Servidor (no pública) | Sí (en TEST) | **No configurar** | **Sí** |
| `APP_URL` | Opcional | Servidor / URL | **No recomendada** *(usa URL dinámica)* | Opcional / Recomendada | **Sí** |

---

## 1. Supabase (Auth, base de datos y cliente administrativo)

### `NEXT_PUBLIC_SUPABASE_URL`
1. **Nombre exacto:** `NEXT_PUBLIC_SUPABASE_URL`
2. **Obligatoriedad:** Obligatoria.
3. **Para qué se utiliza:** URL base del proyecto Supabase usada tanto en el navegador (`src/lib/supabase.js`) como en las API Routes del servidor (`src/lib/supabaseAdmin.js`) para autenticación, consultas de historias/perfiles/límites y validación de sesiones.
4. **Dónde obtener su valor:** Supabase Dashboard → **Project Settings** → **Data API** (o **API Settings**) → **Project URL**.
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** **Pública** (se incluye en el bundle del cliente).
7. **Diferencia TEST vs PRODUCTION:** Igual si compartís un mismo proyecto Supabase; diferente si tenés un proyecto Supabase de pruebas/staging y otro de producción.

---

### `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
1. **Nombre exacto:** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
2. **Obligatoriedad:** Obligatoria (siempre que no uses la alternativa `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
3. **Para qué se utiliza:** Clave pública del cliente Supabase (`src/lib/supabase.js` y respaldo de verificación JWT en `src/lib/supabaseAdmin.js`) para iniciar sesión, registrar usuarios y consultar datos respetando las políticas RLS.
4. **Dónde obtener su valor:** Supabase Dashboard → **Project Settings** → **API Keys** → **Publishable key**.
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** **Pública** (se expone al navegador).
7. **Diferencia TEST vs PRODUCTION:** Igual si compartís proyecto Supabase; diferente si separás proyectos por entorno.

---

### `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(alternativa de respaldo)*
1. **Nombre exacto:** `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. **Obligatoriedad:** Opcional. El código la utiliza únicamente como respaldo si `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no está definida (`src/lib/supabase.js` y `src/lib/supabaseAdmin.js`).
3. **Para qué se utiliza:** Misma función que `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` usando el formato legado `anon public`.
4. **Dónde obtener su valor:** Supabase Dashboard → **Project Settings** → **API Keys** → pestaña **Legacy anon, service_role API keys** → clave `anon` (`public`).
5. **Entornos en Vercel:** Solo en **Preview** o **Production** si decidís no usar `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
6. **Visibilidad:** **Pública**.
7. **Diferencia TEST vs PRODUCTION:** Igual criterio que `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

---

### `SUPABASE_SERVICE_ROLE_KEY`
1. **Nombre exacto:** `SUPABASE_SERVICE_ROLE_KEY`
2. **Obligatoriedad:** Obligatoria (siempre que no uses la alternativa `SUPABASE_SECRET_KEY`). Sin esta clave fallarán `/api/subscriptions/create`, `/api/subscriptions/verify`, `/api/subscriptions/cancel` y `/api/webhooks/mercadopago`.
3. **Para qué se utiliza:** Inicializa el cliente administrativo de Supabase exclusivamente en el servidor (`src/lib/supabaseAdmin.js`) para verificar el JWT del usuario y actualizar `public.user_subscriptions` y `public.subscription_webhook_events` omitiendo las restricciones de escritura de RLS.
4. **Dónde obtener su valor:** Supabase Dashboard → **Project Settings** → **API Keys** → **Secret keys** (formato moderno `sb_secret_...`) o pestaña **Legacy API keys** → `service_role` (`secret`).
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** **Secreta** (uso estricto de servidor; nunca exponer al cliente).
7. **Diferencia TEST vs PRODUCTION:** Igual si compartís proyecto Supabase; diferente si separás proyectos por entorno.

---

### `SUPABASE_SECRET_KEY` *(alternativa de respaldo)*
1. **Nombre exacto:** `SUPABASE_SECRET_KEY`
2. **Obligatoriedad:** Opcional. Respaldo automático en `src/lib/supabaseAdmin.js` si `SUPABASE_SERVICE_ROLE_KEY` no está definida.
3. **Para qué se utiliza:** Misma función administrativa de servidor que `SUPABASE_SERVICE_ROLE_KEY`.
4. **Dónde obtener su valor:** Supabase Dashboard → **Project Settings** → **API Keys** → **Secret keys**.
5. **Entornos en Vercel:** Solo si no configuraste `SUPABASE_SERVICE_ROLE_KEY`.
6. **Visibilidad:** **Secreta**.
7. **Diferencia TEST vs PRODUCTION:** Igual criterio que `SUPABASE_SERVICE_ROLE_KEY`.

---

## 2. Mercado Pago (suscripciones, checkout, webhooks y cancelaciones)

### `MP_ACCESS_TOKEN`
1. **Nombre exacto:** `MP_ACCESS_TOKEN`
2. **Obligatoriedad:** Obligatoria (`src/lib/mercadopago.js` lanza error si falta).
3. **Para qué se utiliza:** Autentica todas las llamadas server-side hacia `https://api.mercadopago.com`:
   - `POST /preapproval` en `/api/subscriptions/create` (crear checkout mensual).
   - `GET /preapproval/{id}` en `/api/subscriptions/verify` y webhooks (consultar estado real).
   - `PUT /preapproval/{id}` en `/api/subscriptions/cancel` (cancelar suscripción).
   - `GET /authorized_payments/{id}` y `GET /v1/payments/{id}` en `/api/webhooks/mercadopago` (conciliar cobros recurrentes).
4. **Dónde obtener su valor:** Panel de Mercado Pago Developers → **Tus integraciones** → tu aplicación → **Credenciales de prueba** (para TEST) o **Credenciales de producción** (para PRODUCTION) → **Access Token**.
5. **Entornos en Vercel:** **Preview** (token de prueba de la cuenta vendedora de test) y **Production** (token de producción de la cuenta cobradora real).
6. **Visibilidad:** **Secreta** (uso exclusivo en servidor).
7. **Diferencia TEST vs PRODUCTION:** **Sí, obligatoriamente diferente.** Nunca mezclar un Access Token de prueba en producción ni uno de producción en pruebas.

---

### `MP_WEBHOOK_SECRET`
1. **Nombre exacto:** `MP_WEBHOOK_SECRET`
2. **Obligatoriedad:** Obligatoria para recibir notificaciones. Si falta o tiene un placeholder, `POST /api/webhooks/mercadopago` rechaza cualquier webhook con HTTP `500`.
3. **Para qué se utiliza:** Verifica la firma criptográfica HMAC-SHA256 (`x-signature` y `x-request-id` según el manifest oficial `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`) en `verifyMercadoPagoWebhookSignature()` (`src/lib/mercadopago.js`).
4. **Dónde obtener su valor:** Panel de Mercado Pago Developers → **Tus integraciones** → tu aplicación → **Webhooks** → **Configurar notificaciones** → **Clave secreta** generada para la URL del entorno.
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** **Secreta** (uso exclusivo en servidor).
7. **Diferencia TEST vs PRODUCTION:** **Sí.** Cada configuración de webhook (y cada modo, Prueba vs Producción) genera su propia clave secreta en el panel de Mercado Pago.

---

### `MP_ENVIRONMENT`
1. **Nombre exacto:** `MP_ENVIRONMENT`
2. **Obligatoriedad:** Opcional en código (valor por defecto: `'test'`), pero **recomendada explícitamente** para evitar ambigüedades al pasar a producción.
3. **Para qué se utiliza:** Controla la bandera `isTestMode` (`environment !== 'production'`) en `src/lib/mercadopago.js`. Mientras sea distinto de `'production'`, permite usar `MP_TEST_PAYER_EMAIL` en la creación de suscripciones.
4. **Dónde obtener su valor:** Valor literal: `test` o `production`.
5. **Entornos en Vercel:** **Preview** (`test`) y **Production** (`production` cuando esté en vivo, o `test` durante QA).
6. **Visibilidad:** Interna de servidor (no lleva prefijo `NEXT_PUBLIC_`).
7. **Diferencia TEST vs PRODUCTION:** **Sí:** `test` en entorno de pruebas y `production` en producción.

---

### `MP_PREMIUM_MONTHLY_AMOUNT`
1. **Nombre exacto:** `MP_PREMIUM_MONTHLY_AMOUNT`
2. **Obligatoriedad:** Opcional (valor por defecto en código: `3500`).
3. **Para qué se utiliza:** Define el monto numérico (`transaction_amount`) enviado a Mercado Pago al crear cada suscripción mensual (`src/lib/mercadopago.js`).
4. **Dónde obtener su valor:** Valor numérico definido para el plan (actualmente `3500`). *(Debe coincidir con el precio mostrado en `app/premium/page.jsx` y `app/profile/page.jsx`).*
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** Interna de servidor.
7. **Diferencia TEST vs PRODUCTION:** Normalmente igual (`3500`). Puede cambiarse en Preview solo si querés probar otro importe.

---

### `MP_CURRENCY`
1. **Nombre exacto:** `MP_CURRENCY`
2. **Obligatoriedad:** Opcional (valor por defecto en código: `'ARS'`).
3. **Para qué se utiliza:** Define el identificador de moneda (`currency_id`) enviado a Mercado Pago en `auto_recurring.currency_id` (`src/lib/mercadopago.js`).
4. **Dónde obtener su valor:** Código de moneda de la cuenta Mercado Pago correspondiente al país (`ARS` para Argentina).
5. **Entornos en Vercel:** **Preview** y **Production** (ambos).
6. **Visibilidad:** Interna de servidor.
7. **Diferencia TEST vs PRODUCTION:** Igual (`ARS`).

---

### `MP_TEST_PAYER_EMAIL`
1. **Nombre exacto:** `MP_TEST_PAYER_EMAIL`
2. **Obligatoriedad:** Opcional (necesaria en modo **TEST** cuando iniciás sesión en RootShelf con un correo real como Gmail, ya que Mercado Pago exige que vendedor y pagador sean ambos `@testuser.com` y pertenecientes a **cuentas distintas**).
3. **Para qué se utiliza:** Cuando `MP_ENVIRONMENT` es distinto de `'production'`, `createMercadoPagoPreapproval()` (`src/lib/mercadopago.js`) utiliza este correo como `payer_email` en lugar del email real del usuario autenticado en RootShelf.
4. **Dónde obtener su valor:** Panel de Mercado Pago Developers → **Tus integraciones** → **Cuentas de prueba** → crear una cuenta compradora (del mismo país, ej. `MLA`) distinta a la cuenta vendedora dueña de `MP_ACCESS_TOKEN`, y copiar su correo `@testuser.com`.
5. **Entornos en Vercel:** **Solo en Preview** (o mientras Production esté en modo `test`). **No debe configurarse en Production real.**
6. **Visibilidad:** Interna de servidor.
7. **Diferencia TEST vs PRODUCTION:** **Sí:** en TEST lleva el `@testuser.com` de la cuenta compradora de prueba; en PRODUCTION **debe eliminarse o dejarse vacía** para cobrar al email real de cada usuario.

---

## 3. URLs de la aplicación y redirecciones

### `APP_URL`
1. **Nombre exacto:** `APP_URL`
2. **Obligatoriedad:** Opcional. Si no está definida (o vale `'MY_APP_URL'`), `getAppBaseUrl(req)` en `src/lib/mercadopago.js` la deduce automáticamente usando los encabezados `x-forwarded-host` / `x-forwarded-proto` que Vercel envía en cada request.
3. **Para qué se utiliza:** Construye las URLs absolutas que se envían a Mercado Pago al crear una suscripción:
   - `back_url`: `<baseUrl>/premium?mp_return=1`
   - `notification_url`: `<baseUrl>/api/webhooks/mercadopago` *(Mercado Pago exige `https://`)*.
4. **Dónde obtener su valor:** URL pública HTTPS de tu despliegue en Vercel (ej. `https://tu-dominio.vercel.app` o tu dominio propio).
5. **Entornos en Vercel:**
   - **Production:** Opcional pero recomendada con tu dominio HTTPS canónico definitivo.
   - **Preview:** **No configurarla** (así Vercel resuelve dinámicamente la URL de cada Preview Deployment mediante `x-forwarded-host`).
6. **Visibilidad:** Pública / configuración de servidor (no secreta).
7. **Diferencia TEST vs PRODUCTION:** **Sí** (cada entorno apunta a su propia URL HTTPS; en Preview es preferible omitirla).

---

## 4. Aclaración sobre variables en `.env.example` / build que NO debés configurar en Vercel

Para evitar confusiones al revisar el repositorio, estas variables aparecen en archivos de configuración o plantilla pero **no deben agregarse manualmente en Vercel** o **no las consume el código actualmente**:

- **`NEXT_DIST_DIR`**: Gestionada automáticamente por `next.config.mjs` (`.next-dev` para `dev` y `.next` para `build`) y por los scripts de `package.json`. No debe definirse en Vercel para no romper la ruta de salida estándar `.next`.
- **`MP_PUBLIC_KEY` y `GEMINI_API_KEY`**: Figuran únicamente en `.env.example` como plantilla, pero tras revisar todo `app/` y `src/`, **ningún archivo del proyecto las lee actualmente** (el checkout usa redirección a `init_point` de Mercado Pago y la app no realiza llamadas a Gemini).

---

## 5. Checklist de configuración recomendada en Vercel

### A. Para probar Mercado Pago en modo TEST (entorno Preview o QA)

Configurá estas variables en Vercel (**Preview**):

- `NEXT_PUBLIC_SUPABASE_URL` = URL de tu proyecto Supabase
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = Publishable key de tu proyecto Supabase
- `SUPABASE_SERVICE_ROLE_KEY` = Secret / service_role key de tu proyecto Supabase
- `MP_ACCESS_TOKEN` = **Access Token de PRUEBA** de tu cuenta **vendedora de test** en Mercado Pago
- `MP_WEBHOOK_SECRET` = **Clave secreta del Webhook** configurada en Mercado Pago apuntando a `https://<tu-url-preview-o-qa>/api/webhooks/mercadopago`
- `MP_ENVIRONMENT` = `test`
- `MP_PREMIUM_MONTHLY_AMOUNT` = `3500`
- `MP_CURRENCY` = `ARS`
- `MP_TEST_PAYER_EMAIL` = Correo `@testuser.com` de tu **segunda cuenta compradora de prueba** (distinta al vendedor)
- *(No definir `APP_URL` en Preview para que use `x-forwarded-host` automáticamente)*

**Pasos externos necesarios en modo TEST:**
1. Haber ejecutado `supabase/migrations/20261115_mercadopago_subscriptions.sql` en el SQL Editor de Supabase.
2. En **Supabase → Authentication → URL Configuration**, agregar la URL de Preview/QA a **Redirect URLs** (`https://<tu-url>/auth/confirm` y `https://<tu-url>/auth/confirm?type=recovery`).
3. En **Mercado Pago Developers → Webhooks**, activar los eventos `subscription_preapproval`, `subscription_authorized_payment` y `payment`.

---

### B. Para pasar a Producción (entorno Production en Vercel)

Configurá estas variables en Vercel (**Production**):

- `NEXT_PUBLIC_SUPABASE_URL` = URL de tu proyecto Supabase de producción
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = Publishable key de tu proyecto Supabase de producción
- `SUPABASE_SERVICE_ROLE_KEY` = Secret / service_role key de tu proyecto Supabase de producción
- `MP_ACCESS_TOKEN` = **Access Token de PRODUCCIÓN** de la cuenta real cobradora en Mercado Pago
- `MP_WEBHOOK_SECRET` = **Clave secreta del Webhook de PRODUCCIÓN** generada en Mercado Pago para `https://<tu-dominio-produccion>/api/webhooks/mercadopago`
- `MP_ENVIRONMENT` = `production`
- `MP_PREMIUM_MONTHLY_AMOUNT` = `3500`
- `MP_CURRENCY` = `ARS`
- `APP_URL` = `https://<tu-dominio-produccion>` *(ej. dominio principal HTTPS)*
- **Eliminar / no definir `MP_TEST_PAYER_EMAIL`** en Production.

**Pasos externos necesarios al pasar a Producción:**
1. Verificar que `supabase/migrations/20261115_mercadopago_subscriptions.sql` esté aplicada en el Supabase de producción.
2. Registrar `https://<tu-dominio-produccion>/api/webhooks/mercadopago` en el modo **Producción** del panel de Webhooks de Mercado Pago (eventos: `subscription_preapproval`, `subscription_authorized_payment`, `payment`) y copiar su nueva clave secreta en `MP_WEBHOOK_SECRET`.
3. En **Supabase → Authentication → URL Configuration**, actualizar **Site URL** a `https://<tu-dominio-produccion>` y agregar `https://<tu-dominio-produccion>/auth/confirm` en **Redirect URLs**.
4. Hacer un Redeploy en Vercel después de guardar las variables (especialmente obligatorio si cambiaste variables `NEXT_PUBLIC_*`, ya que se inyectan en tiempo de build).
