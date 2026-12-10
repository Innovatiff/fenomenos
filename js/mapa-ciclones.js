// Laboratorio Huracanes Caribe: mapa interactivo del trópico.
// Capas: zonas de formación del TWO con su X y flecha de movimiento, ciclones
// activos (cono, trayectoria pasada y pronosticada, avisos costeros, radios de
// viento), invests y trayectorias de la temporada. Funciona igual con los datos
// en vivo del NHC y con los ejemplos del archivo. El estilo (tierra clara, océano
// azul, símbolos, áreas rayadas y ✕) es el de los mapas del TWO de Huracanes Caribe.
import { resumenTormenta } from "./monitores/ciclones.js";
import { cargarTropico, investsEnTexto, investDeZona, renderSituacion, renderTextosTWO, tarjetaCiclon, tarjetaZona, colorRiesgo, kmh, tipoTexto, cercanas, AVISO_COLOR, avisoTexto, simboloSVG, claseTW, PALETA_TW } from "./monitores/tropico.js";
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
const simbolo = (kt, tipo, tam = 34) => icono(simboloSVG(claseTW(kt, tipo), tam), "sim__wrap", tam);
const colorKt = (kt, tipo) => PALETA_TW[claseTW(kt, tipo)];
const PAISES = [
  ["EE. UU.", 34, -88, 1], ["MÉXICO", 24, -102.5, 1], ["CUBA", 21.9, -78.6, 1], ["ÁFRICA", 21, -11, 1], ["VENEZUELA", 7.5, -66, 1], ["COLOMBIA", 5, -73.5, 1],
  ["REP. DOM.", 18.9, -70.4, 2], ["HAITÍ", 19.2, -72.6, 2], ["PUERTO RICO", 18.2, -66.5, 2], ["JAMAICA", 18.1, -77.3, 2],
  ["BAHAMAS", 24.6, -77.2, 2], ["BERMUDAS", 32.3, -64.8, 2], ["GUATEMALA", 15.6, -90.3, 2], ["HONDURAS", 14.9, -86.6, 2], ["NICARAGUA", 12.9, -85, 2],
  ["COSTA RICA", 10, -84.1, 2], ["PANAMÁ", 8.6, -80.3, 2], ["BELICE", 17.2, -88.7, 2], ["CABO VERDE", 15.1, -23.6, 2], ["ANTILLAS MENORES", 15.3, -60.2, 2],
];

// Patrones rayados para las áreas de formación (como en el TWO de Huracanes Caribe).
function patrones() {
  if (document.getElementById("rayados-two")) return;
  const defs = ["#f6d55c", "#ff9845", "#ef4444", "#9ca3af"].map((c) => `<pattern id="rayado-${c.slice(1)}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="${c}" fill-opacity=".2"/><line x1="0" y1="0" x2="0" y2="9" stroke="${c}" stroke-width="2.2" stroke-opacity=".8"/></pattern>`).join("");
  document.body.insertAdjacentHTML("beforeend", `<svg id="rayados-two" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${defs}</defs></svg>`);
}

// Curva suavizada (Catmull-Rom) por la trayectoria pronosticada, coloreada por la intensidad prevista.
function curva(puntos, g) {
  const ll = puntos.map((q) => [q.lat, q.lon]);
  if (ll.length < 2) return;
  const tramo = (i) => {
    const p0 = ll[Math.max(0, i - 1)], p1 = ll[i], p2 = ll[i + 1], p3 = ll[Math.min(ll.length - 1, i + 2)];
    return Array.from({ length: 11 }, (_, k) => { const t = k / 10, t2 = t * t, t3 = t2 * t;
      return [0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)); });
  };
  const tramos = ll.slice(0, -1).map((_, i) => tramo(i));
  tramos.forEach((t) => L.polyline(t, { color: "#071827", weight: 7, opacity: 0.9, interactive: false }).addTo(g));
  tramos.forEach((t, i) => L.polyline(t, { color: colorKt(puntos[i + 1].kt, puntos[i + 1].tipo), weight: 3.5, opacity: 1, interactive: false }).addTo(g));
  const ult = tramos.at(-1), [a, b] = [ult.at(-3), ult.at(-1)];
  const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  L.marker(b, { icon: icono(`<span class="flecha" style="--c:${colorKt(puntos.at(-1).kt, puntos.at(-1).tipo)};transform:rotate(${ang}deg)"></span>`, "flecha__wrap", 20), interactive: false }).addTo(g);
}

function flecha(coords, color) {
  const g = L.layerGroup();
  const ll = coords.map(([x, y]) => [y, x]);
  L.polyline(ll, { color: "#071827", weight: 6, opacity: 0.85, interactive: false }).addTo(g);
  L.polyline(ll, { color, weight: 3, opacity: 1, interactive: false }).addTo(g);
  if (ll.length > 1) {
    const [a, b] = [ll.at(-2), ll.at(-1)];
    const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    L.marker(b, { icon: icono(`<span class="flecha" style="--c:${color};transform:rotate(${ang}deg)"></span>`, "flecha__wrap", 18), interactive: false }).addTo(g);
  }
  return g;
}

function dibujarZonas(s) {
  const g = L.layerGroup();
  patrones();
  for (const z of s.zonas || []) {
    const c7 = colorRiesgo(z.p7), c2 = colorRiesgo(z.p2);
    const inv = investDeZona(z, s.invests);
    const popup = tarjetaZona(z, s.invests).replace(/<p class="tc__links">[\s\S]*?<\/p>/, "");
    const poly = L.geoJSON(z.poligono, { style: { color: c7, weight: 1.5, opacity: 0.85, fillColor: `url(#rayado-${c7.slice(1)})`, fillOpacity: 1 } }).bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).addTo(g);
    const lim = poly.getBounds();
    L.tooltip({ permanent: true, direction: "bottom", offset: [0, 4], className: "two__etiqueta", interactive: false })
      .setLatLng([lim.getSouth(), lim.getCenter().lng]).setContent(`${inv ? `${esc(inv.id)} · ` : `ÁREA ${esc(z.area)} · `}${z.p2} % / 2 días · ${z.p7} % / 7 días`).addTo(g);
    let foco = poly;
    if (z.movimiento) flecha(z.movimiento.coordinates, c2).addTo(g);
    if (z.x) {
      foco = L.marker(z.x, { icon: icono(simboloSVG(inv ? "INVEST" : "X", 34, c2), "xmark__wrap", 34), keyboard: true, zIndexOffset: 800, title: `${inv ? `Invest ${inv.id}` : "Perturbación"}: ${z.p2} % en 2 días, ${z.p7} % en 7 días` }).bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).addTo(g);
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
    if (c.cono) L.geoJSON(c.cono, { style: { color: "#ffffff", weight: 1.2, dashArray: "4 4", fillColor: "#ffffff", fillOpacity: 0.1 }, interactive: false }).addTo(g);
    for (const r of [...(c.radios || [])].sort((a, b) => a.kt - b.kt)) {
      L.geoJSON(r.geometria, { style: { color: RADIO_COLOR[r.kt] || "#fff", weight: 1, fillColor: RADIO_COLOR[r.kt] || "#fff", fillOpacity: 0.18 } })
        .bindTooltip(`Vientos de ${kmh(r.kt)} km/h o más (${r.kt} nudos)`, { sticky: true }).addTo(radiosG);
    }
    for (const a of c.avisos || []) {
      L.geoJSON(a.geometria, { style: { color: AVISO_COLOR[a.tipo] || "#fff", weight: 6, opacity: 0.95, lineCap: "round" } }).bindTooltip(avisoTexto(a.tipo), { sticky: true }).addTo(g);
    }
    const p = c.pasado || [];
    for (let i = 1; i < p.length; i++) {
      L.polyline([[p[i - 1][1], p[i - 1][2]], [p[i][1], p[i][2]]], { color: colorKt(p[i - 1][3] || 0, p[i - 1][5]), weight: 2.5, opacity: 0.85, dashArray: "1 5", lineCap: "round" })
        .bindTooltip(`${esc(horaRD(Date.parse(p[i - 1][0])))}: ${kmh(p[i - 1][3])} km/h`, { sticky: true }).addTo(g);
    }
    const pron = c.pronostico || [];
    curva(pron, g);
    for (const q of pron.slice(1)) {
      L.circleMarker([q.lat, q.lon], { radius: 4, color: "#071827", weight: 1.5, fillColor: colorKt(q.kt, q.tipo), fillOpacity: 1 })
        .bindTooltip(`+${q.tau} h · ${esc(tipoTexto(q.tipo, q.kt))}, ${kmh(q.kt)} km/h<br>${esc(cercanas(q.lat, q.lon, 1)[0] || "")}`).addTo(g);
    }
    const centro = L.marker([c.lat, c.lon], { icon: simbolo(c.kt, c.clase === "PC" ? "PC" : "", 40), zIndexOffset: 1000, title: c.nombre })
      .bindPopup(`<div class="pop">${tarjetaCiclon(c).replace(/<p class="tc__links">[\s\S]*?<\/p>/, "")}${pronosticoTabla(c)}<p class="tc__links">${c.enlaces?.publico ? `<a href="${esc(c.enlaces.publico)}" target="_blank" rel="noopener">Boletín del NHC ↗</a>` : ""}</p></div>`, { maxWidth: 340, maxHeight: 340 })
      .bindTooltip(`<strong>${esc(c.nombre)}</strong>`, { permanent: true, direction: "top", offset: [0, -16], className: "sim__nombre" }).addTo(g);
    const cerca = [[c.lat, c.lon], ...pron.filter((q) => q.tau <= 72).map((q) => [q.lat, q.lon]), ...p.slice(-6).map((q) => [q[1], q[2]])];
    focos[c.id] = { capa: centro, limites: L.latLngBounds(cerca) };
  }
  for (const i of s.invests || []) {
    if (!Number.isFinite(i.lat)) continue;
    if (i.pasado?.length > 1) L.polyline(i.pasado.map((q) => [q[1], q[2]]), { color: "#b9becc", weight: 2, dashArray: "2 4" }).addTo(g);
    L.marker([i.lat, i.lon], { icon: icono(simboloSVG("INVEST", 30, "#9ca3af"), "xmark__wrap", 30), title: `Invest ${i.id}` })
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
      L.polyline([[a[1], a[2]], [b[1], b[2]]], { color: colorKt(a[3] || 0, a[5]), weight: 2.5, opacity: 0.85 }).bindPopup(popup).addTo(g);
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
  fetch("/data/mapa-base-atlantico.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#7f919e", weight: 0.7, fillColor: "#e5e7e9", fillOpacity: 1 } }).addTo(mapa)).catch(() => {});
  mapa.createPane("paises").style.zIndex = 390;
  mapa.getPane("paises").style.pointerEvents = "none";
  for (const [n, lat, lon, nivelZoom] of PAISES) L.marker([lat, lon], { pane: "paises", interactive: false, icon: L.divIcon({ className: `two__pais two__pais--${nivelZoom}`, html: `<span>${esc(n)}</span>`, iconSize: [0, 0] }) }).addTo(mapa);
  const zoomClase = () => raiz.querySelector(".mapa__lienzo").classList.toggle("mapa--cerca", mapa.getZoom() >= 5.5);
  mapa.on("zoomend", zoomClase); zoomClase();
  const ley = raiz.querySelector("[data-mapa-leyenda]");
  if (ley) ley.innerHTML = `<span class="two__ley"><b>Intensidad</b> · símbolo: actual / línea: pronosticada</span>`
    + [["TD", "Depresión"], ["TS", "Tormenta"], ["C1", "C1"], ["C2", "C2"], ["C3", "C3"], ["C4", "C4"], ["C5", "C5"], ["POST", "Postropical"]].map(([k, n]) => `<span class="two__sim">${simboloSVG(k, 22)}${n}</span>`).join("")
    + `<span class="two__ley"><b>Formación</b> · ✕: probabilidad en 2 días / sombreado: en 7 días</span>`
    + `<span class="two__sim">${simboloSVG("X", 22)}Perturbación</span><span class="two__sim">${simboloSVG("INVEST", 22)}Invest</span>`
    + [["#f6d55c", "Baja (0–30 %)"], ["#ff9845", "Media (40–60 %)"], ["#ef4444", "Alta (70–100 %)"]].map(([c, n]) => `<span class="ley__l" style="--c:${c}">${n}</span>`).join("")
    + `<span class="two__ley"><b>Avisos</b></span>`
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
