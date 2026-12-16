/* Formulario de visitas de colegios · Departamento de Química UMCE.
   La solicitud (etapa 1) se envía por FormSubmit; la ficha con RUT (etapa 2) NO se envía: solo correo manual.
   La etapa 2 se habilita con un código de visita firmado por el laboratorio (assets/js/visitas-codigo.js). */
(function(){
'use strict';
var ACAD='Germán Barriga González', MAIL_LAB='lab.macedonia@umce.cl', MAIL_DEPTO=MAIL_LAB; /* todos los correos van solo al laboratorio, sin copias */
function $(id){return document.getElementById(id)}
/* tablas: Quarto envuelve <table id> en un <div> con el mismo id; se busca la tabla por su etiqueta */
function tbl(id){return document.querySelector('table#'+id)}
function v(id){return ($(id).value||'').trim()}
function fdate(s){if(!s)return '';var p=s.split('-');return p[2]+'-'+p[1]+'-'+p[0]}
function hrs(a,b){return a&&b?a+' a '+b+' h':(a?'desde '+a+' h':'')}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

/* horas en formato de 24 h (HH:MM): campos de texto, para que no dependan del AM/PM del navegador */
function normHora(t){
  var m=String(t).trim().replace(/[.hH]/g,':').match(/^(\d{1,2})(?::?(\d{2}))?$/);
  if(!m)return null;
  var h=+m[1],mi=m[2]?+m[2]:0;
  if(h>23||mi>59)return null;
  return String(h).padStart(2,'0')+':'+String(mi).padStart(2,'0');
}
function horaOk(id){var t=v(id);return !t||/^([01]\d|2[0-3]):[0-5]\d$/.test(t)}
Array.prototype.forEach.call(document.querySelectorAll('input.vc-time'),function(el){
  el.addEventListener('input',function(){
    var d=el.value.replace(/\D/g,'').slice(0,4);
    if(d.length>2&&el.value.indexOf(':')<0)el.value=d.slice(0,2)+':'+d.slice(2);
  });
  el.addEventListener('blur',function(){
    var t=el.value.trim(),n=t?normHora(t):'';
    if(n)el.value=n;
    var bad=!!t&&!n;el.classList.toggle('vc-invalid',bad);el.setAttribute('aria-invalid',bad);
  });
});

/* pestañas */
var tabs=[$('vc-t1'),$('vc-t2')],panels=[$('vc-p1'),$('vc-p2')];
function tab(i,focus){
  tabs.forEach(function(t,k){t.setAttribute('aria-selected',k===i);t.tabIndex=k===i?0:-1;panels[k].hidden=k!==i});
  if(focus)tabs[i].focus();
}
tabs.forEach(function(t,i){
  t.addEventListener('click',function(){tab(i)});
  t.addEventListener('keydown',function(e){
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();tab(1-i,true)}
  });
});

/* etapa 2: se habilita con el código de visita que el laboratorio envía al aceptar la solicitud */
var visita=null; /* datos del código validado: {i,c,f,e} */
var MOTIVOS={
  'sin-clave':'Esta etapa aún no está habilitada en el sitio. Escribe a '+MAIL_LAB+'.',
  'formato':'El código no tiene el formato correcto. Cópialo completo desde el correo (empieza con MAC1.) o abre el enlace que te enviamos.',
  'firma':'El código no es válido. Revisa que esté completo y sin modificaciones; si el problema continúa, escribe a '+MAIL_LAB+'.',
  'vencido':'Este código está vencido. Escribe a '+MAIL_LAB+' para solicitar uno nuevo.'
};
function codMsg(cls,html){$('cod_msg').innerHTML='<p class="vc-note '+cls+'">'+html+'</p>'}
function validarCodigo(){
  var t=v('cod');
  visita=null;$('vc-ficha').hidden=true;$('vc-lock').hidden=false;
  if(!t){codMsg('vc-note--warn','Pega el código de visita que recibiste por correo.');return}
  if(!window.VisitasCodigo){codMsg('vc-note--warn','No se pudo cargar el verificador de códigos. Recarga la página.');return}
  codMsg('','Validando…');
  window.VisitasCodigo.verificar(t).then(function(r){
    if(!r.ok){codMsg('vc-note--warn',esc(MOTIVOS[r.motivo]||MOTIVOS.firma));return}
    visita=r.datos;
    $('vc-lock').hidden=true;$('vc-ficha').hidden=false;
    var ok=document.getElementById('cod_ok');
    if(!ok){ok=document.createElement('p');ok.id='cod_ok';ok.setAttribute('role','status');$('vc-ficha').insertBefore(ok,$('vc-ficha').firstChild)}
    ok.className='vc-note vc-note--ok';
    ok.textContent='Código VIS-'+visita.i+' válido para «'+visita.c+'» (visita del '+fdate(visita.f)+'). Vigente hasta el '+fdate(visita.e)+'.';
    if(!v('f_cole'))$('f_cole').value=visita.c;
    if(!v('f_fecha'))$('f_fecha').value=visita.f;
  },function(){codMsg('vc-note--warn',esc(MOTIVOS.firma))}).catch(function(){codMsg('vc-note--warn',esc(MOTIVOS.firma))});
}
$('valcod').addEventListener('click',validarCodigo);
(function(){ /* enlace con el código en el fragmento (#codigo=…): se abre la etapa 2 y se valida solo */
  var m=location.hash.match(/codigo=([^&]+)/);
  if(!m)return;
  $('cod').value=m[1];tab(1);validarCodigo();
})();

/* actividad */
function actividad(){var a=v('act');return a==='otra'?v('otra_txt'):a}
function actividadFull(){var t=actividad(),d=v('tipo');return t+(d?' – '+d:'')}
$('act').addEventListener('change',function(){$('s_otra').hidden=v('act')!=='otra'});

/* fecha de hoy */
(function(){var d=new Date();$('fsol').value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();

/* secciones condicionales */
[['c_lab','s_lab'],['c_sala','s_sala'],['c_reac','s_reac'],['c_est','s_est'],['c_otro','s_otro']].forEach(function(p){
  $(p[0]).addEventListener('change',function(){$(p[1]).hidden=!$(p[0]).checked});
});

/* días hábiles: lunes a viernes, sin descontar feriados */
function diasHabiles(desde,hasta){
  var n=0,d=new Date(desde+'T12:00:00'),h=new Date(hasta+'T12:00:00');
  while(d<h){d.setDate(d.getDate()+1);var w=d.getDay();if(w!==0&&w!==6)n++}
  return n;
}
function checkPlazo(){
  var a=v('fsol'),b=v('fact'),el=$('plazo');
  if(!a||!b){el.innerHTML='';return null}
  if(b<=a){el.innerHTML='<p class="vc-note vc-note--warn">La fecha de la actividad debe ser posterior a la fecha de solicitud.</p>';return 0}
  var n=diasHabiles(a,b);
  el.innerHTML=n<15
    ?'<p class="vc-note vc-note--warn">Hay solo '+n+' días hábiles entre la solicitud y la actividad. El instructivo exige <strong>al menos 15</strong>; las solicitudes sin esa antelación no pueden realizarse. Considera otra fecha.</p>'
    :'<p class="vc-note vc-note--ok">Antelación adecuada ('+n+' días hábiles; no se descuentan feriados).</p>';
  return n;
}
$('fsol').addEventListener('change',checkPlazo);$('fact').addEventListener('change',checkPlazo);

/* tabla de reactivos */
function addReac(){
  var tr=document.createElement('tr');
  tr.innerHTML='<td><input aria-label="Reactivo"></td><td><input aria-label="Solución"></td><td><input aria-label="Material"></td><td><input aria-label="Otros"></td><td><button type="button" class="vc-btn vc-btn--sec vc-btn--sm" aria-label="Quitar fila">×</button></td>';
  tr.querySelector('button').addEventListener('click',function(){tr.remove()});
  tbl('treac').tBodies[0].appendChild(tr);
}
for(var i=0;i<3;i++)addReac();
$('addreac').addEventListener('click',addReac);

/* RUT */
function rutLimpio(s){return s.replace(/[^0-9kK]/g,'').toUpperCase()}
function dv(c){var s=0,m=2;for(var i=c.length-1;i>=0;i--){s+=+c[i]*m;m=m===7?2:m+1}var r=11-(s%11);return r===11?'0':r===10?'K':String(r)}
function rutValido(s){var r=rutLimpio(s);if(r.length<8||r.length>9)return false;return dv(r.slice(0,-1))===r.slice(-1)}
function rutFmt(s){var r=rutLimpio(s);if(r.length<2)return r;return r.slice(0,-1).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+'-'+r.slice(-1)}

/* nómina */
function renum(){Array.prototype.forEach.call(tbl('tn').tBodies[0].rows,function(r,i){r.cells[0].textContent=i+1})}
function addEst(){
  var tr=document.createElement('tr');
  tr.innerHTML='<td class="vc-num"></td><td><input aria-label="Nombre estudiante"></td><td><input aria-label="RUT" placeholder="12.345.678-5"></td><td><button type="button" class="vc-btn vc-btn--sec vc-btn--sm" aria-label="Quitar estudiante">×</button></td>';
  var r=tr.querySelectorAll('input')[1];
  r.addEventListener('blur',function(){
    if(r.value)r.value=rutFmt(r.value);
    var bad=!!r.value&&!rutValido(r.value);
    r.classList.toggle('vc-invalid',bad);r.setAttribute('aria-invalid',bad);
  });
  tr.querySelector('button').addEventListener('click',function(){tr.remove();renum()});
  tbl('tn').tBodies[0].appendChild(tr);renum();
}
for(var j=0;j<14;j++)addEst();
$('addest').addEventListener('click',addEst);

/* ficha: rellenar con los datos de la solicitud */
$('prefill').addEventListener('click',function(){
  $('f_cole').value=v('cole');$('f_fecha').value=v('fact');$('f_hini').value=v('hini');$('f_hfin').value=v('hfin');
  $('f_act').value=actividad();$('f_n').value=v('nest');$('f_prof').value=v('prof');$('f_mail').value=v('mail');
});

/* envío por FormSubmit (https://formsubmit.co): el correo sale del servicio, no del navegador */
function enviar(btn,msg,destino,asunto,campos,cc,replyto,okMsg){
  /* un campo por dato: FormSubmit los muestra como tabla ordenada en el correo */
  var data={_subject:asunto,_captcha:'false',_template:'table'};
  campos.forEach(function(c){data[c[0]]=c[1]||'—'});
  if(cc)data._cc=cc;
  if(replyto)data.email=replyto;
  btn.disabled=true;msg.className='vc-note';msg.textContent='Enviando…';
  fetch('https://formsubmit.co/ajax/'+destino,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data)})
    .then(function(r){return r.json()})
    .then(function(d){
      if(d.success!==true&&d.success!=='true')throw new Error(d.message||'error');
      msg.className='vc-note vc-note--ok';msg.textContent=okMsg||'Solicitud enviada. Recibirás respuesta en el correo que indicaste.';
    })
    .catch(function(err){
      btn.disabled=false;msg.className='vc-note vc-note--warn';
      msg.textContent='No se pudo enviar'+(err&&err.message&&err.message!=='error'&&err.name==='Error'?' ('+err.message+')':'')+'. Usa «Abrir en el correo» o copia el texto y envíalo a '+destino+'.';
    });
}

/* salida */
function selectText(el){var r=document.createRange();r.selectNodeContents(el);var s=getSelection();s.removeAllRanges();s.addRange(r)}
function showErrs(id,list){
  $(id).innerHTML=list.length?'<div class="vc-note vc-note--warn"><strong>Falta completar:</strong><ul>'+list.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>':'';
}
function setupOut(k,asunto,cuerpo,cc,replyto,campos){
  $('asunto'+k).textContent=asunto;$('body'+k).textContent=cuerpo;$('out'+k).hidden=false;
  $('mailto'+k).href='mailto:'+MAIL_DEPTO+'?subject='+encodeURIComponent(asunto)+(cc?'&cc='+encodeURIComponent(cc).replace(/%2C/g,','):'')+'&body='+encodeURIComponent(cuerpo);
  var msg=$('msg'+k);
  if($('send'+k)){$('send'+k).disabled=false;$('send'+k).onclick=function(){enviar($('send'+k),msg,MAIL_LAB,asunto,campos,'',replyto,'Solicitud enviada. Será procesada por el laboratorio y la Dirección del Departamento. Si la respuesta es positiva, se te avisará y se procederá con el envío de la ficha de identificación con los RUT.')}}
  $('copy'+k).onclick=function(){
    var ok=function(){msg.className='vc-note vc-note--ok';msg.textContent='Texto copiado. Pégalo en un correo a '+MAIL_DEPTO+'.'};
    var fail=function(){selectText($('body'+k));msg.className='vc-note vc-note--warn';msg.textContent='No se pudo copiar automáticamente: el texto quedó seleccionado, cópialo manualmente.'};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(cuerpo).then(ok,fail);else fail();
  };
  $('dl'+k).onclick=function(){
    var blob=new Blob(['﻿'+cuerpo],{type:'text/plain;charset=utf-8'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download=(k==='1'?'solicitud_visita':'ficha_identificacion_visita')+'.txt';
    document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
  };
  $('out'+k).scrollIntoView({behavior:'smooth'});
}

/* generar solicitud */
$('gen1').addEventListener('click',function(){
  var e=[];
  if(!v('cole'))e.push('Nombre del establecimiento');
  if(!v('nest'))e.push('N.º de estudiantes');
  if(!v('prof'))e.push('Profesor/a encargado/a');
  if(!v('fsol'))e.push('Fecha de solicitud');
  if(!v('act'))e.push('Actividad que desea desarrollar');else if(!actividad())e.push('Indicar cuál es la otra actividad');
  if(!v('fact')||!v('hini'))e.push('Fecha y horario de la actividad');
  var esp=['c_lab','c_sala','c_reac','c_est','c_otro'].some(function(i){return $(i).checked});
  if(!esp)e.push('Marca al menos un espacio o recurso (basta con marcar la opción; los detalles son opcionales)');
  [['hini','Horario de inicio'],['hfin','Horario de término'],['hllega','Hora de llegada'],['hsale','Hora de salida']].forEach(function(p){if(!horaOk(p[0]))e.push(p[1]+': usa el formato de 24 horas HH:MM (por ejemplo 14:30)')});
  var n=checkPlazo();
  if(n!==null&&n<15)e.push('Antelación mínima de 15 días hábiles');
  showErrs('errs',e);
  if(e.length){$('out1').hidden=true;$('errs').scrollIntoView({behavior:'smooth'});return}

  var L=[];
  L.push('Estimados/as: junto con saludar, solicito autorización para realizar una visita de un establecimiento educacional al Departamento de Química, según el protocolo vigente.','');
  L.push('FICHA PARA VISITAS DE COLEGIOS AL DEPARTAMENTO DE QUÍMICA','');
  L.push('Fecha de solicitud: '+fdate(v('fsol')));
  L.push('Académico/a encargado/a (UMCE): '+ACAD,'');
  L.push('I. ESTABLECIMIENTO EDUCACIONAL');
  L.push('1. Nombre del establecimiento: '+v('cole'));
  L.push('2. N.º de estudiantes que asistirían: '+v('nest'));
  L.push('3. Profesor/a encargado/a (quien acompaña a los estudiantes): '+v('prof')+(v('mail')?' – '+v('mail'):''),'');
  L.push('II. TIPO DE ACTIVIDAD');
  L.push('4. Tipo de actividad: '+actividadFull());
  L.push('5. Fecha y horario: '+fdate(v('fact'))+', '+hrs(v('hini'),v('hfin')),'');
  L.push('III. ESPACIOS QUE SOLICITA USAR');
  L.push('6. Laboratorio: '+($('c_lab').checked?'SÍ'+(v('lab_txt')?' – '+v('lab_txt'):''):'No'));
  L.push('7. Sala de clases: '+($('c_sala').checked?'SÍ'+(v('sala_txt')?' – '+v('sala_txt'):''):'No'));
  L.push('8. Reactivos: '+($('c_reac').checked?'SÍ':'No'));
  if($('c_reac').checked){
    Array.prototype.map.call(tbl('treac').tBodies[0].rows,function(r){return Array.prototype.map.call(r.querySelectorAll('input'),function(i){return i.value.trim()})})
      .filter(function(r){return r.some(function(x){return x})})
      .forEach(function(r,i){L.push('    '+(i+1)+') Reactivo: '+(r[0]||'-')+' | Solución: '+(r[1]||'-')+' | Material: '+(r[2]||'-')+' | Otros: '+(r[3]||'-'))});
  }
  L.push('9. Estacionamiento: '+($('c_est').checked?'SÍ':'No'));
  if($('c_est').checked){if(v('transp'))L.push('    Tipo de transporte: '+v('transp'));if(v('hllega')||v('hsale'))L.push('    Horario aproximado: '+(v('hllega')?'llegada '+v('hllega'):'')+(v('hllega')&&v('hsale')?', ':'')+(v('hsale')?'salida '+v('hsale'):'')+' h')}
  L.push('10. Otros: '+($('c_otro').checked&&v('otro_txt')?v('otro_txt'):'No'),'');
  L.push('Quedo atento/a a la confirmación por escrito. Saludos cordiales,',v('prof'));
  var cc='';
  var si=function(id,txt){return $(id).checked?'Sí'+(txt?' – '+txt:''):'No'};
  var reac='No';
  if($('c_reac').checked){
    var fr=Array.prototype.map.call(tbl('treac').tBodies[0].rows,function(r){return Array.prototype.map.call(r.querySelectorAll('input'),function(i){return i.value.trim()})})
      .filter(function(r){return r.some(function(x){return x})})
      .map(function(r){return 'Reactivo: '+(r[0]||'-')+' | Solución: '+(r[1]||'-')+' | Material: '+(r[2]||'-')+' | Otros: '+(r[3]||'-')});
    reac='Sí'+(fr.length?' – '+fr.join(' · '):'');
  }
  var campos=[
    ['Solicitud','Visita de colegio al Departamento de Química'],
    ['Fecha de solicitud',fdate(v('fsol'))],['Académico/a encargado/a (UMCE)',ACAD],
    ['Establecimiento',v('cole')],['N.º de estudiantes',v('nest')],['Profesor/a encargado/a',v('prof')],['Correo del profesor/a',v('mail')],
    ['Actividad',actividadFull()],['Fecha de la actividad',fdate(v('fact'))],['Horario',hrs(v('hini'),v('hfin'))],
    ['Laboratorio',si('c_lab',v('lab_txt'))],['Sala de clases',si('c_sala',v('sala_txt'))],['Reactivos y materiales',reac],
    ['Estacionamiento',$('c_est').checked?'Sí'+[v('transp'),v('hllega')?'llegada '+v('hllega')+' h':'',v('hsale')?'salida '+v('hsale')+' h':''].filter(Boolean).map(function(x,i){return (i?', ':' – ')+x}).join(''):'No'],
    ['Otros requerimientos',$('c_otro').checked&&v('otro_txt')?v('otro_txt'):'No']
  ];
  setupOut('1','Solicitud de visita de colegio – '+v('cole')+' – '+fdate(v('fact')),L.join('\n'),cc,v('mail'),campos);
});

/* generar ficha de identificación */
$('gen2').addEventListener('click',function(){
  var e=[];
  if(!visita){showErrs('errs2',['Código de visita válido (ingrésalo arriba)']);$('out2').hidden=true;return}
  [['f_cole','Establecimiento'],['f_fecha','Fecha'],['f_hini','Horario'],['f_act','Actividad'],['f_n','N.º de estudiantes'],['f_prof','Profesor/a'],['f_mail','Correo del profesor/a'],['f_acad','Académico/a encargado/a']]
    .forEach(function(p){if(!v(p[0]))e.push(p[1])});
  var filas=Array.prototype.map.call(tbl('tn').tBodies[0].rows,function(r){return Array.prototype.map.call(r.querySelectorAll('input'),function(i){return i.value.trim()})})
    .filter(function(r){return r[0]||r[1]});
  if(!filas.length)e.push('Al menos un estudiante');
  filas.forEach(function(r,i){
    if(!r[0])e.push('Nombre del estudiante '+(i+1));
    else if(!r[1])e.push('RUT de '+r[0]);
    else if(!rutValido(r[1]))e.push('El RUT de '+r[0]+' no es válido');
  });
  if(v('f_n')&&filas.length&&+v('f_n')!==filas.length)e.push('La nómina tiene '+filas.length+' estudiantes, pero el N.º declarado es '+v('f_n'));
  [['f_hini','Horario de inicio'],['f_hfin','Horario de término']].forEach(function(p){if(!horaOk(p[0]))e.push(p[1]+': usa el formato de 24 horas HH:MM (por ejemplo 14:30)')});
  if(!$('f_img').checked)e.push('Declaración sobre las autorizaciones de uso de imágenes');
  showErrs('errs2',e);
  if(e.length){$('out2').hidden=true;$('errs2').scrollIntoView({behavior:'smooth'});return}
  var L=['FICHA DE IDENTIFICACIÓN DE VISITAS – DEPARTAMENTO DE QUÍMICA UMCE','(Visita ratificada por la Dirección del Departamento de Química)',''];
  L.push('Establecimiento educacional: '+v('f_cole'));
  L.push('Fecha y horario: '+fdate(v('f_fecha'))+', '+hrs(v('f_hini'),v('f_hfin')));
  L.push('Actividad: '+v('f_act'));
  L.push('N.º de estudiantes: '+v('f_n'));
  L.push('Profesor/a (establecimiento educacional): '+v('f_prof'));
  L.push('Correo profesor/a: '+v('f_mail'));
  L.push('Académico/a encargado/a (UMCE): '+v('f_acad'));
  L.push('Código de visita: VIS-'+visita.i,'');
  L.push('N.º | Nombre estudiante | RUT');
  filas.forEach(function(r,i){L.push((i+1)+' | '+r[0]+' | '+r[1])});
  L.push('','AUTORIZACIÓN DE USO DE IMÁGENES');
  L.push('El establecimiento declara contar con las autorizaciones firmadas por los apoderados de los estudiantes para el uso de fotografías y videos de esta actividad en las redes sociales, el sitio web y el podcast del Laboratorio MACEDONIA (fines educativos y de difusión, sin fines comerciales y sin publicar nombres), las conserva y las pondrá a disposición del laboratorio si se solicitan, e informará qué estudiantes no cuentan con autorización para excluirlos de los registros.');
  setupOut('2','Ficha de identificación de visitas – '+v('f_cole')+' – '+fdate(v('f_fecha')),L.join('\n'),'');
});
})();
