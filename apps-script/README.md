# Recepción de formularios y códigos de visita (Google Apps Script)

Recibe las solicitudes del sitio. Todo queda en tu cuenta de Google (UMCE): una planilla con las solicitudes, los avisos por correo y
los códigos de visita firmados. La ficha de la etapa 2 (nómina de estudiantes, sin RUT) también se envía desde la página y queda en la hoja *Fichas*; solo se acepta si el código corresponde a una visita aprobada.

## Cómo funciona

1. El colegio envía la solicitud desde el sitio → se agrega una fila **Pendiente** en la hoja *Visitas* (o *Charlas*) y llega un
   aviso a `lab.macedonia@umce.cl` (responder ese correo le contesta al profesor/a).
2. Cuando la Dirección acepta, cambias **Estado** a **Aprobada** en la planilla.
3. El script genera el **código de visita** (firmado con tu llave privada), lo anota en la fila y envía al profesor/a un correo con el
   enlace que abre y habilita la ficha de la etapa 2. Si ya tiene código, no se genera otro.
4. El profesor/a completa la ficha en la página y presiona «Enviar ficha»: queda en la hoja *Fichas* y te llega un aviso.

## Puesta en marcha (una sola vez, ~10 minutos)

1. Crea una **planilla de Google** nueva (por ejemplo «Solicitudes del sitio MACEDONIA») en tu cuenta de la UMCE.
2. **Extensiones → Apps Script**. En el editor: ⚙ *Configuración del proyecto* → marca *Mostrar el archivo «appsscript.json»*.
   Crea los archivos `Codigo.gs` y `Ecdsa.gs` (pega el contenido de esta carpeta) y reemplaza el contenido de `appsscript.json`.
3. **Llave privada.** Hay dos caminos:
   - *Usar la que ya tienes* (la del par que creaste con `assets/herramientas/codigos-visita.html`, guardada en tu gestor de contraseñas):
     ⚙ *Configuración del proyecto* → *Propiedades de la secuencia de comandos* → agrega `CLAVE_PRIVADA` con el JSON completo de la llave privada
     (o solo su campo `d`). El sitio ya tiene la pública, no hay que tocarlo.
   - *Crear una nueva:* ejecuta `generarClaves` (botón ▶). Copia del registro la llave pública y pégala en `CLAVE_PUBLICA` de
     `assets/js/visitas-codigo.js`. **Los códigos antiguos dejan de valer.**
   Para comprobar que coinciden, ejecuta `mostrarClavePublica` y compara `x` e `y` con `CLAVE_PUBLICA` del sitio.
4. Ejecuta `instalarActivador` (acepta los permisos: planillas y envío de correo). Crea las hojas *Visitas* y *Charlas* y el activador
   que reacciona al marcar «Aprobada».
5. **Implementar → Nueva implementación → Aplicación web**: ejecutar como **tú**, acceso **cualquier persona**. Copia la URL que termina en `/exec`.
6. En el repositorio, pega esa URL en `URL_SCRIPT` de `assets/js/envio.js` y publica. Sin esa URL el formulario no puede enviar (queda «Abrir en el correo», «Copiar texto» y «Descargar .txt»).
7. Prueba: envía una solicitud de ejemplo desde la página, marca «Aprobada» (usa tu propio correo como profesor/a) y abre el enlace del correo.

Si cambias el código del script, hay que crear una **nueva versión** de la implementación (Implementar → Administrar implementaciones → ✎ → Nueva versión); la URL no cambia.

## Opciones (arriba de `Codigo.gs`)

- `ENVIAR_CODIGO_AUTOMATICO = false`: genera el código en la planilla pero no escribe al profesor/a (lo envías tú).
- `DIAS_VIGENCIA` debe ser igual a la constante del mismo nombre en `assets/js/visitas-codigo.js`.
- `LIMITE_POR_HORA`: tope de envíos por hora contra abuso (los formularios también llevan un campo trampa para robots).

## Rehacer un código

Borra las celdas *Código de visita*, *Enlace* y *Código enviado* de esa fila y vuelve a poner el estado en «Aprobada» (si ya estaba así, cámbialo a otro y de nuevo a «Aprobada»).

## Pruebas (Node 20+)

```
node apps-script/test/ecdsa-test.js   # la firma coincide con WebCrypto y con el verificador del sitio
node apps-script/test/codigo-test.js  # crearCodigo_ con Apps Script simulado
node apps-script/test/flujo-test.js   # solicitud → aprobación → correo → verificación
```

`Ecdsa.gs` implementa ECDSA P-256 en JavaScript puro porque Apps Script no trae firma ECDSA; la clave `k` de cada firma es
determinista (RFC 6979) y el resultado se comprobó contra el vector oficial del RFC.

## Límites y privacidad

- Los correos salen desde tu cuenta de Google: Workspace permite unos 1.500 al día, muy por encima de lo necesario.
- La planilla guarda establecimiento, profesor/a, correo y detalles de la actividad. Compártela solo con quien corresponda.
- Si un envío falla, el sitio sigue ofreciendo «Abrir en el correo», «Copiar texto» y «Descargar .txt».
