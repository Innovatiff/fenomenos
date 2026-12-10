// Laboratorio Huracanes Caribe: mapa interactivo del trópico.
// Capas: zonas de formación del TWO con su X y flecha de movimiento, ciclones
// activos (cono, trayectoria pasada y pronosticada, avisos costeros, radios de
// viento), invests y trayectorias de la temporada. Funciona igual con los datos
// en vivo del NHC y con los ejemplos del archivo. El estilo (tierra clara, océano
// azul, provincias, capitales, «L» de la baja con su trayectoria, panel de datos) es el
// de los mapas estáticos de Huracanes Caribe, ahora interactivo.
import { resumenTormenta } from "./monitores/ciclones.js";
import { cargarTropico, investsEnTexto, investDeZona, renderSituacion, renderTextosTWO, tarjetaCiclon, tarjetaZona, colorRiesgo, kmh, tipoTexto, cercanas, AVISO_COLOR, avisoTexto, simboloSVG, claseTW, PALETA_TW, rumboTexto } from "./monitores/tropico.js";
import { esc, horaRD } from "./monitores/comun.js";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
const VISTAS = { atlantico: [[5, -100], [45, -15]], caribe: [[8, -90], [27, -58]], pacifico: [[5, -125], [28, -85]] };
const RADIO_COLOR = { 34: "#ffd166", 50: "#ff9845", 64: "#ff4d6d" };
let L, mapa, capas = {}, temporada, focos = {}, ejemplos = null, actual = null, panelCaja = null, fechaCaja = null, leyCaja = null;
const CAPITALES = [["Guatemala", 14.63, -90.51], ["Tegucigalpa", 14.07, -87.19], ["San Salvador", 13.69, -89.19], ["Managua", 12.11, -86.24], ["San José", 9.93, -84.08],
  ["Panamá", 8.98, -79.52], ["Belmopán", 17.25, -88.77], ["Ciudad de México", 19.43, -99.13], ["La Habana", 23.11, -82.37], ["Kingston", 17.97, -76.79],
  ["Puerto Príncipe", 18.54, -72.34], ["Santo Domingo", 18.47, -69.89], ["San Juan", 18.47, -66.1], ["Nasáu", 25.05, -77.35], ["Caracas", 10.48, -66.9],
  ["Bogotá", 4.71, -74.07], ["Miami", 25.76, -80.19], ["Mérida", 20.97, -89.62], ["Acapulco", 16.85, -99.82]];
const MARES = [["OCÉANO PACÍFICO", 11, -101], ["MAR CARIBE", 14.6, -75.5], ["OCÉANO ATLÁNTICO", 29, -55], ["GOLFO DE MÉXICO", 25.3, -90.5]];
const TIPO_INVEST = { LO: "Baja", DB: "Perturbación", WV: "Onda tropical" };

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

function invests(s) {
  // Une los invests con posición (ATCF) y los que solo nombra el texto del TWO.
  const m = new Map();
  for (const i of s.invests || []) { const prev = m.get(i.id); if (!prev || (!Number.isFinite(prev.lat) && Number.isFinite(i.lat))) m.set(i.id, { ...prev, ...i }); }
  return [...m.values()];
}

function dibujarZonas(s) {
  const g = L.layerGroup();
  const lista = invests(s);
  for (const z of s.zonas || []) {
    const c7 = colorRiesgo(z.p7), c2 = colorRiesgo(z.p2);
    const inv = investDeZona(z, lista);
    const id = `zona-${z.cuenca}-${z.area}`;
    const popup = tarjetaZona(z, lista).replace(/<p class="tc__links">[\s\S]*?<\/p>/, "");
    const poly = L.geoJSON(z.poligono, { style: { color: c7, weight: 1.5, opacity: 0.7, fillColor: c7, fillOpacity: 0.3 } }).bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).addTo(g);
    poly.on("click", () => panel({ zona: z, inv }));
    const lim = poly.getBounds();
    L.tooltip({ permanent: true, direction: "center", className: "two__zona", interactive: false }).setLatLng([lim.getSouth() + (lim.getNorth() - lim.getSouth()) * 0.55, lim.getWest() + (lim.getEast() - lim.getWest()) * 0.3]).setContent("Zona de posible<br>formación (NHC)").addTo(g);
    let foco = poly;
    if (z.movimiento) flecha(z.movimiento.coordinates, c2).addTo(g);
    const conPosicion = inv && Number.isFinite(inv.lat);
    if (z.x && !conPosicion) {
      foco = (inv ? marcaBaja(z.x, inv, c2) : L.marker(z.x, { icon: icono(simboloSVG("X", 34, c2), "xmark__wrap", 34), keyboard: true, zIndexOffset: 800, title: `Perturbación: ${z.p2} % en 2 días, ${z.p7} % en 7 días` }))
        .bindPopup(popup, { maxWidth: 320, maxHeight: 340 }).on("click", () => panel({ zona: z, inv })).addTo(g);
    }
    focos[id] = { capa: foco, limites: lim, panel: { zona: z, inv } };
    if (inv) focos[`invest-${inv.id}`] = focos[id];
  }
  return g;
}

// «L» de la baja (o del invest) con su identificador, como en los mapas de Huracanes Caribe.
function marcaBaja(latlng, inv, color = "#f6d55c") {
  const letra = inv.tipo === "DB" ? "✕" : inv.tipo === "WV" ? "W" : "L";
  return L.marker(latlng, { icon: icono(`<span class="baja" style="--c:${color}">${letra}</span>`, "baja__wrap", 40), keyboard: true, zIndexOffset: 900, title: `${TIPO_INVEST[inv.tipo] || "Invest"} ${inv.id}` })
    .bindTooltip(esc(inv.id), { permanent: true, direction: "top", offset: [-22, -18], className: "baja__id" });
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
      .bindTooltip(`<strong>${esc(c.nombre)}</strong>`, { permanent: true, direction: "top", offset: [0, -16], className: "sim__nombre" }).on("click", () => panel({ ciclon: c })).addTo(g);
    const cerca = [[c.lat, c.lon], ...pron.filter((q) => q.tau <= 72).map((q) => [q.lat, q.lon]), ...p.slice(-6).map((q) => [q[1], q[2]])];
    focos[c.id] = { capa: centro, limites: L.latLngBounds(cerca), panel: { ciclon: c } };
  }
  for (const i of invests(s)) {
    if (!Number.isFinite(i.lat)) continue;
    const z = (s.zonas || []).find((q) => investDeZona(q, [i]));
    const pas = (i.pasado || []).map((q) => [q[1], q[2]]);
    if (pas.length > 1) {
      L.polyline(pas, { color: "#071827", weight: 5, opacity: 0.8, interactive: false }).addTo(g);
      L.polyline(pas, { color: "#ffffff", weight: 2.5, dashArray: "7 6", interactive: false }).addTo(g);
      i.pasado.slice(0, -1).forEach((q) => L.circleMarker([q[1], q[2]], { radius: 4, color: "#ffffff", weight: 2, fillColor: "#0f2a47", fillOpacity: 1 })
        .bindTooltip(`${esc(horaRD(Date.parse(q[0])))} (RD)${q[3] ? ` · ${kmh(q[3])} km/h` : ""}`).addTo(g));
    }
    const datos = Number.isFinite(i.kt) && i.kt ? `${kmh(i.kt)} km/h (${i.kt} kt)${i.pres ? ` · ${esc(i.pres)} hPa` : ""}<br>` : "";
    const m = marcaBaja([i.lat, i.lon], i, z ? colorRiesgo(z.p2) : "#9ca3af")
      .bindPopup(`<strong>${esc(TIPO_INVEST[i.tipo] || "Invest")} ${esc(i.id)}</strong><br>${datos}${esc(cercanas(i.lat, i.lon, 1)[0] || "")}<br><small>Posición del ${esc(horaRD(Date.parse(i.hora)))} (RD y PR)${i.fuente_pasado ? `. Trayectoria: ${esc(i.fuente_pasado)}` : ""}.</small>${z ? `<br>Formación: ${z.p2} % en 48 h · ${z.p7} % en 7 días` : ""}`)
      .on("click", () => panel(z ? { zona: z, inv: i } : { inv: i })).addTo(g);
    focos[`invest-${i.id}`] = { capa: m, limites: L.latLngBounds([[i.lat, i.lon], ...pas, ...(z ? [z.x].filter(Boolean) : [])]), panel: z ? { zona: z, inv: i } : { inv: i } };
    if (z) focos[`zona-${z.cuenca}-${z.area}`] = { ...focos[`invest-${i.id}`], limites: L.geoJSON(z.poligono).getBounds().extend(L.latLngBounds(pas.length ? pas : [[i.lat, i.lon]])) };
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

// Panel de datos arriba a la derecha (como el recuadro «BAJA EP96 · 30 %»).
function panel(sel) {
  if (!panelCaja) return;
  if (!sel) { panelCaja.hidden = true; return; }
  panelCaja.hidden = false;
  if (sel.ciclon) {
    const c = sel.ciclon, cls = claseTW(c.kt, c.clase === "PC" ? "PC" : "");
    panelCaja.innerHTML = `<p class="two__panel-t">${esc(tipoTexto(c.clase, c.kt).replace(/ \(.*\)/, ""))} ${esc(c.nombre)}</p><p class="two__panel-n" style="color:${PALETA_TW[cls]}">${kmh(c.kt)}<small> km/h</small></p>
<p>${cls.startsWith("C") ? `Categoría ${cls.slice(1)} · ` : ""}${esc(c.pres)} hPa</p>${Number.isFinite(c.dir) ? `<p>Hacia el ${esc(rumboTexto(c.dir))}${c.vel_kmh ? ` a ${c.vel_kmh} km/h` : ""}</p>` : ""}`;
    return;
  }
  const z = sel.zona, i = sel.inv;
  const titulo = i ? `${TIPO_INVEST[i.tipo] || "Invest"} ${i.id}` : "Perturbación";
  const viento = i && Number.isFinite(i.kt) && i.kt ? `<p>${i.kt} kt · ${i.pres ? `${esc(i.pres)} mb` : ""}</p>` : "";
  panelCaja.innerHTML = z ? `<p class="two__panel-t">${esc(titulo)}</p><p class="two__panel-n" style="color:${colorRiesgo(z.p7)}">${z.p7}%</p><p>de formación</p>
<p>${z.p2 === z.p7 ? "48 h · 7 días" : `48 h: ${z.p2} % · 7 días: ${z.p7} %`}</p>${viento}` : `<p class="two__panel-t">${esc(titulo)}</p>${viento}<p>Sin zona de formación asignada</p>`;
}

function leyenda(s) {
  if (!leyCaja) return;
  const filas = [];
  const inv = invests(s).filter((i) => Number.isFinite(i.lat));
  if (inv.length) filas.push(`<li><span class="baja baja--mini">L</span>Posición ${esc(inv.map((i) => i.id).join(", "))}</li>`);
  if ((s.zonas || []).some((z) => z.x && !investDeZona(z, inv))) filas.push(`<li>${simboloSVG("X", 20)}Perturbación</li>`);
  if ((s.zonas || []).length) filas.push(`<li><i class="ley__zona" style="--c:${colorRiesgo(Math.max(...s.zonas.map((z) => z.p7)))}"></i>Zona de posible formación (NHC)</li>`);
  if (inv.some((i) => i.pasado?.length > 1)) filas.push(`<li><i class="ley__tray"></i>Trayectoria</li>`);
  for (const c of s.ciclones || []) {
    filas.push(`<li>${simboloSVG(claseTW(c.kt, c.clase === "PC" ? "PC" : ""), 20)}${esc(c.nombre)}</li>`);
    if (c.cono) filas.push(`<li><i class="ley__cono"></i>Cono de pronóstico</li>`);
  }
  leyCaja.innerHTML = filas.length ? `<ul>${filas.join("")}</ul>` : "";
  leyCaja.hidden = !filas.length;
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
      : hay ? `Datos del NHC consultados el ${horaRD(Date.now())} (RD y PR). Toca un ciclón, una «L» o una ✕ para ver su ficha.`
      : "Ahora no hay ciclones activos ni zonas de formación. Se muestran las trayectorias de la temporada 2026; para ver cómo luce el laboratorio con actividad, abre un ejemplo del archivo.";
  }
  pintarTextos(s);
  leyenda(s);
  if (fechaCaja) { const f = Date.parse(s.fecha); fechaCaja.hidden = !Number.isFinite(f); if (Number.isFinite(f)) fechaCaja.innerHTML = esc(horaRD(f).replace(/^\S+ /, "")).replace(/,? (\d+:\d+)/, "<br>$1") + " (RD)"; }
  const zonaTop = [...(s.zonas || [])].sort((a, b) => b.p7 - a.p7)[0];
  const primero = (s.ciclones || [])[0]?.id || (zonaTop && `zona-${zonaTop.cuenca}-${zonaTop.area}`);
  panel(primero ? focos[primero]?.panel : null);
  if (!s.vivo && primero) enfocar(primero, false);
}

function enfocar(id, abrir = true) {
  const f = focos[id];
  if (!f) return;
  if (f.limites?.isValid?.()) mapa.fitBounds(f.limites.pad(0.35), { maxZoom: 6 });
  else if (f.capa.getLatLng) mapa.setView(f.capa.getLatLng(), 5);
  if (f.panel) panel(f.panel);
  if (abrir) setTimeout(() => f.capa.openPopup?.(), 350);
}

export async function iniciarMapaCiclones(raiz) {
  await cargarLeaflet();
  L = window.L;
  mapa = L.map(raiz.querySelector(".mapa__lienzo"), { zoomSnap: 0.5, minZoom: 3.5, maxZoom: 9, maxBounds: [[-12, -122], [58, 5]], maxBoundsViscosity: 0.8, scrollWheelZoom: false, zoomControl: false }).fitBounds(VISTAS.atlantico);
  L.control.zoom({ position: "bottomright" }).addTo(mapa);
  mapa.createPane("base").style.zIndex = 300;
  mapa.attributionControl.addAttribution("Mapa base: Natural Earth · NHC/NOAA · Temporada: IBTrACS");
  mapa.on("focus", () => mapa.scrollWheelZoom.enable());
  mapa.on("blur", () => mapa.scrollWheelZoom.disable());
  fetch("/data/mapa-base-atlantico.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#123a5c", weight: 0.6, fillColor: "#c9c2b4", fillOpacity: 1 } }).addTo(mapa)).catch(() => {});
  mapa.createPane("provincias").style.zIndex = 305;
  mapa.getPane("provincias").style.pointerEvents = "none";
  fetch("/data/mapa-provincias-americas.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "provincias", interactive: false, style: { color: "#ffffff", weight: 0.6, opacity: 0.75 } }).addTo(mapa)).catch(() => {});
  mapa.createPane("paises").style.zIndex = 390;
  mapa.getPane("paises").style.pointerEvents = "none";
  for (const [n, lat, lon, nivelZoom] of PAISES) L.marker([lat, lon], { pane: "paises", interactive: false, icon: L.divIcon({ className: `two__pais two__pais--${nivelZoom}`, html: `<span>${esc(n)}</span>`, iconSize: [0, 0] }) }).addTo(mapa);
  for (const [n, lat, lon] of CAPITALES) L.marker([lat, lon], { pane: "paises", interactive: false, icon: L.divIcon({ className: "two__cap", html: `<i></i><span>${esc(n)}</span>`, iconSize: [0, 0] }) }).addTo(mapa);
  for (const [n, lat, lon] of MARES) L.marker([lat, lon], { pane: "paises", interactive: false, icon: L.divIcon({ className: "two__mar", html: `<span>${esc(n)}</span>`, iconSize: [0, 0] }) }).addTo(mapa);
  const caja = (pos, clase) => { const c = L.control({ position: pos }); let el; c.onAdd = () => { el = L.DomUtil.create("div", clase); L.DomEvent.disableClickPropagation(el); return el; }; c.addTo(mapa); return el; };
  fechaCaja = caja("topleft", "two__fecha");
  panelCaja = caja("topright", "two__panel");
  leyCaja = caja("bottomleft", "two__leymapa");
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
