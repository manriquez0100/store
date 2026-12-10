# Publicar la rama Mercado Pago

Estado actual (10 de diciembre de 2026): la tienda de producción se despliega
desde `main` en Render. El receptor de pagos y el programa de afiliados funcionan
en Cloudflare Workers con las credenciales existentes; no necesitan la PC
encendida. Python y sus navegadores siguen siendo necesarios para los scrapers.
Las instrucciones de activación local de abajo describen el modo anterior u
opcional, no un requisito de los pagos publicados.

Rama de la tienda: `feature/mercadopago`. El frontend puede seguir en el servicio actual de Render; Python y los navegadores siguen en la PC. No subas `mercadopago.env`, copias de credenciales ni el backend completo como sitio estático.

## Servicio de Render existente

1. En el servicio que sirve `https://los-libros-de-la-buena-memoria-edks.onrender.com`, despliega el commit aprobado de `main`.
2. Configura Build Command: `npm ci && npm run build`. Publish Directory: `dist`.
3. Mantén `VITE_FIREBASE_PROJECT_ID=store-ea555`, `VITE_CATALOG_SOURCE=firebase` y `VITE_FIREBASE_PUBLIC_INDEX_COLLECTION=catalog_public_index`. No necesitas secretos de Mercado Pago en Render.
4. Despliega manualmente. `public/firebase-config.json` es configuración web pública, sin credenciales administrativas. No publiques la raíz de la carpeta, solo `dist`.

`render.yaml` proporciona una alternativa para crear un sitio estático independiente, con despliegues automáticos deshabilitados. Si eliges esa alternativa, su nueva URL debe reemplazar `MP_STORE_URL` en la PC y en el panel de Mercado Pago antes de habilitar cobros.

## Activación local después de publicar

En `Scrapper`, ejecuta:

```powershell
.\.venv\Scripts\python.exe check_mercadopago.py --production --frontend
```

El comando solo consulta; no crea órdenes ni cobra. Comprueba autenticación, tipo de cuenta, entorno productivo, HTTPS y que la tienda publicada realmente incluya el checkout. Mientras falte publicar, informará el pendiente.

Cuando pase, cierra la instancia anterior del backend y ejecuta `Scrapper/start_mercadopago_production.bat`. Ese archivo vuelve a comprobar, cambia `MP_ENABLED=true` e inicia Python. Si falla una comprobación, no habilita cobros. Conserva la PC encendida para preparar nuevos pagos, conciliar estados y generar avisos.

## Verificación posterior

- Abrir ficha → Mercado Pago; completar datos y comprobar el total antes del checkout.
- No capturar tarjetas reales para QA. Usar la copia `mercadopago.test.env` con `MP_ENV_FILE=mercadopago.test.env` y una URL de pruebas para las pruebas de acreditación.
- El regreso nunca confirma por sí solo un pago. Esperar la verificación de Mercado Pago y revisar «Compras y envíos».
- Activar las notificaciones del navegador desde el panel vendedor. Funcionan con el panel abierto; para correo configurar SMTP en la PC. Si la PC está apagada, los estados y avisos se recuperan al encenderla.
- Los Webhooks públicos aún necesitan un receptor HTTPS independiente. El modo local usa conciliación por API; no publicar todo el puerto 8000 ni las rutas administrativas.

La activación de credenciales de producción en Mercado Pago no equivale a una prueba de pago acreditado. No se ha realizado un cargo real como parte de esta actualización.

Sandbox acreditado el 3 de diciembre de 2026: compra desde localhost por $479.00 MXN, tarjeta oficial de prueba terminada en 0366. La API de Orders confirmó `processed/accredited`; la tienda local mostró «Pago confirmado» y el panel vendedor «1 pagos por atender», marcado PRUEBA. Pedido `b2437a39-c20d-4744-b4db-8ed840e2b4b7`. Falta validar el regreso automático en el sitio público después del despliegue; no se probó entrega de correo ni permiso de notificaciones de escritorio.
