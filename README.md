# La Página Siguiente

Tienda React para una librería: catálogo, buscador, detalle de producto y opciones de compra por PayPal u OXXO.

## Ejecutar

```bash
npm install
npm run dev
```

La aplicación quedará disponible en `http://localhost:5174`.

## Pagos

1. Copie `.env.example` a `.env`.
2. Establezca `VITE_PAYPAL_PAYMENT_URL` con el enlace de pago seguro de la cuenta comercial de PayPal. El frontend no contiene ni debe contener claves secretas, datos bancarios ni lógica de cobro.
3. El pago por depósito en OXXO muestra las instrucciones y abre WhatsApp en el número configurado (`477 137 6775`) para que el cliente envíe su comprobante manualmente.

## Firebase / Firestore

El backend guarda automáticamente todos los resultados reales de BuscaLibre y Mercado Libre en la colección `books`: usa el URL del producto para hacer *upsert* y evitar duplicados. Configure el backend antes de reiniciarlo:

```env
FIREBASE_CATALOG_ENABLED=true
FIREBASE_PROJECT_ID=tu-proyecto-firebase
FIREBASE_CATALOG_COLLECTION=books
FIREBASE_SERVICE_ACCOUNT_KEY_PATH=firebase-credentials.json
```

Descargue la cuenta de servicio desde Firebase Console y guárdela como `firebase-credentials.json` en la carpeta raíz de `Scrapper`; nunca la agregue a Git.

La tienda estática (incluido Render) consulta directamente Firestore. No requiere
un backend publicado ni usa `localhost:8000`. Configure antes de compilar:

```env
VITE_CATALOG_SOURCE=firebase
VITE_FIREBASE_PROJECT_ID=tu-proyecto-firebase
VITE_FIRESTORE_COLLECTION=books
VITE_FIREBASE_PUBLIC_INDEX_COLLECTION=catalog_public_index
```

La paginación pide únicamente las 20 fichas elegidas con una consulta `IN` sobre
sus identificadores, sin offsets ni descargar las otras páginas. La búsqueda
global y los saltos de página usan un índice compacto en `catalog_public_index`.
La portada puede reutilizar la copia del navegador durante cinco minutos.
**Las búsquedas de la barra siempre consultan Firebase:** vuelven a leer el
manifiesto, los bloques del índice y las 20 fichas seleccionadas, con HTTP
`no-store`. No se reutilizan resultados de búsquedas anteriores, aunque estén
vacíos. Pulsar Enter repite la consulta incluso si el texto no cambió.

Permite lectura pública de `books` y `catalog_public_index` en las reglas de
Firestore; conserva las escrituras bloqueadas al navegador. Las credenciales de
administración pertenecen exclusivamente al entorno Python de los scrapers.

El escritor local publica los cambios del índice al confirmar cada guardado.
Si falla la publicación, informa del error y deja el checkpoint pendiente para
reintentar sin duplicar el libro. Los bloques sin cambios no se reescriben.
No necesita estar accesible desde Internet: Render solo lee Firebase. Para crear
el índice por primera vez, desde `Scrapper`, ejecuta:

```powershell
.\.venv\Scripts\python.exe -m public_catalog_index
```

El índice contiene identificadores, datos bibliográficos y el precio público para
ordenar todas las coincidencias antes de paginar. Las fichas y fotos se leen solo
para los 20 libros de la página actual. Para actualizar
cambios hechos manualmente sin `updatedAt`, ejecuta `sync_catalog.py --refresh`
antes de volver a publicar el índice, o espera la revisión diaria del escritor.

Después de cambiar las variables `VITE_*` o el código, vuelve a compilar y
desplegar en Render. No necesitas crear un servicio Python público para la tienda.

Validación local: `npm run build` y `node test_catalog_repository.mjs`.

## Búsqueda y pago en OXXO

La cabecera comparte el buscador entre catálogo y detalle. Al escribir, la
presentación se sustituye por los resultados en la misma zona y se conserva el
foco, también en celular. Las búsquedas continúan consultando Firebase.

«Pagar en OXXO» abre instrucciones con portada, título, importe con centavos,
llegada estimada y el número de depósito configurado en
`src/services/paymentInstructions.ts`. Incluye copiar el número, imprimir/guardar
el ticket y abrir WhatsApp para confirmar el pedido o compartir el comprobante.
La página no pide tarjeta, NIP, CVV ni contraseña del cliente.

Si el precio no está disponible o el envío está pendiente de cotizar, el ticket
solicita confirmar el total por WhatsApp antes de mostrar instrucciones de depósito.
No registra pagos ni reserva inventario: la confirmación sigue siendo manual.

Validación adicional: `node test_payment_instructions.mjs`.

## Orden de búsqueda

El selector «Ordenar por» ofrece relevancia, precio de menor a mayor y precio de
mayor a menor. Cambiar el orden vuelve a la primera página; las siguientes páginas
conservan ese orden. Los libros sin precio van al final en ambas direcciones.
Las búsquedas siguen consultando Firebase y no descargan todas las fichas.

El escritor debe publicar el índice con precios usando `public_catalog_index.py`.
La actualización inicial usa el espejo SQLite existente, sin volver a escanear
las tiendas. Un cambio posterior de precio actualiza también su bloque del índice
y el manifiesto (dos escrituras adicionales); cambiar el orden desde la tienda no
escribe en Firebase. Las fotos no modifican este índice.

## Portada y estantes especializados

El contador animado aparece junto a «750+ títulos encontrados» en la presentación
y conserva el factor configurado (total del catálogo × 100). El encabezado mantiene
un buscador compacto. Al copiar el contador solo se obtiene la cifra visible;
la animación sigue avanzando de cero al total y respeta movimiento reducido.

La portada abre «Libros con historia», un fondo procedente principalmente de
AbeBooks y Tobeira de Oza. «Primeras ediciones» usa indicios explícitos en título,
edición o formato; la procedencia por sí sola no acredita una primera edición.
Se excluyen menciones de facsímil, reimpresión y negaciones. La confirmación final
de edición y estado sigue siendo manual. «Todo el catálogo» y las búsquedas
normales incluyen todas las fuentes.

Los estantes filtran el índice compacto antes de paginar y leen como máximo 20
fichas por página. No descargan un segundo catálogo para poblar una vitrina.
El índice añade `source` y `firstEdition`, sin publicar costos ni márgenes.
Tras actualizar el escritor se publica desde el espejo SQLite existente, sin
reinsertar los libros. Un cambio de procedencia o de edición puede actualizar
su bloque y el manifiesto; una publicación idéntica no añade escrituras.

## Colores de las ofertas

El fondo de la tarjeta y de la portada en el detalle identifica la fuente de la
oferta: Amazon amarillo, BuscaLibre naranja, AbeBooks verde, Tobeira de Oza
morado y Mercado Libre azul. Las fuentes desconocidas usan un fondo neutro.
No se muestran etiquetas con los nombres de las plataformas al cliente.
