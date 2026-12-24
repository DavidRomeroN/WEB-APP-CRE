# Crediminka · App de campo (PWA)

HTML, CSS y JavaScript puros. Sin librerías, sin compilar y sin servidor de datos.

| Carpeta | Qué es |
|---|---|
| `campo/` | La app del celular (PWA). Funciona sin internet. |
| `agencia/` | Pantalla de escritorio: carga el Excel del Core, crea las listas y recibe las gestiones. Reemplaza por ahora al Servidor y a la App Gerencia. |
| `nucleo/` | Lo que comparten: reglas de mora, cifrado, formato del paquete, lector de Excel. |
| `base-de-datos/` | Editor del diagrama de la base de datos: solo la estructura, ningún dato. |
| `pruebas/` | Pruebas automáticas del núcleo. |

## Probar en esta PC

```powershell
node C:\CREDIMINKA\web\servidor.mjs
```

- App de campo: http://localhost:8080/campo/ → "Probar con datos inventados"
- Agencia: http://localhost:8080/agencia/ → "Llenar con datos inventados para probar"

## Probar en un celular Android, por cable

La cámara, el GPS, el cifrado y la instalación solo funcionan con `https://` o en `localhost`. Por eso **no** sirve abrir `http://192.168.x.x` desde el celular. Con cable USB sí:

1. En el celular: activar *Opciones de desarrollador → Depuración USB* y conectarlo.
2. En la PC, Chrome: `chrome://inspect/#devices` → *Port forwarding* → `8080` → `localhost:8080` → activar.
3. En el Chrome del celular: `http://localhost:8080/campo/`.

## Uso diario

1. **Agencia**: cargar el Excel del día en *Cartera del Core*.
2. **Agencia**: *Entregar y recibir* → *Crear todas* → mandar a cada quien su archivo `Crediminka_lista_…txt` por WhatsApp (va cifrado).
3. **Celular**: en WhatsApp, mantener presionado el archivo → *Compartir* → *Crediminka* (o *Sincronizar* → *Buscar el archivo*).
4. **Celular**: trabajar el día, con o sin señal.
5. **Celular**: *Sincronizar* → *Preparar archivo* → *Enviar por WhatsApp* al chat de la agencia.
6. **Agencia**: soltar esos archivos en *Recibir gestiones*. La siguiente lista confirma al celular lo que llegó.
7. **Agencia**: *Copia y ajustes* → descargar la copia cifrada a un USB.

Vincular un celular (una sola vez): *Analistas* → *Código* y escanearlo en persona. Ese código es la llave: **nunca** por WhatsApp ni en foto.

## Foto y aviso por WhatsApp

- Cada foto lleva escritas la fecha, la hora, la dirección, las coordenadas y un mapa pequeño del punto. Si el GPS demora, la ubicación se agrega sola al llegar; si falla, la foto dice "Sin ubicación".
- El mapa y la dirección vienen de OpenStreetMap (`campo/js/lugar.js`): es lo único que sale del celular por internet, y lleva solo las coordenadas. Sin señal, la foto se marca sin mapa ni dirección.
- Al guardar una visita se puede enviar por WhatsApp la foto del lugar con el mensaje lleno (menú de compartir → WhatsApp → contacto), o solo el mensaje. También desde el historial del socio.
- El mensaje identifica al socio solo por su código. La foto de la notificación no se ofrece para enviar porque muestra su nombre y su deuda.
- WhatsApp es solo un aviso: la gestión queda en cola y se entrega a la agencia con el archivo de gestiones.

## Mapa de la ruta

- Las calles vienen dentro de la app (`campo/mapa/juliaca.json`, unos 330 KB) y las dibuja `campo/js/mapa.js`. No se piden mapas a internet: funciona sin señal y nadie de afuera sabe dónde viven los socios.
- Cubre las calles de Juliaca y las carreteras de los alrededores (Puno, Lampa, Huancané). Fuera de la ciudad se ven los puntos, pero no las calles chicas.
- Para traer calles nuevas de OpenStreetMap: `node mapa.mjs` y después `node version.mjs`. Los datos son © OpenStreetMap (licencia ODbL): el aviso del mapa no se debe quitar.

- El orden se puede cambiar (*Ir primero*, *Para después* o arrastrando, `campo/js/arrastrar.js`). Se guarda cifrado en el celular, vale solo por ese día y no va a la agencia. La regla está en `armarRuta` (`nucleo/dominio.js`).

## Guía de la primera vez

- Los textos están en `campo/js/guias.js` y `agencia/guias.js`; cómo se muestra, en `nucleo/guia.js`. Si cambia un botón, revisar ahí su selector: un paso cuyo botón no está en la pantalla se salta.
- Sale una vez por pantalla. Se repite desde *Mi perfil* (celular) o *Ver la guía* (menú de la agencia).

## Después de cambiar cualquier archivo

```powershell
node C:\CREDIMINKA\web\version.mjs
```

Sin ese paso los celulares siguen usando la versión anterior. Para correr las pruebas: `node --test` dentro de esta carpeta.

## Publicar en GitHub Pages

Se sube el **contenido** de esta carpeta. Es solo código: ningún dato de socios pasa por GitHub.

- Nunca subir el Excel, los archivos `Crediminka_lista_…`/`Crediminka_gestiones_…` (o `.enc`), las copias ni el CSV (`.gitignore` ya los excluye).
- Usar una cuenta u organización solo para esto. En `usuario.github.io` todos los proyectos de la misma cuenta comparten el almacenamiento del navegador.
- Elegir la dirección definitiva antes de entregarla: si cambia, cada celular empieza vacío y hay que vincularlo otra vez.

## Manual de usuario

- En la web: `manual/` (por ejemplo http://localhost:8080/manual/). En PDF: `manual/Manual-Crediminka.pdf`.
- El texto está en `manual/plantilla.html`. Las capturas y sus números se hacen solas con datos inventados:

```powershell
node C:\CREDIMINKA\web\servidor.mjs
node C:\CREDIMINKA\web\manual\generar.mjs
```

- Rehacerlo después de cambiar pantallas. Si solo cambió el texto: `node manual/generar.mjs --solo-armar`.

## Editor de la base de datos

- En la web: `base-de-datos/`. También se abre con doble clic en `base-de-datos/index.html`, sin internet.
- El código y el dibujo son lo mismo: se edita cualquiera de los dos. Usa DBML, el lenguaje de dbdiagram.io, y descarga DBML, PNG, SVG, PDF y SQL.
- **Lo que cada persona cambia se guarda solo en su navegador.** Para que el cambio sea el oficial: *Archivo → Código DBML*, reemplazar con ese archivo `base-de-datos/crediminka.dbml`, y después:

```powershell
node C:\CREDIMINKA\web\base-de-datos\generar.mjs
```

- El SQL que descarga trae tablas, llaves, índices y relaciones. No trae las listas de valores permitidos, los disparadores ni las vistas: eso está en `esquema.sql`, fuera de este repositorio.

## Archivos por WhatsApp

- El paquete cifrado viaja dentro de un `.txt` (base64 entre dos marcas, `nucleo/paquete.js`): Android solo deja compartir ciertos tipos de archivo, y `.enc` no es uno. La app y la agencia aceptan los dos formatos.
- El celular manda sus gestiones con *Enviar por WhatsApp* (menú de compartir) o las guarda en Descargas.
- La app instalada aparece en *Compartir* de Android (`share_target` del manifiesto): el service worker guarda el archivo y la app lo carga después del PIN. En iPhone no existe: se usa *Buscar el archivo*.
- Confirmación: la agencia marca en ámbar a quien le mandó gestiones después de su última lista; la lista nueva lleva el acuse y el celular pasa a *Al día*.

## Límites que el equipo debe conocer

- **Borrar los datos de navegación de Chrome borra la app y lo que no se haya entregado.** Instalarla y entregar cada día lo reduce; no lo elimina.
- **El PIN protege contra quien toma el celular, no contra un laboratorio.** Con el teléfono desbloqueado y herramientas técnicas, 6 números se pueden probar por fuera de la app. El bloqueo de pantalla del celular es obligatorio. Una app nativa usaría el chip de seguridad del teléfono; una PWA no puede.
- **Escanear el QR funciona en Chrome de Android.** En iPhone se escribe el código a mano.
- **No hay envío por WiFi.** Una página `https://` no puede hablar con un servidor `http://` de la red local sin configurar certificados. El medio es el archivo cifrado.
- **La pantalla de agencia guarda todo en un navegador de una PC.** Sirve para empezar y para el piloto. Cuando exista el servidor, los paquetes serán los mismos.
- La hora y el GPS los da el celular: un usuario con conocimientos puede falsearlos.
