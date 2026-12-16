/* Laboratorio MACEDONIA · Recepción de formularios del sitio y códigos de visita.
   Script vinculado a una planilla de Google (Extensiones > Apps Script). Requiere el entorno V8.
   - doPost: recibe las solicitudes del sitio (visitas y charlas), las anota en la planilla y avisa por correo.
   - alEditar (activador instalable): al marcar «Aprobada» en la hoja «Visitas», genera el código de visita
     firmado (ECDSA P-256, ver Ecdsa.gs) y se lo envía al profesor/a con el enlace que abre la ficha (etapa 2).
   Archivos: Codigo.gs, Ecdsa.gs y appsscript.json. Instrucciones en README.md. */

var DESTINO_LAB = 'lab.macedonia@umce.cl';          // recibe los avisos de solicitudes nuevas
var SITIO = 'https://lab-macedonia.github.io/sitio-web/';
var DIAS_VIGENCIA = 30;                              // igual que en assets/js/visitas-codigo.js
var ENVIAR_CODIGO_AUTOMATICO = true;                 // false: genera el código pero no envía el correo al profesor/a
var LIMITE_POR_HORA = 40;                            // freno contra envíos masivos
var ESTADOS = ['Pendiente', 'Aprobada', 'Rechazada'];

var COLS_VISITAS = ['Recibida', 'Estado', 'Código de visita', 'Enlace con el código', 'Código enviado',
  'Establecimiento', 'N.º de estudiantes', 'Profesor/a', 'Correo', 'Actividad', 'Fecha de la actividad (AAAA-MM-DD)', 'Horario', 'Detalle completo'];
var COLS_FICHAS = ['Recibida', 'Código de visita', 'Establecimiento', 'Fecha de la visita (AAAA-MM-DD)', 'N.º de estudiantes', 'Nómina de estudiantes', 'Autorización de imágenes', 'Profesor/a', 'Correo', 'Detalle completo'];
var COLS_CHARLAS = ['Recibida', 'Estado', 'Establecimiento', 'Profesor/a', 'Correo', 'Detalle completo'];

/* ---------- utilidades ---------- */
function json_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ahora_(){ return Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd HH:mm'); }
function esc_(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function limpiar_(s, max){ return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max || 2000).trim(); }
function celda_(s){ s = String(s); return /^[=+\-@]/.test(s) ? "'" + s : s; } // evita que la planilla interprete fórmulas
/* la planilla convierte «2027-03-23» en una fecha real: se normaliza a AAAA-MM-DD tanto si es texto como si es fecha */
function fechaISO_(x){
  if (x instanceof Date) return Utilities.formatDate(x, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  var t = String(x).replace(/^'/, '').trim(), m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : t;
}
function fdate_(iso){ var p = String(iso).split('-'); return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : iso; }
function sumarDias_(iso, n){ return new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function correoValido_(s){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }
function aSigned_(b){ return b.map(function(x){ x = x & 255; return x > 127 ? x - 256 : x; }); }
function aUnsigned_(b){ return Array.prototype.map.call(b, function(x){ return x & 255; }); }
function sha256_(bytes){ return aUnsigned_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, aSigned_(bytes))); }
function hmac_(key, data){ return aUnsigned_(Utilities.computeHmacSha256Signature(aSigned_(data), aSigned_(key))); }
function b64u_(bytes){ return Utilities.base64EncodeWebSafe(aSigned_(bytes)).replace(/=+$/, ''); }
function deB64u_(s){ while (s.length % 4) s += '='; return aUnsigned_(Utilities.base64DecodeWebSafe(s)); }
function utf8_(s){ return aUnsigned_(Utilities.newBlob(s).getBytes()); }

function hoja_(nombre, cols){
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#062a4d').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    if (cols[1] === 'Estado') sh.getRange(2, 2, 1000, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS, true).setAllowInvalid(false).build());
    var anchos = {'Recibida': 130, 'Estado': 100, 'Código de visita': 160, 'Enlace con el código': 160, 'Código enviado': 140, 'Detalle completo': 420};
    cols.forEach(function(c, i){ sh.setColumnWidth(i + 1, anchos[c] || 170); });
  }
  return sh;
}

/* ---------- clave privada (ECDSA P-256) ---------- */
function claveD_(){
  var v = PropertiesService.getScriptProperties().getProperty('CLAVE_PRIVADA');
  if (!v) throw new Error('Falta la propiedad de script CLAVE_PRIVADA (ver README).');
  v = v.trim();
  var d = v.charAt(0) === '{' ? JSON.parse(v).d : v; // acepta el JWK completo o solo «d»
  if (!d) throw new Error('CLAVE_PRIVADA no contiene la llave privada («d»).');
  return P256.bytesToInt(deB64u_(d));
}
/* Ejecutar una vez si NO tienes todavía un par de llaves: crea la privada (queda guardada solo en este proyecto)
   y muestra la pública en el registro, para pegarla en assets/js/visitas-codigo.js (CLAVE_PUBLICA). */
function generarClaves(){
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('CLAVE_PRIVADA')) throw new Error('Ya existe CLAVE_PRIVADA; no se sobrescribe. Bórrala a mano si de verdad quieres cambiarla.');
  var semilla = [];
  for (var i = 0; i < 4; i++) semilla = semilla.concat(utf8_(Utilities.getUuid() + Utilities.getUuid() + new Date().getTime()));
  var d = P256.bytesToInt(sha256_(semilla)) % (P256.n - B1) + B1;
  props.setProperty('CLAVE_PRIVADA', b64u_(P256.intToBytes32(d)));
  mostrarClavePublica();
}
/* Muestra la llave pública que corresponde a CLAVE_PRIVADA: debe coincidir con CLAVE_PUBLICA del sitio. */
function mostrarClavePublica(){
  var Q = P256.publica(claveD_());
  Logger.log(JSON.stringify({kty: 'EC', crv: 'P-256', x: b64u_(Q.x), y: b64u_(Q.y)}));
}

/* ---------- código de visita ---------- */
/* extra (opcional): {p: profesor/a, m: correo, a: actividad, h: horario}. Van dentro del código para que la ficha de la etapa 2 no los pida otra vez. */
function crearCodigo_(colegio, fecha, extra){
  var ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = sha256_(utf8_(Utilities.getUuid() + Utilities.getUuid())), id = '';
  for (var i = 0; i < 6; i++) id += ALFABETO.charAt(r[i] % ALFABETO.length);
  var carga = {i: id, c: colegio, f: fecha, e: sumarDias_(fecha, DIAS_VIGENCIA)};
  var largo = {p: 80, m: 80, a: 120, h: 40};
  Object.keys(largo).forEach(function(k){ var t = extra && extra[k] ? limpiar_(extra[k], largo[k]) : ''; if (t) carga[k] = t; });
  var cargaB64 = b64u_(utf8_(JSON.stringify(carga)));
  var firma = P256.firmar(claveD_(), utf8_('MAC1.' + cargaB64), sha256_, hmac_);
  return {datos: carga, codigo: 'MAC1.' + cargaB64 + '.' + b64u_(firma)};
}

/* ---------- recepción de formularios ---------- */
function doGet(){ return ContentService.createTextOutput('Laboratorio MACEDONIA: recepción de formularios activa.'); }

function doPost(e){
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.web) return json_({ok: true}); // campo trampa para robots
    var tipo = d.formulario;
    if (tipo !== 'visitas' && tipo !== 'charlas' && tipo !== 'ficha') return json_({ok: false, mensaje: 'Formulario desconocido'});
    var campos = (Array.isArray(d.campos) ? d.campos : []).slice(0, 40).map(function(c){ return [limpiar_(c[0], 120), limpiar_(c[1], tipo === 'ficha' ? 8000 : 3000)]; });
    var meta = d.meta || {};
    var correo = limpiar_(meta.correo, 200), visita = null;
    if (!campos.length) return json_({ok: false, mensaje: 'Datos incompletos'});
    if (tipo === 'ficha') {
      // la ficha solo se acepta si el código corresponde a una visita aprobada en la planilla
      visita = buscarVisita_(limpiar_(meta.codigo, 10));
      if (!visita) return json_({ok: false, mensaje: 'Código de visita no reconocido'});
      correo = String(visita[8]).trim();
    } else if (!limpiar_(meta.colegio, 200)) return json_({ok: false, mensaje: 'Datos incompletos'});
    if (correo && !correoValido_(correo)) correo = '';

    var cache = CacheService.getScriptCache(), clave = 'n' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
    var n = +(cache.get(clave) || 0) + 1;
    if (n > LIMITE_POR_HORA) return json_({ok: false, mensaje: 'Demasiados envíos; inténtalo más tarde'});
    cache.put(clave, String(n), 3700);

    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { registrar_(tipo, d, meta, campos, correo, visita); } finally { lock.releaseLock(); }
    avisarLab_(tipo, limpiar_(d.asunto, 200) || 'Solicitud desde el sitio', campos, correo);
    return json_({ok: true});
  } catch (err) {
    console.error(err);
    return json_({ok: false, mensaje: 'Error del servidor'});
  }
}

/* fila de la hoja «Visitas» con ese código (6 letras/números) si está aprobada; null si no */
function buscarVisita_(id){
  if (!/^[A-Z2-9]{6}$/.test(id)) return null;
  var sh = SpreadsheetApp.getActive().getSheetByName('Visitas');
  if (!sh) return null;
  for (var f = 2; f <= sh.getLastRow(); f++) {
    var v = sh.getRange(f, 1, 1, COLS_VISITAS.length).getValues()[0];
    if (String(v[2]).trim() === 'VIS-' + id && v[1] === 'Aprobada') return v;
  }
  return null;
}

function registrar_(tipo, d, meta, campos, correo, visita){
  var detalle = campos.map(function(c){ return c[0] + ': ' + (c[1] || '—'); }).join('\n');
  if (tipo === 'ficha') {
    var nom = campos.filter(function(c){ return c[0] === 'Nómina de estudiantes'; })[0];
    hoja_('Fichas', COLS_FICHAS).appendRow([ahora_(), 'VIS-' + limpiar_(meta.codigo, 10), String(visita[5]).trim(), fechaISO_(visita[10]), limpiar_(meta.n, 5),
      nom ? nom[1] : '', 'Sí', String(visita[7]).trim(), correo, detalle].map(celda_));
  } else if (tipo === 'visitas') {
    var sh = hoja_('Visitas', COLS_VISITAS);
    var fila = [ahora_(), 'Pendiente', '', '', '', limpiar_(meta.colegio, 200), limpiar_(meta.nest, 20), limpiar_(meta.prof, 200), correo,
      limpiar_(meta.actividad, 300), limpiar_(meta.fecha, 10), limpiar_(meta.horario, 60), detalle];
    sh.appendRow(fila.map(celda_));
    sh.getRange(sh.getLastRow(), 11).setNumberFormat('@').setValue(limpiar_(meta.fecha, 10)); // la fecha queda como texto
  } else {
    var sc = hoja_('Charlas', COLS_CHARLAS);
    sc.appendRow([ahora_(), 'Pendiente', limpiar_(meta.colegio, 200), limpiar_(meta.prof, 200), correo, detalle].map(celda_));
  }
}

function avisarLab_(tipo, asunto, campos, correo){
  var filas = campos.map(function(c){ return '<tr><td style="padding:4px 10px;border:1px solid #ccd;background:#f5f7fa"><b>' + esc_(c[0]) + '</b></td><td style="padding:4px 10px;border:1px solid #ccd">' + esc_(c[1] || '—').replace(/\n/g, '<br>') + '</td></tr>'; }).join('');
  var nota = tipo === 'ficha'
    ? '<p>Ficha recibida. Queda en la hoja «Fichas» de la planilla.<br><a href="' + SpreadsheetApp.getActive().getUrl() + '">Abrir la planilla</a></p>'
    : tipo === 'visitas'
    ? '<p>Para aprobarla, cambia «Estado» a <b>Aprobada</b> en la hoja «Visitas»: el código de visita se genera y se envía solo.<br><a href="' + SpreadsheetApp.getActive().getUrl() + '">Abrir la planilla</a></p>'
    : '<p><a href="' + SpreadsheetApp.getActive().getUrl() + '">Abrir la planilla</a></p>';
  var texto = campos.map(function(c){ return c[0] + ': ' + (c[1] || '—'); }).join('\n');
  var op = {to: DESTINO_LAB, subject: asunto, body: texto, htmlBody: nota + '<table style="border-collapse:collapse;font:14px Arial">' + filas + '</table>', name: 'Sitio del Laboratorio MACEDONIA'};
  if (correo) op.replyTo = correo;
  MailApp.sendEmail(op);
}

/* ---------- aprobación: genera y envía el código ---------- */
function alEditar(e){
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() !== 'Visitas' || e.range.getColumn() > 2 || e.range.getLastColumn() < 2) return;
  for (var f = e.range.getRow(); f <= e.range.getLastRow(); f++) {
    if (f > 1 && sh.getRange(f, 2).getValue() === 'Aprobada') aprobarFila_(sh, f);
  }
}

function aprobarFila_(sh, f){
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var v = sh.getRange(f, 1, 1, COLS_VISITAS.length).getValues()[0];
    if (v[2]) return; // ya tiene código: no se vuelve a generar (para rehacerlo, borra las celdas C, D y E)
    var colegio = String(v[5]).trim(), prof = String(v[7]).trim(), correo = String(v[8]).trim(), fecha = fechaISO_(v[10]);
    var nota = sh.getRange(f, 5);
    if (!colegio || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { nota.setValue('Sin código: falta establecimiento o fecha válida (AAAA-MM-DD)'); return; }
    var c;
    try { c = crearCodigo_(colegio, fecha, {p: prof, m: correo, a: String(v[9]).trim(), h: String(v[11]).trim()}); } catch (err) { nota.setValue('Sin código: ' + err.message); return; }
    var enlace = SITIO + 'visitas-colegios.html#codigo=' + c.codigo;
    sh.getRange(f, 3).setValue('VIS-' + c.datos.i);
    sh.getRange(f, 4).setValue(enlace);
    if (!ENVIAR_CODIGO_AUTOMATICO) { nota.setValue('Código listo; envío automático desactivado'); return; }
    if (!correoValido_(correo)) { nota.setValue('Código listo; sin correo válido del profesor/a'); return; }
    try { enviarCodigo_(prof, correo, colegio, c, enlace); nota.setValue('Enviado ' + ahora_()); }
    catch (err) { nota.setValue('Código listo; no se pudo enviar: ' + err.message); }
  } finally { lock.releaseLock(); }
}

function enviarCodigo_(prof, correo, colegio, c, enlace){
  var pagina = SITIO + 'visitas-colegios.html', vence = fdate_(c.datos.e), fecha = fdate_(c.datos.f);
  var saludo = prof ? 'Estimado/a ' + prof + ':' : 'Estimado/a profesor/a:';
  var cuerpo = saludo + '\n\n' +
    'Su solicitud de visita de «' + colegio + '» al Departamento de Química de la UMCE, para el ' + fecha + ', fue aprobada.\n\n' +
    'Para continuar, complete la ficha de identificación de visitas (nómina de estudiantes y declaración sobre autorizaciones de uso de imágenes). Este enlace ya incluye su código de visita:\n' + enlace + '\n\n' +
    'Si el enlace no abre la ficha, ingrese a ' + pagina + ', elija la pestaña «2. Ficha de identificación» y pegue este código:\n' + c.codigo + '\n\n' +
    'Código de visita: VIS-' + c.datos.i + ' (válido hasta el ' + vence + ').\n' +
    'Al terminar, presione «Enviar ficha»: llegará directamente al laboratorio.\n\n' +
    'Saludos cordiales,\nLaboratorio MACEDONIA · UMCE';
  var html = esc_(cuerpo).replace(/\n/g, '<br>').replace(esc_(enlace), '<a href="' + esc_(enlace) + '">Abrir la ficha de identificación</a>');
  MailApp.sendEmail({to: correo, replyTo: DESTINO_LAB, subject: 'Visita aprobada · código de visita VIS-' + c.datos.i, body: cuerpo, htmlBody: html, name: 'Laboratorio MACEDONIA · UMCE'});
}

/* Ejecutar una vez: instala el activador que reacciona al marcar «Aprobada». */
function instalarActivador(){
  var ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction() === 'alEditar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('alEditar').forSpreadsheet(ss).onEdit().create();
  hoja_('Visitas', COLS_VISITAS); hoja_('Charlas', COLS_CHARLAS); hoja_('Fichas', COLS_FICHAS);
  var hoja1 = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (hoja1 && hoja1.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(hoja1);
}

/* Prueba rápida desde el editor: crea un código de ejemplo y lo muestra en el registro (no envía nada). */
function probarCodigo(){ Logger.log(crearCodigo_('Colegio de prueba', Utilities.formatDate(new Date(), 'America/Santiago', 'yyyy-MM-dd')).codigo); }
