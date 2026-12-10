// Laboratorio Terremotos Caribe: estaciones, sismógrafo en vivo y ficha de cada sismo
// (localización, tensor de momento, ¿Lo sentiste?, ShakeMap y sismogramas).
import { leerMiniSEED, trazas, pasaBanda } from "./monitores/mseed.js";
import { esc, horaRD, numero } from "./monitores/comun.js";
import { fuentesTexto } from "./monitores/sismos.js";

const SERV = { ES: "https://service.earthscope.org/fdsnws", RS: "https://data.raspberryshake.org/fdsnws" };
const ATRASO = { ES: 3, RS: 35 }; // minutos que tarda cada servicio en publicar los datos
const REDES = {
  DR: "Centro Nacional de Sismología (UASD, RD)", LO: "Observatorio Sismológico Politécnico Loyola (RD)", PR: "Red Sísmica de Puerto Rico", CU: "Red del Caribe del USGS",
  AY: "Red Sísmica de Haití", CW: "Servicio Sismológico Nacional de Cuba (CENAIS)", JM: "Red Sismográfica de Jamaica", TR: "Red Sísmica del Caribe Oriental (UWI)",
  WI: "Red Sísmica de las Antillas Francesas (IPGP)", NA: "Red Sísmica del Caribe Neerlandés (KNMI)", MC: "Observatorio Vulcanológico de Montserrat", CY: "Islas Caimán",
  IU: "Red Sismográfica Global (GSN)", II: "Red Sismográfica Global (GSN)", G: "GEOSCOPE (Francia)", GE: "GEOFON (Alemania)", N4: "Red del centro y este de EE. UU.",
  CN: "Red Sismográfica de Canadá", NU: "INETER (Nicaragua)", OV: "OVSICORI (Costa Rica)", TC: "Red Sismológica Nacional de Costa Rica", SV: "MARN (El Salvador)",
  GI: "INSIVUMEH (Guatemala)", CM: "Servicio Geológico Colombiano", VE: "FUNVISIS (Venezuela)", AM: "Raspberry Shake (red ciudadana)",
};
const COLOR_RED = (r) => (["DR", "LO"].includes(r) ? "#ffb020" : r === "PR" ? "#3fb6ff" : r === "AM" ? "#3fd0a0" : ["CU", "IU", "II", "G", "GE"].includes(r) ? "#ffffff" : "#b57bff");
export const MMI_COLOR = ["#ffffff", "#ffffff", "#bfccff", "#a0e6ff", "#80ffff", "#7aff93", "#ffff00", "#ffc800", "#ff9100", "#ff0000", "#c80000", "#800000"];
const MMI_TEXTO = ["", "No sentido", "Débil", "Débil", "Ligero", "Moderado", "Fuerte", "Muy fuerte", "Severo", "Violento", "Extremo", "Extremo", "Extremo"];
const ROMANO = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const mmiColor = (v) => MMI_COLOR[Math.max(1, Math.min(11, Math.round(v)))];
export const mmiTexto = (v) => `${ROMANO[Math.max(1, Math.min(12, Math.round(v)))]} (${MMI_TEXTO[Math.max(1, Math.min(12, Math.round(v)))].toLowerCase()})`;
const iso = (ms) => new Date(ms).toISOString().slice(0, 19);
const nombreRed = (r, desc = {}) => REDES[r] || desc[r] || r;

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Llegadas aproximadas de las ondas P y S. Rayo directo con velocidad media que
// crece con la profundidad del foco (6,1 km/s en la corteza, ~7,4 en focos de más
// de 60 km) y, para focos someros, la onda refractada en el manto (Pn, 8 km/s).
export function llegadas(dKm, prof = 10) {
  const h = Math.max(0, Number(prof) || 0), r = Math.hypot(dKm, h);
  const vp = h >= 60 ? 7.4 : 6.1 + (h / 60) * 1.3;
  let p = r / vp;
  if (h < 35) p = Math.min(p, dKm / 8.0 + 7 * (1 - h / 35));
  return { p, s: p * 1.75 };
}

// Tipo de falla según el ángulo de deslizamiento (rake).
export function tipoFalla(rake) {
  const r = ((Number(rake) + 540) % 360) - 180;
  if (Math.abs(r) <= 30 || Math.abs(r) >= 150) return "de desgarre (los bloques se deslizan de lado)";
  return r > 0 ? "inversa (un bloque sube sobre el otro, por compresión)" : "normal (un bloque baja respecto al otro, por extensión)";
}

// «Pelota de playa» del mecanismo focal, hemisferio inferior, proyección de igual área.
export function pelota(rumbo, buz, rake, tam = 132, color = "#ff4d6d") {
  const g = Math.PI / 180, [f, d, l] = [rumbo * g, buz * g, rake * g];
  const n = [-Math.sin(d) * Math.sin(f), Math.sin(d) * Math.cos(f), -Math.cos(d)];
  const s = [Math.cos(l) * Math.cos(f) + Math.cos(d) * Math.sin(l) * Math.sin(f), Math.cos(l) * Math.sin(f) - Math.cos(d) * Math.sin(l) * Math.cos(f), -Math.sin(d) * Math.sin(l)];
  const paso = 3, R = tam / 2 - 2;
  let rects = "";
  for (let y = -R; y < R; y += paso) for (let x = -R; x < R; x += paso) {
    const px = (x + paso / 2) / R, py = -(y + paso / 2) / R, rr = Math.hypot(px, py);
    if (rr > 1) continue;
    const th = 2 * Math.asin(rr / Math.SQRT2), ph = Math.atan2(px, py);
    const v = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    const amp = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) * (s[0] * v[0] + s[1] * v[1] + s[2] * v[2]);
    if (amp > 0) rects += `<rect x="${(x + tam / 2).toFixed(1)}" y="${(y + tam / 2).toFixed(1)}" width="${paso + 0.4}" height="${paso + 0.4}"/>`;
  }
  return `<svg class="pelota" viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}" role="img" aria-label="Mecanismo focal: cuadrantes de compresión en color"><defs><clipPath id="pc"><circle cx="${tam / 2}" cy="${tam / 2}" r="${R}"/></clipPath></defs><circle cx="${tam / 2}" cy="${tam / 2}" r="${R}" fill="#fff"/><g fill="${color}" clip-path="url(#pc)">${rects}</g><circle cx="${tam / 2}" cy="${tam / 2}" r="${R}" fill="none" stroke="#0b1430" stroke-width="1.5"/><text x="${tam / 2}" y="11" text-anchor="middle" font-size="10" fill="#8b92aa">N</text></svg>`;
}

// ---- Datos de forma de onda ----
export async function bajarTraza(e, ini, fin, f = fetch, espera = 12000) {
  const u = `${SERV[e.servicio]}/dataselect/1/query?net=${e.red}&sta=${e.est}&loc=${e.loc || "--"}&cha=${e.cha}&starttime=${iso(ini)}&endtime=${iso(fin)}`;
  const r = await f(u, typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(espera) } : {});
  if (r.status === 204 || !r.ok) return null;
  const t = trazas(leerMiniSEED(await r.arrayBuffer()))[0];
  return t ? { ...t, estacion: e } : null;
}

// Dibuja una traza en SVG: envolvente mín./máx. por columna, filtro y marcas.
export function svgTraza(t, { ini, fin, filtro = [1, 10], marcas = [], alto = 96, ancho = 1000, relativo = null, pico: picoFijo = null, y: yPre = null } = {}) {
  const y = yPre || (filtro ? pasaBanda(t.datos, t.sr, filtro[0], filtro[1]) : pasaBanda(t.datos, t.sr, 0, 0));
  const i0 = Math.max(0, Math.round(((ini - t.inicio) / 1000) * t.sr)), i1 = Math.min(y.length, Math.round(((fin - t.inicio) / 1000) * t.sr));
  let pico = 0;
  for (let i = i0; i < i1; i++) if (Math.abs(y[i]) > pico) pico = Math.abs(y[i]);
  if (!pico) return null;
  const picoTraza = pico;
  if (picoFijo) pico = picoFijo;
  const durMs = fin - ini, d = [];
  const col = (ms) => ((ms - ini) / durMs) * ancho;
  let x = -1, mn = Infinity, mx = -Infinity;
  const lim = (v) => Math.max(0, Math.min(alto, v));
  const tirar = () => { if (x >= 0 && mn <= mx) d.push(`M${x} ${lim(alto / 2 - (mx / pico) * (alto / 2 - 3)).toFixed(1)}V${lim(alto / 2 - (mn / pico) * (alto / 2 - 3) + 0.6).toFixed(1)}`); };
  for (let i = i0; i < i1; i++) {
    const c = Math.floor(col(t.inicio + (i / t.sr) * 1000));
    if (c !== x) { tirar(); x = c; mn = Infinity; mx = -Infinity; }
    if (Number.isFinite(y[i])) { mn = Math.min(mn, y[i]); mx = Math.max(mx, y[i]); }
  }
  tirar();
  const visibles = marcas.filter((k) => k.t > ini && k.t < fin);
  const m = visibles.map((k) => `<line x1="${col(k.t).toFixed(1)}" x2="${col(k.t).toFixed(1)}" y1="0" y2="${alto}" stroke="${k.color}" stroke-width="2" stroke-dasharray="${k.trazo || "0"}" vector-effect="non-scaling-stroke"/>`).join("");
  const etiquetas = visibles.map((k) => `<span class="traza__marca" style="left:${((col(k.t) / ancho) * 100).toFixed(2)}%;color:${k.color}">${esc(k.etiqueta)}</span>`).join("");
  const e = t.estacion || {};
  const vel = e.escala && /^m\/s$/i.test(e.unidades || "") ? (picoTraza / e.escala) * 1e6 : null;
  return { svg: `<div class="traza__caja"><svg viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none" class="traza__svg" role="img" aria-label="Sismograma de ${esc(e.est || t.est)}"><line x1="0" x2="${ancho}" y1="${alto / 2}" y2="${alto / 2}" stroke="#2c3b5d" vector-effect="non-scaling-stroke"/>${m}<path d="${d.join("")}" stroke="#e2e8f8" stroke-width="1" fill="none" vector-effect="non-scaling-stroke"/></svg>${etiquetas}</div>`, vel, relativo };
}

function ejeTiempo(ini, fin, relativo) {
  const dur = (fin - ini) / 1000, paso = [10, 20, 30, 60, 120, 300].find((p) => dur / p <= 6) || 600;
  const out = [];
  const base = relativo ?? ini;
  for (let s = Math.ceil((ini - base) / 1000 / paso) * paso; base + s * 1000 <= fin; s += paso) {
    const ms = base + s * 1000;
    const etiqueta = relativo != null ? `${s >= 0 ? "+" : ""}${s} s` : horaRD(ms).replace(/^.*?, /, "");
    out.push(`<span style="left:${(((ms - ini) / (fin - ini)) * 100).toFixed(2)}%">${esc(etiqueta)}</span>`);
  }
  return `<div class="traza__eje">${out.join("")}</div>`;
}

const filaTraza = (t, r, titulo, extra = "") => r ? `<figure class="traza"><figcaption><strong>${esc(titulo)}</strong>${extra}${r.vel ? ` · pico ${numero(r.vel, r.vel < 10 ? 2 : 0)} µm/s` : ""}</figcaption>${r.svg}</figure>` : "";

// ---- Estaciones en el mapa principal ----
let est = null, eventos = [], L, capaEst, todas = false, mapaP;

function iconoEst(e) {
  const c = COLOR_RED(e.red);
  return L.divIcon({ className: "est__wrap", html: `<span class="est${e.vivo ? "" : " est--off"}${e.red === "AM" ? " est--am" : ""}" style="--c:${c}"></span>`, iconSize: [14, 14], iconAnchor: [7, 9] });
}
function dibujarEstaciones() {
  capaEst.clearLayers();
  for (const e of est.estaciones) {
    if (!todas && !e.vivo) continue;
    L.marker([e.lat, e.lon], { icon: iconoEst(e), title: `${e.red}.${e.est}`, zIndexOffset: -500 }).bindPopup(() => `<strong>Estación ${esc(e.est)}</strong> (red ${esc(e.red)})<br>${esc(e.sitio || "")}<br>${esc(nombreRed(e.red, est.redes))}<br>Canal ${esc(e.cha)} · ${numero(e.sr)} muestras/s${e.sensor ? `<br><small>${esc(e.sensor)}</small>` : ""}<br>Operando desde ${esc(e.desde)} · ${e.vivo ? "<strong>transmitiendo</strong>" : "sin datos recientes"}${e.vivo ? `<br><button type="button" class="tc__ver" data-sismografo="${esc(e.red)}.${esc(e.est)}">Ver su sismograma</button>` : ""}`).addTo(capaEst);
  }
}

// ---- Sismógrafo en vivo ----
const sismografo = { e: null, filtro: [1, 10], timer: null };
async function pintarSismografo() {
  const caja = document.querySelector("[data-sismografo-traza]");
  if (!caja || !sismografo.e) return;
  const e = sismografo.e, fin = Date.now() - ATRASO[e.servicio] * 60000, ini = fin - 10 * 60000;
  caja.innerHTML = `<p class="monitor__note">Cargando ${esc(e.est)}…</p>`;
  try {
    const t = await bajarTraza(e, ini - 30000, fin);
    if (!t) { caja.innerHTML = `<p class="monitor__note">La estación ${esc(e.est)} no envió datos en los últimos minutos. Prueba con otra.</p>`; return; }
    const marcas = eventos.flatMap((s) => {
      const d = km(s, e), a = llegadas(d, s.prof);
      return d < 4000 ? [{ t: s.tiempo + a.p * 1000, etiqueta: `P · M ${numero(s.mag)}`, color: "#ffb020" }, { t: s.tiempo + a.s * 1000, etiqueta: "S", color: "#ff4d6d", trazo: "4 3" }] : [];
    });
    const filas = 5, paso = (fin - ini) / filas;
    const y = sismografo.filtro ? pasaBanda(t.datos, t.sr, sismografo.filtro[0], sismografo.filtro[1]) : pasaBanda(t.datos, t.sr, 0, 0);
    const i0 = Math.max(0, Math.round(((ini - t.inicio) / 1000) * t.sr));
    const valores = [];
    for (let i = i0; i < y.length; i++) if (Number.isFinite(y[i])) valores.push(Math.abs(y[i]));
    valores.sort((a, b) => a - b);
    const ruido = valores[Math.floor(valores.length * 0.98)] || 1;
    const escalaFila = ruido * 4; // escala por el ruido de fondo: lo que sobresale es señal
    let picoTotal = 0;
    for (const v of valores.slice(-1)) picoTotal = v;
    const r = valores.length ? Array.from({ length: filas }, (_, k) => {
      const a = ini + k * paso, b = a + paso;
      const res = svgTraza(t, { ini: a, fin: b, y, pico: escalaFila, marcas, alto: 56 });
      return res ? `<div class="heli__fila"><span class="heli__hora">${esc(horaRD(a, { dia: false }))}</span>${res.svg}</div>` : "";
    }).join("") : "";
    const vel = e.escala && /^m\/s$/i.test(e.unidades || "") ? (picoTotal / e.escala) * 1e6 : null;
    caja.innerHTML = r ? `<figure class="traza heli"><figcaption><strong>${esc(e.red)}.${esc(e.est)} · ${esc(e.sitio || nombreRed(e.red, est.redes))}</strong> · ${esc(e.cha)}${vel ? ` · pico ${numero(vel, vel < 10 ? 2 : 0)} µm/s` : ""}</figcaption>${r}</figure>
<p class="monitor__note">Últimos 10 minutos disponibles, en filas de 2 minutos que se leen de arriba abajo, hasta las ${esc(horaRD(fin, { dia: false }))} (hora de RD y PR)${e.servicio === "RS" ? "; las estaciones Raspberry Shake publican con unos 35 minutos de retraso" : ""}. La escala está fija en el ruido de fondo: un sismo se ve como un trazo que se sale de la fila. Las líneas marcan cuándo deberían llegar las ondas P y S de los sismos del catálogo (cálculo aproximado). El pico usa la sensibilidad nominal del sensor.</p>`
      : `<p class="monitor__note">Datos vacíos para ${esc(e.est)}.</p>`;
  } catch (_) { caja.innerHTML = `<p class="monitor__note">No se pudo consultar el servicio de datos sísmicos. Vuelve a intentarlo en un momento.</p>`; }
}
function elegirEstacion(id, desplazar = false) {
  const e = est.estaciones.find((x) => `${x.red}.${x.est}` === id);
  if (!e) return;
  sismografo.e = e;
  const sel = document.querySelector("[data-sismografo-select]");
  if (sel) sel.value = id;
  if (desplazar) document.getElementById("sismografo")?.scrollIntoView({ behavior: "smooth", block: "start" });
  pintarSismografo();
  clearInterval(sismografo.timer);
  sismografo.timer = setInterval(() => document.visibilityState === "visible" && pintarSismografo(), 120000);
}

// ---- Ficha del sismo ----
let mapaF, capasF = {};
const MAX_TRAZAS = 6;

async function detalleUSGS(id) {
  const r = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?eventid=${encodeURIComponent(id)}&format=geojson`);
  return r.ok ? r.json() : null;
}
const prod = (d, tipo) => d?.properties?.products?.[tipo]?.[0];
const archivo = (p, nombre) => p?.contents?.[nombre]?.url;

function bloqueDatos(s, d) {
  const p = d?.properties || {}, o = prod(d, "origin")?.properties || {}, mt = prod(d, "moment-tensor")?.properties, pager = prod(d, "losspager")?.properties;
  const fila = (k, v) => (v === undefined || v === null || v === "" || Number.isNaN(v) ? "" : `<div><dt>${k}</dt><dd>${v}</dd></div>`);
  const datos = `<dl class="ficha__datos">
${fila("Magnitud", `${numero(s.mag)} ${esc(s.escala || "")}`)}${fila("Hora", `${esc(horaRD(s.tiempo))} (RD y PR) · ${esc(new Date(s.tiempo).toISOString().slice(11, 19))} UTC`)}
${fila("Epicentro", `${esc(s.lugar)} (${numero(s.lat, 2)}°, ${numero(s.lon, 2)}°)`)}${fila("Profundidad", `${numero(s.prof)} km${o["vertical-error"] ? ` ± ${numero(Number(o["vertical-error"]))} km` : ""}`)}
${fila("Localizó", esc(fuentesTexto(s)))}${fila("Estado", s.revision ? esc(s.revision) : "")}
${fila("Fases usadas", o["num-phases-used"] ? `${esc(o["num-phases-used"])} lecturas en ${esc(o["num-stations-used"] || "?")} estaciones` : "")}
${fila("Brecha azimutal", o["azimuthal-gap"] ? `${esc(o["azimuthal-gap"])}° ${Number(o["azimuthal-gap"]) > 180 ? "(estaciones de un solo lado: localización menos precisa)" : ""}` : "")}
${fila("Estación más cercana", p.dmin ? `${numero(p.dmin * 111.2, 0)} km` : "")}${fila("Error horizontal", o["horizontal-error"] ? `± ${numero(Number(o["horizontal-error"]))} km` : "")}
${fila("Residuo (RMS)", p.rms != null ? `${numero(p.rms, 2)} s` : "")}${fila("Alerta PAGER", pager?.alertlevel ? `<span class="pager pager--${esc(pager.alertlevel)}">${{ green: "verde", yellow: "amarilla", orange: "naranja", red: "roja" }[pager.alertlevel] || esc(pager.alertlevel)}</span> (estimación del USGS de víctimas y pérdidas)` : "")}
${fila("Tsunami", p.tsunami ? "El USGS marcó el sismo para revisión de tsunami: consulta al Centro de Alerta de Tsunamis." : "")}
</dl>`;
  const mec = mt ? `<div class="ficha__mt">${pelota(Number(mt["nodal-plane-1-strike"]), Number(mt["nodal-plane-1-dip"]), Number(mt["nodal-plane-1-rake"]))}
<div><h3 class="ficha__h">Mecanismo focal</h3><p>Falla ${esc(tipoFalla(mt["nodal-plane-1-rake"]))}.</p><p class="monitor__note">Magnitud de momento ${esc(mt["derived-magnitude"] || "")} ${esc(mt["derived-magnitude-type"] || "")} · momento sísmico ${esc(mt["scalar-moment"] || "")} N·m · profundidad del centroide ${esc(mt["derived-depth"] || "?")} km.<br>Plano 1: rumbo ${numero(Number(mt["nodal-plane-1-strike"]), 0)}°, buzamiento ${numero(Number(mt["nodal-plane-1-dip"]), 0)}°, deslizamiento ${numero(Number(mt["nodal-plane-1-rake"]), 0)}°. Plano 2: ${numero(Number(mt["nodal-plane-2-strike"]), 0)}°, ${numero(Number(mt["nodal-plane-2-dip"]), 0)}°, ${numero(Number(mt["nodal-plane-2-rake"]), 0)}°. Uno de los dos planos es la falla.</p></div></div>` : "";
  return datos + mec;
}

function graficoAtenuacion(a) {
  const pts = a?.datasets?.find((x) => /all reported/i.test(x.legend))?.data || [];
  const med = a?.datasets?.find((x) => /binned/i.test(x.legend))?.data || [];
  if (pts.length < 3) return "";
  const W = 640, H = 260, m = { l: 44, r: 12, t: 12, b: 36 };
  const xs = pts.map((p) => p.x).filter((x) => x > 0), x0 = Math.log10(Math.max(1, Math.min(...xs) * 0.8)), x1 = Math.log10(Math.max(...xs) * 1.2);
  const X = (v) => m.l + ((Math.log10(Math.max(v, 1)) - x0) / (x1 - x0)) * (W - m.l - m.r), Y = (v) => H - m.b - ((v - 1) / 9) * (H - m.t - m.b);
  const ticks = [1, 2, 5, 10, 20, 30, 50, 100, 150, 200, 300, 500, 1000, 2000].filter((v) => Math.log10(v) >= x0 && Math.log10(v) <= x1);
  return `<figure class="ficha__graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Intensidad reportada según la distancia">
${[2, 4, 6, 8, 10].map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#22305a"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="#8b92aa">${ROMANO[v]}</text>`).join("")}
${ticks.map((v) => `<text x="${X(v)}" y="${H - m.b + 18}" text-anchor="middle" font-size="12" fill="#8b92aa">${v}</text>`).join("")}<text x="${(W + m.l) / 2}" y="${H - 4}" text-anchor="middle" font-size="12" fill="#8b92aa">Distancia al foco (km)</text>
${pts.map((p) => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="4" fill="${mmiColor(p.y)}" stroke="#0b1430" stroke-width=".8" opacity=".9"/>`).join("")}
${med.length > 1 ? `<polyline points="${med.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")}" fill="none" stroke="#ffb020" stroke-width="2.5"/>` : ""}
</svg><figcaption>Cada punto es una zona con reportes de «¿Lo sentiste?»; la línea naranja es el promedio por distancia. Lo normal es que la intensidad baje al alejarse; los puntos altos lejos del foco suelen ser suelos blandos.</figcaption></figure>`;
}

async function mapaFicha(s, d, raiz) {
  const caja = raiz.querySelector("[data-ficha-mapa]");
  if (!caja) return;
  if (!mapaF) {
    mapaF = L.map(caja, { zoomSnap: 0.5, minZoom: 4, maxZoom: 11, scrollWheelZoom: false });
    mapaF.createPane("base").style.zIndex = 300;
    mapaF.attributionControl.addAttribution("Mapa base: Natural Earth · ¿Lo sentiste? y ShakeMap: USGS");
    fetch("/data/mapa-base-caribe.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#56628a", weight: 0.8, fillColor: "#1a2444", fillOpacity: 1 } }).addTo(mapaF)).catch(() => {});
    mapaF.on("focus", () => mapaF.scrollWheelZoom.enable());
    mapaF.on("blur", () => mapaF.scrollWheelZoom.disable());
  }
  Object.values(capasF).forEach((c) => mapaF.removeLayer(c));
  capasF = {};
  const dyfi = prod(d, "dyfi"), sm = prod(d, "shakemap");
  const pedir = (u) => (u ? fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null);
  const [celdas, cont, info, lista] = await Promise.all([pedir(archivo(dyfi, "dyfi_geo_10km.geojson")), pedir(archivo(sm, "download/cont_mmi.json")), pedir(archivo(sm, "download/info.json")), pedir(archivo(sm, "download/stationlist.json"))]);
  if (celdas?.features?.length) {
    capasF.dyfi = L.geoJSON(celdas, { style: (f) => ({ color: "#0b1430", weight: 0.6, fillColor: mmiColor(f.properties.cdi), fillOpacity: 0.85 }),
      onEachFeature: (f, l) => l.bindTooltip(`${esc(String(f.properties.name || "").split("<br>").pop())}: intensidad ${mmiTexto(f.properties.cdi)} · ${f.properties.nresp} ${f.properties.nresp === 1 ? "reporte" : "reportes"} · ${f.properties.dist} km`, { sticky: true }) });
  }
  if (info?.output?.map_information && archivo(sm, "download/intensity_overlay.png")) {
    const mi = info.output.map_information;
    const g = L.layerGroup([L.imageOverlay(archivo(sm, "download/intensity_overlay.png"), [[Number(mi.min.latitude), Number(mi.min.longitude)], [Number(mi.max.latitude), Number(mi.max.longitude)]], { opacity: 0.55 })]);
    if (cont) L.geoJSON(cont, { style: (f) => ({ color: f.properties.color || mmiColor(f.properties.value), weight: 2 }), onEachFeature: (f, l) => l.bindTooltip(`Intensidad estimada ${mmiTexto(f.properties.value)}`, { sticky: true }) }).addTo(g);
    capasF.shakemap = g;
  }
  const sis = (lista?.features || []).filter((f) => f.properties.station_type === "seismic");
  if (sis.length) {
    capasF.instrumentos = L.layerGroup(sis.map((f) => {
      const p = f.properties, [lon, lat] = f.geometry.coordinates;
      return L.marker([lat, lon], { icon: L.divIcon({ className: "est__wrap", html: `<span class="est" style="--c:${mmiColor(p.intensity || 1)}"></span>`, iconSize: [14, 14], iconAnchor: [7, 9] }) })
        .bindPopup(`<strong>${esc(p.network)}.${esc(p.code)}</strong> · ${esc(p.name || "")}<br>Distancia: ${numero(p.distance, 0)} km<br>Aceleración máxima: ${numero(p.pga, 3)} % g<br>Velocidad máxima: ${numero(p.pgv, 3)} cm/s<br>Intensidad instrumental: ${p.intensity ? mmiTexto(p.intensity) : "—"}`);
    }));
  }
  const epi = L.marker([s.lat, s.lon], { icon: L.divIcon({ className: "epi__wrap", html: `<span class="epi">★</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 1000 }).bindTooltip(`Epicentro · M ${numero(s.mag)}`);
  capasF.epicentro = epi;
  for (const [k, c] of Object.entries(capasF)) {
    const b = raiz.querySelector(`[data-ficha-capa="${k}"]`);
    if (b) { b.hidden = false; if (b.getAttribute("aria-pressed") !== "false") c.addTo(mapaF); } else c.addTo(mapaF);
  }
  raiz.querySelectorAll("[data-ficha-capa]").forEach((b) => { if (!capasF[b.dataset.fichaCapa]) b.hidden = true; });
  const marco = capasF.dyfi?.getBounds?.() || (info ? L.latLngBounds([[Number(info.output.map_information.min.latitude), Number(info.output.map_information.min.longitude)], [Number(info.output.map_information.max.latitude), Number(info.output.map_information.max.longitude)]]) : null);
  setTimeout(() => { mapaF.invalidateSize(); marco?.isValid() ? mapaF.fitBounds(marco.pad(0.1), { maxZoom: 9 }) : mapaF.setView([s.lat, s.lon], 7); }, 50);
  const ley = raiz.querySelector("[data-ficha-leyenda]");
  if (ley) ley.innerHTML = [2, 3, 4, 5, 6, 7, 8, 9].map((v) => `<span style="--c:${MMI_COLOR[v]}">${ROMANO[v]}</span>`).join("") + "<span class=\"ley__nota\">Intensidad (Mercalli modificada)</span>";
  const sin = raiz.querySelector("[data-ficha-sin]");
  if (sin) sin.hidden = !!(capasF.dyfi || capasF.shakemap);
}

async function sismogramas(s, raiz) {
  const caja = raiz.querySelector("[data-ficha-trazas]");
  if (!caja) return;
  const edadMin = (Date.now() - s.tiempo) / 60000;
  if (edadMin < 4) { caja.innerHTML = `<p class="monitor__note">El sismo ocurrió hace menos de 4 minutos; los datos de las estaciones tardan un poco en publicarse. Vuelve a abrir la ficha en unos minutos.</p>`; return; }
  caja.dataset.evento = s.id;
  caja.innerHTML = `<p class="monitor__note">Buscando sismogramas en las estaciones más cercanas…</p>`;
  const cerca = est.estaciones.map((e) => ({ e, d: km(s, e) })).filter((x) => x.d < 3000 && (x.e.servicio !== "RS" || edadMin > 40)).sort((a, b) => a.d - b.d);
  const candidatos = [...cerca.filter((x) => x.e.red !== "AM").slice(0, 9), ...cerca.filter((x) => x.e.red === "AM" && x.d < 400).slice(0, 3)].sort((a, b) => a.d - b.d);
  if (!candidatos.length) { caja.innerHTML = `<p class="monitor__note">No hay estaciones cercanas en el catálogo.</p>`; return; }
  const lejos = Math.max(...candidatos.slice(0, MAX_TRAZAS).map((x) => x.d));
  const ini = s.tiempo - 20000, fin = s.tiempo + Math.min(600, llegadas(lejos, s.prof).s + 40 + s.mag * 12) * 1000;
  const filtro = s.mag >= 5.5 ? [0.2, 5] : [1, 12];
  const pintar = (lista, fin_ = false) => {
    const ok = lista.filter(Boolean).sort((a, b) => a.d - b.d).slice(0, MAX_TRAZAS);
    if (!ok.length) { caja.innerHTML = fin_ ? `<p class="monitor__note">Ninguna estación cercana tiene datos publicados para ese momento.</p>` : caja.innerHTML; return; }
    caja.innerHTML = ok.map(({ e, d, t }) => {
      const a = llegadas(d, s.prof);
      const r = svgTraza(t, { ini, fin, filtro, marcas: [{ t: s.tiempo, etiqueta: "0", color: "#8b92aa", trazo: "2 3" }, { t: s.tiempo + a.p * 1000, etiqueta: "P", color: "#ffb020" }, { t: s.tiempo + a.s * 1000, etiqueta: "S", color: "#ff4d6d", trazo: "4 3" }] });
      return filaTraza(t, r, `${e.red}.${e.est} · ${e.red === "AM" ? "estación ciudadana" : e.sitio || nombreRed(e.red, est.redes)}`, ` · a ${numero(d, 0)} km · ${esc(nombreRed(e.red, est.redes))}`);
    }).join("") + ejeTiempo(ini, fin, s.tiempo) + (fin_ ? "" : `<p class="monitor__note">Cargando más estaciones…</p>`) + `<p class="monitor__note">Componente vertical, filtrada entre ${numero(filtro[0])} y ${numero(filtro[1])} Hz; cada traza está escalada a su propio máximo y el pico indica la velocidad del suelo en micrómetros por segundo. Tiempo en segundos desde el origen del sismo (línea gris «0»). P y S son llegadas estimadas con un modelo simple: la onda P (primaria) llega antes y es más débil; la S (secundaria) trae el movimiento fuerte. Cuanto más separadas, más lejos está la estación.</p>`;
  };
  const res = [];
  await Promise.all(candidatos.map((x) => bajarTraza(x.e, ini - 20000, fin).then((t) => { if (t && caja.dataset.evento === s.id) { res.push({ ...x, t }); pintar(res); } }).catch(() => null)));
  if (caja.dataset.evento === s.id) pintar(res, true);
}

export async function analizar(s, raiz = document.getElementById("ficha-sismo")) {
  if (!raiz || !s) return;
  raiz.querySelectorAll("[data-analizar]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.analizar === s.id)));
  const titulo = raiz.querySelector("[data-ficha-titulo]");
  if (titulo) titulo.textContent = `M ${numero(s.mag)} · ${s.lugar}`;
  const datos = raiz.querySelector("[data-ficha-datos]");
  const usgs = s.fuentes.some((f) => f.catalogo === "USGS");
  if (datos) datos.innerHTML = `<p class="monitor__note">Cargando la ficha…</p>`;
  const d = usgs ? await detalleUSGS(s.id).catch(() => null) : null;
  if (datos) datos.innerHTML = bloqueDatos(s, d) + (usgs ? `<p class="tc__links"><a href="${esc(s.url)}" target="_blank" rel="noopener">Ficha completa en el USGS ↗</a> <a href="${esc(s.url)}/tellus" target="_blank" rel="noopener">¿Lo sentiste? Repórtalo al USGS ↗</a></p>` : `<p class="monitor__note">Este sismo solo está en el catálogo europeo (EMSC); el USGS no publicó mapas de intensidad para él.</p>`);
  const dyfi = prod(d, "dyfi");
  const resumen = raiz.querySelector("[data-ficha-sentido]");
  if (resumen) {
    const n = Number(dyfi?.properties?.["num-responses"] || d?.properties?.felt || 0);
    const a = dyfi ? await fetch(archivo(dyfi, "dyfi_plot_atten.json")).then((r) => r.json()).catch(() => null) : null;
    resumen.innerHTML = n ? `<p class="monitor__answer"><strong>${n === 1 ? "1 persona reportó" : `${n} personas reportaron`} haberlo sentido.</strong> Intensidad máxima reportada: ${mmiTexto(Number(dyfi?.properties?.maxmmi || d.properties.cdi))}.${d?.properties?.mmi ? ` El ShakeMap estima una intensidad máxima de ${mmiTexto(d.properties.mmi)}.` : ""}</p>${graficoAtenuacion(a)}`
      : `<p class="monitor__note">Nadie ha reportado este sismo en «¿Lo sentiste?» del USGS.${d?.properties?.mmi ? ` El ShakeMap estima una intensidad máxima de ${mmiTexto(d.properties.mmi)}.` : ""}</p>`;
  }
  await mapaFicha(s, d, raiz);
  await sismogramas(s, raiz);
}

function listaNotables(lista) {
  const ahora = Date.now();
  const mes = lista.filter((s) => ahora - s.tiempo <= 30 * 86400000);
  const elegidos = [...mes].sort((a, b) => b.mag + (b.sentido ? 0.5 : 0) - (a.mag + (a.sentido ? 0.5 : 0))).slice(0, 7);
  if (mes[0] && !elegidos.includes(mes[0])) elegidos.push(mes[0]);
  return elegidos.sort((a, b) => b.tiempo - a.tiempo);
}

function pintarLista() {
  const caja = document.querySelector("[data-ficha-lista]");
  if (!caja) return;
  const actual = caja.querySelector('[aria-pressed="true"]')?.dataset.analizar;
  caja.innerHTML = listaNotables(eventos).map((s) => `<button type="button" data-analizar="${esc(s.id)}" aria-pressed="${s.id === actual}"><strong>M ${numero(s.mag)}</strong> ${esc(s.lugar)} · ${esc(horaRD(s.tiempo, { dia: true }).replace(/,.*$/, ""))}${s.sentido ? ` · ${s.sentido} lo sintieron` : ""}</button>`).join("");
}

export async function iniciarSismologia(lista, mapa) {
  eventos = lista;
  L = window.L;
  if (!est) {
    est = await fetch("/data/estaciones-caribe.json").then((r) => r.json());
    mapaP = mapa;
    capaEst = L.layerGroup().addTo(mapaP);
    dibujarEstaciones();
    const sel = document.querySelector("[data-sismografo-select]");
    if (sel) {
      const vivas = est.estaciones.filter((e) => e.vivo);
      const grupos = [...new Set(vivas.map((e) => e.red))].sort((a, b) => (["DR", "LO", "PR", "AM"].indexOf(a) + 1 || 9) - (["DR", "LO", "PR", "AM"].indexOf(b) + 1 || 9));
      sel.innerHTML = grupos.map((g) => `<optgroup label="${esc(nombreRed(g, est.redes))}">${vivas.filter((e) => e.red === g).sort((a, b) => a.est.localeCompare(b.est)).map((e) => `<option value="${esc(e.red)}.${esc(e.est)}">${esc(e.est)} · ${esc(e.sitio && e.red !== "AM" ? e.sitio : `${numero(e.lat, 1)}°, ${numero(e.lon, 1)}°`)}</option>`).join("")}</optgroup>`).join("");
      sel.addEventListener("change", () => elegirEstacion(sel.value));
    }
    document.querySelector("main").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-sismografo], [data-filtro], [data-analizar], [data-estaciones], [data-ficha-capa]");
      if (!b) return;
      if (b.dataset.sismografo) { mapaP.closePopup(); elegirEstacion(b.dataset.sismografo, true); }
      if (b.dataset.filtro) {
        sismografo.filtro = b.dataset.filtro === "no" ? null : b.dataset.filtro.split("-").map(Number);
        document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        pintarSismografo();
      }
      if (b.dataset.analizar) {
        const s = eventos.find((x) => x.id === b.dataset.analizar);
        mapaP.closePopup();
        if (s) { if (b.closest(".leaflet-popup")) document.getElementById("ficha-sismo")?.scrollIntoView({ behavior: "smooth", block: "start" }); analizar(s); }
      }
      if (b.dataset.estaciones) {
        const v = b.dataset.estaciones;
        if (v === "ver") { const on = !mapaP.hasLayer(capaEst); on ? capaEst.addTo(mapaP) : mapaP.removeLayer(capaEst); b.setAttribute("aria-pressed", String(on)); }
        else { todas = !todas; b.setAttribute("aria-pressed", String(todas)); dibujarEstaciones(); }
      }
      if (b.dataset.fichaCapa && capasF[b.dataset.fichaCapa]) {
        const c = capasF[b.dataset.fichaCapa], on = !mapaF.hasLayer(c);
        on ? c.addTo(mapaF) : mapaF.removeLayer(c);
        b.setAttribute("aria-pressed", String(on));
      }
    });
    const cercaRD = est.estaciones.find((e) => e.vivo && e.red === "DR" && e.est === "SDD") || est.estaciones.find((e) => e.vivo);
    if (cercaRD) elegirEstacion(`${cercaRD.red}.${cercaRD.est}`);
    pintarLista();
    const notables = listaNotables(eventos);
    const antillas = (s) => s.lat > 16.5 && s.lat < 21 && s.lon > -75 && s.lon < -63;
    const primero = notables.find((s) => antillas(s) && (s.sentido || s.mag >= 4)) || notables.find((s) => s.sentido || s.mag >= 4.5) || [...notables].sort((a, b) => b.mag - a.mag)[0];
    if (primero) analizar(primero);
  } else pintarLista();
}
