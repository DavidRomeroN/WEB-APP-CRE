// Guía de la primera vez del escritorio. Cómo se muestra está en nucleo/guia.js.
export const GUIAS = {
  'inicio-vacio': [
    { titulo: 'Bienvenido al escritorio de la agencia', texto: 'La primera vez que abras cada pantalla, esta guía te señala qué presionar y para qué sirve.' },
    { sel: '.lado [data-v=cartera]', titulo: 'Primero, la cartera', texto: 'Aquí cargas el Excel del Core con los socios en mora.' },
    { sel: '.lado [data-v=personas]', titulo: 'Después, los analistas', texto: 'Aquí registras a cada analista y le muestras el código para vincular su celular.' },
    { sel: '[data-a=ejemplo]', titulo: 'Para practicar', texto: 'Llena todo con datos inventados. Úsalo solo en una PC de prueba, no en la de trabajo.' },
    { sel: '.lado [data-a=guia]', titulo: 'Ver la guía otra vez', texto: 'Si la saltaste o quieres repasarla, está aquí.' },
  ],
  inicio: [
    { sel: '.soltar', titulo: '1. Recibe las gestiones', texto: 'Arrastra aquí los archivos que mandaron los analistas, o toca para elegirlos. En la PC, WhatsApp los deja en Descargas.' },
    { sel: '[data-a=lista]', titulo: '2. Crea su lista', texto: 'Descarga la lista cifrada de este analista. Después mándasela por WhatsApp.' },
    { sel: '[data-a=todas]', titulo: 'Todas de una vez', texto: 'Crea la lista de todos los analistas con un solo clic.' },
    { sel: '.lado [data-v=ajustes]', titulo: 'Al terminar el día', texto: 'Entra aquí y descarga la copia de seguridad a un USB de la agencia.' },
  ],
  cartera: [
    { sel: '.soltar', titulo: 'Carga el Excel del Core', texto: 'Arrástralo aquí o toca para elegirlo. Hazlo cada día antes de crear las listas. El archivo no sale de esta PC.' },
  ],
  'cartera-columnas': [
    { sel: '.formulario', titulo: 'Revisa las columnas', texto: 'La app las reconoce sola. Corrige la que no corresponda; las que tienen * son obligatorias.' },
    { sel: '[name=fecha]', titulo: 'Fecha del reporte', texto: 'Pon el día en que se sacó el Excel. Con esa fecha se cuentan los días de mora.' },
    { sel: '.boton.principal', titulo: 'Carga las filas', texto: 'Reemplaza la cartera anterior. Las gestiones guardadas no se tocan.' },
  ],
  personas: [
    { sel: 'form[data-form=persona]', titulo: 'Registra a cada persona', texto: 'Escribe su nombre y si es titular o practicante. Del titular, elige también su nombre como sale en el Excel.' },
    { sel: '[data-a=codigo]', titulo: 'Vincular su celular', texto: 'Muestra el código QR para que lo escanee aquí, en persona. Nunca lo mandes por WhatsApp ni en foto.' },
    { sel: '[data-a=editar]', titulo: 'Opciones', texto: 'Para corregir sus datos, cambiar de celular o darlo de baja.' },
  ],
  visitas: [
    { sel: 'form[data-form=visita]', titulo: 'Programa una visita grupal', texto: 'Pon fecha, hora, lugar y equipo. Les aparece en el celular con su próxima lista.' },
  ],
  gestiones: [
    { sel: '.kpis', titulo: 'El día en números', texto: 'Lo que informaron los analistas hoy. Los pagos valen cuando caja los registra en el Core.' },
    { sel: '.formulario', titulo: 'Filtrar', texto: 'Mira solo las gestiones de un analista o de un resultado.' },
    { sel: '[data-a=evidencia]', titulo: 'Ver la evidencia', texto: 'Abre las fotos y la ubicación de esa visita.' },
    { sel: '[data-a=csv]', titulo: 'Llevarlo a Excel', texto: 'Descarga lo que estás viendo. Ese archivo no va cifrado: guárdalo solo en esta PC.' },
  ],
  ajustes: [
    { sel: 'form[data-form=copia]', titulo: 'Copia de seguridad', texto: 'Escribe tu clave y descárgala cada día a un USB. Si la PC se malogra, es lo único que queda.' },
    { sel: 'form[data-form=config]', titulo: 'Reglas de mora', texto: 'Hasta cuántos días toca llamada y hasta cuántos visita. Llegan a los celulares con la próxima lista.' },
    { sel: 'form[data-form=aviso]', titulo: 'Aviso de WhatsApp', texto: 'Decide si el aviso de visita lleva el nombre del socio o solo su código.' },
  ],
};
