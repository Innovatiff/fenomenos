// Mapa interactivo de sismos (Leaflet + mapa base propio de Natural Earth).
import { normalizar, clase, fuentesTexto } from "./monitores/sismos.js";
import { esc, horaRD, numero } from "./monitores/comun.js";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
let mapa, capa, placas, datos = [];
const VISTAS = { todo: [[7, -92], [27.5, -58]], antillas: [[16.5, -75.5], [21, -63]], menores: [[10, -66], [19, -58]], centro: [[7, -92], [17.5, -77]] };
const estado = { horas: 24 * 7, mag: 2.5, color: "prof" };

function cargarLeaflet() {
  if (window.L) return Promise.resolve();
  const css = document.createElement("link");
  css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css";
  document.head.append(css);
  return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = LEAFLET + "leaflet.js"; s.onload = ok; s.onerror = mal; document.head.append(s); });
}

const colorProf = (p) => (p < 70 ? "#ffb020" : p <= 300 ? "#3fb6ff" : "#b57bff");
const colorEdad = (h) => (h <= 24 ? "#ff4d4d" : h <= 72 ? "#ff9a3c" : h <= 168 ? "#ffd166" : "#8b92aa");
const radio = (m) => Math.max(4, Math.pow(1.9, m) / 1.4);

function dibujar() {
  if (!mapa) return;
  const ahora = Date.now();
  const lista = datos.filter((s) => (ahora - s.tiempo) / 3600000 <= estado.horas && s.mag >= estado.mag).sort((a, b) => a.mag - b.mag);
  capa.clearLayers();
  for (const s of lista) {
    const horas = (ahora - s.tiempo) / 3600000;
    const color = estado.color === "prof" ? colorProf(s.prof) : colorEdad(horas);
    window.L.circleMarker([s.lat, s.lon], { radius: radio(s.mag), color: "#0b1430", weight: 1, fillColor: color, fillOpacity: 0.85 })
      .bindPopup(() => {
        const otras = s.fuentes.filter((f) => Math.abs(f.mag - s.mag) >= 0.1).map((f) => `${f.catalogo}: M ${numero(f.mag)}`).join(" · ");
        const enlaces = s.fuentes.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.catalogo)} ↗</a>`).join(" · ");
        return `<strong>M ${numero(s.mag)}</strong>${s.escala ? ` (${esc(s.escala)})` : ""} · ${clase(s.mag)}<br>${esc(s.lugar)}<br>${esc(horaRD(s.tiempo))} (RD y PR)<br>Profundidad: ${numero(s.prof)} km<br>Localizó: ${esc(fuentesTexto(s))}${s.revision ? ` · ${s.revision}` : ""}${otras ? `<br>Magnitud según cada catálogo: ${esc(otras)}` : ""}${s.sentido ? `<br>${s.sentido === 1 ? "Lo sintió 1 persona" : `Lo sintieron ${s.sentido} personas`} (reportes al USGS)` : ""}<br>${enlaces}<br><button type="button" class="tc__ver" data-analizar="${esc(s.id)}">Analizar este sismo</button>`;
      })
      .addTo(capa);
  }
  const n = document.querySelector("[data-mapa-cuenta]");
  if (n) n.textContent = `${lista.length} ${lista.length === 1 ? "sismo" : "sismos"} en el mapa`;
  const ley = document.querySelector("[data-mapa-leyenda]");
  if (ley) ley.innerHTML = estado.color === "prof"
    ? `<span style="--c:#ffb020">Superficial (&lt; 70 km)</span><span style="--c:#3fb6ff">Intermedio (70–300 km)</span><span style="--c:#b57bff">Profundo (&gt; 300 km)</span>`
    : `<span style="--c:#ff4d4d">Últimas 24 h</span><span style="--c:#ff9a3c">1 a 3 días</span><span style="--c:#ffd166">3 a 7 días</span><span style="--c:#8b92aa">Más de 7 días</span>`;
}

export async function iniciarMapa(caja, geojson) {
  datos = normalizar(geojson).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
  if (!mapa) {
    await cargarLeaflet();
    const L = window.L;
    mapa = L.map(caja.querySelector(".mapa__lienzo"), { zoomSnap: 0.5, minZoom: 4, maxZoom: 9, maxBounds: [[-5, -115], [38, -38]], scrollWheelZoom: false }).fitBounds(VISTAS.todo);
    mapa.createPane("base").style.zIndex = 300;
    mapa.createPane("placas").style.zIndex = 350;
    mapa.attributionControl.addAttribution("Mapa base: Natural Earth · Sismos: USGS · Placas: PB2002 (Bird, 2003)");
    fetch("/data/mapa-base-caribe.json").then((r) => r.json()).then((g) => {
      L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#56628a", weight: 0.8, fillColor: "#1a2444", fillOpacity: 1 } }).addTo(mapa);
    }).catch(() => {});
    mapa.on("focus", () => mapa.scrollWheelZoom.enable());
    mapa.on("blur", () => mapa.scrollWheelZoom.disable());
    fetch("/data/placas-caribe.json").then((r) => r.json()).then((g) => {
      placas = L.geoJSON(g, { pane: "placas", style: { color: "#ff5a7a", weight: 2, opacity: 0.7, dashArray: "6 5" }, onEachFeature: (f, l) => l.bindTooltip(f.properties.nombre, { sticky: true }) }).addTo(mapa);
    }).catch(() => {});
    capa = L.layerGroup().addTo(mapa);
    caja.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mapa]");
      if (!b) return;
      const [k, v] = b.dataset.mapa.split(":");
      if (k === "vista") { mapa.fitBounds(VISTAS[v]); caja.querySelectorAll('[data-mapa^="vista:"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
      if (k === "placas") { b.setAttribute("aria-pressed", String(!mapa.hasLayer(placas))); mapa.hasLayer(placas) ? mapa.removeLayer(placas) : placas.addTo(mapa); return; }
      estado[k] = k === "color" ? v : Number(v);
      caja.querySelectorAll(`[data-mapa^="${k}:"]`).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      dibujar();
    });
  }
  dibujar();
  return mapa;
}
