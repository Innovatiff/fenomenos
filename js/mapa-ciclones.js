// Laboratorio Huracanes Caribe: mapa interactivo del trópico.
// Capas: zonas de formación del TWO con su X y flecha de movimiento, ciclones
// activos (cono, trayectoria pasada y pronosticada, avisos costeros, radios de
// viento), invests y trayectorias de la temporada. Funciona igual con los datos
// en vivo del NHC y con los ejemplos del archivo.
import { nivel, NIVELES, resumenTormenta } from "./monitores/ciclones.js";
import { cargarTropico, investsEnTexto, renderSituacion, renderTextosTWO, tarjetaCiclon, tarjetaZona, colorRiesgo, kmh, tipoTexto, cercanas, AVISO_COLOR, avisoTexto } from "./monitores/tropico.js";
import { esc, horaRD } from "./monitores/comun.js";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
const VISTAS = { atlantico: [[5, -100], [45, -15]], caribe: [[8, -90], [27, -58]], pacifico: [[5, -125], [28, -85]] };
const RADIO_COLOR = { 34: "#ffd166", 50: "#ff9845", 64: "#ff4d6d" };
let L, mapa, capas = {}, temporada, focos = {}, ejemplos = null, actual = null;

function cargarLeaflet() {
  if (window.L) return Promise.resolve();
  const css = document.createElement("link");
  css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css";
  document.head.append(css);
  return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = LEAFLET + "leaflet.js"; s.onload = ok; s.onerror = mal; document.head.append(s); });
}

const icono = (html, clase, tam = 28) => L.divIcon({ className: clase, html, iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2] });
const simbolo = (kt, clase, tam = 30) => {
  const n = nivel(kt);
  const cat = n.clave.startsWith("h") ? n.clave.slice(1) : n.clave === "ts" ? "T" : n.clave === "td" ? "D" : "";
  const hur = n.clave.startsWith("h") || ["HU", "MH"].includes(clase);
  return icono(`<span class="sim${hur ? " sim--hur" : ""}" style="--c:${n.color}"><b>${cat}</b></span>`, "sim__wrap", tam);
};

function flecha(coords, color) {
  const g = L.layerGroup();
  const ll = coords.map(([x, y]) => [y, x]);
  L.polyline(ll, { color, weight: 3, opacity: 0.95 }).addTo(g);
  if (ll.length > 1) {
    const [a, b] = [ll.at(-2), ll.at(-1)];
    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    L.marker(b, { icon: icono(`<span class="flecha" style="--c:${color};transform:rotate(${ang}deg)"></span>`, "flecha__wrap", 18), interactive: false }).addTo(g);
  }
  return g;
}

function dibujarZonas(s) {
  const g = L.layerGroup();
  for (const z of s.zonas || []) {
    const color = colorRiesgo(z.p7);
    const popup = tarjetaZona(z, s.invests).replace(/<p class="tc__links">[\s\S]*?<\/p>/, "");
    const poly = L.geoJSON(z.poligono, { style: { color, weight: 2, dashArray: "6 4", fillColor: color, fillOpacity: 0.16 } }).bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).addTo(g);
    let foco = poly;
    if (z.movimiento) flecha(z.movimiento.coordinates, color).addTo(g);
    if (z.x) {
      foco = L.marker(z.x, { icon: icono(`<span class="xmark" style="--c:${color}">✕</span>`, "xmark__wrap", 30), keyboard: true, title: `Zona ${z.p7} % en 7 días` }).bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).addTo(g);
    }
    focos[`zona-${z.cuenca}-${z.area}`] = { capa: foco, limites: poly.getBounds() };
  }
  return g;
}

function pronosticoTabla(c) {
  const filas = (c.pronostico || []).map((p) => `<tr><td>${esc(p.tau ? `+${p.tau} h` : "Ahora")}</td><td>${esc(tipoTexto(p.tipo, p.kt))}</td><td>${kmh(p.kt)} km/h</td></tr>`).join("");
  return filas ? `<table class="pop__tabla"><thead><tr><th>Plazo</th><th>Tipo</th><th>Viento</th></tr></thead><tbody>${filas}</tbody></table>` : "";
}

function dibujarCiclones(s) {
  const g = L.layerGroup(), radiosG = L.layerGroup();
  for (const c of s.ciclones || []) {
    if (c.cono) L.geoJSON(c.cono, { style: { color: "#ffffff", weight: 1.5, fillColor: "#ffffff", fillOpacity: 0.14 }, interactive: false }).addTo(g);
    for (const r of [...(c.radios || [])].sort((a, b) => a.kt - b.kt)) {
      L.geoJSON(r.geometria, { style: { color: RADIO_COLOR[r.kt] || "#fff", weight: 1, fillColor: RADIO_COLOR[r.kt] || "#fff", fillOpacity: 0.18 } })
        .bindTooltip(`Vientos de ${kmh(r.kt)} km/h o más (${r.kt} nudos)`, { sticky: true }).addTo(radiosG);
    }
    for (const a of c.avisos || []) {
      L.geoJSON(a.geometria, { style: { color: AVISO_COLOR[a.tipo] || "#fff", weight: 6, opacity: 0.95, lineCap: "round" } }).bindTooltip(avisoTexto(a.tipo), { sticky: true }).addTo(g);
    }
    const p = c.pasado || [];
    for (let i = 1; i < p.length; i++) {
      L.polyline([[p[i - 1][1], p[i - 1][2]], [p[i][1], p[i][2]]], { color: nivel(p[i - 1][3] || 0, p[i - 1][5]).color, weight: 3, opacity: 0.9 })
        .bindTooltip(`${esc(horaRD(Date.parse(p[i - 1][0])))}: ${kmh(p[i - 1][3])} km/h`, { sticky: true }).addTo(g);
    }
    const pron = c.pronostico || [];
    if (pron.length > 1) L.polyline(pron.map((q) => [q.lat, q.lon]), { color: "#ffffff", weight: 2, dashArray: "5 5", opacity: 0.9, interactive: false }).addTo(g);
    for (const q of pron.slice(1)) {
      L.marker([q.lat, q.lon], { icon: simbolo(q.kt, q.tipo, 20) })
        .bindTooltip(`+${q.tau} h · ${esc(tipoTexto(q.tipo, q.kt))}, ${kmh(q.kt)} km/h<br>${esc(cercanas(q.lat, q.lon, 1)[0] || "")}`).addTo(g);
    }
    const centro = L.marker([c.lat, c.lon], { icon: simbolo(c.kt, c.clase, 38), zIndexOffset: 1000, title: c.nombre })
      .bindPopup(`<div class="pop">${tarjetaCiclon(c).replace(/<p class="tc__links">[\s\S]*?<\/p>/, "")}${pronosticoTabla(c)}<p class="tc__links">${c.enlaces?.publico ? `<a href="${esc(c.enlaces.publico)}" target="_blank" rel="noopener">Boletín del NHC ↗</a>` : ""}</p></div>`, { maxWidth: 340, maxHeight: 340 })
      .bindTooltip(`<strong>${esc(c.nombre)}</strong>`, { permanent: true, direction: "right", offset: [18, 0], className: "sim__nombre" }).addTo(g);
    const cerca = [[c.lat, c.lon], ...pron.filter((q) => q.tau <= 72).map((q) => [q.lat, q.lon]), ...p.slice(-6).map((q) => [q[1], q[2]])];
    focos[c.id] = { capa: centro, limites: L.latLngBounds(cerca) };
  }
  for (const i of s.invests || []) {
    if (!Number.isFinite(i.lat)) continue;
    if (i.pasado?.length > 1) L.polyline(i.pasado.map((q) => [q[1], q[2]]), { color: "#b9becc", weight: 2, dashArray: "2 4" }).addTo(g);
    L.marker([i.lat, i.lon], { icon: icono(`<span class="xmark xmark--invest">✕</span>`, "xmark__wrap", 26), title: `Invest ${i.id}` })
      .bindPopup(`<strong>Invest ${esc(i.id)}</strong><br>${kmh(i.kt)} km/h · ${esc(i.pres)} hPa<br>${esc(cercanas(i.lat, i.lon, 1)[0] || "")}<br><small>Posición del ${esc(horaRD(Date.parse(i.hora)))} (RD y PR)</small>`).addTo(g);
  }
  return { ciclones: g, radios: radiosG };
}

function capaTemporada(datos) {
  const g = L.layerGroup();
  for (const t of datos.tormentas) {
    const r = resumenTormenta(t);
    const popup = `<strong>${esc(t.nombre)}</strong> (${datos.temporada})<br>Máximo: ${esc(r.nivel.nombre)}, ${r.kmh} km/h${r.pres ? `, ${r.pres} hPa` : ""}<br>${esc(horaRD(Date.parse(r.inicio)))} – ${esc(horaRD(Date.parse(r.fin)))}`;
    for (let i = 1; i < t.puntos.length; i++) {
      const a = t.puntos[i - 1], b = t.puntos[i];
      L.polyline([[a[1], a[2]], [b[1], b[2]]], { color: nivel(a[3] || 0, a[5]).color, weight: 2.5, opacity: 0.75 }).bindPopup(popup).addTo(g);
    }
    L.marker([t.puntos[0][1], t.puntos[0][2]], { icon: L.divIcon({ className: "ciclon__nombre", html: esc(t.nombre), iconSize: null }), interactive: false }).addTo(g);
  }
  return g;
}

function pintarTextos(s) {
  const caja = document.querySelector("[data-tropico]");
  if (caja) caja.innerHTML = renderSituacion(s);
  const two = document.querySelector("[data-two-textos]");
  if (two) two.innerHTML = renderTextosTWO(s.textos);
}

function mostrar(s, raiz) {
  actual = s;
  for (const k of ["zonas", "ciclones", "radios"]) if (capas[k]) mapa.removeLayer(capas[k]);
  focos = {};
  capas.zonas = dibujarZonas(s);
  const c = dibujarCiclones(s);
  capas.ciclones = c.ciclones; capas.radios = c.radios;
  for (const k of ["zonas", "radios", "ciclones"]) {
    const b = raiz.querySelector(`[data-capa="${k}"]`);
    if (!b || b.getAttribute("aria-pressed") !== "false") capas[k].addTo(mapa);
  }
  const hay = (s.ciclones || []).length + (s.zonas || []).length > 0;
  const btnT = raiz.querySelector('[data-capa="temporada"]');
  if (!s.vivo || hay) { if (mapa.hasLayer(temporada)) mapa.removeLayer(temporada); btnT?.setAttribute("aria-pressed", "false"); }
  else if (btnT?.getAttribute("aria-pressed") !== "false") { temporada.addTo(mapa); btnT?.setAttribute("aria-pressed", "true"); }
  const estado = raiz.querySelector("[data-mapa-estado]");
  const banda = raiz.querySelector("[data-mapa-archivo]");
  if (banda) { banda.hidden = s.vivo; banda.textContent = s.vivo ? "" : `Archivo · no vigente · ${s.titulo} (${horaRD(Date.parse(s.fecha))}, RD y PR)`; }
  if (estado) {
    estado.textContent = !s.vivo ? s.nota
      : hay ? `Datos del NHC consultados el ${horaRD(Date.now())} (RD y PR). Toca un ciclón o una ✕ para ver su ficha.`
      : "Ahora no hay ciclones activos ni zonas de formación. Se muestran las trayectorias de la temporada 2026; para ver cómo luce el laboratorio con actividad, abre un ejemplo del archivo.";
  }
  pintarTextos(s);
  const primero = (s.ciclones || [])[0]?.id || ((s.zonas || [])[0] && `zona-${s.zonas[0].cuenca}-${s.zonas[0].area}`);
  if (!s.vivo && primero) enfocar(primero, false);
}

function enfocar(id, abrir = true) {
  const f = focos[id];
  if (!f) return;
  if (f.limites?.isValid?.()) mapa.fitBounds(f.limites.pad(0.35), { maxZoom: 6 });
  else if (f.capa.getLatLng) mapa.setView(f.capa.getLatLng(), 5);
  if (abrir) setTimeout(() => f.capa.openPopup?.(), 350);
}

export async function iniciarMapaCiclones(raiz) {
  await cargarLeaflet();
  L = window.L;
  mapa = L.map(raiz.querySelector(".mapa__lienzo"), { zoomSnap: 0.5, minZoom: 3.5, maxZoom: 9, maxBounds: [[-12, -122], [58, 5]], maxBoundsViscosity: 0.8, scrollWheelZoom: false }).fitBounds(VISTAS.atlantico);
  mapa.createPane("base").style.zIndex = 300;
  mapa.attributionControl.addAttribution("Mapa base: Natural Earth · NHC/NOAA · Temporada: IBTrACS");
  mapa.on("focus", () => mapa.scrollWheelZoom.enable());
  mapa.on("blur", () => mapa.scrollWheelZoom.disable());
  fetch("/data/mapa-base-atlantico.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#56628a", weight: 0.8, fillColor: "#1a2444", fillOpacity: 1 } }).addTo(mapa)).catch(() => {});
  const ley = raiz.querySelector("[data-mapa-leyenda]");
  if (ley) ley.innerHTML = NIVELES.map(([, n, c]) => `<span style="--c:${c}">${n}</span>`).join("")
    + `<span class="ley__x" style="--c:#ffd166">✕ baja</span><span class="ley__x" style="--c:#ff9845">✕ media</span><span class="ley__x" style="--c:#ff4d6d">✕ alta</span>`
    + `<span class="ley__l" style="--c:${AVISO_COLOR.HWR}">Aviso de huracán</span><span class="ley__l" style="--c:${AVISO_COLOR.HWA}">Vigilancia de huracán</span><span class="ley__l" style="--c:${AVISO_COLOR.TWR}">Aviso de tormenta</span><span class="ley__l" style="--c:${AVISO_COLOR.TWA}">Vigilancia de tormenta</span>`;
  try { temporada = capaTemporada(await fetch("/data/temporada-2026-atlantico.json").then((r) => r.json())); } catch (_) { temporada = L.layerGroup(); }

  let vivo;
  try { vivo = await cargarTropico(); } catch (_) {
    vivo = { vivo: true, zonas: [], ciclones: [], invests: [], textos: {} };
    const e = raiz.querySelector("[data-mapa-estado]");
    if (e) e.textContent = "No se pudo consultar el NHC ahora mismo; vuelve a intentarlo en unos minutos.";
  }
  mostrar(vivo, raiz);

  raiz.closest("main").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mapa], [data-capa], [data-momento], [data-ver]");
    if (!b) return;
    if (b.dataset.ver) { raiz.scrollIntoView({ behavior: "smooth", block: "start" }); enfocar(b.dataset.ver); return; }
    if (b.dataset.mapa?.startsWith("vista:")) {
      mapa.fitBounds(VISTAS[b.dataset.mapa.slice(6)]);
      raiz.querySelectorAll('[data-mapa^="vista:"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }
    if (b.dataset.capa) {
      const capa = b.dataset.capa === "temporada" ? temporada : capas[b.dataset.capa];
      if (!capa) return;
      mapa.hasLayer(capa) ? mapa.removeLayer(capa) : capa.addTo(mapa);
      b.setAttribute("aria-pressed", String(mapa.hasLayer(capa)));
    }
    if (b.dataset.momento) {
      raiz.querySelectorAll("[data-momento]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (b.dataset.momento === "ahora") { mapa.fitBounds(VISTAS.atlantico); mostrar(vivo, raiz); return; }
      ejemplos ||= await fetch("/data/tropico-ejemplos.json").then((r) => r.json());
      const ej = ejemplos.ejemplos.find((x) => x.clave === b.dataset.momento);
      if (ej) mostrar({ ...ej, vivo: false, invests: [...(ej.invests || []), ...investsEnTexto(ej.textos)] }, raiz);
    }
  });
}
