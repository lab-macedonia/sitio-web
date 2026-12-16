/* Prueba (Node 20+) del flujo completo con Apps Script simulado: doPost -> fila «Pendiente» -> aviso al laboratorio
   -> «Aprobada» -> código firmado + correo al profesor -> el verificador del sitio acepta el código.
   Uso: node apps-script/test/flujo-test.js */
const fs = require('fs'), vm = require('vm'), path = require('path'), nc = require('crypto');
const signed = a => [...a].map(x => x > 127 ? x - 256 : x), toBuf = a => Buffer.from([...a].map(x => x & 255));
const kp = nc.generateKeyPairSync('ec', {namedCurve: 'prime256v1'}), jpriv = kp.privateKey.export({format: 'jwk'}), jpub = kp.publicKey.export({format: 'jwk'});
const props = {CLAVE_PRIVADA: JSON.stringify(jpriv)}, correos = [], hojas = {};
class Hoja {
  constructor(n){ this.n = n; this.f = []; }
  getName(){ return this.n; }
  getLastRow(){ return this.f.length; }
  insertSheet(){ }
  appendRow(r){ this.f.push(r.slice()); }
  getRange(r, c, nr, nc_){ const h = this; return {
    getValues: () => [h.f[r - 1].slice(c - 1, c - 1 + (nc_ || 1))],
    getValue: () => (h.f[r - 1] || [])[c - 1],
    setValue: v => { h.f[r - 1] = h.f[r - 1] || []; h.f[r - 1][c - 1] = v; return h.range; },
    setValues: v => { h.f[r - 1] = v[0].slice(); return {setFontWeight: () => ({setBackground: () => ({setFontColor: () => 0})})}; },
    setDataValidation: () => 0, setNumberFormat: () => ({setValue: v => { h.f[r - 1][c - 1] = v; }}), getSheet: () => h, getColumn: () => c, getLastColumn: () => c + (nc_ || 1) - 1, getRow: () => r, getLastRow: () => r + (nr || 1) - 1 }; }
  setFrozenRows(){} setColumnWidth(){}
}
const SpreadsheetApp = {getActive: () => ({getSpreadsheetTimeZone: () => 'America/Santiago', getSheetByName: n => hojas[n], insertSheet: n => hojas[n] = new Hoja(n), getUrl: () => 'https://docs.google.com/spreadsheets/d/X', getSheets: () => []}),
  newDataValidation: () => ({requireValueInList: () => ({setAllowInvalid: () => ({build: () => 0})})})};
const Utilities = {DigestAlgorithm: {SHA_256: 1},
  computeDigest: (a, b) => signed(nc.createHash('sha256').update(toBuf(b)).digest()),
  computeHmacSha256Signature: (d, k) => signed(nc.createHmac('sha256', toBuf(k)).update(toBuf(d)).digest()),
  base64EncodeWebSafe: b => toBuf(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  base64DecodeWebSafe: s => signed(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
  newBlob: s => ({getBytes: () => signed(Buffer.from(s, 'utf8'))}), getUuid: () => nc.randomUUID(),
  formatDate: (d, tz, fmt) => fmt === 'yyyy-MM-dd' && tz ? new Intl.DateTimeFormat('en-CA', {timeZone: tz}).format(d) : fmt.startsWith('yyyyMM') ? '2026121616' : new Date().toISOString().slice(0, fmt.length === 10 ? 10 : 16).replace('T', ' ')};
const cache = {}; 
const ctx = {BigInt, Error, JSON, Math, Date, Array, String, Utilities, SpreadsheetApp, console, Logger: {log: console.log},
  PropertiesService: {getScriptProperties: () => ({getProperty: k => props[k], setProperty: (k, v) => props[k] = v})},
  CacheService: {getScriptCache: () => ({get: k => cache[k], put: (k, v) => cache[k] = v})},
  LockService: {getScriptLock: () => ({waitLock(){}, releaseLock(){}})},
  MailApp: {sendEmail: o => correos.push(o)},
  ContentService: {MimeType: {JSON: 'json'}, createTextOutput: t => ({t, setMimeType(){ return this; }})}};
vm.createContext(ctx);
vm.runInContext(['Ecdsa.gs', 'Codigo.gs'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') +
  '\nthis.doPost=doPost;this.alEditar=alEditar;this.generarClaves=generarClaves;', ctx);
global.window = undefined; vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'assets/js/visitas-codigo.js'), 'utf8'));
// generarClaves() crea una llave nueva cuando no existe; después se restaura la de prueba
const previa = props.CLAVE_PRIVADA; delete props.CLAVE_PRIVADA; ctx.generarClaves(); console.log('(llave pública generada arriba)'); props.CLAVE_PRIVADA = previa;
let fallos = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA ') + m); if (!c) fallos++; };

(async () => {
  const fecha = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const body = {formulario: 'visitas', asunto: 'Solicitud de visita de colegio – Liceo A', web: '',
    campos: [['Solicitud', 'Visita'], ['Establecimiento', 'Liceo A'], ['Detalle', '=HYPERLINK("http://x")']],
    meta: {colegio: 'Liceo A', nest: '30', prof: 'Ana Pérez', correo: 'ana@liceo.cl', actividad: 'Ácido-base', fecha, horario: '10:00 a 12:00 h'}};
  const r = JSON.parse(ctx.doPost({postData: {contents: JSON.stringify(body)}}).t);
  ok(r.ok === true && hojas.Visitas.f.length === 2, 'doPost registra la solicitud (' + JSON.stringify(r) + ')');
  ok(hojas.Visitas.f[1][1] === 'Pendiente' && hojas.Visitas.f[1][5] === 'Liceo A', 'fila en estado Pendiente');
  ok(/^'=HYPERLINK/.test(hojas.Visitas.f[1][12].split('\n')[2].split(': ')[1]) === false && hojas.Visitas.f[1][12].includes('=HYPERLINK'), 'el detalle conserva el texto (sin fórmula en celdas sueltas)');
  ok(correos.length === 1 && correos[0].to === 'lab.macedonia@umce.cl' && correos[0].replyTo === 'ana@liceo.cl', 'aviso al laboratorio con reply-to del profesor/a');
  ok(JSON.parse(ctx.doPost({postData: {contents: JSON.stringify({...body, web: 'robot'})}}).t).ok === true && hojas.Visitas.f.length === 2, 'campo trampa: se ignora');
  ok(JSON.parse(ctx.doPost({postData: {contents: '{{'}}).t).ok === false, 'JSON inválido no rompe');

  hojas.Visitas.f[1][10] = new Date(fecha + 'T00:00:00-03:00'); // como la devuelve la planilla cuando convierte el texto en fecha
  hojas.Visitas.f[1][1] = 'Aprobada';
  ctx.alEditar({range: hojas.Visitas.getRange(2, 2)});
  const fila = hojas.Visitas.f[1];
  ok(/^VIS-[A-Z2-9]{6}$/.test(fila[2]) && fila[3].includes('visitas-colegios.html#codigo=MAC1.') && /^Enviado/.test(fila[4]), 'al aprobar: código, enlace y marca de envío (' + fila[4] + ')');
  ok(correos.length === 2 && correos[1].to === 'ana@liceo.cl' && correos[1].body.includes(fila[3]), 'correo al profesor/a con el enlace');
  const codigo = fila[3].split('#codigo=')[1];
  const v = await globalThis.VisitasCodigo.verificar(codigo, {kty: 'EC', crv: 'P-256', x: jpub.x, y: jpub.y});
  ok(v.ok && v.datos.c === 'Liceo A' && v.datos.f === fecha, 'el verificador del sitio acepta el código');
  ok(v.datos.p === 'Ana Pérez' && v.datos.m === 'ana@liceo.cl' && v.datos.a === 'Ácido-base' && v.datos.h === '10:00 a 12:00 h', 'el código lleva profesor/a, correo, actividad y horario');
  ctx.alEditar({range: hojas.Visitas.getRange(2, 2)});
  ok(correos.length === 2, 'no reenvía si ya tiene código');
  const id = fila[2].replace('VIS-', '');
  const campos = [['Solicitud', 'Ficha'], ['Nómina de estudiantes', '1. Juan Pablo Soto Pérez\n2. Ana Díaz Rojas'], ['Autorización de imágenes', 'sí']];
  const fx = ctx.doPost({postData: {contents: JSON.stringify({formulario: 'ficha', asunto: 'Ficha – Liceo A', campos, meta: {codigo: id, n: '2'}})}});
  ok(JSON.parse(fx.t).ok === true && hojas.Fichas && hojas.Fichas.f.length === 2, 'la ficha con código de visita aprobada se registra en «Fichas»');
  const ff = hojas.Fichas.f[1];
  ok(ff[1] === fila[2] && ff[2] === 'Liceo A' && ff[4] === '2' && ff[5].includes('Soto Pérez') && ff[8] === 'ana@liceo.cl', 'la fila toma colegio, profesor/a y correo desde la planilla');
  ok(correos[correos.length - 1].to === 'lab.macedonia@umce.cl' && correos[correos.length - 1].replyTo === 'ana@liceo.cl', 'aviso al laboratorio por la ficha');
  const malo = JSON.parse(ctx.doPost({postData: {contents: JSON.stringify({formulario: 'ficha', campos, meta: {codigo: 'ZZZZZZ'}})}}).t);
  ok(malo.ok === false && /no reconocido/.test(malo.mensaje) && hojas.Fichas.f.length === 2, 'rechaza una ficha con código inexistente');
  hojas.Visitas.f[1][1] = 'Rechazada';
  ok(JSON.parse(ctx.doPost({postData: {contents: JSON.stringify({formulario: 'ficha', campos, meta: {codigo: id}})}}).t).ok === false, 'rechaza una ficha si la visita no está aprobada');
  hojas.Visitas.f[1][1] = 'Aprobada';
  console.log('\nCorreo al profesor/a:\n' + correos[1].subject + '\n' + correos[1].body);
  process.exit(fallos ? 1 : 0);
})();
