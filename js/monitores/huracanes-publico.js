// Página pública de huracanes: ¿hay alguno?, ¿dónde está?, ¿se puede formar otro? Sin controles; los mapas son dibujos fijos.
import { esc, horaRD } from "./comun.js";
import { resumenTormenta } from "./ciclones.js";
import { PALETA_TW, AVISO_COLOR, avisoTexto, cercanas, claseTW, colorRiesgo, kmh, riesgo, rumboTexto, simboloSVG, tipoTexto } from "./tropico.js";

// Mapa base: 20 puntos por grado de latitud, de 125° O a 10° E y de 5° S a 60° N.
const K = Math.cos((20 * Math.PI) / 180), G = 20;
export const BASE = { oeste: -125, este: 10, sur: -5, norte: 60 };
export const xy = (lon, lat) => [(lon - BASE.oeste) * K * G, (BASE.norte - lat) * G];
export const TAM = { w: Math.round((BASE.este - BASE.oeste) * K * G), h: (BASE.norte - BASE.sur) * G };
const p = (n) => n.toFixed(1);
const linea = (puntos) => puntos.map(([lon, lat], i) => `${i ? "L" : "M"}${xy(lon, lat).map(p).join(" ")}`).join("");
const poligonos = (g) => (g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : []);
const area = (g) => poligonos(g).flat().map((r) => `${linea(r)}Z`).join("");
const lineas = (g) => (g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : []).map(linea).join("");

// [nombre, lat, lon, ¿grande?]
const ROTULOS = [["Estados Unidos", 34, -88, 1], ["México", 23.5, -102.5, 1], ["Cuba", 23.3, -80.2, 1], ["África", 19, -8, 1], ["Venezuela", 7.5, -65.5, 1], ["Rep. Dominicana", 20.7, -68.4], ["Haití", 20.5, -74.3], ["Puerto Rico", 17.4, -66.4], ["Jamaica", 17.2, -77.4], ["Bahamas", 25.4, -76], ["Bermudas", 33.2, -64.8], ["Honduras", 14.8, -86.6], ["Nicaragua", 12.7, -85], ["Panamá", 7.8, -80.5], ["Cabo Verde", 16.6, -23.8], ["Antillas Menores", 13.4, -55.9]];

export const enAtlantico = (cuenca) => /^(AL|Atlantic)$/.test(cuenca);
const DIA_EN = { Sun: "dom", Mon: "lun", Tue: "mar", Wed: "mié", Thu: "jue", Fri: "vie", Sat: "sáb" };
const diaDe = (fecha) => { const m = String(fecha || "").match(/^\d{4}-\d{2}-(\d{2}).*\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/); return m ? `${DIA_EN[m[2]]} ${Number(m[1])}` : ""; };
const cls = (c) => claseTW(c.kt, c.clase === "PC" ? "PC" : "");
const esHuracan = (c) => /^(HU|MH|H|M)$/.test(c.clase) && Number(c.kt) >= 64;

// Recorte del mapa: todo lo que hay que enseñar, con margen, sin acercarse más de 44° de ancho.
function recorte(puntos, { minimo = 44, margen = 6, forma = 1.45 } = {}) {
  const xs = puntos.map((q) => q[0]), ys = puntos.map((q) => q[1]);
  const [x0, y1] = xy(Math.min(...xs) - margen, Math.min(...ys) - margen), [x1, y0] = xy(Math.max(...xs) + margen, Math.max(...ys) + margen);
  const w = Math.max(x1 - x0, minimo * K * G, (y1 - y0) * forma), h = w / forma;
  const y = Math.min(Math.max((y0 + y1) / 2 - h / 2, 0), Math.max(0, TAM.h - h));
  return { x: (x0 + x1) / 2 - w / 2, y, w, h };
}
const lienzo = (v, titulo, bajo, alto, rotulos = ROTULOS) => `<svg class="trop${v.w / (K * G) > 62 ? " trop--amplio" : ""}" viewBox="${p(v.x)} ${p(v.y)} ${p(v.w)} ${p(v.h)}" style="--u:${(v.w / 1000).toFixed(3)}" role="img" aria-label="${esc(titulo)}"><image href="/img/mapa-tropico-base.svg" width="${TAM.w}" height="${TAM.h}"/>${bajo}${rotulos.map(([t, lat, lon, grande]) => {
  const [x, y] = xy(lon, lat);
  return x > v.x + v.w * 0.06 && x < v.x + v.w * 0.94 && y > v.y + v.h * 0.04 && y < v.y + v.h * 0.98 ? `<text class="pais${grande ? "" : " pais--menor"}" x="${p(x)}" y="${p(y)}">${t}</text>` : "";
}).join("")}${alto}</svg>`;

export function mapaActividad(ciclones, zonas, titulo) {
  // El mapa se acerca a los próximos 3 días; el cono sigue fuera del recorte si llega más lejos.
  const puntos = [...ciclones.flatMap((c) => [[c.lon, c.lat], ...(c.pronostico || []).filter((q) => q.tau <= 72).map((q) => [q.lon, q.lat])]), ...zonas.flatMap((z) => poligonos(z.poligono).flat(2))];
  const v = recorte(puntos), u = v.w / 1000;
  // Las zonas no se montan unas sobre otras: la de más probabilidad va entera y a las demás se les quita su
  // forma con un margen, así los contornos nunca se cruzan (pedido del usuario, 23 dic 2026).
  const orden = [...zonas].sort((a, b) => b.p7 - a.p7), id = titulo.replace(/\W/g, "");
  const marco = `x="${p(v.x)}" y="${p(v.y)}" width="${p(v.w)}" height="${p(v.h)}"`;
  const dz = orden.map((z, i) => `${i ? `<mask id="${id}${i}" maskUnits="userSpaceOnUse" ${marco}><rect ${marco} fill="#fff"/>${orden.slice(0, i).map((o) => `<path d="${area(o.poligono)}" fill="#000" stroke="#000" stroke-width="${p(20 * u)}" stroke-linejoin="round"/>`).join("")}</mask>` : ""}${i ? `<clipPath id="${id}r${i}"><path d="${area(z.poligono)}"/></clipPath>` : ""}<g style="--c:${colorRiesgo(z.p7)}"${i ? ` mask="url(#${id}${i})"` : ""}><path class="zona" d="${area(z.poligono)}"/>${i ? `<g clip-path="url(#${id}r${i})">${orden.slice(0, i).map((o) => `<path d="${area(o.poligono)}" fill="none" stroke="var(--c)" stroke-width="${p(28 * u)}" stroke-linejoin="round"/>`).join("")}</g>` : ""}</g>`).join("");
  const simbolo = (lon, lat, svg, t) => { const [x, y] = xy(lon, lat); return svg.replace("<svg ", `<svg x="${p(x - t / 2)}" y="${p(y - t / 2)}" `); };
  const aspas = orden.filter((z) => z.x).map((z) => simbolo(z.x[1], z.x[0], simboloSVG("X", Math.round(44 * u), colorRiesgo(z.p7)), Math.round(44 * u))).join("");
  const conos = ciclones.map((c) => `<path class="cono" d="${area(c.cono)}"/>`).join("");
  const costas = ["TWA", "HWA", "TWR", "HWR"].map((t) => { const d = ciclones.flatMap((c) => c.avisos || []).filter((a) => a.tipo === t).map((a) => lineas(a.geometria)).join(""); return d ? `<path class="costa" d="${d}" stroke="${AVISO_COLOR[t]}"/>` : ""; }).join("");
  const rutas = ciclones.map((c) => {
    const pr = (c.pronostico || []).filter((q) => q.tau > 0), dias = pr.filter((q) => q.tau % 24 === 0);
    return `<path class="ruta" d="${linea([[c.lon, c.lat], ...pr.map((q) => [q.lon, q.lat])])}"/>${dias.map((q) => { const [x, y] = xy(q.lon, q.lat); return `<circle class="paso" cx="${p(x)}" cy="${p(y)}" r="${p(9 * u)}" fill="${PALETA_TW[claseTW(q.kt)]}"/><text class="dia" x="${p(x + 17 * u)}" y="${p(y)}" dy=".35em">${diaDe(q.fecha)}</text>`; }).join("")}`;
  }).join("");
  const ojos = ciclones.map((c) => { const [x, y] = xy(c.lon, c.lat), t = Math.round(64 * u); return `${simbolo(c.lon, c.lat, simboloSVG(cls(c), t), t)}<text class="nombre" x="${p(x)}" y="${p(y + 38 * u)}" dy=".8em">${esc(c.nombre)}</text>`; }).join("");
  const tipos = ["HWR", "HWA", "TWR", "TWA"].filter((t) => ciclones.some((c) => (c.avisos || []).some((a) => a.tipo === t)));
  const riesgos = [["baja", 0], ["media", 50], ["alta", 100]].filter(([r]) => zonas.some((z) => riesgo(z.p7) === r));
  const leyenda = [ciclones.some((c) => c.cono) ? `<span style="--c:#fff">Por dónde puede pasar el centro</span>` : "",
    ...tipos.map((t) => `<span style="--c:${AVISO_COLOR[t]}">${avisoTexto(t).replace(/^./, (l) => l.toUpperCase())}</span>`),
    ...riesgos.map(([r, n]) => `<span style="--c:${colorRiesgo(n)}">Formación en 7 días: probabilidad ${r}</span>`)].join("");
  return `<figure class="trop__fig">${lienzo(v, titulo, dz + conos + costas, rutas + aspas + ojos)}<figcaption>${leyenda}</figcaption></figure>`;
}

function respuesta(nombre, ciclones, zonas, s, ahora) {
  const hur = ciclones.filter(esHuracan), mes = new Date(ahora).getUTCMonth();
  const grande = hur.length === 1 ? `Sí, huracán ${esc(hur[0].nombre)}` : hur.length ? `Sí, ${hur.length} huracanes`
    : ciclones.length === 1 ? `No, pero hay ${/^Depresión|^Tormenta/.test(tipoTexto(ciclones[0].clase, ciclones[0].kt)) ? "una" : "un"} ${tipoTexto(ciclones[0].clase, ciclones[0].kt).toLowerCase()}`
      : ciclones.length ? `No, pero hay ${ciclones.length} ciclones más débiles` : s.sinLista ? "Sin datos ahora" : "No";
  const otros = hur.length && ciclones.length > hur.length ? ` También ${ciclones.length - hur.length === 1 ? "hay otro ciclón más débil" : `hay ${ciclones.length - hur.length} ciclones más débiles`}.` : "";
  const max = Math.max(...zonas.map((z) => z.p7));
  const formar = s.incompleto ? "No pudimos consultar si se puede formar otro."
    : zonas.length ? `El NHC vigila ${zonas.length === 1 ? "una zona donde se puede" : `${zonas.length} zonas donde se puede`} formar ${ciclones.length ? "otro" : "uno"} en 7 días: ${zonas.length > 1 ? "la más probable, con probabilidad" : "probabilidad"} ${riesgo(max)} (${max} %).`
      : mes >= 5 && mes <= 10 ? `No se espera que se forme ${ciclones.length ? "otro" : "ninguno"} en los próximos 7 días.` : "El NHC tampoco vigila ninguna zona donde se pueda formar uno.";
  return `<div class="hoy${ciclones.length || zonas.length ? " hoy--si" : ""}"><h2>${nombre}</h2><p class="hoy__si">${grande}</p><p>${s.sinLista && !ciclones.length ? `No pudimos consultar el Centro Nacional de Huracanes. Míralo en <a href="https://www.nhc.noaa.gov/?lang=es" rel="noopener">su página</a>.` : `${otros} ${formar}`.trim()}</p></div>`;
}

function tarjetaCiclon(c) {
  const sig = c.pronostico?.find((q) => q.tau === 24);
  const tipos = [...new Set((c.avisos || []).map((a) => a.tipo))].sort((a, b) => ["HWR", "HWA", "TWR", "TWA"].indexOf(a) - ["HWR", "HWA", "TWR", "TWA"].indexOf(b));
  const donde = cercanas(c.lat, c.lon, 1)[0], luego = sig && cercanas(sig.lat, sig.lon, 1)[0];
  const f = Date.parse(c.aviso?.fecha);
  const mueve = c.vel_kmh ? `${Number.isFinite(c.dir) ? `Va hacia el ${rumboTexto(c.dir)} a ` : "Se mueve a "}${c.vel_kmh} km/h` : "Casi no se mueve";
  return `<article class="ciclon" style="--c:${PALETA_TW[cls(c)]}"><header>${simboloSVG(cls(c), 52)}<div><span>${esc(tipoTexto(c.clase, c.kt))}</span><h3>${esc(c.nombre)}</h3></div></header>
<dl><div><dt>Vientos</dt><dd>${kmh(c.kt)} km/h</dd></div><div><dt>Ahora</dt><dd>${donde ? `Está ${esc(donde)}. ` : "En alta mar. "}${mueve}.</dd></div>${sig ? `<div><dt>En 24 horas</dt><dd>${esc(tipoTexto(sig.tipo, sig.kt))}, ${kmh(sig.kt)} km/h${luego ? `, ${esc(luego)}` : ""}.</dd></div>` : ""}${tipos.length ? `<div><dt>En las costas</dt><dd>Hay ${esc(tipos.map(avisoTexto).join(", ").replace(/, ([^,]*)$/, " y $1"))}. Míralo en el mapa.</dd></div>` : ""}</dl>
<p>${Number.isFinite(f) ? `Datos del ${esc(horaRD(f))} ` : ""}${c.enlaces?.publico ? `<a href="${esc(c.enlaces.publico)}" rel="noopener" target="_blank">Boletín oficial, en inglés ↗</a>` : ""}</p></article>`;
}

function tarjetaZona(z) {
  const donde = z.x ? cercanas(z.x[0], z.x[1], 1)[0] : null;
  return `<article class="ciclon" style="--c:${colorRiesgo(z.p7)}"><header>${simboloSVG("X", 44, colorRiesgo(z.p7))}<div><span>Se puede formar un ciclón</span><h3>Probabilidad ${riesgo(z.p7)}</h3></div></header>
<dl><div><dt>En 7 días</dt><dd>${z.p7} %</dd></div><div><dt>En 48 horas</dt><dd>${z.p2} %</dd></div>${donde ? `<div><dt>Ahora</dt><dd>La perturbación está ${esc(donde)}.</dd></div>` : ""}</dl></article>`;
}

export function renderHuracanesPublico(s, ahora = Date.now()) {
  const cuencas = [["Atlántico, Caribe y golfo", true], ["Pacífico", false]].map(([nombre, atl]) => ({ nombre,
    ciclones: (s.ciclones || []).filter((c) => enAtlantico(c.cuenca) === atl).sort((a, b) => b.kt - a.kt),
    zonas: (s.zonas || []).filter((z) => enAtlantico(z.cuenca) === atl).sort((a, b) => b.p7 - a.p7) }));
  const d = new Date(ahora), anio = d.getUTCFullYear() + (d.getUTCMonth() > 10 ? 1 : 0), dias = Math.ceil((Date.UTC(anio, 5, 1, 4) - ahora) / 86400000);
  const cuenta = dias > 0 ? ` La temporada ${anio} del Atlántico empieza el 1 de junio, ${dias === 1 ? "mañana" : `dentro de ${dias} días`}.` : "";
  return `<div class="hoy__par">${cuencas.map((c) => respuesta(c.nombre, c.ciclones, c.zonas, s, ahora)).join("")}</div>
<p class="sismos__act">Actualizado el ${esc(horaRD(ahora))}, hora de RD y Puerto Rico.${cuenta}</p>
${cuencas.filter((c) => c.ciclones.length || c.zonas.length).map((c, i) => `<section class="bloque" aria-labelledby="h-c${i}"><h2 id="h-c${i}">${c.nombre}: ${c.ciclones.length === 1 ? "dónde está y hacia dónde va" : c.ciclones.length ? "dónde están y hacia dónde van" : "dónde se puede formar"}</h2><div class="actividad">${mapaActividad(c.ciclones, c.zonas, `Mapa de ciclones: ${c.nombre}`)}<div class="ciclones">${c.ciclones.map(tarjetaCiclon).join("")}${c.zonas.map(tarjetaZona).join("")}</div></div></section>`).join("")}`;
}

// Resumen de la última temporada; se retira solo cuando empieza la siguiente.
export function renderTemporadaPublico(datos, ahora = Date.now()) {
  const filas = (datos?.tormentas || []).map((t) => ({ ...resumenTormenta(t), puntos: t.puntos }));
  if (!filas.length || ahora >= Date.UTC(datos.temporada + 1, 5, 1, 4)) return "";
  const hur = filas.filter((f) => f.max >= 64), may = filas.filter((f) => f.max >= 96), top = [...filas].sort((a, b) => b.max - a.max)[0];
  const v = recorte(filas.flatMap((f) => f.puntos.map((q) => [q[2], q[1]])), { margen: 2, forma: 2 });
  const rutas = [...filas].sort((a, b) => a.max - b.max).map((f) => `<path class="ruta-t" d="${linea(f.puntos.map((q) => [q[2], q[1]]))}" stroke="${f.nivel.color}"/>`).join("");
  // Cada nombre va junto a su recorrido, lo más cerca posible de donde tuvo más fuerza y sin tapar otro nombre.
  const u = v.w / 1000, puestos = [];
  const nombres = filas.map((f) => {
    const mitad = f.nombre.length * 10 * u, i0 = f.puntos.findIndex((q) => q[3] === f.max);
    const sitios = f.puntos.map((q, i) => ({ d: Math.abs(i - i0), pos: xy(q[2], q[1]) })).sort((x, y) => x.d - y.d).flatMap(({ pos: [x, y] }) => [[x, y - 14 * u], [x, y + 36 * u]])
      .filter(([x]) => x - mitad > v.x && x + mitad < v.x + v.w);
    const libre = sitios.find(([x, y]) => puestos.every((o) => Math.abs(o.x - x) > o.mitad + mitad || Math.abs(o.y - y) > 36 * u)) || sitios[0];
    if (!libre) return "";
    puestos.push({ x: libre[0], y: libre[1], mitad });
    return `<text class="nombre nombre--t" x="${p(libre[0])}" y="${p(libre[1])}">${esc(f.nombre)}</text>`;
  }).join("");
  const niveles = [...new Map([...filas].sort((a, b) => a.max - b.max).map((f) => [f.nivel.nombre, f.nivel.color]))];
  const cuenta = (n, uno, varios) => `<li><strong>${n}</strong>${n === 1 ? uno : varios}</li>`;
  return `<section class="bloque" aria-labelledby="h-temporada"><h2 id="h-temporada">Así fue la temporada ${datos.temporada}</h2>
<ul class="cuentas">${cuenta(filas.length, "tormenta con nombre", "tormentas con nombre")}${cuenta(hur.length, "llegó a huracán", "llegaron a huracán")}${cuenta(may.length, "fue huracán mayor", "fueron huracanes mayores")}</ul>
<p class="nota" style="margin:0 0 2rem">Lo normal son 14 tormentas, 7 huracanes y 3 mayores. El más fuerte fue <strong>${esc(top.nombre)}</strong>, ${esc(top.nivel.nombre.toLowerCase())}, con vientos de ${top.kmh} km/h.</p>
<figure class="trop__fig">${lienzo(v, `Recorrido de los ciclones de la temporada ${datos.temporada}`, rutas, nombres, [])}<figcaption>${niveles.map(([n, c]) => `<span style="--c:${c}">${esc(n)}</span>`).join("")}<span class="sin">El color es la fuerza máxima de cada uno</span></figcaption></figure></section>`;
}
