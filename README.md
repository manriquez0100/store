# La Página Siguiente

Tienda React para una librería: catálogo, buscador, detalle de producto y pago en OXXO y seguimiento por WhatsApp.

## Ejecutar

```bash
npm install
npm run dev
```

La aplicación quedará disponible en `http://localhost:5174`.

## Pagos

1. Copie `.env.example` a `.env`.
2. Configure los datos del depósito OXXO y el contacto de WhatsApp en `src/services/paymentInstructions.ts`. La confirmación del pago se realiza manualmente.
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

## Compartir un libro como tarjeta

En el detalle, debajo de la portada, «Copiar tarjeta» prepara una imagen PNG para
pegar en Messenger y «Descargar tarjeta» guarda la misma imagen. Incluye marca de
la librería, portada, título, autor, precio en MXN, llegada y un extracto de hasta
220 caracteres del resumen existente. Si la descripción está vacía o no disponible,
se omite. No se genera texto con IA ni se muestran nombres de las plataformas.

La imagen conserva el color de procedencia y avisa cuando el importe o envío es
provisional. Usa una portada neutra si no se puede cargar la original y lo informa.
Se genera en el navegador, sin escribir en Firebase ni enviar mensajes al cliente.
La copia requiere permiso de portapapeles y un navegador compatible; la descarga
PNG es la alternativa. Validación: `node test_book_card_image.mjs`.

## Compartir el ticket como imagen

El ticket permite «Copiar ticket como imagen» para pegar un PNG en Messenger
con Ctrl+V y «Descargar PNG» como alternativa. La copia requiere un navegador
compatible, HTTPS (o localhost) y permiso para el portapapeles. No envía mensajes
automáticamente. La imagen se genera localmente, sin escrituras en Firebase ni
servicios de captura externos, e incluye todos los títulos, subtotales, total,
cuenta autorizada, titular y aviso antifraude. No incluye los botones de la web.

Las portadas se obtienen solo cuando su proveedor permite CORS; si alguna falla,
se usa una miniatura neutra y se avisa, manteniendo completos los datos del pedido.
Si el total está pendiente de confirmar, tampoco se exportan datos de depósito.
La imagen se reutiliza entre copiar y descargar mientras el ticket no cambie.

Validación de exportación: `node test_ticket_image.mjs`.

## Carrito de invitado y ticket de varios libros

«Agregar al carrito» abre `#/carrito`. El carrito se guarda en `localStorage`, sin
login ni escrituras en Firebase, y sincroniza cambios entre pestañas del mismo
navegador. Conserva un ejemplar por ficha y permite quitar títulos. Si el navegador
bloquea el almacenamiento, se avisa que el carrito solo durará en la página actual.
Borrar los datos del navegador elimina esta selección; no se sincroniza con otros
dispositivos ni reserva inventario.

Al generar un ticket se consulta cada ficha seleccionada directamente en Firebase,
sin usar la caché de precios y con hasta cuatro solicitudes simultáneas. Se actualizan
los importes del carrito; una ficha que no se puede consultar o está agotada bloquea
el ticket hasta revisarla. Si algún precio o envío está pendiente, el total queda por
confirmar y no se muestran instrucciones bancarias de depósito.

El ticket muestra una fila horizontal por título, con miniatura, llegada y subtotal,
seguida del total con centavos. Conserva titular, cuenta autorizada y aviso antifraude.
La compra directa en OXXO desde el detalle genera un ticket solo para ese libro;
desde el carrito incluye toda la selección. Confirmación de pago y envío son manuales.

«Ofertas top para ti» reutiliza hasta cuatro libros de la página consultada o elige
cuatro al azar del índice público al entrar directamente a un detalle. No descarga
todo el catálogo. No representa un descuento ni una recomendación personalizada.

Validación: `node test_guest_cart.mjs`, `node test_payment_instructions.mjs`,
`node test_catalog_repository.mjs` y `npm run build`.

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

## Diseño editorial y movimiento

`src/editorial.css` concentra la presentación editorial: bosque, papel cálido,
acentos dorados y portadas con volumen. La vitrina de la portada reutiliza tres
libros de la página ya consultada; no hace lecturas adicionales de Firebase.
Los estantes aparecen suavemente con IntersectionObserver; los resultados no se
retrasan por animaciones. Los placeholders de carga no inventan información.
Los efectos de elevación requieren ratón y se desactivan con movimiento reducido,
al igual que la confirmación visual del carrito. No se añadieron dependencias.

Las etiquetas promocionales heredadas no se presentan como garantías de rareza,
primera edición, descuento o disponibilidad. Se mantienen los colores de las
fuentes y las comprobaciones de edición existentes.

## Llegadas y exportación de imágenes

`src/services/delivery.ts` convierte plazos como `17 to 48 business days` en
fechas en español. Los días hábiles se cuentan de lunes a viernes, sin calendario
de festivos. El carrito y los tickets conservan `deliveryBaseDate`; los pedidos
de Mercado Pago guardan la llegada calculada al preparar su cotización. Abrir
una cotización existente no desplaza su fecha de llegada.

La exportación prueba versiones de mayor resolución y las imágenes alternativas
de la misma ficha. Si el proveedor impide leer los bytes por CORS, usa el endpoint
`/catalog/cover` del Worker configurado en `public/payments-config.json`. Ese
endpoint acepta solo hosts de portadas permitidos; no consulta Firebase.
Una portada eliminada por el proveedor sigue necesitando corregirse en la ficha:
la tarjeta informa el fallo y no exporta una imagen con «LBM» como única portada.

El PNG preparado tiene un enlace de descarga directa para reintentar el guardado
sin volver a generar la tarjeta. Los últimos veinte errores se guardan localmente
en `lbm-card-diagnostics`, con fecha, etapa y tipo de error; no incluyen títulos,
teléfonos, URLs ni credenciales. Los tickets pueden conservar sus datos completos
si alguna miniatura falla, y lo indican al exportar.

`src/readability.css` concentra las correcciones de contraste de ambos temas.
Los PNG usan una paleta clara fija e independiente del tema de pantalla.
Verificación: `npm run test:payments`, `npm run test:cards` y `npm run build`.

## Consultar y compartir el código de afiliado

La ventana de afiliados separa «Quiero afiliarme» de «Ya tengo un código».
La segunda opción recupera automáticamente el código de la sesión actual si
existe; en otro navegador permite consultar por correo, teléfono, nombre completo
o código. El Worker usa coincidencias exactas indexadas y devuelve solo nombre
público, código y foto opcional, sin cambiar el dueño ni exponer contactos. Los registros nuevos
incluyen `nameKey`; los anteriores admiten el nombre tal como fue registrado, o
correo y teléfono. Ante varias coincidencias se pide otro dato, sin adivinar.

`POST /affiliates/recover` requiere la sesión de la tienda y limita los intentos
por sesión en memoria del Worker (diez en diez minutos por instancia; no es una
cuota persistente). No recorre la colección completa ni escribe datos al consultar.
El registro conserva sus condiciones y la comisión de $20 por pedido entregado
con pago aprobado.

«Descargar imagen de mi código» genera un PNG de 1200 × 1500 con nombre de la
librería, slogan, foto circular opcional, nombre del creador y código. No descarga
imágenes ni fuentes remotas, y no incluye datos de contacto. Incluye vista previa
y enlace para guardar el PNG ya preparado.

El registro admite una foto JPG, PNG o WebP de hasta 10 MB. El navegador la
recorta al centro, elimina los metadatos al volver a codificarla y reduce su
resolución a 512 × 512 o menos, con un máximo de 48.000 caracteres de JPEG en
base64. Se guarda en el mismo documento de perfil de Firestore; no necesita un
bucket de Storage. El Worker valida formato JPEG, longitud y dimensiones.

`POST /affiliates/photo` permite cambiar o quitar la foto únicamente del perfil
de la sesión autenticada. Una consulta por nombre, correo, teléfono o código no
autoriza a editar ese perfil: desde otro navegador puede personalizarse la foto
para la descarga actual sin escribirla en Firebase. Las atribuciones de Mercado
Pago conservan solo nombre y código, sin copiar la foto a los pedidos.

## Confianza, títulos encontrados y ofertas

El inicio presenta «Le quitamos lo difícil a comprar libros en línea» y explica
los pagos en OXXO o transferencia sin capturar tarjetas en la tienda. El contador
de títulos encontrados usa 750 más `sales_ledger_stats/all.count`, el mismo
agregado que mantiene el registro de ventas. `GET /storefront/stats` devuelve
únicamente `titlesFound`; no publica nombres, pedidos ni importes privados.
El Worker comparte consultas simultáneas y conserva el resultado durante un
minuto por instancia. El navegador también reutiliza el resultado un minuto.
Una edición de venta no incrementa el agregado; las pruebas de Sandbox usan su
resumen separado. Si el servicio no responde se conserva el mínimo histórico
«750+», sin inventar ventas adicionales.

Las ofertas vigentes tienen etiqueta de porcentaje, precio destacado de 32 px
(28 px en móvil), precio anterior tachado y ahorro real calculado en centavos.
El moño ocupa su propia fila al final de la tarjeta, después del botón, sin
superponerse al contenido. La procedencia conserva su contorno de color.

## Compartir una búsqueda del catálogo

Al pulsar «Buscar en el catálogo», la URL cambia a `/?buscar=...`. Al abrirla
desde otro navegador o recargarla, el buscador recupera el título y consulta sus
resultados actuales en Firebase. Escribir sin enviar el formulario no cambia la
búsqueda ni la dirección. Se conservan los acentos y caracteres especiales.

«Copiar enlace de búsqueda» copia la dirección con el título aplicado; si el
portapapeles no está disponible, muestra el enlace seleccionable. Volver desde
una ficha o usar Atrás/Adelante recupera la consulta correspondiente. El enlace
comparte la consulta, no una copia congelada del catálogo ni datos de clientes.
