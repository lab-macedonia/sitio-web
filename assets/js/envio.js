/* Envío de formularios · Laboratorio MACEDONIA.
   Las solicitudes van a la aplicación web de Google Apps Script del laboratorio (carpeta apps-script/), que las
   anota en una planilla y avisa por correo. URL_SCRIPT es la dirección de esa aplicación (termina en /exec). */
(function(root){
'use strict';
var URL_SCRIPT='https://script.google.com/macros/s/AKfycbzXF0NRNvd0R9AOketzk79vmQwgLt9KsN7-q0gAG9GhmPew5377oCRhNCzrzUw2wcoZ/exec';

/* p: {formulario:'visitas'|'charlas', asunto, campos:[[nombre,valor]…], meta:{colegio,prof,correo,…}, web} */
function enviar(p){
  /* text/plain evita la comprobación previa (preflight) de CORS, que Apps Script no responde */
  return fetch(URL_SCRIPT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({formulario:p.formulario,asunto:p.asunto,campos:p.campos,meta:p.meta||{},web:p.web||''})})
    .then(function(r){return r.json()})
    .then(function(d){if(!d||d.ok!==true)throw new Error((d&&d.mensaje)||'error')});
}
/* Envía y muestra el avance en ui.mensaje: «Enviando…» mientras espera, y luego el resultado.
   ui: {boton, bloquear:[otros botones], mensaje, ok, contacto} */
function enviarConAviso(p,ui){
  var bloqueo=[ui.boton].concat(ui.bloquear||[]).filter(Boolean),m=ui.mensaje;
  bloqueo.forEach(function(b){b.disabled=true});
  m.className='vc-note vc-note--wait';m.setAttribute('aria-busy','true');
  m.textContent='Enviando la solicitud… espera unos segundos y no cierres ni recargues la página.';
  return enviar(p).then(function(){
    (ui.bloquear||[]).forEach(function(b){b.disabled=false}); /* el botón de enviar queda desactivado: evita duplicar la solicitud */
    m.className='vc-note vc-note--ok';m.textContent=ui.ok;
  },function(err){
    bloqueo.forEach(function(b){b.disabled=false});
    m.className='vc-note vc-note--warn';
    m.textContent='No se pudo enviar'+(err&&err.name==='Error'&&err.message&&err.message!=='error'?' ('+err.message+')':'')+'. Inténtalo de nuevo en unos minutos o escribe a '+ui.contacto+'.';
  }).then(function(){m.removeAttribute('aria-busy')});
}
root.EnvioLab={enviar:enviar,enviarConAviso:enviarConAviso};
})(window);
