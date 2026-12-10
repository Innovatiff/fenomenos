// Mapa interactivo de ciclones: capas en vivo del NHC y trayectorias de la temporada.
import { nivel, NIVELES, resumenTormenta } from "./monitores/ciclones.js";
import { esc, horaRD } from "./monitores/comun.js";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
const NHC = "https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer";
const VISTAS = { atlantico: [[5, -100], [45, -15]], caribe: [[8, -90], [27, -58]] };
let mapa, temporada, vivo;

function cargarLeaflet() {
  if (window.L) return Promise.resolve();
  const css = document.createElement("link");
  css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css";
  document.head.append(css);
  return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = LEAFLET + "leaflet.js"; s.onload = ok; s.onerror = mal; document.head.append(s); });
}

const kmh = (kt) => Math.round((kt * 1.852) / 5) * 5;

function capaTemporada(L, datos) {
  const g = L.layerGroup();
  for (const t of datos.tormentas) {
    const r = resumenTormenta(t);
    const popup = `<strong>${esc(t.nombre)}</strong> (${datos.temporada})<br>Máximo: ${esc(r.nivel.nombre)}, ${r.kmh} km/h${r.pres ? `, ${r.pres} hPa` : ""}<br>Del ${esc(horaRD(Date.parse(r.inicio)))}<br>al ${esc(horaRD(Date.parse(r.fin)))}`;
    for (let i = 1; i < t.puntos.length; i++) {
      const a = t.puntos[i - 1], b = t.puntos[i];
      L.polyline([[a[1], a[2]], [b[1], b[2]]], { color: nivel(a[3] || 0, a[5]).color, weight: 3, opacity: 0.9 }).bindPopup(popup).addTo(g);
    }
    const ini = t.puntos[0];
    L.marker([ini[1], ini[2]], { icon: L.divIcon({ className: "ciclon__nombre", html: esc(t.nombre), iconSize: null }), interactive: false }).addTo(g);
  }
  return g;
}

async function consultar(id) {
  const r = await fetch(`${NHC}/${id}/query?where=1%3D1&outFields=*&f=geojson`);
  return r.ok ? r.json() : { features: [] };
}

async function capaVivo(L) {
  const g = L.layerGroup();
  const info = await fetch(`${NHC}?f=json`).then((r) => r.json());
  const capas = info.layers || [];
  const ids = (re) => capas.filter((c) => re.test(c.name)).map((c) => c.id);
  const pedir = async (re) => (await Promise.all(ids(re).map(consultar))).flatMap((x) => x.features || []);
  const [conos, avisos, trayectoria, puntos, zonas] = await Promise.all([
    pedir(/^AT\d Forecast Cone$/), pedir(/^AT\d Watch-Warning$/), pedir(/^AT\d (Forecast|Past) Track$/), pedir(/^AT\d Forecast Points$/), pedir(/^Seven-Day: Potential Development Region$/),
  ]);
  const prob = (p) => { const v = String(p?.prob7day || p?.PROB7DAY || p?.risk7day || ""); return v; };
  L.geoJSON({ type: "FeatureCollection", features: zonas }, { style: (f) => ({ color: /high|alt/i.test(prob(f.properties)) ? "#ff4d6d" : /med/i.test(prob(f.properties)) ? "#ffb020" : "#ffd166", weight: 2, fillOpacity: 0.18 }), onEachFeature: (f, l) => l.bindPopup(`Zona de posible formación<br>Probabilidad en 7 días: ${esc(prob(f.properties) || "—")}`) }).addTo(g);
  L.geoJSON({ type: "FeatureCollection", features: conos }, { style: { color: "#ffffff", weight: 1.5, fillColor: "#ffffff", fillOpacity: 0.15 }, onEachFeature: (f, l) => l.bindPopup(`Cono de pronóstico de ${esc(f.properties.stormname || f.properties.STORMNAME || "")}<br>El centro puede pasar por cualquier punto del cono; los efectos llegan también fuera de él.`) }).addTo(g);
  L.geoJSON({ type: "FeatureCollection", features: avisos }, { style: (f) => ({ color: /warning/i.test(f.properties.tcww || f.properties.TCWW || "") || /W$/.test(f.properties.tcww || "") ? "#ff4d6d" : "#ffb020", weight: 5 }) }).addTo(g);
  L.geoJSON({ type: "FeatureCollection", features: trayectoria }, { style: { color: "#ffffff", weight: 2, dashArray: "4 4" } }).addTo(g);
  L.geoJSON({ type: "FeatureCollection", features: puntos }, { pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 5, color: "#0b1430", weight: 1, fillColor: nivel(Number(f.properties.maxwind || f.properties.MAXWIND || 0)).color, fillOpacity: 1 }),
    onEachFeature: (f, l) => { const p = f.properties; const kt = Number(p.maxwind || p.MAXWIND || 0); l.bindPopup(`<strong>${esc(p.stormname || p.STORMNAME || "")}</strong><br>${esc(p.fldatelbl || p.FLDATELBL || "")}<br>${esc(nivel(kt).nombre)}, ${kmh(kt)} km/h`); } }).addTo(g);
  return { capa: g, hay: conos.length + puntos.length + zonas.length > 0, ciclones: conos.length + puntos.length > 0, zonas: zonas.length };
}

export async function iniciarMapaCiclones(caja) {
  await cargarLeaflet();
  const L = window.L;
  mapa = L.map(caja.querySelector(".mapa__lienzo"), { zoomSnap: 0.5, minZoom: 3, maxZoom: 8, scrollWheelZoom: false }).fitBounds(VISTAS.atlantico);
  mapa.createPane("base").style.zIndex = 300;
  mapa.attributionControl.addAttribution("Mapa base: Natural Earth · Ciclones: NHC/NOAA · Temporada: IBTrACS");
  mapa.on("focus", () => mapa.scrollWheelZoom.enable());
  mapa.on("blur", () => mapa.scrollWheelZoom.disable());
  fetch("/data/mapa-base-atlantico.json").then((r) => r.json()).then((g) => L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#56628a", weight: 0.8, fillColor: "#1a2444", fillOpacity: 1 } }).addTo(mapa)).catch(() => {});
  const estado = caja.querySelector("[data-mapa-estado]");
  const ley = caja.querySelector("[data-mapa-leyenda]");
  if (ley) ley.innerHTML = NIVELES.map(([, n, c]) => `<span style="--c:${c}">${n}</span>`).join("");
  try {
    temporada = capaTemporada(L, await fetch("/data/temporada-2026-atlantico.json").then((r) => r.json()));
  } catch (_) { temporada = L.layerGroup(); }
  try {
    vivo = await capaVivo(L);
    vivo.capa.addTo(mapa);
    if (estado) estado.textContent = vivo.ciclones ? "Ciclones activos con su cono y trayectoria del NHC." : vivo.zonas ? `Sin ciclones activos. ${vivo.zonas} ${vivo.zonas === 1 ? "zona" : "zonas"} de posible formación en 7 días.` : "Ahora no hay ciclones activos ni zonas de formación en el Atlántico. Se muestran las trayectorias de la temporada 2026.";
  } catch (_) { if (estado) estado.textContent = "No se pudo consultar el NHC; se muestran las trayectorias de la temporada 2026."; }
  if (!vivo?.ciclones) temporada.addTo(mapa);
  const btnTemp = caja.querySelector('[data-mapa="temporada"]');
  if (btnTemp) btnTemp.setAttribute("aria-pressed", String(mapa.hasLayer(temporada)));
  caja.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mapa]");
    if (!b) return;
    const [k, v] = b.dataset.mapa.split(":");
    if (k === "vista") { mapa.fitBounds(VISTAS[v]); caja.querySelectorAll('[data-mapa^="vista:"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
    if (k === "temporada") { mapa.hasLayer(temporada) ? mapa.removeLayer(temporada) : temporada.addTo(mapa); b.setAttribute("aria-pressed", String(mapa.hasLayer(temporada))); }
  });
}
