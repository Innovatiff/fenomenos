// Página pública de sismos: ¿tembló?, ¿dónde?, ¿en mi país? Sin controles; el mapa es un dibujo fijo.
import { normalizar, clase, MAG_MIN } from "./sismos.js";
import { esc, horaRD, numero } from "./comun.js";

const DIA = 86400000;
// Algo más ancho que el área de consulta, para que ningún sismo quede cortado en el borde.
const AREA = { minlatitude: 5.6, maxlatitude: 27.5, minlongitude: -94.5, maxlongitude: -57.5 };
const K = Math.cos((17.25 * Math.PI) / 180);
const ANCHO = 1000;
const ESC = ANCHO / ((AREA.maxlongitude - AREA.minlongitude) * K);
export const MAPA = { w: ANCHO, h: Math.round((AREA.maxlatitude - AREA.minlatitude) * ESC) };
export const xy = (lon, lat) => [(lon - AREA.minlongitude) * K * ESC, (AREA.maxlatitude - lat) * ESC];

// Países de la tabla «en tu país» (sin México ni Colombia: la consulta solo cubre una parte de su territorio), en el orden en que se muestran.
const PAISES = ["República Dominicana", "Puerto Rico", "Cuba", "Haití", "Jamaica", "Islas Vírgenes de EE. UU.", "Guatemala", "El Salvador", "Honduras", "Nicaragua", "Costa Rica", "Panamá", "Venezuela"];
const CONTINENTE = /Guatemala|El Salvador|Honduras|Nicaragua|Costa Rica|Panamá|México|Belice|Colombia|Venezuela|Centroamérica|Falcón/i;
export const enCaribe = (s) => !CONTINENTE.test(s.pais);

const ROTULOS = [["Cuba", -78.6, 22.9], ["Haití", -73.3, 20.5, "end"], ["Rep. Dominicana", -71.2, 20.75, "start"], ["Puerto Rico", -66.2, 19.75, "middle"], ["Jamaica", -77.3, 17.1], ["Guatemala", -90.3, 16.2], ["Honduras", -86.6, 14.6, "middle", 1], ["Nicaragua", -85.1, 12.7, "middle", 1], ["Costa Rica", -86.2, 8.6, "end"], ["Panamá", -79.9, 6.3], ["Venezuela", -66.4, 8.6], ["Antillas Menores", -57.8, 18.6, "end", 1]];

export function profundidad(km) {
  if (!Number.isFinite(km)) return "";
  return km < 70 ? "poco profundo" : km <= 300 ? "profundidad intermedia" : "muy profundo";
}

// «en Panamá», «en la frontera entre…», pero «a 5 km de…» y «frente a…» se quedan igual.
const donde = (t) => /^(a|al|frente) /.test(t) ? t : /^(frontera|región|costa) /.test(t) ? `en la ${t}` : /^(Canal|golfo|mar|norte) /.test(t) ? `en el ${t}` : /^Islas /.test(t) ? `en las ${t}` : `en ${t}`;

// Dos redes pueden ubicar el mismo sismo lejos una de otra: casi a la misma hora y cerca, cuenta una vez.
// Se queda el que localizó el USGS y, si no, el de mayor magnitud.
export function sinRepetir(lista) {
  const peso = (s) => (s.fuentes.some((f) => f.catalogo === "USGS") ? 100 : 0) + s.mag;
  const cerca = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * K) < 2.7;
  const quedan = [];
  for (const s of [...lista].sort((a, b) => peso(b) - peso(a))) if (!quedan.some((q) => Math.abs(q.tiempo - s.tiempo) <= 45000 && cerca(q, s))) quedan.push(s);
  return quedan.sort((a, b) => b.tiempo - a.tiempo);
}

const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nivel = (m) => (m >= 6 ? "fuerte" : m >= 5 ? "moderado" : m >= 4 ? "ligero" : "menor");
const cuantos = (n) => `${n} ${n === 1 ? "sismo" : "sismos"}`;

function respuesta(nombre, lista) {
  if (!lista.length) return `<div class="hoy"><h2>${nombre}</h2><p class="hoy__si">No</p><p>Sin sismos de magnitud ${numero(MAG_MIN)} o más en las últimas 24 horas.</p></div>`;
  const f = [...lista].sort((a, b) => b.mag - a.mag)[0];
  return `<div class="hoy hoy--si"><h2>${nombre}</h2><p class="hoy__si">Sí, ${cuantos(lista.length)}</p><p>El más fuerte fue de <strong>magnitud ${numero(f.mag)}</strong> (${clase(f.mag)}), ${esc(donde(f.lugar))}, el ${esc(horaRD(f.tiempo))}</p></div>`;
}

function mapa(semana, fuertes, ahora) {
  // Si dos numerados caen casi en el mismo sitio, comparten rótulo («1-2»).
  const junto = (a, b) => { const [x, y] = xy(a.lon, a.lat), [u, v] = xy(b.lon, b.lat); return Math.hypot(x - u, y - v) < 24; };
  const numero5 = (s) => {
    const g = fuertes.filter((o) => junto(o, s));
    return g[0] === s ? g.map((o) => fuertes.indexOf(o) + 1).join("-") : "";
  };
  const punto = (s) => {
    const [x, y] = xy(s.lon, s.lat);
    const r = Math.max(5, 2.2 ** s.mag / 2.1);
    const n = fuertes.includes(s) ? numero5(s) : "";
    const hoy = ahora - s.tiempo <= DIA;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" class="${hoy ? "hoy" : "sem"}"><title>M ${numero(s.mag)}, ${esc(s.lugar)}</title></circle>${n ? `<text class="num" x="${x.toFixed(1)}" y="${y.toFixed(1)}" dy=".35em">${n}</text>` : ""}`;
  };
  // Los numerados van encima para que ningún otro punto los tape.
  const orden = semana.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon)).sort((a, b) => a.mag - b.mag);
  const puntos = [...orden.filter((s) => !fuertes.includes(s)), ...[...fuertes].reverse().filter((s) => orden.includes(s))].map(punto).join("");
  const rotulos = ROTULOS.map(([t, lon, lat, ancla = "middle", menor]) => { const [x, y] = xy(lon, lat); return `<text class="pais${menor ? " pais--menor" : ""}" x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="${ancla}">${t}</text>`; }).join("");
  return `<svg viewBox="0 0 ${MAPA.w} ${MAPA.h}" role="img" aria-label="Mapa de los sismos de los últimos 7 días en el Caribe y Centroamérica"><image href="/img/mapa-sismos-base.svg" width="${MAPA.w}" height="${MAPA.h}"/>${rotulos}${puntos}</svg>`;
}

export function renderSismosPublico(geojson, ahora = Date.now()) {
  const todos = sinRepetir(normalizar(geojson)).filter((s) => ahora - s.tiempo <= 30 * DIA);
  const semana = todos.filter((s) => ahora - s.tiempo <= 7 * DIA);
  const hoy = semana.filter((s) => ahora - s.tiempo <= DIA);
  const fuertes = [...semana].sort((a, b) => b.mag - a.mag || b.tiempo - a.tiempo).slice(0, 5);

  const lista = fuertes.map((s) => `<li><a class="sismo" href="${esc(s.url)}" rel="noopener"><span class="sismo__mag sismo__mag--${nivel(s.mag)}"><small>M</small>${numero(s.mag)}</span><span class="sismo__txt"><strong>${esc(mayus(s.lugar))}</strong><span>${esc(horaRD(s.tiempo))} · ${profundidad(s.prof)} (${numero(s.prof, 0)} km)${s.sentido ? ` · ${s.sentido === 1 ? "1 persona lo reportó" : `${s.sentido} personas lo reportaron`}` : ""}</span></span></a></li>`).join("");

  const filas = PAISES.map((p) => {
    const suyos = todos.filter((s) => s.pais === p);
    const u = suyos[0];
    return `<li><strong>${p}</strong>${u ? `<span><b>M ${numero(u.mag)}</b> · ${esc(horaRD(u.tiempo))}</span>` : `<span class="nada">Ninguno en 30 días</span>`}</li>`;
  }).join("");

  const cat = geojson?.catalogos;
  const falta = cat && !(cat.USGS && cat.EMSC) ? ` Ahora mismo no responde ${cat.USGS ? "el EMSC, que reúne las redes locales: pueden faltar sismos pequeños" : "el USGS: pueden faltar sismos"}.` : "";

  return `<div class="hoy__par">${respuesta("Caribe", hoy.filter(enCaribe))}${respuesta("Centroamérica y norte de Sudamérica", hoy.filter((s) => !enCaribe(s)))}</div>
<p class="sismos__act">Últimas 24 horas, magnitud ${numero(MAG_MIN)} o más. Actualizado el ${esc(horaRD(ahora))}, hora de RD y Puerto Rico.${falta}</p>
<section class="bloque" aria-labelledby="s-semana"><h2 id="s-semana">Esta semana</h2>
${semana.length ? `<div class="semana"><figure>${mapa(semana, fuertes, ahora)}<figcaption><span class="ley ley--hoy">Últimas 24 horas</span><span class="ley ley--sem">Últimos 7 días</span><span>Más grande, más fuerte</span></figcaption></figure>
<div><h3>${fuertes.length > 1 ? `Los ${fuertes.length} más fuertes` : "El más fuerte"}</h3><ol class="sismos">${lista}</ol></div></div>` : `<p>No hubo sismos de magnitud ${numero(MAG_MIN)} o más en los últimos 7 días.</p>`}</section>
<section class="bloque" aria-labelledby="s-pais"><h2 id="s-pais">El último en tu país</h2><p class="sismos__act">Magnitud ${numero(MAG_MIN)} o más, últimos 30 días.</p><ul class="paises">${filas}</ul></section>`;
}
