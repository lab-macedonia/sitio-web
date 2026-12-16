/* Prueba (Node 20+): carga Ecdsa.gs y Codigo.gs con un Apps Script simulado, genera un código con
   crearCodigo_ y lo verifica con el verificador real del sitio. Uso: node apps-script/test/codigo-test.js */
const fs = require('fs'), vm = require('vm'), path = require('path'), nc = require('crypto');
const root = path.join(__dirname, '..', '..');
const signed = a => [...a].map(x => x > 127 ? x - 256 : x);
const toBuf = a => Buffer.from([...a].map(x => x & 255));
const kp = nc.generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
const jwkPriv = kp.privateKey.export({format: 'jwk'}), jwkPub = kp.publicKey.export({format: 'jwk'});
const props = {CLAVE_PRIVADA: process.argv[2] === 'jwk' ? JSON.stringify(jwkPriv) : jwkPriv.d};
const Utilities = {
  DigestAlgorithm: {SHA_256: 'sha256'},
  computeDigest: (alg, b) => signed(nc.createHash('sha256').update(toBuf(b)).digest()),
  computeHmacSha256Signature: (d, k) => signed(nc.createHmac('sha256', toBuf(k)).update(toBuf(d)).digest()),
  base64EncodeWebSafe: b => toBuf(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  base64DecodeWebSafe: s => signed(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
  newBlob: s => ({getBytes: () => signed(Buffer.from(s, 'utf8'))}),
  getUuid: () => nc.randomUUID(),
  formatDate: () => '2026-01-01 00:00'
};
const ctx = {BigInt, Error, JSON, Math, Date, Utilities, Logger: {log: console.log},
  PropertiesService: {getScriptProperties: () => ({getProperty: k => props[k], setProperty: (k, v) => props[k] = v})}};
vm.createContext(ctx);
vm.runInContext(['Ecdsa.gs', 'Codigo.gs'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + '\nthis.crearCodigo_=crearCodigo_;this.mostrarClavePublica=mostrarClavePublica;', ctx);
global.window = undefined;
vm.runInThisContext(fs.readFileSync(path.join(root, 'assets/js/visitas-codigo.js'), 'utf8'));
(async () => {
  const f = new Date(Date.now() + 25 * 864e5).toISOString().slice(0, 10);
  const c = ctx.crearCodigo_('Escuela Básica «Ñuñoa» N.º 5', f);
  const r = await globalThis.VisitasCodigo.verificar(c.codigo, {kty: 'EC', crv: 'P-256', x: jwkPub.x, y: jwkPub.y});
  const bien = r.ok && r.datos.c === 'Escuela Básica «Ñuñoa» N.º 5' && r.datos.f === f && /^[A-Z2-9]{6}$/.test(r.datos.i);
  console.log((bien ? 'OK   ' : 'FALLA ') + 'código de Codigo.gs verificado por el sitio (' + (process.argv[2] === 'jwk' ? 'clave JWK' : 'clave «d»') + ') vigencia hasta ' + r.datos.e);
  process.exit(bien ? 0 : 1);
})();
