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
root.EnvioLab={enviar:enviar};
})(window);
