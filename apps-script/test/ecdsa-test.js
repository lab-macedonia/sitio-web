/* Prueba (Node 20+): la firma de Ecdsa.gs debe ser aceptada por el verificador real del sitio
   (assets/js/visitas-codigo.js, WebCrypto) y por WebCrypto directamente.  Uso: node apps-script/test/ecdsa-test.js */
const fs = require('fs'), vm = require('vm'), path = require('path'), nodeCrypto = require('crypto');
const root = path.join(__dirname, '..', '..');

// Cargar Ecdsa.gs tal cual
const ctx = {BigInt, Error};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Ecdsa.gs'), 'utf8') + '\nthis.P256=P256;', ctx);
const P256 = ctx.P256;
const sha256 = b => [...nodeCrypto.createHash('sha256').update(Buffer.from(b)).digest()];
const hmac = (k, d) => [...nodeCrypto.createHmac('sha256', Buffer.from(k)).update(Buffer.from(d)).digest()];
const b64u = a => Buffer.from(a).toString('base64url');

// Cargar el verificador del sitio
global.window = undefined;
const src = fs.readFileSync(path.join(root, 'assets/js/visitas-codigo.js'), 'utf8');
vm.runInThisContext(src);
const VC = globalThis.VisitasCodigo;

(async () => {
  let fallos = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA ') + m); if (!c) fallos++; };

  // 1) Vector conocido RFC 6979 A.2.5 (P-256, SHA-256, mensaje "sample")
  const dRFC = BigInt('0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721');
  const sig = P256.firmar(dRFC, [...Buffer.from('sample')], sha256, hmac);
  const hex = a => Buffer.from(a).toString('hex').toUpperCase();
  ok(hex(sig.slice(0, 32)) === 'EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716', 'r del vector RFC 6979');
  ok(hex(sig.slice(32)) === 'F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8', 's del vector RFC 6979');

  // 2) Clave pública derivada = la de WebCrypto
  const kp = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const jp = await crypto.subtle.exportKey('jwk', kp.privateKey), jpub = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const d = P256.bytesToInt([...Buffer.from(jp.d, 'base64url')]);
  const Q = P256.publica(d);
  ok(b64u(Q.x) === jpub.x && b64u(Q.y) === jpub.y, 'publica(d) coincide con la clave pública de WebCrypto');

  // 3) Un código firmado por Ecdsa.gs lo acepta el verificador real del sitio
  const hoy = new Date(), f = new Date(hoy.getTime() + 20 * 864e5).toISOString().slice(0, 10);
  const e = new Date(Date.parse(f + 'T12:00:00Z') + 30 * 864e5).toISOString().slice(0, 10);
  const carga = {i: 'ABC234', c: 'Liceo Ñuñoa – Ciencias «Básica»', f, e};
  const cargaB64 = Buffer.from(JSON.stringify(carga), 'utf8').toString('base64url');
  const s2 = P256.firmar(d, [...Buffer.from('MAC1.' + cargaB64)], sha256, hmac);
  const codigo = 'MAC1.' + cargaB64 + '.' + b64u(s2);
  const pub = {kty: 'EC', crv: 'P-256', x: jpub.x, y: jpub.y};
  const r = await VC.verificar(codigo, pub);
  ok(r.ok === true && r.datos.c === carga.c && r.datos.i === 'ABC234', 'verificar() del sitio acepta el código firmado');

  // 4) Rechaza si se altera la carga
  const mal = 'MAC1.' + Buffer.from(JSON.stringify({...carga, c: 'Otro colegio'})).toString('base64url') + '.' + b64u(s2);
  const r2 = await VC.verificar(mal, pub);
  ok(r2.ok === false && r2.motivo === 'firma', 'rechaza un código alterado');

  // 5) Varias firmas aleatorias contra WebCrypto
  let todas = true;
  for (let i = 0; i < 8; i++) {
    const m = Buffer.from('mensaje ' + i + ' ' + nodeCrypto.randomBytes(8).toString('hex'));
    const s = Buffer.from(P256.firmar(d, [...m], sha256, hmac));
    todas = todas && await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, kp.publicKey, s, m);
  }
  ok(todas, '8 firmas verificadas por WebCrypto');
  process.exit(fallos ? 1 : 0);
})();
