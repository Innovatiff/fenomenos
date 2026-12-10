// Lector mínimo de miniSEED 2 (el formato de los sismogramas FDSN) y filtros.
// Admite Steim1, Steim2, enteros de 16/32 bits y flotantes. Sin DOM.

function tasa(f, m) {
  if (f > 0 && m > 0) return f * m;
  if (f > 0 && m < 0) return -f / m;
  if (f < 0 && m > 0) return -m / f;
  if (f < 0 && m < 0) return 1 / (f * m);
  return 0;
}

function steim(v, ini, fin, n, le, version) {
  const difs = [];
  let x0 = 0, xn = null;
  for (let marco = ini, k = 0; marco + 64 <= fin && difs.length < n + 1; marco += 64, k++) {
    const ctl = v.getUint32(marco, le);
    for (let w = 1; w < 16; w++) {
      const c = (ctl >>> (30 - 2 * w)) & 3;
      const p = marco + 4 * w;
      if (k === 0 && w === 1) { x0 = v.getInt32(p, le); continue; }
      if (k === 0 && w === 2) { xn = v.getInt32(p, le); continue; }
      if (c === 0) continue;
      const u = v.getUint32(p, le);
      const ext = (x, bits) => (x << (32 - bits)) >> (32 - bits);
      if (c === 1) { for (let i = 3; i >= 0; i--) difs.push(ext((u >>> (8 * i)) & 0xff, 8)); continue; }
      if (version === 1) {
        if (c === 2) difs.push(ext(u >>> 16, 16), ext(u & 0xffff, 16));
        else difs.push(u | 0);
        continue;
      }
      const dn = u >>> 30;
      if (c === 2) {
        if (dn === 1) difs.push(ext(u & 0x3fffffff, 30));
        else if (dn === 2) for (let i = 1; i >= 0; i--) difs.push(ext((u >>> (15 * i)) & 0x7fff, 15));
        else if (dn === 3) for (let i = 2; i >= 0; i--) difs.push(ext((u >>> (10 * i)) & 0x3ff, 10));
      } else {
        if (dn === 0) for (let i = 4; i >= 0; i--) difs.push(ext((u >>> (6 * i)) & 0x3f, 6));
        else if (dn === 1) for (let i = 5; i >= 0; i--) difs.push(ext((u >>> (5 * i)) & 0x1f, 5));
        else if (dn === 2) for (let i = 6; i >= 0; i--) difs.push(ext((u >>> (4 * i)) & 0xf, 4));
      }
    }
  }
  const out = new Float64Array(n);
  if (!n) return out;
  out[0] = x0;
  for (let i = 1; i < n && i < difs.length; i++) out[i] = out[i - 1] + difs[i];
  out.xn = xn;
  return out;
}

// Devuelve los registros sueltos: {red, est, loc, cha, sr, inicio (ms), datos}.
export function leerMiniSEED(buffer) {
  const v = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  const txt = (o, n) => String.fromCharCode(...new Uint8Array(v.buffer, o, n)).trim();
  const regs = [];
  let o = 0;
  while (o + 48 <= v.byteLength) {
    const anioBE = v.getUint16(o + 20, false);
    const le = !(anioBE >= 1900 && anioBE <= 2100);
    let largo = 512, cod = 11, sigue = v.getUint16(o + 46, le), guardia = 0;
    while (sigue && sigue + 7 <= 4096 && o + sigue + 7 <= v.byteLength && guardia++ < 10) {
      if (v.getUint16(o + sigue, le) === 1000) { cod = v.getUint8(o + sigue + 4); largo = 2 ** v.getUint8(o + sigue + 6); }
      sigue = v.getUint16(o + sigue + 2, le);
    }
    const n = v.getUint16(o + 30, le);
    const sr = tasa(v.getInt16(o + 32, le), v.getInt16(o + 34, le));
    const anio = v.getUint16(o + 20, le), dia = v.getUint16(o + 22, le);
    let inicio = Date.UTC(anio, 0, dia, v.getUint8(o + 24), v.getUint8(o + 25), v.getUint8(o + 26)) + v.getUint16(o + 28, le) / 10;
    if (!(v.getUint8(o + 36) & 2)) inicio += v.getInt32(o + 40, le) / 10;
    const ini = o + v.getUint16(o + 44, le), fin = Math.min(o + largo, v.byteLength);
    let datos = new Float64Array(0);
    if (n && sr) {
      if (cod === 10 || cod === 11) datos = steim(v, ini, fin, n, le, cod === 10 ? 1 : 2);
      else {
        const tam = { 1: 2, 3: 4, 4: 4, 5: 8 }[cod];
        if (tam) {
          datos = new Float64Array(Math.min(n, Math.floor((fin - ini) / tam)));
          for (let i = 0; i < datos.length; i++) {
            const p = ini + i * tam;
            datos[i] = cod === 1 ? v.getInt16(p, le) : cod === 3 ? v.getInt32(p, le) : cod === 4 ? v.getFloat32(p, le) : v.getFloat64(p, le);
          }
        }
      }
    }
    regs.push({ red: txt(o + 18, 2), est: txt(o + 8, 5), loc: txt(o + 13, 2), cha: txt(o + 15, 3), sr, inicio, datos });
    o += largo;
  }
  return regs;
}

// Une los registros de cada canal en una traza continua (los huecos quedan en NaN).
export function trazas(regs) {
  const grupos = new Map();
  for (const r of regs) {
    if (!r.datos.length) continue;
    const k = `${r.red}.${r.est}.${r.loc}.${r.cha}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(r);
  }
  return [...grupos.entries()].map(([id, l]) => {
    l.sort((a, b) => a.inicio - b.inicio);
    const sr = l[0].sr, inicio = l[0].inicio;
    const fin = Math.max(...l.map((r) => r.inicio + (r.datos.length / sr) * 1000));
    const n = Math.round(((fin - inicio) / 1000) * sr);
    const datos = new Float64Array(n).fill(NaN);
    for (const r of l) {
      const i0 = Math.round(((r.inicio - inicio) / 1000) * sr);
      for (let i = 0; i < r.datos.length && i0 + i < n; i++) if (i0 + i >= 0) datos[i0 + i] = r.datos[i];
    }
    const [red, est, loc, cha] = id.split(".");
    return { id, red, est, loc, cha, sr, inicio, datos };
  });
}

// Butterworth de 2.º orden (pasa altos + pasa bajos) aplicado en un solo sentido.
function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = Number.isFinite(x[i]) ? x[i] : x1;
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    y[i] = Number.isFinite(x[i]) ? yi : NaN;
  }
  return y;
}
function coef(fc, sr, alto) {
  const w = Math.tan((Math.PI * fc) / sr), q = Math.SQRT2, n = 1 / (1 + q * w + w * w);
  return alto ? [n, -2 * n, n, 2 * (w * w - 1) * n, (1 - q * w + w * w) * n]
    : [w * w * n, 2 * w * w * n, w * w * n, 2 * (w * w - 1) * n, (1 - q * w + w * w) * n];
}
export function pasaBanda(datos, sr, f1, f2) {
  let m = 0, c = 0;
  for (const v of datos) if (Number.isFinite(v)) { m += v; c++; }
  m = c ? m / c : 0;
  let y = datos.map((v) => v - m);
  if (f1 > 0) y = biquad(y, ...coef(f1, sr, true));
  if (f2 && f2 < sr / 2.2) y = biquad(y, ...coef(f2, sr, false));
  return y;
}
