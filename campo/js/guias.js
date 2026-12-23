// Lo que dice la guía de la primera vez en cada pantalla. Aquí solo hay textos: cómo se muestra está en nucleo/guia.js.
export const GUIAS = {
  bienvenida: [
    { titulo: 'Bienvenido a Crediminka Campo', texto: 'La primera vez que entres a cada pantalla, esta guía te señala qué presionar y para qué sirve.' },
    { sel: '[data-a=escanear]', titulo: 'Escanea tu código', texto: 'En la agencia te muestran un código QR en la computadora. Toca aquí y apúntalo con la cámara.' },
    { sel: '[data-v=codigo]', titulo: '¿No lee el código?', texto: 'Escríbelo a mano: son 32 letras y números que salen debajo del QR.' },
    { sel: '[data-a=demo]', titulo: 'Para practicar', texto: 'Abre la app con socios inventados. Puedes probar todo sin miedo a equivocarte.' },
  ],
  'sin-lista': [
    { sel: '.ayuda', titulo: 'Tu lista llega por WhatsApp', texto: 'Mantén presionado el archivo que te mandó la agencia, toca Compartir y elige Crediminka.' },
    { sel: 'label.boton', titulo: 'O búscala aquí', texto: 'Si Crediminka no sale al compartir, toca este botón y elige el archivo que empieza con Crediminka_lista.' },
    { sel: '[data-a=perfil]', titulo: 'Mi perfil', texto: 'Aquí cambias tu PIN, instalas la app y vuelves a ver esta guía.' },
  ],
  hoy: [
    { sel: '.tramos', titulo: 'Qué toca hacer', texto: 'Tus socios separados por días de mora: a quién llamar, a quién visitar y a quién llevar notificación. Toca un grupo para ver solo ese.' },
    { sel: '.buscar', titulo: 'Buscar un socio', texto: 'Escribe su nombre, su código o su dirección.' },
    { sel: '.desliza', titulo: 'Más filtros', texto: 'Compromisos muestra a los que prometieron pagar. Gestionados, a los que ya atendiste hoy.' },
    { sel: '.nav', titulo: 'Las pantallas', texto: 'En Ruta ves el mapa de tus visitas. En Sincronizar mandas tu trabajo a la agencia: el número amarillo es lo que falta enviar.' },
    { sel: 'button.avatar', titulo: 'Mi perfil', texto: 'Aquí cambias tu PIN, bloqueas la app y vuelves a ver esta guía.' },
    { sel: '#lista > .socio', toca: true, titulo: 'Abre un socio', texto: 'Cada tarjeta dice cuántos días de mora tiene, qué toca hacer y cuánto debe. Tócala para ver su ficha.' },
  ],
  socio: [
    { sel: '.escala', titulo: 'Qué corresponde', texto: 'El tramo resaltado es el de este socio, según sus días de mora.' },
    { sel: '.acciones3', titulo: 'Contactarlo', texto: 'Llama, manda un mensaje ya escrito o mira cómo llegar. Al llamar o mandar el mensaje, el registro se empieza solo.' },
    { sel: '.contenido > section:last-of-type', titulo: 'Historial', texto: 'Lo que pasó antes con este socio. Si te equivocaste en una gestión tuya, aquí la anulas.' },
    { sel: '.pie .boton', toca: true, titulo: 'Registrar la gestión', texto: 'Tócalo cuando estés con el socio o apenas termines. La app te pregunta paso a paso.' },
  ],
  'registro-atendio': [
    { sel: '.cab-blanca .seg', titulo: 'Qué hiciste', texto: 'Elige si fue mensaje, llamada o visita. La app ya marca lo que corresponde.' },
    { sel: '.pasos', titulo: 'En qué paso vas', texto: 'Se va marcando en rojo. Con la flecha de arriba regresas sin perder lo que llenaste.' },
    { sel: '.contenido > .opcion', todos: true, titulo: 'Quién atendió', texto: 'Toca una. Si fue otra persona o no había nadie, la app te pide qué te informaron.' },
    { sel: '[data-a=descartar]', titulo: 'Descartar', texto: 'Si empezaste por error, aquí se borra. Si solo sales, queda guardado para seguir después.' },
    { sel: '.pie .boton', titulo: 'Seguir', texto: 'Cuando hayas elegido, toca Siguiente. Si falta algo, la app te avisa en rojo.' },
  ],
  'registro-resultado': [
    { sel: '.contenido .opcion', todos: true, titulo: 'En qué quedaron', texto: 'Toca lo que pasó. Según lo que elijas, la app te pide el monto, la fecha o el motivo.' },
    { sel: '.pie .boton', titulo: 'Seguir', texto: 'Con el resultado lleno, toca aquí para continuar.' },
  ],
  'registro-evidencia': [
    { sel: '.agregar', titulo: 'Toma la foto', texto: 'Abre la cámara. La fecha, la hora y la ubicación se escriben solas en la foto.' },
    { sel: '#gps', titulo: 'Tu ubicación', texto: 'Se busca sola. Si es tu primera visita, marca la casilla para guardar este punto como su domicilio y verlo en el mapa.' },
    { sel: '.contenido .seg', titulo: 'La notificación', texto: 'Di si la dejaste. Si la dejaste, toma foto del cargo; si no, escribe por qué.' },
    { sel: '.pie .boton', titulo: 'Guardar', texto: 'La visita queda guardada en el celular aunque no tengas señal. Después puedes avisar por WhatsApp.' },
  ],
  'registro-guardar': [
    { sel: '.contenido .tarjeta', titulo: 'Revisa', texto: 'Comprueba que esté bien lo que vas a guardar.' },
    { sel: '.pie .boton', titulo: 'Guardar', texto: 'Queda en el historial del socio y en cola para la agencia.' },
  ],
  ruta: [
    { sel: '.plano', titulo: 'Tu mapa', texto: 'Arrástralo con un dedo y acércalo con dos. Funciona sin internet. El punto azul eres tú.' },
    { sel: '.puntos .punto:not([hidden])', titulo: 'Cada parada', texto: 'El número es el orden de la visita. Tócalo para ver quién es, ir primero ahí o dejarlo para después.' },
    { sel: '.controles', titulo: 'Botones del mapa', texto: 'Acercar, alejar, ver toda la ruta y agrandar el mapa.' },
    { sel: '.asa', titulo: 'Cambia el orden', texto: 'Arrastra los puntos hacia arriba o hacia abajo para poner la visita donde quieras. Si solo los tocas, salen más opciones.' },
    { sel: '[data-a=ubicarme]', titulo: 'Desde donde estás', texto: 'Si te moviste, tócalo para actualizar tu ubicación. Lo que tú no ordenaste se acomoda desde ahí.' },
    { sel: '.parada', titulo: 'La lista en orden', texto: 'Las mismas paradas, con la distancia desde la anterior. Toca una para abrir su ficha.' },
  ],
  equipo: [
    { sel: '.vacio', titulo: 'Tus practicantes', texto: 'Cuando Gerencia te asigne practicantes, desde aquí les repartes tus socios.' },
    { sel: '[data-a=practicante]', titulo: 'Elige al practicante', texto: 'El número es cuántos socios tiene ahora.' },
    { sel: '#lista > .elige[role=checkbox]', titulo: 'Marca los socios', texto: 'Toca todos los que le vas a dar. Abajo aparece el botón Asignar.' },
    { sel: '.nav [data-v=sincronizar]', titulo: 'Después, sincroniza', texto: 'El practicante recibe esos socios en su próxima lista, cuando mandes tus gestiones a la agencia.' },
  ],
  sincronizar: [
    { sel: '.estado-sync', titulo: 'Cómo vas', texto: 'Verde: la agencia ya tiene todo. Amarillo: te falta enviar. Azul: enviaste y falta que confirmen.' },
    { sel: '[data-a=exportar], [data-a=compartir], [data-a=descargar]', titulo: 'Manda tus gestiones', texto: 'Al final del día toca aquí. La app junta todo en un archivo cifrado y lo envías al chat de la agencia.' },
    { sel: 'label.boton', titulo: 'Recibe tu lista', texto: 'Cada día la agencia te manda una lista nueva. Si no la abriste desde WhatsApp, búscala aquí.' },
    { sel: 'details.como', titulo: '¿Llegó de verdad?', texto: 'Se confirma sola cuando abres tu próxima lista. Aquí está explicado.' },
  ],
};
