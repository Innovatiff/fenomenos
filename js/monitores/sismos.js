// Monitor de sismos del Caribe y Centroamérica a partir del catálogo del USGS.
import { esc, horaRD, numero } from "./comun.js";

export const AREA = { minlatitude: 7, maxlatitude: 27.5, minlongitude: -92, maxlongitude: -58 };
export const MAG_MIN = 2.5;

export function urlUSGS(ahora = Date.now(), dias = 30) {
  const inicio = new Date(ahora - dias * 86400000).toISOString().slice(0, 10);
  const q = new URLSearchParams({ format: "geojson", starttime: inicio, minmagnitude: MAG_MIN, orderby: "time", eventtype: "earthquake", ...AREA });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`;
}

const RUMBOS = { N: "norte", S: "sur", E: "este", W: "oeste", NE: "noreste", NW: "noroeste", SE: "sureste", SW: "suroeste", NNE: "nor-noreste", ENE: "este-noreste", ESE: "este-sureste", SSE: "sur-sureste", SSW: "sur-suroeste", WSW: "oeste-suroeste", WNW: "oeste-noroeste", NNW: "nor-noroeste" };
const PAISES = {
  "Dominican Republic": "República Dominicana", "Puerto Rico": "Puerto Rico", "Haiti": "Haití", "Cuba": "Cuba", "Jamaica": "Jamaica",
  "U.S. Virgin Islands": "Islas Vírgenes de EE. UU.", "British Virgin Islands": "Islas Vírgenes Británicas", "Anguilla": "Anguila",
  "Mexico": "México", "Guatemala": "Guatemala", "Belize": "Belice", "Honduras": "Honduras", "El Salvador": "El Salvador",
  "Nicaragua": "Nicaragua", "Costa Rica": "Costa Rica", "Panama": "Panamá", "Colombia": "Colombia", "Venezuela": "Venezuela",
  "Cayman Islands": "Islas Caimán", "Bahamas": "Bahamas", "The Bahamas": "Bahamas", "Turks and Caicos Islands": "Islas Turcas y Caicos",
  "Antigua and Barbuda": "Antigua y Barbuda", "Saint Kitts and Nevis": "San Cristóbal y Nieves", "Montserrat": "Montserrat",
  "Guadeloupe": "Guadalupe", "Dominica": "Dominica", "Martinique": "Martinica", "Saint Lucia": "Santa Lucía",
  "Saint Vincent and the Grenadines": "San Vicente y las Granadinas", "Barbados": "Barbados", "Grenada": "Granada",
  "Trinidad and Tobago": "Trinidad y Tobago", "Aruba": "Aruba", "Curaçao": "Curazao", "Sint Maarten": "Sint Maarten",
  "Saint Martin": "San Martín", "Saint Barthelemy": "San Bartolomé", "Bonaire, Saint Eustatius and Saba": "Caribe Neerlandés",
};
const ZONAS = [
  [/^Puerto Rico region$/i, "región de Puerto Rico", "Puerto Rico"],
  [/^Dominican Republic region$/i, "región de República Dominicana", "República Dominicana"],
  [/^Mona Passage.*$/i, "Canal de la Mona", "Canal de la Mona"],
  [/^Virgin Islands region$/i, "región de las Islas Vírgenes", "Islas Vírgenes de EE. UU."],
  [/^Leeward Islands$/i, "Islas de Sotavento", "Antillas Menores"],
  [/^Windward Islands$/i, "Islas de Barlovento", "Antillas Menores"],
  [/^Cayman Islands region$/i, "región de las Islas Caimán", "Islas Caimán"],
  [/^Caribbean Sea$/i, "mar Caribe", "Mar Caribe"],
  [/^north of (.+)$/i, null, null],
];

export function traducirLugar(place) {
  const texto = String(place || "").trim();
  for (const [re, es, pais] of ZONAS) {
    if (es && re.test(texto)) return { lugar: es, pais };
  }
  const m = texto.match(/^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+(.+)$/i);
  const resto = (m ? m[3] : texto).trim();
  const compuesto = Object.keys(PAISES).find((k) => k.includes(",") && resto.endsWith(k));
  if (compuesto) {
    const ciudad = resto.slice(0, -compuesto.length).replace(/,\s*$/, "").trim();
    const sitio = ciudad ? `${ciudad}, ${PAISES[compuesto]}` : PAISES[compuesto];
    return { lugar: m ? `a ${m[1]} km al ${RUMBOS[m[2].toUpperCase()] || m[2]} de ${sitio}` : sitio, pais: PAISES[compuesto] };
  }
  const coma = resto.lastIndexOf(",");
  const paisEn = coma >= 0 ? resto.slice(coma + 1).trim() : resto;
  const ciudad = coma >= 0 ? resto.slice(0, coma).trim() : "";
  const pais = PAISES[paisEn] || paisEn;
  const sitio = ciudad ? `${ciudad}, ${pais}` : pais;
  if (m) return { lugar: `a ${m[1]} km al ${RUMBOS[m[2].toUpperCase()] || m[2]} de ${sitio}`, pais };
  return { lugar: sitio, pais };
}

export function clase(mag) {
  if (mag >= 8) return "gran terremoto";
  if (mag >= 7) return "mayor";
  if (mag >= 6) return "fuerte";
  if (mag >= 5) return "moderado";
  if (mag >= 4) return "ligero";
  return "menor";
}

export function normalizar(geojson) {
  return (geojson?.features || [])
    .filter((f) => f?.properties && Number.isFinite(f.properties.mag) && f.properties.type === "earthquake")
    .map((f) => {
      const p = f.properties;
      const { lugar, pais } = traducirLugar(p.place);
      return { id: f.id, mag: p.mag, tiempo: p.time, lugar, pais, prof: f.geometry?.coordinates?.[2], lon: f.geometry?.coordinates?.[0], lat: f.geometry?.coordinates?.[1], url: p.url, sentido: p.felt || 0 };
    })
    .sort((a, b) => b.tiempo - a.tiempo);
}

function frase(s) {
  return `magnitud ${numero(s.mag)} ${s.lugar}, a ${numero(s.prof, 0)} km de profundidad, el ${horaRD(s.tiempo)} (hora de RD y PR)`;
}

export function renderSismos(geojson, ahora = Date.now()) {
  const todos = normalizar(geojson);
  const en = (h) => todos.filter((s) => ahora - s.tiempo <= h * 3600000);
  const d1 = en(24), d7 = en(24 * 7), d30 = en(24 * 30);
  const fuerte30 = [...d30].sort((a, b) => b.mag - a.mag)[0];
  const ultimo = todos[0];
  const fuerte24 = [...d1].sort((a, b) => b.mag - a.mag)[0];

  const respuesta = d1.length
    ? `<p class="monitor__answer"><strong>Sí.</strong> En las últimas 24 horas se registraron <strong>${d1.length}</strong> ${d1.length === 1 ? "sismo" : "sismos"} de magnitud ${numero(MAG_MIN)} o más en el Caribe y Centroamérica. El más fuerte: ${esc(frase(fuerte24))}.</p>`
    : `<p class="monitor__answer">En las últimas 24 horas <strong>no se registraron sismos</strong> de magnitud ${numero(MAG_MIN)} o más en el Caribe y Centroamérica.</p>`;

  const ultimoHtml = ultimo
    ? `<div class="monitor__card monitor__card--main"><span class="monitor__label">Último sismo registrado</span>
<p class="monitor__big">M ${numero(ultimo.mag)} <span class="monitor__tag">${clase(ultimo.mag)}</span></p>
<dl class="monitor__facts"><div><dt>Lugar</dt><dd>${esc(ultimo.lugar)}</dd></div><div><dt>Hora</dt><dd>${esc(horaRD(ultimo.tiempo))} (RD y PR)</dd></div><div><dt>Profundidad</dt><dd>${numero(ultimo.prof)} km</dd></div><div><dt>Fuente</dt><dd><a href="${esc(ultimo.url)}" rel="noopener">USGS</a></dd></div></dl></div>`
    : "";

  const cuentas = `<div class="monitor__card"><span class="monitor__label">Sismos de M ${numero(MAG_MIN)} o más</span>
<ul class="monitor__counts"><li><strong>${d1.length}</strong> últimas 24 h</li><li><strong>${d7.length}</strong> últimos 7 días</li><li><strong>${d30.length}</strong> últimos 30 días</li></ul>
${fuerte30 ? `<p class="monitor__note">El más fuerte de los últimos 30 días: M ${numero(fuerte30.mag)}, el ${esc(horaRD(fuerte30.tiempo))}, ${esc(fuerte30.lugar)}.</p>` : ""}</div>`;

  const porPais = new Map();
  for (const s of d30) if (!porPais.has(s.pais)) porPais.set(s.pais, { ultimo: s, n: 0 });
  for (const s of d30) porPais.get(s.pais).n += 1;
  const paises = [...porPais.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10)
    .map(([pais, v]) => `<tr><th scope="row">${esc(pais)}</th><td>${v.n}</td><td>M ${numero(v.ultimo.mag)} · ${esc(horaRD(v.ultimo.tiempo))}</td></tr>`).join("");

  const filas = d7.slice(0, 25).map((s) => `<tr><td class="monitor__mag monitor__mag--${clase(s.mag).replace(" ", "-")}">${numero(s.mag)}</td><td>${esc(s.lugar)}</td><td>${numero(s.prof, 0)} km</td><td><a href="${esc(s.url)}" rel="noopener">${esc(horaRD(s.tiempo))}</a></td></tr>`).join("");

  return `<div class="monitor__grid">${ultimoHtml}${cuentas}</div>
${respuesta}
${paises ? `<h3 class="monitor__h3">Último sismo por país o territorio (30 días)</h3><div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th scope="col">País o territorio</th><th scope="col">Sismos</th><th scope="col">Último</th></tr></thead><tbody>${paises}</tbody></table></div>` : ""}
<h3 class="monitor__h3">Sismos de los últimos 7 días</h3>
${filas ? `<div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th scope="col">Mag.</th><th scope="col">Lugar</th><th scope="col">Prof.</th><th scope="col">Hora (RD y PR)</th></tr></thead><tbody>${filas}</tbody></table></div>` : `<p>No hubo sismos de magnitud ${numero(MAG_MIN)} o más en los últimos 7 días.</p>`}
<p class="monitor__updated" data-monitor-updated>Datos del USGS consultados el ${esc(horaRD(ahora))} (hora de RD y PR).</p>`;
}

// Resumen corto para la página de artículos: enlaza al laboratorio.
export function renderResumenSismos(geojson, ahora = Date.now()) {
  const todos = normalizar(geojson);
  const u = todos[0];
  const d1 = todos.filter((s) => ahora - s.tiempo <= 86400000).length;
  const ultimo = u ? `Último sismo: <strong>M ${numero(u.mag)}</strong> ${esc(u.lugar)}, ${esc(horaRD(u.tiempo))} (hora de RD y PR).` : "";
  return `<p class="monitor__answer">${ultimo} En las últimas 24 horas: <strong>${d1}</strong> ${d1 === 1 ? "sismo" : "sismos"} de magnitud ${numero(MAG_MIN)} o más en el Caribe y Centroamérica.</p>`;
}

const PROF = [["superficiales", "menos de 70 km", (p) => p < 70], ["intermedios", "de 70 a 300 km", (p) => p >= 70 && p <= 300], ["profundos", "más de 300 km", (p) => p > 300]];
const BANDAS = [["2,5–2,9", 2.5, 3], ["3,0–3,9", 3, 4], ["4,0–4,9", 4, 5], ["5,0 o más", 5, 99]];

// Análisis de los 30 días: actividad diaria, profundidad, magnitudes y zonas.
export function renderAnalisisSismos(geojson, ahora = Date.now()) {
  const todos = normalizar(geojson);
  if (!todos.length) return `<p>Sin sismos de magnitud ${numero(MAG_MIN)} o más en los últimos 30 días.</p>`;
  const DIA = 86400000;
  const hoyRD = Math.floor((ahora - 4 * 3600000) / DIA);
  const dias = Array.from({ length: 30 }, (_, i) => ({ dia: hoyRD - 29 + i, n: 0, max: 0 }));
  for (const s of todos) {
    const k = Math.floor((s.tiempo - 4 * 3600000) / DIA) - (hoyRD - 29);
    if (k >= 0 && k < 30) { dias[k].n += 1; dias[k].max = Math.max(dias[k].max, s.mag); }
  }
  const top = Math.max(...dias.map((d) => d.n), 1);
  const W = 600, H = 140, bw = W / 30;
  const barras = dias.map((d, i) => {
    const h = Math.round((d.n / top) * (H - 24));
    const f = new Date(d.dia * DIA);
    const etiqueta = `${f.getUTCDate()}/${f.getUTCMonth() + 1}: ${d.n} ${d.n === 1 ? "sismo" : "sismos"}${d.n ? `, máx. M ${numero(d.max)}` : ""}`;
    return `<rect x="${(i * bw + 1).toFixed(1)}" y="${H - 16 - h}" width="${(bw - 2).toFixed(1)}" height="${h}" rx="2" class="${d.max >= 4 ? "bar bar--alta" : "bar"}"><title>${etiqueta}</title></rect>`;
  }).join("");
  const marcas = [0, 10, 20, 29].map((i) => { const f = new Date(dias[i].dia * DIA); return `<text x="${(i * bw + bw / 2).toFixed(0)}" y="${H - 2}" text-anchor="middle">${f.getUTCDate()}/${f.getUTCMonth() + 1}</text>`; }).join("");
  const media = dias.reduce((a, d) => a + d.n, 0) / 30;
  const ult7 = dias.slice(23).reduce((a, d) => a + d.n, 0) / 7;
  const tendencia = ult7 > media * 1.3 ? "por encima" : ult7 < media * 0.7 ? "por debajo" : "en línea con";

  const prof = PROF.map(([nombre, rango, test]) => {
    const n = todos.filter((s) => test(s.prof)).length;
    return `<li><span class="analisis__bar" style="--p:${Math.round((n / todos.length) * 100)}%"></span><strong>${n}</strong> ${nombre} <span>(${rango}, ${Math.round((n / todos.length) * 100)} %)</span></li>`;
  }).join("");
  const bandas = BANDAS.map(([r, a, b]) => {
    const n = todos.filter((s) => s.mag >= a && s.mag < b).length;
    return `<li><span class="analisis__bar" style="--p:${Math.round((n / todos.length) * 100)}%"></span><strong>${n}</strong> M ${r}</li>`;
  }).join("");

  return `<div class="analisis__grid">
<figure class="analisis__card analisis__card--wide"><figcaption><strong>Sismos por día, últimos 30 días</strong> (hora de RD y PR; en ámbar los días con algún sismo de M 4 o más)</figcaption>
<svg viewBox="0 0 ${W} ${H}" class="analisis__chart" role="img" aria-label="Sismos por día en los últimos 30 días">${barras}${marcas}</svg>
<p class="monitor__note">Promedio: ${numero(media)} sismos por día. Los últimos 7 días (${numero(ult7)} por día) van ${tendencia} el promedio del mes.</p></figure>
<div class="analisis__card"><strong>Profundidad</strong><ul class="analisis__list">${prof}</ul><p class="monitor__note">Los sismos superficiales se sienten más cerca del epicentro. Los intermedios del norte de Venezuela, Centroamérica y el este del Caribe nacen en la placa que se hunde (subducción).</p></div>
<div class="analisis__card"><strong>Magnitudes</strong><ul class="analisis__list">${bandas}</ul><p class="monitor__note">Cada punto de magnitud libera unas 32 veces más energía que el anterior: un M 5 equivale a unos mil sismos de M 3.</p></div>
</div>`;
}
