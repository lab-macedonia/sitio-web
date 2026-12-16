/* Envío de formularios · Laboratorio MACEDONIA.
   Con URL_SCRIPT configurada, las solicitudes van a la app web de Google Apps Script del laboratorio
   (apps-script/, que las anota en una planilla y avisa por correo). Mientras esté vacía se usa FormSubmit
   como respaldo. Pegar aquí la URL que termina en /exec (ver apps-script/README.md). */
(function(root){
'use strict';
var URL_SCRIPT='https://script.google.com/macros/s/AKfycbzXF0NRNvd0R9AOketzk79vmQwgLt9KsN7-q0gAG9GhmPew5377oCRhNCzrzUw2wcoZ/exec';

function viaScript(p){
  /* text/plain evita la comprobación previa (preflight) de CORS, que Apps Script no responde */
  return fetch(URL_SCRIPT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({formulario:p.formulario,asunto:p.asunto,campos:p.campos,meta:p.meta||{},web:p.web||''})})
    .then(function(r){return r.json()})
    .then(function(d){if(!d||d.ok!==true)throw new Error((d&&d.mensaje)||'error')});
}
function viaFormSubmit(p){
  var data={_subject:p.asunto,_captcha:'false',_template:'table'};
  p.campos.forEach(function(c){data[c[0]]=c[1]||'—'});
  if(p.replyto)data.email=p.replyto;
  return fetch('https://formsubmit.co/ajax/'+p.destino,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data)})
    .then(function(r){return r.json()})
    .then(function(d){if(d.success!==true&&d.success!=='true')throw new Error(d.message||'error')});
}
/* p: {formulario:'visitas'|'charlas', asunto, campos:[[nombre,valor]…], meta:{colegio,prof,correo,…}, replyto, destino, web} */
root.EnvioLab={enviar:function(p){return URL_SCRIPT?viaScript(p):viaFormSubmit(p)}};
})(window);
