// Página pública de sismos: ¿tembló?, ¿dónde?, ¿en mi país? Sin controles; los mapas son dibujos fijos.
import { normalizar, cargarSismos, clase, AREA_AMPLIA, MAG_MIN } from "./sismos.js";
import { esc, horaRD, numero } from "./comun.js";

const DIA = 86400000;
const ANCHO = 1000;
const K = Math.cos((17.25 * Math.PI) / 180);
// Recuadro y escala (puntos por grado) de img/mapa-sismos-base.svg (scripts/base_mapa_sismos.py).
const BASE = { oeste: -130, este: -46, sur: -24, norte: 58 }, G = 14;

const CENTRO = ["Guatemala", "Belice", "El Salvador", "Honduras", "Nicaragua", "Costa Rica", "Panamá", "Centroamérica"];
const SUR = /Colombia|Venezuela|Ecuador|Perú|Falcón/;
const FUERA = /Chile|Bolivia|Brasil|Canadá/;
const ANTILLAS = /San Vicente|República Dominicana|Puerto Rico|Haití|Cuba|Jamaica|Bahamas|Isla|Antillas|Caribe|Guadalupe|Dominica|Martinica|Santa Lucía|Granad|Barbados|Trinidad|Montserrat|Antigua|San Cristóbal|San Martín|San Bartolomé|Sint Maarten|Aruba|Curazao|Anguila|Mona|Caimán|Turcas/;

// Región del sitio a la que pertenece un sismo; null si cae fuera de nuestras regiones.
export function regionDe(s) {
  if (s.pais === "Estados Unidos") return "usa";
  if (s.pais === "México") return "mexico";
  if (FUERA.test(s.pais)) return null;
  if (CENTRO.includes(s.pais)) return "centro";
  if (SUR.test(s.pais)) return "sur";
  return ANTILLAS.test(s.pais) || (s.lat > 9.5 && s.lat < 27.5 && s.lon > -86 && s.lon < -58) ? "caribe" : null;
}

// Mapas: [oeste, este, sur, norte], rótulos [texto, lon, lat, ancla, ¿menor?] y cuántos sismos se numeran.
const MAPAS = {
  caribe: { caja: [-94.5, -57.5, 5.6, 27.5], regiones: ["caribe", "centro"], n: 5, rotulos: [["Cuba", -78.6, 22.9], ["Haití", -73.3, 20.5, "end"], ["Rep. Dominicana", -71.2, 20.75, "start"], ["Puerto Rico", -66.2, 19.75], ["Jamaica", -77.3, 17.1], ["Guatemala", -90.3, 16.2], ["Honduras", -86.6, 14.6, "middle", 1], ["Nicaragua", -85.1, 12.7, "middle", 1], ["Costa Rica", -86.2, 8.6, "end"], ["Panamá", -79.9, 6.3], ["Antillas Menores", -57.8, 18.6, "end", 1]] },
  mexico: { caja: [-119.5, -85, 11.8, 34.6], regiones: ["mexico"], n: 3, rotulos: [["Baja California", -118.9, 25.2, "start"], ["Monterrey", -100.3, 25.9], ["Ciudad de México", -99.1, 20.3], ["Yucatán", -89, 20.3]] },
  usa: { caja: [-127, -65.5, 20.3, 54], regiones: ["usa"], n: 3, rotulos: [["Texas", -99, 31.3], ["Florida", -81.5, 28.2], ["Nueva York", -75.5, 43]] },
  sur: { caja: [-96.5, -52.5, -19.6, 13], regiones: ["sur"], n: 3, rotulos: [["Venezuela", -65.5, 7.2], ["Colombia", -73, 3.8], ["Ecuador", -81.3, -1.2, "end"], ["Perú", -75, -9.5], ["Galápagos", -90.5, 1.9]] },
};

// Países de «El último en tu país». Los del área del Caribe y Centroamérica se buscan en 30 días; los demás, en 7.
const PAISES = ["República Dominicana", "Puerto Rico", "Cuba", "Haití", "Jamaica", "Islas Vírgenes de EE. UU.", "Guatemala", "El Salvador", "Honduras", "Nicaragua", "Costa Rica", "Panamá", "México", "Estados Unidos", "Venezuela", "Colombia", "Ecuador", "Perú"];
const SIETE = ["México", "Estados Unidos", "Colombia", "Ecuador", "Perú"];

export function profundidad(km) {
  if (!Number.isFinite(km)) return "";
  return km < 70 ? "poco profundo" : km <= 300 ? "profundidad intermedia" : "muy profundo";
}

// «en Panamá», «en la frontera entre…», pero «a 5 km de…» y «frente a…» se quedan igual.
const donde = (t) => /^(a|al|frente) /.test(t) ? t : /^(frontera|región|costa) /.test(t) ? `en la ${t}` : /^(Canal|golfo|mar|norte|sur|centro|oeste|este) /.test(t) ? `en el ${t}` : /^islas /i.test(t) ? `en las ${t}` : `en ${t}`;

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

function mapa(clave, semana, fuertes, ahora) {
  const { caja: [oeste, este, sur, norte], rotulos } = MAPAS[clave];
  const k = Math.cos((((sur + norte) / 2) * Math.PI) / 180), e = ANCHO / ((este - oeste) * k), alto = Math.round((norte - sur) * e);
  const xy = (lon, lat) => [(lon - oeste) * k * e, (norte - lat) * e];
  const visibles = semana.filter((s) => s.lat > sur && s.lat < norte && s.lon > oeste && s.lon < este);
  // Si dos numerados caen casi en el mismo sitio, comparten rótulo («1-2»).
  const junto = (a, b) => { const [x, y] = xy(a.lon, a.lat), [u, v] = xy(b.lon, b.lat); return Math.hypot(x - u, y - v) < (clave === "caribe" ? 24 : 44); };
  const numeroDe = (s) => {
    const g = fuertes.filter((o) => junto(o, s));
    return g[0] === s ? g.map((o) => fuertes.indexOf(o) + 1).join("-") : "";
  };
  const punto = (s) => {
    const [x, y] = xy(s.lon, s.lat).map((v) => v.toFixed(1)), r = Math.max(5, 2.2 ** s.mag / 2.1) * (clave === "caribe" ? 1 : 1.5);
    const n = fuertes.includes(s) ? numeroDe(s) : "";
    return `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" class="${ahora - s.tiempo <= DIA ? "hoy" : "sem"}"><title>M ${numero(s.mag)}, ${esc(s.lugar)}</title></circle>${n ? `<text class="num" x="${x}" y="${y}" dy=".35em">${n}</text>` : ""}`;
  };
  // Los numerados van encima para que ningún otro punto los tape.
  const orden = [...visibles].sort((a, b) => a.mag - b.mag);
  const puntos = [...orden.filter((s) => !fuertes.includes(s)), ...[...fuertes].reverse().filter((s) => visibles.includes(s))].map(punto).join("");
  const [bx, by] = xy(BASE.oeste, BASE.norte);
  const textos = rotulos.map(([t, lon, lat, ancla = "middle", menor]) => { const [x, y] = xy(lon, lat); return `<text class="pais${menor ? " pais--menor" : ""}" x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="${ancla}">${t}</text>`; }).join("");
  return `<svg viewBox="0 0 ${ANCHO} ${alto}" role="img" aria-label="Mapa de los sismos de los últimos 7 días"><image href="/img/mapa-sismos-base.svg?v=2" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${((BASE.este - BASE.oeste) * k * e).toFixed(1)}" height="${((BASE.norte - BASE.sur) * e).toFixed(1)}" preserveAspectRatio="none"/>${textos}${puntos}</svg>`;
}

// Primero 30 días del Caribe y Centroamérica y 7 días del resto; al refrescar solo se vuelve a pedir la semana.
let mes = null;
export async function cargarPublico(ahora = Date.now(), opciones = {}) {
  const [m, w] = await Promise.all([mes || cargarSismos(ahora, opciones), cargarSismos(ahora, opciones, { dias: 7, area: AREA_AMPLIA })]);
  if (m?.catalogos.USGS && m.catalogos.EMSC) mes = m;
  if (!w) return null;
  // La semana manda: así un sismo revisado no queda dos veces.
  const limite = ahora - 7 * DIA;
  return { eventos: [...w.eventos, ...(m?.eventos || []).filter((s) => s.tiempo < limite)].sort((a, b) => b.tiempo - a.tiempo), catalogos: w.catalogos, mes: Boolean(m) };
}

export function renderSismosPublico(geojson, ahora = Date.now()) {
  const cat = geojson?.catalogos;
  // En EE. UU. manda el USGS: lo que solo trae el EMSC allí suele ser el mismo sismo ubicado de otra forma.
  const todos = sinRepetir(normalizar(geojson)).filter((s) => ahora - s.tiempo <= 30 * DIA && regionDe(s) && (s.pais !== "Estados Unidos" || (cat && !cat.USGS) || s.fuentes.some((f) => f.catalogo === "USGS")));
  const semana = todos.filter((s) => ahora - s.tiempo <= 7 * DIA);
  const hoy = (r) => semana.filter((s) => ahora - s.tiempo <= DIA && regionDe(s) === r);

  const fila = (s) => `<li><a class="sismo" href="${esc(s.url)}" rel="noopener"><span class="sismo__mag sismo__mag--${nivel(s.mag)}"><small>M</small>${numero(s.mag)}</span><span class="sismo__txt"><strong>${esc(mayus(s.lugar))}</strong><span>${esc(horaRD(s.tiempo))} · ${profundidad(s.prof)} (${numero(s.prof, 0)} km)${s.sentido ? ` · ${s.sentido === 1 ? "1 persona lo reportó" : `${s.sentido} personas lo reportaron`}` : ""}</span></span></a></li>`;
  const bloque = (clave) => {
    const { regiones, n } = MAPAS[clave], suyos = semana.filter((s) => regiones.includes(regionDe(s)));
    const fuertes = [...suyos].sort((a, b) => b.mag - a.mag || b.tiempo - a.tiempo).slice(0, n);
    return { mapa: `<figure>${mapa(clave, suyos, fuertes, ahora)}</figure>`, lista: fuertes.length ? `<h3>${fuertes.length > 1 ? `Los ${fuertes.length} más fuertes` : "El más fuerte"}</h3><ol class="sismos">${fuertes.map(fila).join("")}</ol>` : `<p class="sismos__act">Sin sismos de magnitud ${numero(MAG_MIN)} o más en 7 días.</p>` };
  };
  const leyenda = `<p class="leyenda"><span class="ley ley--hoy">Últimas 24 horas</span><span class="ley ley--sem">Últimos 7 días</span><span>Más grande, más fuerte</span></p>`;
  const chico = (clave, titulo, nota = "") => { const b = bloque(clave); return `<section class="chico"><h3 class="chico__t">${titulo}</h3>${nota ? `<p class="sismos__act">${nota}</p>` : ""}${b.mapa}${b.lista}</section>`; };
  const car = bloque("caribe");

  const filas = PAISES.map((nombre) => {
    const u = todos.find((s) => s.pais === nombre);
    return `<li><strong>${nombre}</strong>${u ? `<span><b>M ${numero(u.mag)}</b> · ${esc(horaRD(u.tiempo))}</span>` : `<span class="nada">Ninguno en ${SIETE.includes(nombre) || geojson?.mes === false ? 7 : 30} días</span>`}</li>`;
  }).join("");
  const falta = cat && !(cat.USGS && cat.EMSC) ? ` Ahora mismo no responde ${cat.USGS ? "el EMSC, que reúne las redes locales: pueden faltar sismos, sobre todo en México, Centroamérica y Sudamérica" : "el USGS: pueden faltar sismos"}.` : "";

  return `<div class="hoy__par">${respuesta("Caribe", hoy("caribe"))}${respuesta("Centroamérica", hoy("centro"))}</div>
<div class="hoy__par hoy__par--tres">${respuesta("México", hoy("mexico"))}${respuesta("Estados Unidos", hoy("usa"))}${respuesta("Sudamérica", hoy("sur"))}</div>
<p class="sismos__act">Últimas 24 horas, magnitud ${numero(MAG_MIN)} o más. Actualizado el ${esc(horaRD(ahora))}, hora de RD y Puerto Rico.${falta}</p>
<section class="bloque" aria-labelledby="s-semana"><h2 id="s-semana">Esta semana</h2>${leyenda}
<h3 class="chico__t">Caribe y Centroamérica</h3><div class="semana">${car.mapa}<div>${car.lista}</div></div>
<div class="semana semana--tres">${chico("mexico", "México", "Todo el país.")}${chico("usa", "Estados Unidos", "Sin Alaska ni Hawái.")}${chico("sur", "Sudamérica", "Venezuela, Colombia, Ecuador y Perú.")}</div></section>
<section class="bloque" aria-labelledby="s-pais"><h2 id="s-pais">El último en tu país</h2><p class="sismos__act">Magnitud ${numero(MAG_MIN)} o más.</p><ul class="paises">${filas}</ul></section>`;
}
