/* ECDSA P-256 (firma) en JavaScript puro, para Google Apps Script (que no trae firma ECDSA).
   Produce firmas compatibles con WebCrypto (ECDSA, SHA-256, formato r||s de 64 bytes), que es lo que
   verifica assets/js/visitas-codigo.js. La clave k de cada firma es determinista (RFC 6979), así que no
   hace falta un generador de números aleatorios. Sin dependencias de Apps Script: sha256 y hmac se
   reciben como funciones (bytes -> bytes) para poder probarlo también en Node. */

/* Constantes BigInt con BigInt(): evita los literales «1n», que el editor antiguo de Apps Script marca como error de sintaxis. */
var B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B8 = BigInt(8);

var P256 = (function(){
  var p = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var Gx = BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296');
  var Gy = BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5');

  function mod(a, m){ var r = a % m; return r >= B0 ? r : r + m; }
  function inv(a, m){ // inverso modular (Euclides extendido)
    var t = B0, nt = B1, r = m, nr = mod(a, m);
    while (nr !== B0) {
      var q = r / nr;
      var tmp = t - q * nt; t = nt; nt = tmp;
      tmp = r - q * nr; r = nr; nr = tmp;
    }
    return mod(t, m);
  }
  // Coordenadas jacobianas {X,Y,Z}; infinito = Z 0
  var INF = {X: B1, Y: B1, Z: B0};
  function dbl(P){
    if (P.Z === B0 || P.Y === B0) return INF;
    var YY = mod(P.Y * P.Y, p), S = mod(B4 * P.X * YY, p);
    var M = mod(B3 * (P.X - P.Z * P.Z % p) * (P.X + P.Z * P.Z % p), p); // a = -3
    var X3 = mod(M * M - B2 * S, p);
    var Y3 = mod(M * (S - X3) - B8 * YY * YY, p);
    var Z3 = mod(B2 * P.Y * P.Z, p);
    return {X: X3, Y: Y3, Z: Z3};
  }
  function add(P, Q){
    if (P.Z === B0) return Q;
    if (Q.Z === B0) return P;
    var Z1Z1 = mod(P.Z * P.Z, p), Z2Z2 = mod(Q.Z * Q.Z, p);
    var U1 = mod(P.X * Z2Z2, p), U2 = mod(Q.X * Z1Z1, p);
    var S1 = mod(P.Y * Q.Z * Z2Z2, p), S2 = mod(Q.Y * P.Z * Z1Z1, p);
    if (U1 === U2) return S1 === S2 ? dbl(P) : INF;
    var H = mod(U2 - U1, p), R = mod(S2 - S1, p);
    var HH = mod(H * H, p), HHH = mod(H * HH, p), V = mod(U1 * HH, p);
    var X3 = mod(R * R - HHH - B2 * V, p);
    var Y3 = mod(R * (V - X3) - S1 * HHH, p);
    var Z3 = mod(P.Z * Q.Z * H, p);
    return {X: X3, Y: Y3, Z: Z3};
  }
  function mul(k, x, y){ // k·(x,y) -> punto afín {x,y}
    var R = INF, A = {X: x, Y: y, Z: B1};
    while (k > B0) { if (k & B1) R = add(R, A); A = dbl(A); k >>= B1; }
    if (R.Z === B0) throw new Error('Punto en el infinito');
    var zi = inv(R.Z, p), zi2 = mod(zi * zi, p);
    return {x: mod(R.X * zi2, p), y: mod(R.Y * zi2 * zi, p)};
  }

  function bytesToInt(b){ var h = ''; for (var i = 0; i < b.length; i++) h += ('0' + (b[i] & 255).toString(16)).slice(-2); return BigInt('0x' + (h || '0')); }
  function intToBytes32(x){ var h = x.toString(16); while (h.length < 64) h = '0' + h; var o = []; for (var i = 0; i < 32; i++) o.push(parseInt(h.substr(i * 2, 2), 16)); return o; }
  function concat(){ var o = []; for (var i = 0; i < arguments.length; i++) for (var j = 0; j < arguments[i].length; j++) o.push(arguments[i][j] & 255); return o; }
  function rep(v, len){ var o = []; for (var i = 0; i < len; i++) o.push(v); return o; }

  // k determinista (RFC 6979, SHA-256)
  function nonce(d, h1, hmac){
    var x = intToBytes32(d), h = intToBytes32(mod(bytesToInt(h1), n));
    var V = rep(1, 32), K = rep(0, 32);
    K = hmac(K, concat(V, [0], x, h)); V = hmac(K, V);
    K = hmac(K, concat(V, [1], x, h)); V = hmac(K, V);
    for (;;) {
      V = hmac(K, V);
      var k = bytesToInt(V);
      if (k >= B1 && k < n) return k;
      K = hmac(K, concat(V, [0])); V = hmac(K, V);
    }
  }

  /* firma: d (BigInt), msg (bytes), sha256(bytes)->bytes, hmac(keyBytes,dataBytes)->bytes. Devuelve r||s (64 bytes) */
  function firmar(d, msg, sha256, hmac){
    var h1 = sha256(msg), z = bytesToInt(h1);
    for (;;) {
      var k = nonce(d, h1, hmac);
      var R = mul(k, Gx, Gy), r = mod(R.x, n);
      if (r === B0) continue;
      var s = mod(inv(k, n) * (z + r * d), n);
      if (s === B0) continue;
      return intToBytes32(r).concat(intToBytes32(s));
    }
  }
  function publica(d){ var Q = mul(d, Gx, Gy); return {x: intToBytes32(Q.x), y: intToBytes32(Q.y)}; }

  return {n: n, firmar: firmar, publica: publica, bytesToInt: bytesToInt, intToBytes32: intToBytes32};
})();
