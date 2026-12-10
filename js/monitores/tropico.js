// Situación tropical (Atlántico y Pacífico oriental) en un solo formato, tanto en
// vivo (NHC) como en los ejemplos de archivo. Sin DOM: lo usan el navegador y la
// publicación.
import { esc, horaRD } from "./comun.js";
import { categoria } from "./ciclones.js";

export const NHC_MAPAS = "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer";
const BASE_BIN = { AT: 4, EP: 134, CP: 264 };
const RUMBOS = ["norte", "nor-noreste", "noreste", "este-noreste", "este", "este-sureste", "sureste", "sur-sureste", "sur", "sur-suroeste", "suroeste", "oeste-suroeste", "oeste", "oeste-noroeste", "noroeste", "nor-noroeste"];
export const CUENCAS = { AL: "Atlántico", Atlantic: "Atlántico", EP: "Pacífico oriental", Pacific: "Pacífico oriental", CP: "Pacífico central", Central: "Pacífico central" };

// Ciudades de referencia para decir dónde está cada sistema.
export const CIUDADES = [
  ["Santo Domingo", 18.47, -69.89], ["Punta Cana", 18.58, -68.4], ["Santiago (RD)", 19.45, -70.7], ["San Juan", 18.47, -66.1], ["Puerto Príncipe", 18.54, -72.34],
  ["Kingston", 17.97, -76.79], ["La Habana", 23.11, -82.37], ["Santiago de Cuba", 20.02, -75.82], ["Nasáu", 25.05, -77.35], ["Miami", 25.76, -80.19],
  ["Cancún", 21.16, -86.85], ["Ciudad de Belice", 17.5, -88.2], ["San Pedro Sula", 15.5, -88.03], ["Bluefields", 12.01, -83.76], ["Ciudad de Panamá", 8.98, -79.52],
  ["Cartagena", 10.39, -75.51], ["Caracas", 10.48, -66.9], ["Willemstad", 12.11, -68.93], ["Puerto España", 10.66, -61.52], ["Bridgetown", 13.1, -59.61],
  ["Fort-de-France", 14.6, -61.07], ["Pointe-à-Pitre", 16.24, -61.53], ["Charlotte Amalie", 18.34, -64.93], ["Hamilton (Bermudas)", 32.29, -64.78],
  ["Tampico", 22.25, -97.86], ["Veracruz", 19.17, -96.13], ["Nueva Orleans", 29.95, -90.07], ["Houston", 29.76, -95.37], ["Acapulco", 16.85, -99.82],
  ["Manzanillo", 19.05, -104.32], ["Los Cabos", 22.89, -109.91], ["Puerto Vallarta", 20.65, -105.23], ["Salina Cruz", 16.17, -95.2], ["San Salvador", 13.69, -89.19],
  ["Ciudad de Guatemala", 14.63, -90.51], ["Managua", 12.11, -86.24], ["San José (CR)", 9.93, -84.08], ["Praia (Cabo Verde)", 14.93, -23.51],
];

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function rumbo(desde, hacia) {
  const r = Math.PI / 180, y = Math.sin((hacia[1] - desde[1]) * r) * Math.cos(hacia[0] * r);
  const x = Math.cos(desde[0] * r) * Math.sin(hacia[0] * r) - Math.sin(desde[0] * r) * Math.cos(hacia[0] * r) * Math.cos((hacia[1] - desde[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
export const rumboTexto = (g) => RUMBOS[Math.round(g / 22.5) % 16];

// «a 210 km al sur-suroeste de Kingston»: ciudades más cercanas a un punto.
export function cercanas(lat, lon, n = 3, max = 1500) {
  return CIUDADES.map(([nombre, a, b]) => ({ nombre, d: km([a, b], [lat, lon]), rumbo: rumbo([a, b], [lat, lon]) }))
    .filter((c) => c.d <= max).sort((a, b) => a.d - b.d).slice(0, n)
    .map((c) => (c.d < 30 ? `sobre ${c.nombre}` : `a ${Math.round(c.d / 5) * 5} km al ${rumboTexto(c.rumbo)} de ${c.nombre}`));
}

export const kmh = (kt) => Math.round((Number(kt) * 1.852) / 5) * 5;
const TIPOS = { TD: "Depresión tropical", TS: "Tormenta tropical", HU: "Huracán", MH: "Huracán mayor", STD: "Depresión subtropical", STS: "Tormenta subtropical", PTC: "Ciclón tropical potencial", PC: "Ciclón postropical", D: "Depresión tropical", S: "Tormenta tropical", H: "Huracán", M: "Huracán mayor", DB: "Perturbación", LO: "Baja presión", WV: "Onda tropical", EX: "Extratropical" };
export function tipoTexto(clase, kt) {
  const c = categoria(Number(kt));
  if (["HU", "MH", "H", "M"].includes(clase) && c) return c >= 3 ? `Huracán mayor (categoría ${c})` : `Huracán categoría ${c}`;
  return TIPOS[clase] || "Ciclón tropical";
}

export function textoPerspectiva(cuerpo) {
  const limpio = String(cuerpo || "").replace(/<br\s*\/?>/gi, "\n").replace(/&nbsp;/g, " ");
  const emitida = (limpio.match(/^\s*(\d{3,4} [AP]M [A-Z]{3,4} .+ de \d{4})\s*$/m) || [])[1] || null;
  const ini = limpio.search(/Para el (Atl|Pac)/i);
  const fin = limpio.indexOf("$$");
  const bloque = limpio.slice(ini >= 0 ? ini : 0, fin > 0 ? fin : undefined);
  const parrafos = bloque.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter((p) => p && !p.startsWith("&&"));
  return { emitida, parrafos };
}
const cdata = (xml) => (String(xml || "").match(/<!\[CDATA\[([\s\S]*?)\]\]>/) || [])[1] || "";

// Invests mencionados en el texto del TWO: «Mar Caribe (AL98):».
export function investsEnTexto(textos) {
  const out = [];
  for (const [cuenca, t] of Object.entries(textos || {})) {
    for (const p of t?.parrafos || []) {
      const m = p.match(/^(.{0,80}?)\((AL|EP|CP)(9\d)\)/);
      if (!m) continue;
      const p2 = p.match(/48 horas[^0-9]*?(\d{1,3}) por ciento/), p7 = p.match(/7 d[ií]as[^0-9]*?(\d{1,3}) por ciento/);
      out.push({ id: `${m[2]}${m[3]}`, cuenca, zona: m[1].replace(/[:\s]+$/, "").trim(), p2: p2 ? Number(p2[1]) : null, p7: p7 ? Number(p7[1]) : null });
    }
  }
  return out;
}

function dentro(punto, geom) {
  const anillos = geom.type === "Polygon" ? [geom.coordinates[0]] : geom.type === "MultiPolygon" ? geom.coordinates.map((p) => p[0]) : [];
  const [x, y] = [punto[1], punto[0]];
  return anillos.some((r) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    return c;
  });
}
const pct = (v) => Number(String(v ?? "").replace("%", "")) || 0;

// ---- Carga en vivo ----
async function consulta(id, f = fetch) {
  const r = await f(`${NHC_MAPAS}/${id}/query?where=1%3D1&outFields=*&f=geojson`);
  if (!r.ok) throw new Error(`capa ${id} → ${r.status}`);
  return (await r.json()).features || [];
}

export function zonasDesdeCapas(areas, puntos, lineas) {
  return areas.map((a, i) => {
    const p = a.properties;
    const x = puntos.find((q) => q.properties.basin === p.basin && dentro([q.geometry.coordinates[1], q.geometry.coordinates[0]], a.geometry));
    const xy = x ? [x.geometry.coordinates[1], x.geometry.coordinates[0]] : null;
    const mov = xy && lineas.filter((l) => l.properties.basin === p.basin).sort((l1, l2) => km(xy, [l1.geometry.coordinates[0][1], l1.geometry.coordinates[0][0]]) - km(xy, [l2.geometry.coordinates[0][1], l2.geometry.coordinates[0][0]]))[0];
    return { cuenca: p.basin, area: String(i + 1), p2: pct(p.prob2day), p7: pct(p.prob7day), x: xy, poligono: a.geometry,
      movimiento: mov && km(xy, [mov.geometry.coordinates[0][1], mov.geometry.coordinates[0][0]]) < 400 ? mov.geometry : null };
  });
}

// Las fechas del NHC llegan como milisegundos, «2025102806» (ATCF) o texto ISO.
export function msDe(v) {
  if (typeof v === "number") return v;
  const t = String(v ?? "");
  if (/^\d{10}$/.test(t)) return Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10));
  return Date.parse(t);
}

async function cicloneVivo(s, f) {
  const [bin, n] = [String(s.binNumber || "").slice(0, 2), Number(String(s.binNumber || "").slice(2))];
  const base = BASE_BIN[bin] + 26 * (n - 1);
  const [pts, cono, ww, pasado, radios] = await Promise.all([2, 4, 5, 7, 13].map((o) => consulta(base + o, f).catch(() => [])));
  const pron = pts.map((q) => ({ tau: q.properties.tau, lat: q.geometry.coordinates[1], lon: q.geometry.coordinates[0], kt: q.properties.maxwind, racha: q.properties.gust,
    pres: q.properties.mslp >= 9000 ? null : q.properties.mslp, tipo: q.properties.dvlbl, fecha: q.properties.fldatelbl })).sort((a, b) => a.tau - b.tau);
  return {
    id: s.id, nombre: s.name, cuenca: s.id.slice(0, 2).toUpperCase(), clase: s.classification, kt: Number(s.intensity), pres: Number(s.pressure),
    lat: s.latitudeNumeric, lon: s.longitudeNumeric, dir: Number(s.movementDir), vel_kmh: Number(s.movementSpeed) ? Math.round(Number(s.movementSpeed) * 1.609) : null,
    aviso: { num: s.publicAdvisory?.advNum, fecha: s.lastUpdate },
    enlaces: { publico: s.publicAdvisory?.url, discusion: s.forecastDiscussion?.url, grafico: s.forecastGraphics?.url },
    cono: cono[0]?.geometry || null, pronostico: pron,
    pasado: pasado.filter((q) => Number.isFinite(msDe(q.properties.dtg)))
      .map((q) => [new Date(msDe(q.properties.dtg)).toISOString(), q.geometry.coordinates[1], q.geometry.coordinates[0], q.properties.intensity, q.properties.mslp, q.properties.stormtype])
      .sort((a, b) => a[0].localeCompare(b[0])),
    avisos: ww.map((q) => ({ tipo: q.properties.tcww, geometria: q.geometry })),
    radios: radios.map((q) => ({ kt: q.properties.radii, geometria: q.geometry })),
  };
}

// ATCF: posiciones de los invests (archivos b??9x de los últimos días).
async function investsVivo(f) {
  const r = await f("/datos-nhc/atcf/btk/");
  if (!r.ok) return [];
  const html = await r.text();
  const hoy = Date.now();
  const archivos = [...html.matchAll(/href="(b(al|ep|cp)(9\d)(\d{4})\.dat)"[^\n]*?(\d{4}-\d{2}-\d{2} \d{2}:\d{2})/g)]
    .filter((m) => hoy - Date.parse(m[5].replace(" ", "T") + "Z") < 3 * 86400000);
  return Promise.all(archivos.map(async (m) => {
    const t = await f(`/datos-nhc/atcf/btk/${m[1]}`).then((x) => (x.ok ? x.text() : ""));
    const vistos = new Set(), pasado = [];
    for (const linea of t.split("\n")) {
      const c = linea.split(",").map((x) => x.trim());
      if (c.length < 11 || vistos.has(c[2])) continue;
      vistos.add(c[2]);
      const ll = (v) => (v.endsWith("S") || v.endsWith("W") ? -1 : 1) * Number(v.slice(0, -1)) / 10;
      pasado.push([`${c[2].slice(0, 4)}-${c[2].slice(4, 6)}-${c[2].slice(6, 8)}T${c[2].slice(8, 10)}:00Z`, ll(c[6]), ll(c[7]), Number(c[8]), Number(c[9]), c[10]]);
    }
    const u = pasado.at(-1);
    return u && { id: `${m[2].toUpperCase()}${m[3]}`, cuenca: m[2].toUpperCase(), lat: u[1], lon: u[2], kt: u[3], pres: u[4], hora: u[0], tipo: u[5], pasado, fuente_pasado: "mejor trayectoria ATCF del NHC" };
  })).then((l) => l.filter(Boolean));
}

export async function cargarTropico(f = fetch) {
  const [storms, areas, puntos, lineas, at, ep] = await Promise.all([
    f("/datos-nhc/CurrentStorms.json").then((r) => (r.ok ? r.json() : { activeStorms: [] })).catch(() => ({ activeStorms: [] })),
    consulta(3, f).catch(() => null), consulta(2, f).catch(() => []), consulta(398, f).catch(() => []),
    f("/datos-nhc/xml/TWOSAT.xml").then((r) => (r.ok ? r.text() : "")).catch(() => ""),
    f("/datos-nhc/xml/TWOSEP.xml").then((r) => (r.ok ? r.text() : "")).catch(() => ""),
  ]);
  const activos = (storms.activeStorms || []).filter((s) => /^(al|ep|cp)/.test(s.id) && s.binNumber);
  const textos = { AL: textoPerspectiva(cdata(at)), EP: textoPerspectiva(cdata(ep)) };
  const atcf = await investsVivo(f).catch(() => []);
  const nombrados = investsEnTexto(textos);
  const invests = [...atcf.map((i) => ({ ...i, zona: nombrados.find((n) => n.id === i.id)?.zona })), ...nombrados.filter((n) => !atcf.some((i) => i.id === n.id))];
  const ciclones = (await Promise.all(activos.map((s) => cicloneVivo(s, f).catch(() => null)))).filter(Boolean);
  // Si el servidor de mapas del NHC no respondió, se avisa en vez de decir «todo tranquilo».
  return { vivo: true, fecha: new Date().toISOString(), incompleto: areas === null, zonas: zonasDesdeCapas(areas || [], puntos, lineas), ciclones, invests, textos };
}

// ---- Textos para la página ----
const barra = (p) => `<span class="prob"><span class="prob__fill prob__fill--${p > 60 ? "alta" : p >= 40 ? "media" : "baja"}" style="width:${p}%"></span></span>`;
// Mismos cortes y colores que el TWO de Huracanes Caribe: baja < 40 %, media 40–60 %, alta > 60 %.
export const riesgo = (p) => (p > 60 ? "alta" : p >= 40 ? "media" : "baja");
export const colorRiesgo = (p) => (p == null ? "#9ca3af" : p > 60 ? "#ef4444" : p >= 40 ? "#ff9845" : "#f6d55c");

export function tarjetaCiclon(c) {
  const n = { color: PALETA_TW[claseTW(c.kt, c.clase === "PC" ? "PC" : "")] };
  const donde = cercanas(c.lat, c.lon, 2);
  const sig = c.pronostico?.find((p) => p.tau === 24) || c.pronostico?.find((p) => p.tau >= 12);
  return `<article class="tc" data-foco="${esc(c.id)}" style="--c:${n.color}">
<header class="tc__head"><span class="tc__icono" aria-hidden="true">${simboloSVG(claseTW(c.kt, c.clase === "PC" ? "PC" : ""), 40)}</span><div><span class="tc__tipo">${esc(tipoTexto(c.clase, c.kt))} · ${esc(CUENCAS[c.cuenca] || c.cuenca)}</span><h3 class="tc__nombre">${esc(c.nombre)}</h3></div></header>
<dl class="tc__datos"><div><dt>Viento máximo</dt><dd>${kmh(c.kt)} km/h${c.racha ? ` (rachas de ${kmh(c.racha)})` : ""}</dd></div><div><dt>Presión</dt><dd>${esc(c.pres)} hPa</dd></div>
<div><dt>Movimiento</dt><dd>${Number.isFinite(c.dir) ? `hacia el ${rumboTexto(c.dir)}${c.vel_kmh ? ` a ${c.vel_kmh} km/h` : ""}` : "estacionario"}</dd></div>
${donde.length ? `<div><dt>Ubicación</dt><dd>${esc(donde.join("; "))}</dd></div>` : ""}
${sig ? `<div><dt>En 24 horas</dt><dd>${esc(tipoTexto(sig.tipo, sig.kt))}, ${kmh(sig.kt)} km/h${cercanas(sig.lat, sig.lon, 1)[0] ? `, ${esc(cercanas(sig.lat, sig.lon, 1)[0])}` : ""}</dd></div>` : ""}
${c.avisos?.length ? `<div><dt>Avisos</dt><dd>${esc(resumenAvisos(c.avisos))}</dd></div>` : ""}</dl>
<p class="tc__links"><button type="button" class="tc__ver" data-ver="${esc(c.id)}">Ver en el mapa</button>${c.enlaces?.publico ? ` <a href="${esc(c.enlaces.publico)}" rel="noopener" target="_blank">Boletín del NHC ↗</a>` : ""}${c.enlaces?.discusion ? ` <a href="${esc(c.enlaces.discusion)}" rel="noopener" target="_blank">Discusión ↗</a>` : ""}</p>
${c.aviso?.num ? `<p class="monitor__note">Boletín ${esc(Number(c.aviso.num))} del NHC${c.aviso.fecha && !isNaN(Date.parse(c.aviso.fecha)) ? `, ${esc(horaRD(Date.parse(c.aviso.fecha)))} (RD y PR)` : c.aviso.fecha ? `, ${esc(c.aviso.fecha)}` : ""}.</p>` : ""}
</article>`;
}

const AVISOS = { HWR: "aviso de huracán", HWA: "vigilancia de huracán", TWR: "aviso de tormenta tropical", TWA: "vigilancia de tormenta tropical" };
export const AVISO_COLOR = { HWR: "#ff2d55", HWA: "#ff8fb1", TWR: "#3f7cff", TWA: "#ffd166" };
function resumenAvisos(avisos) {
  const tipos = [...new Set(avisos.map((a) => a.tipo))].sort((a, b) => Object.keys(AVISOS).indexOf(a) - Object.keys(AVISOS).indexOf(b));
  return tipos.map((t) => AVISOS[t] || t).join(", ") + " en costas (ver el mapa)";
}
export const avisoTexto = (t) => AVISOS[t] || t;

export function investDeZona(z, invests = []) {
  return invests.find((i) => z.x && Number.isFinite(i.lat) && km([i.lat, i.lon], z.x) < 500)
    || invests.find((i) => !Number.isFinite(i.lat) && CUENCAS[i.cuenca] === CUENCAS[z.cuenca] && i.p2 === z.p2 && i.p7 === z.p7);
}

export function tarjetaZona(z, invests = []) {
  const inv = investDeZona(z, invests);
  const donde = z.x ? cercanas(z.x[0], z.x[1], 1)[0] : null;
  const mov = z.movimiento?.coordinates;
  const dirMov = mov && mov.length > 1 ? rumboTexto(rumbo([mov[0][1], mov[0][0]], [mov.at(-1)[1], mov.at(-1)[0]])) : null;
  return `<article class="tz" data-foco="zona-${esc(z.cuenca)}-${esc(z.area)}" style="--c:${colorRiesgo(z.p7)}">
<header class="tc__head"><span class="tz__x" aria-hidden="true">${simboloSVG(inv ? "INVEST" : "X", 40, colorRiesgo(z.p2))}</span><div><span class="tc__tipo">Zona de posible formación · ${esc(CUENCAS[z.cuenca] || z.cuenca)}</span><h3 class="tc__nombre">${inv ? `Invest ${esc(inv.id)}` : `Área ${esc(z.area)}`}</h3></div></header>
<ul class="tz__probs"><li><span>48 horas</span>${barra(z.p2)}<strong>${z.p2} %</strong></li><li><span>7 días</span>${barra(z.p7)}<strong>${z.p7} %</strong></li></ul>
<p class="tz__texto">Probabilidad ${riesgo(z.p7)} de que se forme un ciclón tropical en 7 días.${donde ? ` Perturbación ${esc(donde)}.` : " Aún no hay una perturbación definida: el área marca dónde podría formarse."}${dirMov ? ` Se espera que se mueva hacia el ${dirMov}.` : ""}</p>
${inv && Number.isFinite(inv.kt) ? `<p class="monitor__note">Invest ${esc(inv.id)}: vientos de ${kmh(inv.kt)} km/h y ${esc(inv.pres)} hPa (${esc(horaRD(Date.parse(inv.hora)))}, RD y PR). Un invest es un sistema que el NHC vigila con productos especiales de modelos; no es todavía un ciclón.</p>` : ""}
<p class="tc__links"><button type="button" class="tc__ver" data-ver="zona-${esc(z.cuenca)}-${esc(z.area)}">Ver en el mapa</button></p>
</article>`;
}

export function renderSituacion(s) {
  const ciclones = s.ciclones || [], zonas = [...(s.zonas || [])].sort((a, b) => b.p7 - a.p7);
  const sueltos = (s.invests || []).filter((i) => Number.isFinite(i.lat) && !zonas.some((z) => z.x && km([i.lat, i.lon], z.x) < 500));
  if (s.incompleto && !ciclones.length) return `<p class="monitor__answer">No se pudo consultar el servidor de mapas del NHC en este momento. El texto oficial de la perspectiva tropical está más abajo; vuelve a intentarlo en unos minutos.</p>`;
  const resumen = ciclones.length || zonas.length
    ? `<p class="monitor__answer">${ciclones.length ? `<strong>${ciclones.length === 1 ? "Un ciclón activo" : `${ciclones.length} ciclones activos`}:</strong> ${ciclones.map((c) => `${esc(tipoTexto(c.clase, c.kt).toLowerCase())} ${esc(c.nombre)}`).join(", ")}. ` : "<strong>Sin ciclones activos.</strong> "}${zonas.length ? `${zonas.length === 1 ? "Una zona" : `${zonas.length} zonas`} de posible formación en 7 días${zonas[0].p7 >= 60 ? `, una con probabilidad alta (${zonas[0].p7} %)` : ""}.` : "Sin zonas de formación en los próximos 7 días."}</p>`
    : `<p class="monitor__answer"><strong>Todo tranquilo.</strong> No hay ciclones activos ni zonas de posible formación en el Atlántico ni en el Pacífico oriental para los próximos 7 días.</p>`;
  return `${resumen}
${ciclones.length || zonas.length || sueltos.length ? `<div class="tc__grid">${ciclones.map(tarjetaCiclon).join("")}${zonas.map((z) => tarjetaZona(z, s.invests)).join("")}${sueltos.map((i) => `<article class="tz" style="--c:#8b92aa"><header class="tc__head"><span class="tz__x">${simboloSVG("INVEST", 40, "#9ca3af")}</span><div><span class="tc__tipo">Invest · ${esc(CUENCAS[i.cuenca] || i.cuenca)}</span><h3 class="tc__nombre">Invest ${esc(i.id)}</h3></div></header><p class="tz__texto">Vientos de ${kmh(i.kt)} km/h, ${esc(i.pres)} hPa, ${esc(cercanas(i.lat, i.lon, 1)[0] || "en alta mar")}.</p></article>`).join("")}</div>` : ""}`;
}

export function renderTextosTWO(textos) {
  const bloques = [["AL", "Atlántico, mar Caribe y golfo"], ["EP", "Pacífico oriental"]].map(([k, titulo]) => {
    const t = textos?.[k];
    if (!t?.parrafos?.length) return "";
    return `<details class="two__texto"${k === "AL" ? " open" : ""}><summary>${titulo}${t.emitida ? ` · ${esc(t.emitida)}` : ""}</summary><div class="monitor__quote">${t.parrafos.map((p) => `<p>${esc(p)}</p>`).join("")}</div></details>`;
  }).join("");
  return bloques ? `${bloques}<p class="monitor__note">Texto oficial del NHC en español, traducido automáticamente por el propio NHC; ante cualquier duda manda la versión en inglés.</p>` : "";
}

// ---- Símbolos con el estilo del TWO de Huracanes Caribe ----
export const PALETA_TW = { TD: "#7dd3fc", TS: "#22c55e", C1: "#f6d55c", C2: "#ff9845", C3: "#ef4444", C4: "#c6319e", C5: "#976ff7", POST: "#ffffff" };
export function claseTW(kt, tipo = "") {
  if (/^(EX|LO|WV|DB|PC|L|X|PT)$/.test(String(tipo).toUpperCase())) return "POST";
  const c = categoria(Number(kt));
  if (c) return `C${c}`;
  return Number(kt) >= 34 ? "TS" : "TD";
}
// Símbolo de 48 × 48 (silueta con dos puntas; círculo para depresión y postropical; ✕ para perturbación e invest).
export function simboloSVG(cls, tam = 34, colorX = "#f6d55c") {
  const c = PALETA_TW[cls] || colorX;
  let dentro;
  if (cls === "X" || cls === "INVEST") {
    const aspa = (w, tinta) => `<path d="M14 14L34 34M14 34L34 14" stroke="${tinta}" stroke-width="${w}" stroke-linecap="round"/>`;
    dentro = `${cls === "INVEST" ? `<circle cx="24" cy="24" r="20" fill="#071827" stroke="${colorX}" stroke-width="2.5"/>` : ""}${aspa(8, "#071827")}${aspa(5, colorX)}`;
  } else if (cls === "POST") dentro = `<circle cx="24" cy="24" r="16" fill="#fff" stroke="#fff" stroke-width="1.2"/><circle cx="24" cy="24" r="8" fill="#000"/><path d="M20 20L28 28M20 28L28 20" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
  else if (cls === "TD") dentro = `<circle cx="24" cy="24" r="14" fill="${c}" stroke="#fff" stroke-width="1.2"/><circle cx="24" cy="24" r="7" fill="#000"/>`;
  else dentro = `<path d="M44 14C41 13 38 13 36 14C50 38 24 51 4 34C7 35 10 35 12 34C-2 10 24-3 44 14Z" fill="${c}" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/>${cls === "TS" ? `<circle cx="24" cy="24" r="6.5" fill="#071827" stroke="#fff"/>` : `<text x="24" y="30" text-anchor="middle" font-size="17" font-weight="700" font-family="system-ui,sans-serif" fill="#071827">${cls.slice(1)}</text>`}`;
  return `<svg viewBox="-2 -2 52 52" width="${tam}" height="${tam}" aria-hidden="true">${dentro}</svg>`;
}
