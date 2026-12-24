/* Riesgo de eventos significativos por provincia/departamento/estado (Laboratorio meteorológico de Fenómenos Media).
   Un nivel de 1 a 6 por peligro y división. Regla del mapa: la división se pinta con el nivel más alto que cubre más
   del 10 % de su territorio (contando ese nivel o peor); si ninguno pasa el 10 %, queda sin color. El nivel máximo
   que aparece en la división, aunque cubra menos, se cuenta en la ficha. «Todos» es el más alto entre los peligros.
   Geometría: data/pls-geo-<sala>.json (Natural Earth, estática). Niveles: provincias.json de la última edición del
   Laboratorio: lluvia (PLS V0.1) más viento, calor y frío (V0.1-borrador). Tormentas y oleaje aparecen como «pronto» hasta que el Laboratorio
   los publique dentro de cada división como { peligros: { calor: {...}, viento: {...} } }.
   En local se puede apuntar a otra fuente con ?pls_base=outputs/pls-local/ */
import { cargarSerie, dibujarSerie } from "./sala-serie.js?v=40";
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("pls_base");
const BASE = LOCAL || "/datos-lab/pls/";
const DIAS_WEB = 3;
const MAX_EDAD_H = 36;
const UMBRAL = 10;   // % del territorio que debe cubrir un nivel (o peor) para pintar la división de ese color
const NIVELES = ["Sin categoría", "Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];
const COLOR = ["#f5f0e6", "#7cc47f", "#fcd05a", "#f5a046", "#e0524b", "#c64fae", "#2b2b2b"];
// Tormentas: «Tronadas» (al menos 10 % de rayos, sin nivel), debajo del Mínimo, como en los mapas en imagen.
const TRONADAS = "#d3ebc9";
// Mezcla un color con el crema de «sin categoría» (t = 0 nada, 1 crema).
function mezclar(hex, t) {
  if (!t) return hex;
  const a = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), b = [0xf5, 0xf0, 0xe6];
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const TEXTO = ["#10243a", "#10243a", "#10243a", "#10243a", "#ffffff", "#ffffff", "#ffffff"];

const PELIGROS = [
  { id: "lluvia", nombre: "Lluvias significativas", corto: "Lluvias" },
  { id: "calor", nombre: "Calor extremo", corto: "Calor" },
  { id: "frio", nombre: "Frío", corto: "Frío" },
  { id: "viento", nombre: "Vientos y ráfagas", corto: "Viento" },
  { id: "tormentas", nombre: "Tormentas y tiempo severo", corto: "Tormentas" },
  // Nieve y lluvia helada (20 dic 2026): solo donde el Laboratorio las calcula (norte de México; tabla en cm y mm).
  { id: "nieve", nombre: "Nieve", corto: "Nieve", salas: ["mexico"] },
  { id: "hielo", nombre: "Lluvia helada", corto: "Hielo", salas: ["mexico"] },
  { id: "costa", nombre: "Oleaje e inundación costera", corto: "Oleaje" },
];
const NOMBRE_PELIGRO = Object.fromEntries(PELIGROS.map(p => [p.id, p.nombre]));
// Página que explica cada perspectiva (descripción, escala y cómo se calcula).
const METODO = { lluvia: "perspectiva-lluvias-significativas.html", viento: "perspectiva-vientos-significativos.html",
  calor: "perspectiva-calor-significativo.html", frio: "perspectiva-frio-significativo.html", tormentas: "perspectiva-tormentas-significativas.html" };
const QUE = {
  lluvia: [
    "La probabilidad de 25 mm o más en 24 horas no llega al 5 % en una parte apreciable del territorio.",
    "Hay al menos un 5 % de probabilidad de 25 mm o más, pero es poco probable o poco intenso.",
    "Lluvia significativa posible en puntos concretos.",
    "Lluvia significativa probable en varias zonas o intensa en algunas.",
    "Lluvias fuertes probables y extendidas.",
    "Lluvias muy intensas con alta probabilidad.",
    "Acumulados excepcionales muy probables.",
  ],
};
const QUE_GENERAL = [
  "Sin eventos significativos en una parte apreciable del territorio, con los peligros que ya calcula el Laboratorio.",
  "Señal débil: poco probable o poco intenso.",
  "Posible en puntos concretos.",
  "Probable en varias zonas o intenso en algunas.",
  "Probable y extendido, con impactos posibles.",
  "Muy intenso y con alta probabilidad.",
  "Excepcional y muy probable.",
];
const PAIS = {
  "Dominican Republic": "República Dominicana", Haiti: "Haití", Jamaica: "Jamaica", Cuba: "Cuba", "Puerto Rico": "Puerto Rico",
  "The Bahamas": "Bahamas", "Trinidad and Tobago": "Trinidad y Tobago", "Cayman Islands": "Islas Caimán",
  "Turks and Caicos Islands": "Islas Turcas y Caicos", "British Virgin Islands": "Islas Vírgenes Británicas",
  "United States Virgin Islands": "Islas Vírgenes de EE. UU.", "Antigua and Barbuda": "Antigua y Barbuda",
  "Saint Kitts and Nevis": "San Cristóbal y Nieves", "Saint Lucia": "Santa Lucía", "Saint Vincent and the Grenadines": "San Vicente y las Granadinas",
  "Saint Barthelemy": "San Bartolomé", "Saint Martin": "San Martín", "Sint Maarten": "Sint Maarten", "Caribbean Netherlands": "Caribe Neerlandés",
  Netherlands: "Países Bajos", Venezuela: "Venezuela", Colombia: "Colombia", Ecuador: "Ecuador", Peru: "Perú", Brazil: "Brasil",
  Bolivia: "Bolivia", Chile: "Chile", Guyana: "Guyana", France: "Francia", Grenada: "Granada", Anguilla: "Anguila", "Curaçao": "Curazao", "US Naval Base Guantanamo Bay": "Base naval de Guantánamo",
  "United States Minor Outlying Islands": "Islas menores de EE. UU.", Belize: "Belice", "Costa Rica": "Costa Rica",
  "El Salvador": "El Salvador", Guatemala: "Guatemala", Honduras: "Honduras", Nicaragua: "Nicaragua", Panama: "Panamá", Mexico: "México",
};
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const SVG = "http://www.w3.org/2000/svg";
/* Zoom al tocar una división: México y Puerto Rico se acercan y se pintan por subdivisiones (municipios; zonas
   oficiales del NWS en Puerto Rico), con data/subdiv/<sala>/<id>.json y subdivisiones.json de cada edición. Estos países
   se acercan con sus provincias o departamentos (data/subdiv/<sala>/pais-<ISO3>.json). Al acercarse, el mapa usa solo
   esa geometría detallada (subdivisiones, contorno y tierra de alrededor, todo de la misma fuente y sin huecos).
   Las islas pequeñas no tienen zoom. */
// Bahamas (12 dic 2026): zoom con sus distritos, cada isla con su nivel (antes, una pieza con el peor nivel).
const ZOOM_PAIS = new Set(["DOM", "CUB", "HTI", "JAM", "BHS", "GTM", "HND", "NIC", "SLV", "PAN", "CRI", "BLZ"]);
// Sudamérica (17 dic 2026): municipios en Colombia y Venezuela, cantones en Ecuador y provincias en Perú, con el zoom
// de cada división. Dependencias Federales y Callao no tienen subdivisiones en la fuente.
// Caribe (20 dic 2026): RD, Cuba y Haití por municipios/comunas; Puerto Rico por zonas del NWS.
const CON_SUB = { mexico: () => true, caribe: id => id === "PRI-5260" || /^(DOM|CUB|HTI)-/.test(id),
  sudamerica_norte: id => id !== "VEN-44", sudamerica_oeste: id => id !== "PER-3505",
  // Centroamérica por municipios (20 dic 2026); Belice sigue por sus 6 distritos.
  centroamerica: id => !id.startsWith("BLZ") };
const TIPO_SUB = { mexico: ["municipio", "Municipios"], caribe: ["zona del NWS", "Zonas del NWS"] };
const TIPO_SUB_PAIS = { COL: ["municipio", "Municipios"], VEN: ["municipio", "Municipios"], ECU: ["cantón", "Cantones"], PER: ["provincia", "Provincias"],
  GTM: ["municipio", "Municipios"], HND: ["municipio", "Municipios"], SLV: ["municipio", "Municipios"], NIC: ["municipio", "Municipios"],
  CRI: ["cantón", "Cantones"], PAN: ["distrito", "Distritos"],
  DOM: ["municipio", "Municipios"], CUB: ["municipio", "Municipios"], HTI: ["comuna", "Comunas"] };
// [singular, plural, femenina] del tipo de subdivisión de una división.
const tipoSub = (sala, id) => { const t = TIPO_SUB_PAIS[id.slice(0, 3)] && (sala.startsWith("sudamerica") || sala === "centroamerica" || sala === "caribe") ? TIPO_SUB_PAIS[id.slice(0, 3)] : TIPO_SUB[sala]; return [...t, /^(zona|provincia|comuna)/.test(t[0])]; };
const MOVIMIENTO = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// Hora local de la línea «Válida…» (horas respecto a UTC y cómo se nombra); por defecto, la de RD.
const HUSO = { sudamerica_norte: [-5, "hora de Colombia; en Venezuela, una hora más"], sudamerica_oeste: [-5, "hora de Ecuador y Perú"] };
const PLURAL = { caribe: ["Provincias", "provincia"], centroamerica: ["Departamentos", "departamento"], mexico: ["Estados", "estado"],
  sudamerica_norte: ["Estados y departamentos", "estado o departamento"], sudamerica_oeste: ["Provincias y departamentos", "provincia o departamento"] };

/* % del territorio en cada nivel (exacto) y en ese nivel o peor (acumulado). */
function porNivel(x) {
  const exacto = Array(7).fill(0), acum = Array(7).fill(0);
  if (!x || !x.celdas) return { exacto, acum };
  let suma = 0;
  for (let n = 6; n >= 1; n--) {
    exacto[n] = (100 * (x.por_nivel?.[NIVELES[n]] || 0)) / x.celdas;
    suma += exacto[n]; acum[n] = suma;
  }
  exacto[0] = Math.max(0, 100 - suma); acum[0] = 100;
  return { exacto, acum };
}
/* Nivel con el que se pinta la división: el que cubre más del 10 % o al menos ~2.500 km² (4 celdas de 0,25°), para
   que cuenten las lluvias y los vientos localizados en divisiones grandes. Devuelve también qué parte cubre. */
const MIN_CELDAS = 4;
function visible(x) {
  const { acum } = porNivel(x);
  // Con municipios (México) o zonas del NWS (Puerto Rico): el estado nunca queda por debajo de su municipio más alto.
  if (x?.max_sub) { const b = visibleArea(x, acum); return x.max_sub > b.n ? { n: x.max_sub, pct: acum[x.max_sub], porSub: true } : b; }
  return visibleArea(x, acum);
}
function visibleArea(x, acum) {
  // Islas y divisiones muy pequeñas (tormentas): se juzgan con su entorno y su propio corte, `corte` (25 %).
  const corte = x?.corte;
  for (let n = 6; n >= 1; n--) if (corte ? acum[n] > corte : acum[n] > UMBRAL || (x?.celdas && (acum[n] * x.celdas) / 100 >= MIN_CELDAS - 1e-6)) return { n, pct: acum[n] };
  return { n: 0, pct: 0 };
}
// Cerca del 10 % (la regla del mapa) se da un decimal: «9,6 %» y no «10 %», que parecería contradecir la regla.
const porc = v => (v < 1 ? "menos del 1 %" : v >= 9.5 && v < 10.5 ? `el ${v.toFixed(1).replace(".", ",")} %` : `el ${Math.round(v)} %`);
const pctCorto = v => (v < 1 ? "<1 %" : `${Math.round(v)} %`);

/* Peligros de una división: el formato nuevo trae {peligros: {...}}; el de la PLS V0.1 es directamente la lluvia. */
const peligrosDe = x => (!x ? {} : x.peligros ? x.peligros : { lluvia: x });
/* El peligro que manda: el de nivel visible más alto y, a igual nivel, el que cubre más territorio. */
function peor(ps) {
  let mejor = null;
  for (const [id, x] of Object.entries(ps)) {
    if (!x) continue;
    const v = visible(x);
    if (!mejor || v.n > mejor.v.n || (v.n === mejor.v.n && (v.pct > mejor.v.pct || (x.n || 0) > (mejor.x.n || 0)))) mejor = { id, x, v };
  }
  return mejor;
}

const fechaZ = iso => new Date(iso.replace(/Z$/, ":00:00Z").replace(/T(\d\d):00:00Z$/, "T$1:00:00Z"));
/* Hora de República Dominicana (UTC−4) de un instante «AAAA-MM-DDTHHZ». */
const horaRD = (iso, huso = -4) => {
  const d = new Date(fechaZ(iso).getTime() + huso * 3600e3), h = d.getUTCHours();
  return `${SEM[d.getUTCDay()]} ${d.getUTCDate()} ${MES[d.getUTCMonth()]} ${h % 12 || 12} ${h < 12 ? "a. m." : "p. m."}`;
};
const dia = iso => { const d = fechaZ(iso); return `${SEM[d.getUTCDay()]} ${d.getUTCDate()} ${MES[d.getUTCMonth()]}`; };
const pct = x => (x == null ? "—" : `${Math.round(x)} %`);
const mm = x => (x == null ? "—" : `${Math.round(x)} mm`);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function chip(n, tron = false) {
  const c = el("span", "riesgo__chip", n > 0 ? `${n} · ${NIVELES[n]}` : tron ? "Tronadas" : NIVELES[0]);
  c.style.background = n || !tron ? COLOR[n] : TRONADAS; c.style.color = TEXTO[n];
  return c;
}
function muestra(n) { const s = el("span", "riesgo__muestra"); s.style.background = COLOR[n]; return s; }

async function json(url, opciones) {
  const r = await fetch(url, opciones);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

/* Viento, calor y frío: perspectivas del gran ensamble con el mismo formato por división que la PLS
   (por_nivel y celdas), en <raíz>/<peligro>/ultima.json. Ventanas 00Z–00Z; la lluvia va 12Z–12Z. */
const RAIZ = BASE.replace(/pls\/$/, "");
// Serie cada 6 horas por provincia (series/<sala>.json). En local se puede probar con ?serie_base=<url>.
const SERIE_BASE = (["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("serie_base")) || RAIZ + "series/";
const OTROS = ["viento", "calor", "frio", "tormentas"];
// Regiones vecinas para las flechas del mapa: [dirección, sala, nombre].
const VECINOS = {
  caribe: [["nw", "usa", "EE. UU."], ["w", "mexico", "México"], ["sw", "centroamerica", "Centroamérica"], ["s", "sudamerica_norte", "Venezuela y Colombia"]],
  mexico: [["n", "usa", "EE. UU."], ["e", "caribe", "Caribe"], ["se", "centroamerica", "Centroamérica"]],
  centroamerica: [["nw", "mexico", "México"], ["ne", "caribe", "Caribe"], ["se", "sudamerica_norte", "Venezuela y Colombia"]],
  sudamerica_norte: [["n", "caribe", "Caribe"], ["nw", "centroamerica", "Centroamérica"], ["sw", "sudamerica_oeste", "Ecuador y Perú"]],
  sudamerica_oeste: [["n", "sudamerica_norte", "Venezuela y Colombia"], ["nw", "centroamerica", "Centroamérica"]],
};
const PAGINA_SALA = { usa: "fenomenos-usa.html", mexico: "fenomenos-mexico.html", caribe: "fenomenos-caribe.html",
  centroamerica: "fenomenos-centroamerica.html", sudamerica_norte: "fenomenos-sudamerica.html#sudamerica_norte",
  sudamerica_oeste: "fenomenos-sudamerica.html#sudamerica_oeste" };
const FLECHA = { n: "↑", s: "↓", e: "→", w: "←", ne: "↗", nw: "↖", se: "↘", sw: "↙" };

async function edicion(base) {
  const u = await json(base + "ultima.json", { cache: "no-cache" });
  const edad = (Date.now() - Date.parse(u.emitida.replace(/Z$/, ":00Z"))) / 3600e3;
  if (!u.provincias) return { aviso: "La última edición del Laboratorio todavía no trae datos por provincia." };
  if (edad > MAX_EDAD_H) return { aviso: "No hay una perspectiva reciente del Laboratorio. Vuelve a mirar más tarde." };
  const p = await json(base + u.edicion + "/" + u.provincias, { cache: "no-cache" });
  return { u, p };
}

async function cargar(sala) {
  const geo = await json(`data/pls-geo-${sala}.json?v=8`);
  let datos = null, aviso = null;
  const otros = [...OTROS, ...PELIGROS.filter(p => p.salas?.includes(sala)).map(p => p.id)];
  const fuentes = [["lluvia", BASE], ...otros.map(id => [id, `${RAIZ}${id}/`])];
  const leidas = await Promise.all(fuentes.map(([id, base]) => edicion(base).then(r => ({ id, ...r })).catch(e => {
    console.warn("Riesgo no disponible", id, e); return { id, aviso: "No se pudo leer el Laboratorio ahora mismo." };
  })));
  const validas = leidas.filter(r => r.p?.salas?.[sala]);
  if (!validas.length) aviso = leidas[0].aviso || "El Laboratorio no trae datos para esta sala en la última edición.";
  else {
    // Un registro por división y día con todos los peligros: { peligros: { lluvia: {...}, viento: {...} } }.
    const dias = {}, ventanas = {}, contornos = {}, bases = {};
    for (const { id, p, u } of validas) {
      bases[id] = (id === "lluvia" ? BASE : `${RAIZ}${id}/`) + u.edicion + "/";
      for (const [d, dd] of Object.entries(p.salas[sala].dias)) {
        const destino = dias[d] ||= { divisiones: {} };
        if (id === "lluvia" || !destino.valida_desde) Object.assign(destino, { valida_desde: dd.valida_desde, valida_hasta: dd.valida_hasta, sistemas: dd.sistemas ?? 4 });
        (ventanas[id] ||= {})[d] = { desde: dd.valida_desde, hasta: dd.valida_hasta };
        if (dd.contornos) (contornos[id] ||= {})[d] = dd.contornos;
        for (const [div, x] of Object.entries(dd.divisiones)) ((destino.divisiones[div] ||= { peligros: {} }).peligros)[id] = x;
      }
    }
    // Islas pequeñas enteras (geo con «miembros»): mientras una edición siga viniendo por parroquias, la isla toma
    // el registro de la parroquia de nivel más alto de cada peligro (transición; las nuevas ya traen la isla).
    const unidas = geo.divisiones.filter(dv => dv.miembros);
    for (const dd of Object.values(dias)) for (const dv of unidas) for (const { id } of validas) {
      const reg = (dd.divisiones[dv.id] ||= { peligros: {} });
      if (reg.peligros[id]) continue;
      const xs = dv.miembros.map(m => dd.divisiones[m]?.peligros[id]).filter(Boolean);
      if (xs.length) reg.peligros[id] = xs.reduce((a, x) => ((x.n || 0) > (a.n || 0) || ((x.n || 0) === (a.n || 0) && (x.pct || 0) > (a.pct || 0)) ? x : a));
    }
    const lluvia = validas.find(r => r.id === "lluvia");
    datos = { dias, ventanas, contornos, bases, peligros: validas.map(r => r.id), emitida: (lluvia || validas[0]).u.emitida, edicion: (lluvia || validas[0]).u.edicion };
  }
  return { geo, datos, aviso };
}

function montar(root, { geo, datos, aviso }) {
  const [plural, singular] = PLURAL[geo.sala] || ["Divisiones", "división"];
  const art = singular.startsWith("provincia") ? `de la ${singular}` : `del ${singular}`;
  const disponibles = new Set(datos?.peligros || []);
  const PEL = PELIGROS.filter(p => !p.salas || p.salas.includes(geo.sala));   // pestañas de esta sala
  const tooltip = el("div", "riesgo__tooltip"); tooltip.hidden = true;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${geo.ancho} ${geo.alto}`);
  svg.setAttribute("class", "riesgo__svg");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", `Mapa de ${geo.nombre} por divisiones`);
  const mar = document.createElementNS(SVG, "rect");
  mar.setAttribute("width", geo.ancho); mar.setAttribute("height", geo.alto); mar.setAttribute("class", "riesgo__mar");
  svg.append(mar);
  const ctx = document.createElementNS(SVG, "g"); ctx.setAttribute("class", "riesgo__contexto");
  geo.contexto.forEach(d => { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", d); ctx.append(p); });
  svg.append(ctx);
  const capa = document.createElementNS(SVG, "g"); capa.setAttribute("class", "riesgo__divisiones");
  const formas = new Map();
  geo.divisiones.forEach(dv => {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("d", dv.d); p.setAttribute("tabindex", "0"); p.setAttribute("role", "button");
    p.dataset.id = dv.id;
    capa.append(p); formas.set(dv.id, { dv, p });
  });
  svg.append(capa);
  // Mapa completo por subdivisiones (municipios de México, zonas del NWS de Puerto Rico), con las fronteras de sus
  // estados encima; se carga después y, mientras tanto (o si falla), se ven las divisiones de siempre.
  const capaFina = document.createElementNS(SVG, "g"); capaFina.setAttribute("class", "riesgo__fina");
  const capaFinaBordes = document.createElementNS(SVG, "g"); capaFinaBordes.setAttribute("class", "riesgo__fina-bordes"); capaFinaBordes.setAttribute("aria-hidden", "true");
  svg.append(capaFina, capaFinaBordes);
  let fina = null;
  // Fronteras de país encima de las divisiones (línea gruesa con halo blanco), sin captar el ratón.
  if (geo.paises?.length) {
    const fronteras = document.createElementNS(SVG, "g"); fronteras.setAttribute("class", "riesgo__fronteras"); fronteras.setAttribute("aria-hidden", "true");
    for (const cls of ["riesgo__frontera-halo", "riesgo__frontera"])
      geo.paises.forEach(pa => { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", pa.d); p.setAttribute("class", cls); fronteras.append(p); });
    svg.append(fronteras);
  }

  // Zoom detallado: tierra de alrededor, subdivisiones y contorno del grupo, encima del mapa regional.
  const capaZoom = document.createElementNS(SVG, "g"); capaZoom.setAttribute("class", "riesgo__zoom");
  const zoomCtx = document.createElementNS(SVG, "g"); zoomCtx.setAttribute("class", "riesgo__zoom-contexto");
  const capaSub = document.createElementNS(SVG, "g"); capaSub.setAttribute("class", "riesgo__subdiv");
  const zoomBorde = document.createElementNS(SVG, "path"); zoomBorde.setAttribute("class", "riesgo__zoom-borde");
  capaZoom.append(zoomCtx, capaSub, zoomBorde);
  svg.append(capaZoom);
  // Contornos de riesgo (opcional): las zonas de cada nivel tal como salen del cálculo, encima de las divisiones.
  const capaContornos = document.createElementNS(SVG, "g"); capaContornos.setAttribute("class", "riesgo__contornos");
  capaContornos.setAttribute("aria-hidden", "true");
  // Como en el mapa del Laboratorio: las zonas siguen por el mar y aquí se cortan en la costa, sin línea a lo largo de ella.
  // La costa del recorte es la misma que se ve debajo (municipios o zoom detallado): con la costa simple de las divisiones
  // quedaban manchas claras sin contorno en la orilla (24 dic 2026).
  const recorteTierra = document.createElementNS(SVG, "clipPath");
  recorteTierra.id = `riesgo-tierra-${Math.random().toString(36).slice(2, 8)}`;
  capaContornos.setAttribute("clip-path", `url(#${recorteTierra.id})`);
  svg.append(recorteTierra, capaContornos);
  let conContornos = false, costaDe = null;
  function recortarACosta() {
    const grupo = svg.classList.contains("es-detalle") ? capaZoom.dataset.grupo : "", clave = `${grupo}|${fina ? 1 : 0}|${svg.classList.contains("vecinos-finos")}`;
    if (clave === costaDe) return;
    costaDe = clave;
    const estados = new Map((fina?.estados || []).map(e => [e.id, e.d])), g = grupo ? listos.geo.get(grupo) : null;
    let ds;
    if (g) {
      const finos = svg.classList.contains("vecinos-finos"), vecinos = [...zoomCtx.children].filter(p => p.dataset.id);
      ds = [...(g.contorno ? [g.contorno] : g.subdivisiones.map(x => x.d)),
        ...vecinos.map(p => (finos && estados.get(p.dataset.id)) || p.getAttribute("d"))];
    } else ds = geo.divisiones.map(dv => estados.get(dv.id) || dv.d);
    // Un solo trazo: con una pieza por estado el navegador tarda el triple en pintarlo.
    const p = document.createElementNS(SVG, "path"); p.setAttribute("d", ds.join("")); recorteTierra.replaceChildren(p);
  }
  const hayContornos = Object.keys(datos?.contornos || {}).length > 0;
  function pintarContornos() {
    capaContornos.replaceChildren();
    svg.classList.toggle("con-contornos", conContornos);
    if (!conContornos || !datos) return;
    recortarACosta();
    if (peligroSel === "todos") return contornosUnidos();
    const ids = [peligroSel];
    for (const pid of ids) {
      const c = datos.contornos[pid]?.[String(diaSel)]; if (!c) continue;
      // Las zonas están anidadas (la de nivel 3 cae dentro de la de 2…): cada relleno cubre solo su franja (la zona
      // menos la del nivel siguiente, con evenodd) para que los colores no se mezclen; las líneas van aparte.
      // La clave 0 es la zona de tronadas (tormentas): solo con el peligro Tormentas elegido.
      const ks = Object.keys(c).map(Number).filter(k => k > 0 || peligroSel === "tormentas").sort((a, b) => a - b);
      ks.forEach((k, i) => {
        const banda = document.createElementNS(SVG, "path");
        banda.setAttribute("d", c[String(k)] + (ks[i + 1] != null ? c[String(ks[i + 1])] : ""));
        banda.setAttribute("fill-rule", "evenodd");
        banda.setAttribute("class", "riesgo__contorno-banda" + (peligroSel === "todos" ? " es-linea" : ""));
        banda.style.setProperty("--c", k ? COLOR[k] : TRONADAS);
        const p = document.createElementNS(SVG, "path"); p.setAttribute("d", c[String(k)]);
        p.setAttribute("class", "riesgo__contorno" + (peligroSel === "todos" ? " es-linea" : "") + (k ? "" : " es-tronadas"));
        p.style.setProperty("--c", k ? COLOR[k] : TRONADAS); p.dataset.n = String(k);
        capaContornos.append(banda, p);
      });
    }
  }
  /* «Todos»: los contornos de todos los peligros unidos, tomando el nivel más alto. Relleno: un grupo con opacidad
     común y rellenos opacos de menor a mayor nivel (el más alto tapa al de debajo; no se suman). Línea: el borde de la
     unión de cada nivel, con el truco de la máscara (trazo doble de ancho, tapado por el interior de todas las zonas
     de ese nivel o más: solo queda la mitad de fuera, y las líneas internas entre peligros desaparecen).
     Cada zona va en su propio trazo: juntas en uno solo, las trazadas en sentidos opuestos se restaban al cruzarse
     (franjas del nivel de abajo dentro del más alto; corregido el 24 dic 2026). */
  function contornosUnidos() {
    const porNivel = {};
    for (const pid of Object.keys(datos.contornos)) {
      const c = datos.contornos[pid]?.[String(diaSel)]; if (!c) continue;
      for (const [k, d] of Object.entries(c)) if (Number(k) > 0 && d) (porNivel[k] ||= []).push(d);
    }
    const ks = Object.keys(porNivel).map(Number).sort((a, b) => a - b);
    if (!ks.length) return;
    const ns = SVG, nuevo = (t, at = {}) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };
    const rellenos = nuevo("g", { class: "riesgo__contorno-unido" });
    const zonas = (k, fill) => porNivel[k].map(d => nuevo("path", { d, fill, "fill-rule": "evenodd" }));
    ks.forEach(k => rellenos.append(...zonas(k, COLOR[k])));
    capaContornos.append(rellenos);
    const defs = nuevo("defs"); capaContornos.append(defs);
    // Marco fijo de todo el mapa: con el de la vista del momento, al saltar de un zoom a otro las líneas quedaban tapadas.
    const caja = { x: -geo.ancho, y: -geo.alto, width: geo.ancho * 3, height: geo.alto * 3 };
    ks.forEach(k => {
      const id = `contorno-mascara-${k}-${Math.random().toString(36).slice(2, 8)}`;
      const m = nuevo("mask", { id, maskUnits: "userSpaceOnUse", ...caja });
      m.append(nuevo("rect", { ...caja, fill: "#fff" }), ...ks.filter(j => j >= k).flatMap(j => zonas(j, "#000")));
      defs.append(m);
      const g = nuevo("g", { mask: `url(#${id})` });
      const linea = nuevo("path", { d: porNivel[k].join(""), class: "riesgo__contorno es-unido" });
      linea.style.setProperty("--c", COLOR[k]); linea.dataset.n = String(k);
      g.append(linea); capaContornos.append(g);
    });
  }
  const mapa = el("figure", "riesgo__mapa");
  // Salir del zoom: botón encima del mapa (también Esc y el botón «atrás» del navegador).
  const salir = el("button", "riesgo__salir", `← Mapa completo`); salir.type = "button"; salir.hidden = true;
  salir.title = "Volver al mapa completo (Esc)";
  salir.addEventListener("click", () => { const mano = aMano; marcarMano(false); if (selec) seleccionar(null); else if (mano) animar(completo); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && selec) seleccionar(null); });
  // Flechas a las regiones vecinas (20 dic 2026): solo con el mapa completo; en la dirección en que está cada una.
  const flechas = el("nav", "riesgo__flechas"); flechas.setAttribute("aria-label", "Regiones vecinas");
  for (const [dir, sala, nombre] of VECINOS[geo.sala] || []) {
    const a = el("a", `riesgo__flecha es-${dir}`);
    a.href = PAGINA_SALA[sala] || "#"; a.title = `Ir al mapa de ${nombre}`;
    a.append(el("span", "riesgo__flecha-icono", FLECHA[dir]), el("span", "riesgo__flecha-texto", nombre));
    a.addEventListener("click", e => {          // misma página (Sudamérica): cambia de pestaña sin recargar
      const tab = document.getElementById(`pestana-${sala}`);
      if (tab) { e.preventDefault(); tab.click(); tab.scrollIntoView({ block: "nearest", behavior: "smooth" }); history.replaceState(null, "", `#${sala}`); }
    });
    flechas.append(a);
  }
  const verFlechas = () => { flechas.hidden = !salir.hidden; };
  mapa.append(svg, tooltip, salir, flechas);
  const panel = el("div", "riesgo__panel");
  const peligrosBar = el("div", "riesgo__peligros"); peligrosBar.setAttribute("role", "group"); peligrosBar.setAttribute("aria-label", "Peligro");
  const dias = el("div", "riesgo__dias"); dias.setAttribute("role", "group"); dias.setAttribute("aria-label", "Día");
  const leyenda = el("ul", "riesgo__leyenda");
  NIVELES.forEach((n, i) => {
    const li = el("li"); li.append(muestra(i), el("span", null, n)); leyenda.append(li);
    if (i === 0) { const lt = el("li", "riesgo__leyenda-tronadas"); const m = el("span", "riesgo__muestra"); m.style.background = TRONADAS;
      lt.append(m, el("span", null, "Tronadas (≥ 10 % de rayos)")); lt.hidden = true; leyenda.append(lt); }
  });
  const notaLeyenda = el("li", "riesgo__leyenda-nota",
    `Cada ${singular} se pinta con el nivel más alto que cubre más del ${UMBRAL} % de su territorio o al menos unos 2.500 km² (así cuentan las lluvias y vientos localizados).`);
  leyenda.append(notaLeyenda);
  const meta = el("p", "riesgo__meta");
  const serieBox = el("section", "serie"); serieBox.hidden = true; serieBox.setAttribute("aria-live", "polite");

  const listaDias = datos ? Object.keys(datos.dias).map(Number).filter(d => d <= DIAS_WEB).sort((a, b) => a - b) : [];
  let diaSel = listaDias[0], selec = null, peligroSel = "todos";
  // Zona del NWS elegida dentro de Puerto Rico (12 dic 2026): la ficha pasa a ser la de esa zona.
  let subSel = null;
  const subElegible = () => geo.sala === "caribe" && selec && tieneSub(selec);

  const crudo = (id, d = diaSel) => (datos && d ? datos.dias[String(d)].divisiones[id] : null);
  /* {id del peligro, registro, nivel visible} para la división: el del peligro elegido o el peor de todos. */
  // Tronadas (solo con el peligro Tormentas elegido): división sin nivel pero con tronadas.
  const tronDiv = (id, d = diaSel) => peligroSel === "tormentas" && !!peligrosDe(crudo(id, d)).tormentas?.tronadas;
  const tinte = (n, tron) => (n ? COLOR[n] : tron ? TRONADAS : COLOR[0]);
  // Con contornos el color de debajo se aclara mezclándolo con el crema: con transparencia, las islas salían grises.
  const tinteFondo = (n, tron) => mezclar(tinte(n, tron), conContornos ? .55 : 0);
  const pintarDivisiones = () => formas.forEach(({ p }, id) => { p.style.fill = tinteFondo(registro(id).v.n, tronDiv(id)); });
  function registro(id, d = diaSel) {
    const ps = peligrosDe(crudo(id, d));
    if (peligroSel === "todos") return peor(ps) || { id: null, x: null, v: { n: 0, pct: 0 } };
    const x = ps[peligroSel] || null;
    return { id: peligroSel, x, v: visible(x) };
  }

  // ── Zoom ──
  const completo = [0, 0, geo.ancho, geo.alto];
  let vista = completo.slice(), zoomDe = null, anim = 0;
  const tieneSub = id => !!CON_SUB[geo.sala]?.(id);
  const iso = id => id.split("-")[0];
  const paisZoom = id => (formas.has(id) && !tieneSub(id) && ZOOM_PAIS.has(iso(id)) ? iso(id) : null);
  // Islas pequeñas: acercamiento a la isla o al país (con sus parroquias o distritos de siempre, sin capa de detalle).
  // Guadalupe/Martinica y Bonaire/Saba/San Eustaquio están lejos entre sí: ahí se acerca solo a la isla tocada.
  const isoBase = id => iso(id).replace(/\+.*$/, "");
  const islaZoom = id => (formas.has(id) && !tieneSub(id) && !paisZoom(id) && !["USG", "UMI"].includes(isoBase(id)) ? isoBase(id) : null);
  const ISLA_SOLA = new Set(["FRA", "NLD"]);
  const grupoDe = id => (!id ? null : tieneSub(id) ? id : paisZoom(id) ? `pais-${paisZoom(id)}`
    : islaZoom(id) ? `isla-${ISLA_SOLA.has(islaZoom(id)) ? id : islaZoom(id)}` : null);
  function cajaDe(id) {
    if (!id) return completo;
    let cajas;
    if (tieneSub(id)) cajas = [formas.get(id).p.getBBox()];
    else if (paisZoom(id)) cajas = [...formas.keys()].filter(k => iso(k) === paisZoom(id)).map(k => formas.get(k).p.getBBox());
    else if (islaZoom(id)) cajas = (ISLA_SOLA.has(islaZoom(id)) ? [id] : [...formas.keys()].filter(k => isoBase(k) === islaZoom(id))).map(k => formas.get(k).p.getBBox());
    else return completo;
    let x0 = Math.min(...cajas.map(b => b.x)), y0 = Math.min(...cajas.map(b => b.y));
    let x1 = Math.max(...cajas.map(b => b.x + b.width)), y1 = Math.max(...cajas.map(b => b.y + b.height));
    const pad = 0.08 * Math.max(x1 - x0, y1 - y0, 60);
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    // Misma proporción que el mapa, para que llene el recuadro sin deformarse.
    // Un mínimo de recuadro: en las islas diminutas se ve la isla entera con algo de mar y vecinas alrededor.
    const MIN = 0.045 * geo.ancho;
    if (x1 - x0 < MIN) { const c = (x0 + x1) / 2; x0 = c - MIN / 2; x1 = c + MIN / 2; }
    if (y1 - y0 < MIN) { const c = (y0 + y1) / 2; y0 = c - MIN / 2; y1 = c + MIN / 2; }
    const r = geo.ancho / geo.alto; let w = x1 - x0, h = y1 - y0;
    if (w / h < r) { const nw = h * r; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / r; y0 -= (nh - h) / 2; h = nh; }
    return [x0, y0, w, h];
  }
  function animar(destino) {
    cancelAnimationFrame(anim);
    const desde = vista.slice(), t0 = performance.now(), dur = MOVIMIENTO ? 450 : 0;
    const paso = t => {
      const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      vista = desde.map((v, i) => v + (destino[i] - v) * e);
      svg.setAttribute("viewBox", vista.map(v => v.toFixed(1)).join(" "));
      if (k < 1) anim = requestAnimationFrame(paso);
    };
    anim = requestAnimationFrame(paso);
  }
  svg.classList.add("es-zoomable");

  /* Acercar con los dedos (teléfonos): dos dedos pellizcan y mueven; ya acercado, un dedo arrastra el mapa. Sin
     acercar, un dedo sigue desplazando la página. «← Mapa completo» vuelve a la vista entera. */
  let aMano = false, gesto = null, sinToque = 0;
  const puntoSvg = (x, y, v, r) => [v[0] + (x - r.left) / r.width * v[2], v[1] + (y - r.top) / r.height * v[3]];
  const encajar = v => {
    const [cx0, cy0, cw, ch] = completo, k = v[3] / v[2];
    let w = Math.min(cw, Math.max(cw / 60, v[2])), h = w * k;
    let x = Math.min(Math.max(v[0], cx0 - w * .25), cx0 + cw - w * .75), y = Math.min(Math.max(v[1], cy0 - h * .25), cy0 + ch - h * .75);
    if (w >= cw) { x = cx0; y = cy0; h = ch; }
    return [x, y, w, h];
  };
  const fijar = v => { vista = v; svg.setAttribute("viewBox", v.map(n => n.toFixed(1)).join(" ")); };
  const marcarMano = on => { aMano = on; svg.classList.toggle("es-a-mano", on); salir.hidden = !selec && !on; verFlechas(); };
  svg.addEventListener("touchstart", e => {
    const r = svg.getBoundingClientRect();
    if (e.touches.length === 2) {
      cancelAnimationFrame(anim);
      const [a, b2] = e.touches, mx = (a.clientX + b2.clientX) / 2, my = (a.clientY + b2.clientY) / 2;
      gesto = { tipo: "pellizco", v0: vista.slice(), d0: Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) || 1, p0: puntoSvg(mx, my, vista, r) };
      e.preventDefault();
    } else if (e.touches.length === 1 && aMano) {
      cancelAnimationFrame(anim);
      gesto = { tipo: "arrastre", v0: vista.slice(), x0: e.touches[0].clientX, y0: e.touches[0].clientY, movido: false };
    }
  }, { passive: false });
  svg.addEventListener("touchmove", e => {
    if (!gesto) return;
    const r = svg.getBoundingClientRect();
    if (gesto.tipo === "pellizco" && e.touches.length === 2) {
      const [a, b2] = e.touches, mx = (a.clientX + b2.clientX) / 2, my = (a.clientY + b2.clientY) / 2;
      const f = gesto.d0 / (Math.hypot(a.clientX - b2.clientX, a.clientY - b2.clientY) || 1);
      const w = gesto.v0[2] * f, h = gesto.v0[3] * f;
      // El punto del mapa que estaba bajo los dedos sigue bajo los dedos.
      fijar(encajar([gesto.p0[0] - (mx - r.left) / r.width * w, gesto.p0[1] - (my - r.top) / r.height * h, w, h]));
      marcarMano(vista[2] < completo[2] * .999); sinToque = Date.now() + 400;
      e.preventDefault();
    } else if (gesto.tipo === "arrastre" && e.touches.length === 1) {
      const t = e.touches[0], dx = t.clientX - gesto.x0, dy = t.clientY - gesto.y0;
      if (!gesto.movido && Math.hypot(dx, dy) < 6) return;
      gesto.movido = true; sinToque = Date.now() + 400;
      const v = gesto.v0;
      fijar(encajar([v[0] - dx / r.width * v[2], v[1] - dy / r.height * v[3], v[2], v[3]]));
      e.preventDefault();
    }
  }, { passive: false });
  svg.addEventListener("touchend", e => { if (e.touches.length === 0) gesto = null; else if (e.touches.length === 1 && gesto?.tipo === "pellizco") gesto = null; });
  // Tras pellizcar o arrastrar, el toque no selecciona nada.
  svg.addEventListener("click", e => { if (Date.now() < sinToque) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ── Subdivisiones (municipios / zonas del NWS) ──
  const subGeo = new Map(), subNiv = new Map();
  const cargarSubGeo = id => (subGeo.has(id) ? subGeo.get(id) : (subGeo.set(id, json(`data/subdiv/${geo.sala}/${id}.json?v=9`).catch(() => null)), subGeo.get(id)));
  const cargarSubNiv = pid => (subNiv.has(pid) ? subNiv.get(pid) : (subNiv.set(pid, json(datos.bases[pid] + "subdivisiones.json", { cache: "no-cache" })
    .then(x => { const sa = x.salas?.[geo.sala]; if (sa?.tronadas) tronSub.set(pid, sa.tronadas); return sa?.dias || null; }).catch(() => null)), subNiv.get(pid)));
  const tronSub = new Map();
  // Un peligro sin datos por subdivisión en esta sala (null) toma el nivel de la división, como si no hubiera tabla.
  // Tronadas de una subdivisión: de subdivisiones.json si las trae; si no, las de su estado o división.
  // «Todos»: niveles de cada peligro (división o subdivisión) para el globo: un chip «número + peligro» por peligro.
  const nivelesDiv = id => { const ps = peligrosDe(crudo(id));
    return { lista: datos.peligros.map(pid => ({ pid, n: visible(ps[pid] || null).n })), tron: !!ps.tormentas?.tronadas }; };
  const nivelesSub = (sid, estado) => {
    const lista = datos.peligros.map(pid => { const t = listos.niv.get(pid), v = t ? t[String(diaSel)]?.[sid] : null;
      return { pid, n: t ? (Array.isArray(v) ? v[0] : v || 0) : estado ? visible(peligrosDe(crudo(estado))[pid] || null).n : 0 }; });
    const t = tronSub.get("tormentas");
    return { lista, tron: t ? !!t[String(diaSel)]?.[sid] : estado ? !!peligrosDe(crudo(estado)).tormentas?.tronadas : false };
  };
  const chipsTodos = ({ lista, tron }) => {
    const con = lista.filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    const out = con.map(({ pid, n }) => { const c = el("span", "riesgo__chip riesgo__chip-peligro", `${n} ${PELIGROS.find(p => p.id === pid).corto}`);
      c.style.background = COLOR[n]; c.style.color = TEXTO[n]; return c; });
    if (tron && !con.some(x => x.pid === "tormentas")) { const c = el("span", "riesgo__chip riesgo__chip-peligro", "Tronadas"); c.style.background = TRONADAS; c.style.color = TEXTO[0]; out.push(c); }
    return out.length ? out : [chip(0)];
  };
  const tronDe = (sid, d = diaSel, estado = null) => {
    if (peligroSel !== "tormentas") return false;
    const t = tronSub.get("tormentas");
    return t ? !!t[String(d)]?.[sid] : estado ? tronDiv(estado, d) : false;
  };
  const listos = { geo: new Map(), niv: new Map() };
  // estado: si un peligro aún no trae datos por subdivisión, la subdivisión toma el nivel de su estado o división.
  function nivelSub(sid, d = diaSel, estado = null) {
    const ids = peligroSel === "todos" ? datos.peligros : [peligroSel];
    let mejor = { n: 0, pid: null };
    for (const pid of ids) {
      const tabla = listos.niv.get(pid);
      const v = tabla ? tabla[String(d)]?.[sid] : estado ? [visible(peligrosDe(crudo(estado, d))[pid] || null).n, null] : 0;
      const n = Array.isArray(v) ? v[0] : v || 0;
      if (n > mejor.n) mejor = { n, pid, pct: Array.isArray(v) ? v[1] : null };
    }
    return mejor;
  }
  function pintarSub() {
    const grupo = grupoDe(selec);
    if (!grupo) { capaSub.replaceChildren(); zoomCtx.replaceChildren(); zoomBorde.removeAttribute("d"); capaZoom.dataset.grupo = ""; svg.classList.remove("es-detalle", "vecinos-finos"); return; }
    const g = listos.geo.get(grupo);
    if (!g || (tieneSub(selec) && !datos.peligros.every(pid => listos.niv.has(pid)))) {
      Promise.all([cargarSubGeo(grupo), ...(tieneSub(selec) ? datos.peligros.map(pid => cargarSubNiv(pid).then(v => listos.niv.set(pid, v))) : [])])
        .then(([gg]) => { if (gg) { listos.geo.set(grupo, gg); if (grupoDe(selec) === grupo) pintar(); } });
      return;
    }
    if (capaZoom.dataset.grupo !== grupo) {
      capaSub.replaceChildren(); zoomCtx.replaceChildren();
      g.contexto.forEach(c => {
        const p = document.createElementNS(SVG, "path"); p.setAttribute("d", typeof c === "string" ? c : c.d);
        if (c.id && formas.has(c.id)) { p.dataset.id = c.id; p.setAttribute("role", "button"); p.setAttribute("aria-label", formas.get(c.id).dv.nombre); }
        if (c.miembros) {                       // isla pequeña vecina: una pieza; nombre de la isla o del país
          p.dataset.miembros = c.miembros.join(" "); p.dataset.isla = "1";
          const dv = formas.get(c.id)?.dv; if (dv) p.setAttribute("aria-label", c.miembros.length > 1 ? PAIS[dv.pais] || dv.pais : dv.nombre);
        }
        zoomCtx.append(p);
      });
      g.subdivisiones.forEach(sd => {
        const p = document.createElementNS(SVG, "path"); p.setAttribute("d", sd.d); p.dataset.sub = sd.id;
        if (!tieneSub(selec)) { p.dataset.id = sd.id; p.setAttribute("tabindex", "0"); p.setAttribute("role", "button"); p.setAttribute("aria-label", sd.nombre); }
        capaSub.append(p);
      });
      zoomBorde.setAttribute("d", g.contorno || "");
      capaZoom.dataset.grupo = grupo;
    }
    svg.classList.add("es-detalle");
    // Con el mapa por municipios cargado, los estados vecinos también se ven por municipios (la capa nacional queda
    // visible debajo del zoom y se ocultan sus siluetas de estado completo).
    const finos = !!fina && tieneSub(selec);
    svg.classList.toggle("vecinos-finos", finos);
    if (finos) { const conFina = new Set(fina.municipios.map(m => m.e)); [...zoomCtx.children].forEach(p => p.classList.toggle("tiene-fina", conFina.has(p.dataset.id))); }
    // Vecinos con su propio nivel (estados, provincias o departamentos de la sala); fuera de la sala, gris.
    [...zoomCtx.children].forEach(p => {
      if (p.dataset.miembros) { const ms = p.dataset.miembros.split(" ").filter(m => formas.has(m));
        if (ms.length) p.dataset.id = ms.reduce((a, m) => (registro(m).v.n > registro(a).v.n ? m : a)); }
      if (p.dataset.id) p.style.fill = tinteFondo(registro(p.dataset.id).v.n, tronDiv(p.dataset.id));
    });
    const porPais = !tieneSub(selec);
    // Isla pequeña: una sola pieza con el peor nivel de sus parroquias; tocarla abre la ficha de esa parroquia.
    if (g.miembros) {
      const peor1 = g.miembros.filter(m => formas.has(m)).reduce((a, m) => (registro(m).v.n > registro(a).v.n ? m : a), selec);
      [...capaSub.children].forEach(p => {
        p.style.fill = tinteFondo(registro(peor1).v.n, tronDiv(peor1)); p.dataset.id = peor1; p.dataset.isla = "1";
        const dv = formas.get(peor1).dv; p.setAttribute("aria-label", g.miembros.length > 1 ? PAIS[dv.pais] || dv.pais : dv.nombre);
      });
      return;
    }
    [...capaSub.children].forEach(p => {
      const n = porPais ? registro(p.dataset.sub).v.n : nivelSub(p.dataset.sub, diaSel, selec).n;
      p.style.fill = tinteFondo(n, porPais ? tronDiv(p.dataset.sub) : tronDe(p.dataset.sub, diaSel, selec));
      p.classList.toggle("es-seleccionada", porPais ? p.dataset.sub === selec : p.dataset.sub === subSel);
      if (!porPais && subElegible()) { p.dataset.zona = "1"; p.setAttribute("tabindex", "0"); p.setAttribute("role", "button"); }
    });
    { const sel = capaSub.querySelector(".es-seleccionada"); if (sel) capaSub.append(sel); }
  }

  function pintarFina() {
    if (!fina) return;
    // Sin transparencias: los polígonos de municipio cubren lagunas y franjas de costa, y con opacidad se veían grises
    // sobre el mar. Aclarar = mezclar con el crema (contornos encendidos o estado vecino del seleccionado).
    const zoomFino = svg.classList.contains("vecinos-finos");
    [...capaFina.children].forEach(p => {
      const vecino = selec != null && p.dataset.e !== selec;
      const t = conContornos ? .55 : vecino && zoomFino ? .4 : 0;
      p.style.fill = p.style.stroke = mezclar(tinte(nivelSub(p.dataset.sub, diaSel, p.dataset.e).n, tronDe(p.dataset.sub, diaSel, p.dataset.e)), t);
      p.classList.toggle("es-atenuada", vecino && !zoomFino);
    });
    [...capaFinaBordes.children].forEach(p => p.dataset.e && p.classList.toggle("es-seleccionada", p.dataset.e === selec));
  }
  /* Sudamérica: sin mapa completo por subdivisiones, pero cada división toma el nivel de su subdivisión más alta
     (la misma regla que los estados de México), para que el mapa y el zoom digan lo mismo. La división va en el id:
     COL-1318-0013 pertenece a COL-1318. */
  async function maxSubSudamerica() {
    await Promise.all(datos.peligros.map(pid => cargarSubNiv(pid).then(v => listos.niv.set(pid, v))));
    for (const pid of datos.peligros) {
      const tabla = listos.niv.get(pid); if (!tabla) continue;
      for (const [d, subs] of Object.entries(tabla)) {
        const dd = datos.dias[d]; if (!dd) continue;
        const max = {};
        for (const [sid, v] of Object.entries(subs)) { const e = sid.split("-").slice(0, 2).join("-"), n = Array.isArray(v) ? v[0] : v || 0; if (n > (max[e] || 0)) max[e] = n; }
        for (const [e, n] of Object.entries(max)) {
          const reg = (dd.divisiones[e] ||= { peligros: {} });
          (reg.peligros[pid] ||= { n: 0, celdas: 0, por_nivel: {} }).max_sub = n;
        }
      }
    }
    pintar();
  }
  async function cargarFina() {
    const g = await json(`data/subdiv/${geo.sala}/_nacional.json?v=2`).catch(() => null);
    if (!g) return geo.sala.startsWith("sudamerica") || geo.sala === "centroamerica" || geo.sala === "caribe" ? maxSubSudamerica() : undefined;
    await Promise.all(datos.peligros.map(pid => cargarSubNiv(pid).then(v => listos.niv.set(pid, v))));
    // Nivel del estado = el más alto de sus municipios (decisión del usuario, 10 dic): se guarda en cada registro.
    const estadoDe = new Map(g.municipios.map(m => [m.id, m.e]));
    for (const pid of datos.peligros) {
      const tabla = listos.niv.get(pid); if (!tabla) continue;
      for (const [d, subs] of Object.entries(tabla)) {
        const dd = datos.dias[d]; if (!dd) continue;
        const max = {};
        for (const [sid, v] of Object.entries(subs)) { const e = estadoDe.get(sid), n = Array.isArray(v) ? v[0] : v || 0; if (e && n > (max[e] || 0)) max[e] = n; }
        for (const [e, n] of Object.entries(max)) {
          const reg = (dd.divisiones[e] ||= { peligros: {} });
          (reg.peligros[pid] ||= { n: 0, celdas: 0, por_nivel: {} }).max_sub = n;
        }
      }
    }
    g.municipios.forEach(m => {
      const p = document.createElementNS(SVG, "path"); p.setAttribute("d", m.d); p.dataset.sub = m.id; p.dataset.e = m.e; p.dataset.n = m.n;
      capaFina.append(p);
    });
    // Líneas finas de los municipios en un único trazado (barato de dibujar), debajo de las fronteras de estado.
    const lineas = document.createElementNS(SVG, "path"); lineas.setAttribute("class", "riesgo__fina-lineas");
    lineas.setAttribute("d", g.municipios.map(m => m.d).join("")); capaFinaBordes.append(lineas);
    // Lagunas y bahías que los municipios incluyen como si fueran tierra (Términos, Chetumal, Tamiahua…): se pintan de
    // agua, también en el zoom. No captan el ratón: el municipio sigue respondiendo.
    if (g.agua) for (const [destino, antes] of [[capaFinaBordes, null], [capaZoom, zoomBorde], [svg, capaContornos.nextSibling]]) {
      const w = document.createElementNS(SVG, "path"); w.setAttribute("d", g.agua); w.setAttribute("class", "riesgo__agua" + (destino === svg ? " es-sobre-contornos" : "")); destino.insertBefore(w, antes);
    }
    for (const cls of ["riesgo__fina-halo", "riesgo__fina-borde"])
      g.estados.forEach(e => { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", e.d); p.dataset.e = e.id; p.setAttribute("class", cls); capaFinaBordes.append(p); });
    // Fronteras de país (Sudamérica, 20 dic 2026): de los mismos municipios y solo en tierra, más gruesas que las de
    // estado; sustituyen a las de Natural Earth, que no coinciden con esta geometría.
    if (g.fronteras) {
      for (const cls of ["riesgo__fina-pais-halo", "riesgo__fina-pais"]) { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", g.fronteras); p.setAttribute("class", cls); capaFinaBordes.append(p); }
      svg.classList.add("con-fronteras-finas");
    }
    // Las divisiones que ya se ven por subdivisiones quedan debajo sin relleno (otra fuente, otra costa).
    new Set(g.municipios.map(m => m.e)).forEach(e => formas.get(e)?.p.classList.add("tiene-fina"));
    const unidad = geo.sala === "mexico" ? "municipio" : "zona del NWS de Puerto Rico";
    // Sudamérica (20 dic 2026): también el mapa completo por subdivisiones, como México.
    if (geo.sala === "sudamerica_norte") notaLeyenda.textContent = `El mapa se pinta por municipios: cada municipio toma el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Cada ${singular} toma el nivel de su municipio más alto. Las Dependencias Federales van enteras.`;
    else if (geo.sala === "sudamerica_oeste") notaLeyenda.textContent = `El mapa se pinta por cantones (Ecuador) y provincias (Perú): cada uno toma el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Cada ${singular} toma el nivel de su subdivisión más alta. El Callao va entero.`;
    else if (geo.sala === "centroamerica") notaLeyenda.textContent = `El mapa se pinta por municipios (cantones en Costa Rica, distritos en Panamá): cada uno toma el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Cada ${singular} toma el nivel de su municipio más alto. Belice va por distritos.`;
    else if (geo.sala === "mexico") notaLeyenda.textContent = `El mapa se pinta por municipios: cada ${unidad} toma el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Cada ${singular} toma el nivel de su municipio más alto.`;
    else if (geo.sala === "caribe") notaLeyenda.textContent = `República Dominicana y Cuba se pintan por municipios, Haití por comunas y Puerto Rico por zonas del NWS: cada uno toma el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Cada ${singular} toma el nivel de su municipio más alto. Jamaica, Bahamas y las islas pequeñas van por provincias o enteras.`;
    else notaLeyenda.textContent += ` Puerto Rico se pinta por zonas del NWS, con el 25 % de su superficie o unos 2.500 km².`;
    fina = g; svg.classList.add("con-fina"); pintar();
  }

  function pintar() {
    pintarSub();
    pintarContornos();
    pintarFina();
    if (zoomDe !== grupoDe(selec)) { zoomDe = grupoDe(selec); marcarMano(false); animar(cajaDe(zoomDe ? selec : null)); }
    svg.classList.toggle("es-cerca", !!zoomDe);
    leyenda.querySelector(".riesgo__leyenda-tronadas").hidden = peligroSel !== "tormentas";
    salir.hidden = !selec && !aMano; verFlechas();
    formas.forEach(({ dv, p }, id) => {
      const { id: pid, v } = registro(id);
      // Con subdivisiones a la vista, la división de fondo queda neutra: los huecos no deben parecer un nivel.
      p.style.fill = tinteFondo(v.n, tronDiv(id));
      p.classList.toggle("es-atenuada", selec != null && selec !== id);
      p.classList.toggle("es-seleccionada", selec === id);
      p.setAttribute("aria-label", `${dv.nombre}, ${PAIS[dv.pais] || dv.pais}: ${NIVELES[v.n]}` +
        (v.n && pid ? ` por ${NOMBRE_PELIGRO[pid].toLowerCase()}, ${v.porSub ? "en alguno de sus municipios" : `en ${porc(v.pct)} del territorio`}` : ""));
      p.setAttribute("aria-pressed", String(selec === id));
    });
    if (selec) capa.append(formas.get(selec).p);          // el borde de la seleccionada por encima de los vecinos
    [...dias.children].forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.dia) === diaSel)));
    [...peligrosBar.children].filter(b => b.dataset.peligro).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.peligro === peligroSel)));
    if (datos && diaSel) {
      const d = datos.dias[String(diaSel)];
      const ids = peligroSel === "todos" ? datos.peligros : [peligroSel];
      const lluviaV = ids.includes("lluvia") && datos.ventanas.lluvia?.[diaSel];
      const otros = ids.filter(id => id !== "lluvia" && datos.ventanas[id]?.[diaSel]);
      let otroV = otros.length && datos.ventanas[otros[0]][diaSel];
      // Todos los peligros comparten la ventana de 12Z a 12Z: si coincide con la de la lluvia, una sola línea.
      if (lluviaV && otroV && otroV.desde === lluviaV.desde && otroV.hasta === lluviaV.hasta) otroV = null;
      const [huso, zona] = HUSO[geo.sala] || [-4, "hora de RD"];
      const nombres = otros.map(id => PELIGROS.find(p => p.id === id).corto.toLowerCase());
      const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0] || "";
      const partes = [];
      if (lluviaV) partes.push(`${otroV ? "Lluvia: " : ""}${horaRD(lluviaV.desde, huso)} → ${horaRD(lluviaV.hasta, huso)}`);
      if (otroV) partes.push(`${lluviaV ? lista.charAt(0).toUpperCase() + lista.slice(1) + ": " : ""}${horaRD(otroV.desde, huso)} → ${horaRD(otroV.hasta, huso)}`);
      meta.textContent = partes.length ? `Válida ${partes.join(" · ")} (${zona})` +
        (lluviaV && d.sistemas < 4 ? ` · lluvia con cobertura reducida (${d.sistemas} de 4 sistemas)` : "") : "";
    }
    grid.classList.toggle("es-ficha", !!selec);   // con una división elegida, la ficha va debajo del mapa, a todo lo ancho
    panel.replaceChildren(selec ? (subSel && subElegible() ? fichaZona(selec, subSel) : ficha(selec)) : resumen());
    // Hora a hora: debajo del mapa, solo con una división elegida.
    serieBox.hidden = !selec;
    if (selec) {
      const id = selec;
      serieBox.replaceChildren(el("p", "serie__vacio", "Cargando la serie cada 6 horas…"));
      // Riesgo de 24 h de cada peligro y día, para dibujarlo encima de los bloques de 6 h.
      const diario = {};
      // Todos los días de la edición (no solo los 3 del mapa): la serie llega más lejos.
      const todosDias = Object.keys(datos?.dias || {}).map(Number).sort((a, b) => a - b);
      for (const pid of datos?.peligros || []) diario[pid] = todosDias.map(d => {
        const w = datos.ventanas[pid]?.[d]; if (!w) return null;
        const x = peligrosDe(crudo(id, d))[pid] || null;
        return { desde: w.desde, hasta: w.hasta, n: visible(x).n, ...(pid === "tormentas" && x?.prob ? { sev: x.prob, tron: !!x.tronadas } : {}),
                 etiqueta: dia(datos.dias[String(d)].valida_desde) };   // el mismo nombre de día que los botones del mapa
      }).filter(Boolean);
      cargarSerie(`${SERIE_BASE}${geo.sala}.json`).then(serie => { if (selec === id) dibujarSerie(serieBox, serie, id, diario); });
    }
  }

  function resumen() {
    const box = el("div", "riesgo__resumen");
    const que = peligroSel === "todos" ? "" : ` · ${PELIGROS.find(p => p.id === peligroSel).corto}`;
    box.append(el("h3", "riesgo__panel-titulo", aviso ? "Sin datos" : `${plural} por nivel · Día ${diaSel}${que}`));
    if (aviso) { box.append(el("p", "riesgo__vacio", aviso)); return box; }
    if (peligroSel !== "todos" && !disponibles.has(peligroSel)) {
      box.append(el("p", "riesgo__vacio", `${NOMBRE_PELIGRO[peligroSel]}: el Laboratorio todavía no calcula este peligro. Se sumará al mapa cuando esté validado.`));
      return box;
    }
    const todas = [...formas.values()].map(({ dv }) => ({ dv, ...registro(dv.id) }));
    const filas = todas.filter(f => f.v.n > 0)
      .sort((a, b) => b.v.n - a.v.n || b.v.pct - a.v.pct || a.dv.nombre.localeCompare(b.dv.nombre));
    // Divisiones con algo de señal que no llega al 10 %: se nombran aparte para que no se pierdan.
    const puntuales = todas.filter(f => f.v.n === 0 && f.x?.n > 0).sort((a, b) => b.x.n - a.x.n || a.dv.nombre.localeCompare(b.dv.nombre));
    if (!filas.length) {
      box.append(el("p", "riesgo__vacio", peligroSel === "lluvia" ? `Ninguna ${singular === "provincia" ? "provincia" : singular} con lluvia significativa en más del ${UMBRAL} % de su territorio este día.`
        : `Sin eventos significativos en más del ${UMBRAL} % de ninguna ${singular === "provincia" ? "provincia" : singular} este día.`));
    } else {
      // Varias naciones (Caribe, Centroamérica): la lista va agrupada por país, el de nivel más alto primero.
      // Varias naciones (Caribe, Centroamérica): la lista va agrupada por país; México, por región. El grupo de nivel
      // más alto primero.
      const REGION_MX = { "MEX-2706": "Noroeste", "MEX-2707": "Noroeste", "MEX-2712": "Noroeste", "MEX-2711": "Noroeste", "MEX-2709": "Norte", "MEX-2710": "Norte", "MEX-2708": "Norte", "MEX-2713": "Norte", "MEX-2714": "Noreste", "MEX-2716": "Noreste", "MEX-2719": "Occidente", "MEX-2718": "Occidente", "MEX-2721": "Occidente", "MEX-2720": "Occidente", "MEX-2717": "Occidente", "MEX-2727": "Centro", "MEX-2731": "Centro", "MEX-2732": "Centro", "MEX-2724": "Centro", "MEX-2726": "Centro", "MEX-2730": "Centro", "MEX-2733": "Centro", "MEX-2728": "Centro", "MEX-2715": "Centro", "MEX-2734": "Golfo", "MEX-2725": "Golfo", "MEX-2729": "Sur", "MEX-2723": "Sur", "MEX-2735": "Sur", "MEX-2722": "Península", "MEX-2737": "Península", "MEX-2736": "Península" };
      const grupoDe = dv => geo.sala === "mexico" ? REGION_MX[dv.id] || (dv.id.startsWith("MEX+") ? "Península" : "Otras") : dv.pais;
      const nombreGrupo = g => geo.sala === "mexico" ? g : PAIS[g] || g;
      const paises = [...new Set(filas.map(f => grupoDe(f.dv)))];
      const porPais = paises.length > 1;
      if (porPais) {
        const maxDe = g => Math.max(...filas.filter(f => grupoDe(f.dv) === g).map(f => f.v.n));
        paises.sort((a, b2) => maxDe(b2) - maxDe(a) || nombreGrupo(a).localeCompare(nombreGrupo(b2), "es"));
        const orden = new Map(paises.map((x, i) => [x, i]));
        filas.sort((a, b2) => orden.get(grupoDe(a.dv)) - orden.get(grupoDe(b2.dv)));
      }
      const fila = ({ dv, v }) => {
        const b = el("button", "riesgo__fila"); b.type = "button";
        const pais = porPais && geo.sala !== "mexico" ? "" : porPais ? "" : PAIS[dv.pais] || dv.pais;
        // «Todos»: en vez de «Alto · 7 %» y el peligro aparte, un chip «número + peligro» por cada peligro con nivel.
        const nivelTxt = peligroSel === "todos" ? (() => { const sp = el("span", "riesgo__fila-nivel riesgo__fila-chips"); sp.append(...chipsTodos(nivelesDiv(dv.id))); return sp; })()
          : el("span", "riesgo__fila-nivel", v.porSub ? `${NIVELES[v.n]} · en municipios` : `${NIVELES[v.n]} · ${pctCorto(v.pct)}`);
        b.append(muestra(v.n), el("span", "riesgo__fila-nombre", dv.nombre), el("span", "riesgo__fila-pais", pais), nivelTxt);
        b.addEventListener("click", () => seleccionar(dv.id));
        const li = el("li"); li.append(b); return li;
      };
      if (!porPais) { const ul = el("ul", "riesgo__lista"); filas.forEach(f => ul.append(fila(f))); box.append(ul); }
      else {
        // Un desplegable por país (cerrado; el de nivel más alto, abierto): país, cuántas y el nivel más alto por peligro.
        paises.forEach((pa, i) => {
          const suyas = filas.filter(f => grupoDe(f.dv) === pa);
          const det = el("details", "riesgo__pais"); if (i === 0) det.open = true;
          const sum = el("summary", "riesgo__pais-cab");
          const peor = {};   // nivel más alto de cada peligro en el país
          suyas.forEach(f => { const ps = peligrosDe(crudo(f.dv.id));
            (peligroSel === "todos" ? datos.peligros : [peligroSel]).forEach(pid => { peor[pid] = Math.max(peor[pid] || 0, visible(ps[pid] || null).n); }); });
          const chips = el("span", "riesgo__fila-chips");
          chips.append(...chipsTodos({ lista: Object.entries(peor).map(([pid, n]) => ({ pid, n })), tron: false }));
          sum.append(el("span", "riesgo__pais-nombre", nombreGrupo(pa)), el("span", "riesgo__pais-n", `${suyas.length}`), chips);
          const ul = el("ul", "riesgo__lista"); suyas.forEach(f => ul.append(fila(f)));
          det.append(sum, ul); box.append(det);
        });
      }
    }
    // Tormentas: las divisiones sin nivel pero con tronadas, en una línea (como en el mapa, en verde claro).
    const conTron = peligroSel === "tormentas" ? todas.filter(f => f.v.n === 0 && tronDiv(f.dv.id)).sort((a, b) => a.dv.nombre.localeCompare(b.dv.nombre, "es")) : [];
    if (conTron.length) {
      const p = el("p", "riesgo__puntuales");
      const m = el("span", "riesgo__muestra"); m.style.background = TRONADAS;
      p.append(m, el("strong", null, " Tronadas (sin nivel): "));
      conTron.forEach(({ dv }, i) => {
        const b = el("button", "riesgo__enlace", dv.nombre); b.type = "button";
        b.addEventListener("click", () => seleccionar(dv.id));
        p.append(b, i < conTron.length - 1 ? ", " : ".");
      });
      box.append(p);
    }
    if (puntuales.length) {
      const p = el("p", "riesgo__puntuales");
      p.append(el("strong", null, "Puntual (menos del 10 %): "));
      puntuales.forEach(({ dv, x }, i) => {
        const b = el("button", "riesgo__enlace", `${dv.nombre} (${NIVELES[x.n]})`); b.type = "button";
        b.addEventListener("click", () => seleccionar(dv.id));
        p.append(b, i < puntuales.length - 1 ? ", " : ".");
      });
      box.append(p);
    }
    box.append(el("p", "riesgo__ayuda", `El % es la parte ${art} con ese nivel o peor. Toca ${singular === "provincia" ? "una" : "un"} ${singular} en el mapa o en la lista para ver su ficha.`));
    return box;
  }

  /* ── Ficha de una división: nivel en grande, cuánto territorio, peligros, cifras y los 3 días (rediseño 6 dic 2026). ── */
  const ICONO = { lluvia: "🌧️", calor: "🌡️", frio: "🥶", viento: "💨", tormentas: "⛈️", nieve: "❄️", hielo: "🧊", costa: "🌊" };

  /* Barra de probabilidad: etiqueta, barra proporcional y el %. */
  function barra(lista, etiqueta, valor, umbral = true) {
    const li = el("li", "ficha__prob");
    const pista = el("span", "ficha__pista"); const relleno = el("span", "ficha__relleno");
    relleno.style.width = `${Math.max(0, Math.min(100, valor || 0))}%`; pista.append(relleno);
    li.append(el("span", "ficha__prob-txt", umbral ? `${etiqueta} o más` : etiqueta), pista, el("strong", null, pct(valor)));
    lista.append(li);
  }
  /* Umbrales con probabilidad: los que tienen algo y el primero en 0 %; el resto se resume en una línea. */
  function barras(box, filas) {
    const ul = el("ul", "ficha__probs");
    const conValor = filas.filter(([, v]) => v > 0);
    const primerCero = filas.find(([, v]) => !(v > 0));
    conValor.forEach(([k, v]) => barra(ul, k, v));
    if (primerCero) box.append(ul, el("p", "ficha__nada", conValor.length ? `0 % de ${primerCero[0]} o más.` : `0 % incluso para ${primerCero[0]} o más.`));
    else box.append(ul);
  }

  function cifrasLluvia(box, x) {
    const sec = el("section", "ficha__cifras");
    sec.append(el("h4", "ficha__cifras-titulo", `${ICONO.lluvia} Lluvia`));
    if (!(x.p25 > 0)) { sec.append(el("p", "ficha__nada", "Ningún escenario deja 25 mm o más: no se espera lluvia fuerte.")); box.append(sec); return; }
    if (x.media != null) {
      const g = el("p", "ficha__grande"); g.append(el("strong", null, mm(x.media)), el("span", null, "si llueve fuerte (media de los escenarios)")); sec.append(g);
    }
    const filas = [["25 mm", x.p25]];
    if (x.exc) filas.push(["50 mm", x.exc["50"]], ["100 mm", x.exc["100"]]);
    barras(sec, filas);
    box.append(sec);
  }

  const CIFRAS = {
    viento: { nombre: "Viento", valor: "viento más fuerte esperado", unidad: "km/h" },
    calor: { nombre: "Calor", valor: "máxima más alta esperada", unidad: "°C" },
    frio: { nombre: "Frío", valor: "mínima más baja esperada", unidad: "°C" },
    tormentas: { nombre: "Tormentas", valor: "", unidad: "" },
  };
  // Tormentas: rayos del día en grande y, debajo, qué peligros, qué tipo de tormenta y qué intensidad (todo en %).
  function cifrasTormentas(box, x) {
    const c = x.cifras || {}, sec = el("section", "ficha__cifras");
    sec.append(el("h4", "ficha__cifras-titulo", `${ICONO.tormentas} Tormentas`));
    if (c.p_tronadas != null) {
      const g = el("p", "ficha__grande"); g.append(el("strong", null, `${c.p_tronadas} %`), el("span", null, "probabilidad de rayos en el día")); sec.append(g);
    }
    // Tres columnas compactas (peligros · tipo · intensidad): nombre corto, barra fina y %, sin filas en 0 %.
    const p = x.prob || {};
    const grupos = [
      ["Peligros", [["Viento dañino", c.p_viento], ["Granizo", c.p_granizo], ["Tornado", c.p_tornado]]],
      ["Tipo", [["Pulso", c.p_pulsos], ["Organizadas", c.p_organizado], ["Supercélulas", c.p_supercelular]]],
      ["Intensidad", [["Fuertes", p["Tronadas fuertes"]], ["Sev. aisladas", p["Severas aisladas"]], ["Severas", p["Severas"]], ["Sev. intensas", p["Severas intensas"]]]],
    ];
    const rejilla = el("div", "ficha__tor");
    grupos.forEach(([titulo, filas]) => {
      const col = el("div", "ficha__tor-col"); col.append(el("span", "ficha__tor-tit", titulo));
      const con = filas.filter(([, v]) => v > 0);
      if (!con.length) col.append(el("span", "ficha__tor-nada", "0 %"));
      con.forEach(([k, v]) => {
        const f = el("div", "ficha__tor-fila"), pista = el("span", "ficha__tor-pista"), r = el("i");
        r.style.width = `${Math.min(100, v)}%`; pista.append(r);
        f.append(el("span", "ficha__tor-k", k), el("strong", null, `${v} %`), pista); col.append(f);
      });
      rejilla.append(col);
    });
    sec.append(rejilla);
    box.append(sec);
  }
  function cifrasOtro(box, pid, x) {
    if (pid === "tormentas" && x) return cifrasTormentas(box, x);
    if ((pid === "nieve" || pid === "hielo") && x?.prob) {   // probabilidad de cada umbral (lo más alto del estado)
      const sec = el("section", "ficha__cifras");
      sec.append(el("h4", "ficha__cifras-titulo", `${ICONO[pid]} ${NOMBRE_PELIGRO[pid]}: probabilidad`));
      barras(sec, Object.entries(x.prob).map(([k, v]) => [k.replace(/^≥\s*/, ""), v])); box.append(sec); return;
    }
    const t = CIFRAS[pid]; if (!t || !x) return;
    const sec = el("section", "ficha__cifras");
    sec.append(el("h4", "ficha__cifras-titulo", `${ICONO[pid]} ${t.nombre}`));
    if (x.valor != null) {
      const g = el("p", "ficha__grande"); g.append(el("strong", null, `${Math.round(x.valor)} ${t.unidad}`), el("span", null, t.valor)); sec.append(g);
    }
    const filas = Object.entries(x.prob || {}).map(([k, v]) => [k.replace(/^[≥>]=?\s*/, ""), v]);
    if (filas.length) barras(sec, filas);
    box.append(sec);
  }

  function ficha(id) {
    const { dv } = formas.get(id);
    const { id: pid, x, v } = registro(id);
    const box = el("div", "riesgo__ficha ficha");
    const volver = el("button", "riesgo__volver", `← ${plural.startsWith("Provincias") ? "Todas las" : "Todos los"} ${plural.toLowerCase()}`); volver.type = "button";
    volver.addEventListener("click", () => seleccionar(null));
    box.append(volver, el("p", "riesgo__ficha-pais", PAIS[dv.pais] || dv.pais), el("h3", "riesgo__ficha-nombre", dv.nombre));

    // 1 · El nivel, en grande y con su color.
    const textos = QUE[pid] || QUE_GENERAL;
    const banda = el("div", "ficha__banda");
    banda.style.setProperty("--nivel", COLOR[v.n]); banda.style.setProperty("--tinta", TEXTO[v.n]);
    const num = el("span", "ficha__num", v.n ? String(v.n) : "0");
    const cab = el("div", "ficha__banda-txt");
    cab.append(el("span", "ficha__nivel", v.n ? `Nivel ${v.n} de 6 · ${NIVELES[v.n]}` : "Sin categoría"),
      el("strong", "ficha__peligro", v.n && pid ? `${ICONO[pid] || ""} ${NOMBRE_PELIGRO[pid]}` : "Sin eventos significativos"),
      el("span", "ficha__que", textos[v.n]));
    banda.append(num, cab);
    box.append(banda);

    // 2 · Cuánto territorio: barra apilada por nivel y una frase corta.
    if (x?.n > 0) {
      const { exacto } = porNivel(x);
      const reparto = el("div", "ficha__reparto");
      const barraT = el("div", "ficha__territorio"); barraT.setAttribute("aria-hidden", "true");
      const partes = [];
      for (let n = 6; n >= 0; n--) {
        if (!(exacto[n] > 0)) continue;
        const s = el("span"); s.style.width = `${exacto[n]}%`; s.style.background = COLOR[n]; barraT.append(s);
        if (n) partes.push(`${NIVELES[n]} en ${porc(exacto[n])}`);
      }
      const frase = `Nivel ${partes.join(", ")} ${art}` + (exacto[0] > 0 ? `; el resto (${pctCorto(exacto[0])}), sin categoría.` : ".");
      reparto.append(el("p", "ficha__reparto-txt", frase), barraT);
      if (x.n > v.n) reparto.append(el("p", "riesgo__nota",
        `Hay zonas de nivel ${NIVELES[x.n]} en ${porc(porNivel(x).acum[x.n])} ${art}, pero no llegan al ${UMBRAL} % ni a unos 2.500 km²: por eso no cambian el color del mapa.`));
      box.append(reparto);
    }

    // 3 · Todos los peligros este día, en mosaicos; los que faltan, en una línea.
    const ps = peligrosDe(crudo(id));
    const mosaico = el("ul", "ficha__peligros");
    const pronto = [];
    PEL.forEach(pl => {
      if (!disponibles.has(pl.id)) { pronto.push(pl.nombre.toLowerCase()); return; }
      const y = ps[pl.id]; const w = visible(y);
      const tron = pl.id === "tormentas" && !w.n && !!y?.tronadas;   // sin nivel, pero con tronadas (≥ 10 % de rayos)
      const li = el("li", "ficha__pp" + (w.n || tron ? " es-activo" : ""));
      li.style.setProperty("--nivel", w.n || !tron ? COLOR[w.n] : TRONADAS);
      li.append(el("span", "ficha__pp-icono", ICONO[pl.id] || "⚠️"), el("span", "ficha__pp-nombre", pl.corto),
        el("span", "ficha__pp-nivel", w.n ? `${w.n} · ${NIVELES[w.n]}` : tron ? "Tronadas" : "Sin nivel"));
      if (y?.n > w.n) li.append(el("span", "ficha__pp-puntual", `puntual: ${NIVELES[y.n]}`));
      mosaico.append(li);
    });
    box.append(el("h4", "riesgo__subtitulo", "Todos los peligros este día"), mosaico);
    if (pronto.length) box.append(el("p", "ficha__pronto", `Próximamente: ${pronto.join(" y ")}.`));

    // 4 · Las cifras: lluvia y los peligros con señal (o el que se eligió arriba).
    const cifras = el("div", "ficha__bloque-cifras");
    const lluvia = ps.lluvia;
    if (lluvia && (peligroSel === "lluvia" || peligroSel === "todos")) cifrasLluvia(cifras, lluvia);
    OTROS.forEach(o => { if (peligroSel === o || (peligroSel === "todos" && ps[o]?.n > 0)) cifrasOtro(cifras, o, ps[o]); });
    const der = el("div", "ficha__col-der");
    if (cifras.childElementCount) der.append(el("h4", "riesgo__subtitulo", "En números"), cifras);

    // 5 · Los tres días, como botones de color.
    const evol = el("ol", "ficha__dias");
    listaDias.forEach(d => {
      const n = registro(id, d).v.n;
      const li = el("li"); const b = el("button", "ficha__dia"); b.type = "button";
      b.style.setProperty("--nivel", COLOR[n]); b.style.setProperty("--tinta", TEXTO[n]);
      b.setAttribute("aria-pressed", String(d === diaSel));
      b.append(el("span", "ficha__dia-fecha", d === 1 ? "Hoy" : dia(datos.dias[String(d)].valida_desde)), el("strong", null, n ? NIVELES[n] : "Sin nivel"));
      b.title = `Día ${d} · ${dia(datos.dias[String(d)].valida_desde)}`;
      b.addEventListener("click", () => { diaSel = d; pintar(); });
      li.append(b); evol.append(li);
    });
    // 6 · Municipios o zonas del NWS con nivel (resolución de unos 25 km).
    const g = listos.geo.get(id);
    if (g && tieneSub(id)) {
      const [uno, varios, fem] = tipoSub(geo.sala, id), un = fem ? "una" : "un";
      const filas = g.subdivisiones.map(sd => ({ sd, ...nivelSub(sd.id) })).filter(r => r.n > 0).sort((a, b) => b.n - a.n || a.sd.nombre.localeCompare(b.sd.nombre, "es"));
      const lista = el("ul", "ficha__subs");
      filas.slice(0, 40).forEach(r => {
        const li = el("li"); li.append(muestra(r.n), el("span", null, r.sd.nombre), el("small", null, `${NIVELES[r.n]}${peligroSel === "todos" && r.pid ? " · " + PELIGROS.find(p => p.id === r.pid).corto.toLowerCase() : ""}`));
        lista.append(li);
      });
      der.append(el("h4", "riesgo__subtitulo", `${varios} con nivel · ${filas.length} de ${g.subdivisiones.length}`),
        filas.length ? lista : el("p", "riesgo__ayuda", `${fem ? "Ninguna" : "Ningún"} ${uno} con nivel este día.`),
        ...(filas.length > 40 ? [el("p", "riesgo__ayuda", `Y ${filas.length - 40} más en el mapa.`)] : []),
        el("p", "riesgo__ayuda", `Cada ${uno} se pinta con el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km² (${plural.startsWith("Provincias") ? "las" : "los"} ${plural.toLowerCase()} usan el 10 %: en ${un} ${uno} no basta con rozar el borde de una zona). La zona es la del contorno del Laboratorio, la misma línea que se ve en el mapa. Es orientativo: no es más preciso que el modelo.`));
    }
    der.append(el("h4", "riesgo__subtitulo", "Los próximos días"), evol,
      el("p", "riesgo__ayuda", `Las cifras son los valores más altos dentro ${art}. Es un cálculo automático: sigue siempre los avisos oficiales de tu país.`));
    box.append(der);
    return box;
  }

  /* Ficha de una zona del NWS de Puerto Rico: su nivel, el de cada peligro y los próximos días, todo de la zona
     (subdivisiones.json). Las cifras en números (mm, rachas, %) aún se calculan para la isla entera, así que aquí no van. */
  function fichaZona(id, sid) {
    const { dv } = formas.get(id);
    const g = listos.geo.get(grupoDe(id));
    const sd = g?.subdivisiones.find(x => x.id === sid);
    const box = el("div", "riesgo__ficha ficha");
    const volver = el("button", "riesgo__volver", `← ${dv.nombre} entero`); volver.type = "button";
    volver.addEventListener("click", () => { subSel = null; pintar(); });
    box.append(volver, el("p", "riesgo__ficha-pais", `${dv.nombre} · ${tipoSub(geo.sala, id)[0]}`), el("h3", "riesgo__ficha-nombre", sd ? sd.nombre : sid));
    const { n, pid, pct } = nivelSub(sid, diaSel, id);
    const textos = QUE[pid] || QUE_GENERAL;
    const banda = el("div", "ficha__banda");
    banda.style.setProperty("--nivel", COLOR[n]); banda.style.setProperty("--tinta", TEXTO[n]);
    const cab = el("div", "ficha__banda-txt");
    cab.append(el("span", "ficha__nivel", n ? `Nivel ${n} de 6 · ${NIVELES[n]}` : "Sin categoría"),
      el("strong", "ficha__peligro", n && pid ? `${ICONO[pid] || ""} ${NOMBRE_PELIGRO[pid]}` : "Sin eventos significativos"),
      el("span", "ficha__que", textos[n]));
    banda.append(el("span", "ficha__num", String(n || 0)), cab);
    box.append(banda);
    if (n && pct != null) box.append(el("p", "ficha__reparto-txt", `Nivel ${NIVELES[n]} en ${porc(pct)} de la zona.`));
    const { lista, tron } = nivelesSub(sid, id);
    const mosaico = el("ul", "ficha__peligros");
    PEL.forEach(pl => {
      if (!disponibles.has(pl.id)) return;
      const w = lista.find(x => x.pid === pl.id)?.n || 0;
      const t = pl.id === "tormentas" && !w && tron;
      const li = el("li", "ficha__pp" + (w || t ? " es-activo" : ""));
      li.style.setProperty("--nivel", w || !t ? COLOR[w] : TRONADAS);
      li.append(el("span", "ficha__pp-icono", ICONO[pl.id] || "⚠️"), el("span", "ficha__pp-nombre", pl.corto),
        el("span", "ficha__pp-nivel", w ? `${w} · ${NIVELES[w]}` : t ? "Tronadas" : "Sin nivel"));
      mosaico.append(li);
    });
    box.append(el("h4", "riesgo__subtitulo", "Todos los peligros este día"), mosaico);
    const der = el("div", "ficha__col-der");
    const evol = el("ol", "ficha__dias");
    listaDias.forEach(d => {
      const nd = nivelSub(sid, d, id).n;
      const li = el("li"); const b = el("button", "ficha__dia"); b.type = "button";
      b.style.setProperty("--nivel", COLOR[nd]); b.style.setProperty("--tinta", TEXTO[nd]);
      b.setAttribute("aria-pressed", String(d === diaSel));
      b.append(el("span", "ficha__dia-fecha", d === 1 ? "Hoy" : dia(datos.dias[String(d)].valida_desde)), el("strong", null, nd ? NIVELES[nd] : "Sin nivel"));
      b.addEventListener("click", () => { diaSel = d; pintar(); });
      li.append(b); evol.append(li);
    });
    der.append(el("h4", "riesgo__subtitulo", "Los próximos días"), evol,
      el("p", "riesgo__ayuda", `La zona se pinta con el nivel más alto cuyo contorno cubre más del 25 % de su superficie o unos 2.500 km². Las cifras en números (lluvia, rachas, probabilidades) todavía se dan para ${dv.nombre} entero: vuelve a la isla para verlas. Sigue siempre los avisos oficiales.`));
    box.append(der);
    return box;
  }

  function seleccionar(id, historial = true) {
    subSel = null;
    selec = selec === id ? null : id;
    if (historial) history.pushState({ sel: selec }, "", selec ? `#${selec}` : location.pathname + location.search);
    pintar();
  }
  window.addEventListener("popstate", () => { const h = location.hash.slice(1); selec = formas.has(h) ? h : null; pintar(); });

  [{ id: "todos", corto: "Todos", nombre: "Nivel más alto entre todos los peligros" }, ...PEL].forEach(pl => {
    const b = el("button", "riesgo__peligro"); b.type = "button"; b.dataset.peligro = pl.id; b.title = pl.nombre;
    b.append(el("span", null, pl.corto));
    if (pl.id !== "todos" && !disponibles.has(pl.id)) { b.classList.add("es-pronto"); b.append(el("small", null, "pronto")); }
    b.addEventListener("click", () => { peligroSel = pl.id; pintar(); });
    peligrosBar.append(b);
  });
  if (hayContornos) {
    const t = el("button", "riesgo__peligro riesgo__toggle"); t.type = "button"; t.setAttribute("aria-pressed", "false");
    t.title = "Dibuja encima del mapa las zonas de cada nivel tal como salen del cálculo";
    t.append(el("span", null, "Contornos"));
    // Con contornos, un segundo botón quita los colores de municipios y divisiones de debajo (solo contornos).
    const sinFondo = el("button", "riesgo__peligro riesgo__toggle"); sinFondo.type = "button"; sinFondo.setAttribute("aria-pressed", "false");
    sinFondo.title = "Muestra solo los contornos, sin los colores de municipios y divisiones debajo"; sinFondo.hidden = true;
    sinFondo.append(el("span", null, "Solo contornos"));
    sinFondo.addEventListener("click", () => { const v = sinFondo.getAttribute("aria-pressed") !== "true"; sinFondo.setAttribute("aria-pressed", String(v)); svg.classList.toggle("solo-contornos", v); });
    t.addEventListener("click", () => {
      conContornos = !conContornos; t.setAttribute("aria-pressed", String(conContornos)); sinFondo.hidden = !conContornos;
      if (!conContornos) { sinFondo.setAttribute("aria-pressed", "false"); svg.classList.remove("solo-contornos"); }
      pintarSub(); pintarContornos(); pintarFina(); pintarDivisiones();
    });
    const capas = el("div", "riesgo__capas"); capas.setAttribute("role", "group"); capas.setAttribute("aria-label", "Capas del mapa");
    capas.append(t, sinFondo); mapa.append(capas);
  }
  listaDias.forEach(d => {
    const b = el("button", "riesgo__dia"); b.type = "button"; b.dataset.dia = String(d);
    b.append(el("strong", null, `Día ${d}`), el("span", null, dia(datos.dias[String(d)].valida_desde)));
    b.addEventListener("click", () => { diaSel = d; pintar(); });
    dias.append(b);
  });

  capa.addEventListener("click", e => { const id = e.target.dataset?.id; if (id) seleccionar(id); });
  capa.addEventListener("keydown", e => { const id = e.target.dataset?.id; if (id && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); seleccionar(id); } });
  capa.addEventListener("pointermove", e => {
    const id = e.target.dataset?.id; if (!id) { tooltip.hidden = true; return; }
    const { dv } = formas.get(id); const { id: pid, x, v } = registro(id);
    const extra = v.n ? (v.porSub ? " en algún municipio" : ` en ${porc(v.pct)}`) + (peligroSel === "todos" && pid ? ` · ${NOMBRE_PELIGRO[pid]}` : "")
      : x?.n ? ` · puntual ${NIVELES[x.n]}` : "";
    tooltip.replaceChildren(el("strong", null, dv.nombre), el("span", null, ` · ${PAIS[dv.pais] || dv.pais}`), el("br"),
      ...(peligroSel === "todos" ? chipsTodos(nivelesDiv(id)) : [chip(v.n, tronDiv(id)), ...(extra ? [el("span", "riesgo__tooltip-pct", extra)] : [])]));
    const r = mapa.getBoundingClientRect();
    tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`;
    tooltip.style.top = `${e.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  });
  capa.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  zoomCtx.addEventListener("click", e => { const id = e.target.dataset?.id; if (id && formas.has(id)) seleccionar(id); });
  zoomCtx.addEventListener("pointermove", e => {
    const id = e.target.dataset?.id; if (!id || !formas.has(id)) { tooltip.hidden = true; return; }
    const { dv } = formas.get(id), { id: pid, v } = registro(id);
    const isla = e.target.dataset.isla ? e.target.getAttribute("aria-label") : null;
    tooltip.replaceChildren(el("strong", null, isla || dv.nombre), ...(isla ? [] : [el("span", null, ` · ${PAIS[dv.pais] || dv.pais}`)]), el("br"),
      ...(peligroSel === "todos" ? chipsTodos(nivelesDiv(id)) : [chip(v.n, tronDiv(id))]));
    const r = mapa.getBoundingClientRect();
    tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`; tooltip.style.top = `${e.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  });
  zoomCtx.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  capaFina.addEventListener("click", e => { const id = e.target.dataset?.e; if (id && formas.has(id)) seleccionar(id); });
  capaFina.addEventListener("pointermove", e => {
    const t = e.target.dataset; if (!t?.sub) { tooltip.hidden = true; return; }
    const { n, pid, pct } = nivelSub(t.sub), dv = formas.get(t.e)?.dv;
    const extra = n ? (pct != null ? ` en ${porc(pct)}` : "") + (pid && peligroSel === "todos" ? ` · ${NOMBRE_PELIGRO[pid]}` : "") : "";
    tooltip.replaceChildren(el("strong", null, t.n), el("span", null, dv ? ` · ${dv.nombre}` : ""), el("br"),
      ...(peligroSel === "todos" ? chipsTodos(nivelesSub(t.sub, t.e)) : [chip(n, tronDe(t.sub, diaSel, t.e)), ...(extra ? [el("span", "riesgo__tooltip-pct", extra)] : [])]));
    const r = mapa.getBoundingClientRect();
    tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`; tooltip.style.top = `${e.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  });
  capaFina.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  capaSub.addEventListener("click", e => {
    const id = e.target.dataset?.id; if (id && formas.has(id)) return seleccionar(id);
    const sid = e.target.dataset?.sub;                      // zona de Puerto Rico: su ficha (otro toque, la isla)
    if (sid && subElegible()) { subSel = subSel === sid ? null : sid; pintar(); }
  });
  capaSub.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const id = e.target.dataset?.id; if (id && formas.has(id)) { e.preventDefault(); return seleccionar(id); }
    const sid = e.target.dataset?.sub; if (sid && subElegible()) { e.preventDefault(); subSel = subSel === sid ? null : sid; pintar(); }
  });
  capaSub.addEventListener("pointermove", e => {
    if (e.target.dataset?.id && formas.has(e.target.dataset.id)) {     // país: la provincia, como en el mapa regional
      const id = e.target.dataset.id, { dv } = formas.get(id), { id: pid, v } = registro(id);
      tooltip.replaceChildren(el("strong", null, e.target.dataset.isla ? e.target.getAttribute("aria-label") : dv.nombre), el("br"),
        ...(peligroSel === "todos" ? chipsTodos(nivelesDiv(id)) : [chip(v.n, tronDiv(id))]));
      const r = mapa.getBoundingClientRect();
      tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`; tooltip.style.top = `${e.clientY - r.top + 14}px`;
      tooltip.hidden = false; return;
    }
    const sid = e.target.dataset?.sub; const g = sid && listos.geo.get(capaZoom.dataset.grupo);
    const sd = g?.subdivisiones.find(x => x.id === sid); if (!sd) { tooltip.hidden = true; return; }
    const { n, pid, pct } = nivelSub(sid);
    const extra = n ? (pct != null ? ` en ${porc(pct)}` : "") + (pid && peligroSel === "todos" ? ` · ${NOMBRE_PELIGRO[pid]}` : "") : "";
    tooltip.replaceChildren(el("strong", null, sd.nombre), el("span", null, ` · ${tipoSub(geo.sala, sid)[0]}`), el("br"),
      ...(peligroSel === "todos" ? chipsTodos(nivelesSub(sid, selec)) : [chip(n, tronDe(sid, diaSel, selec)), ...(extra ? [el("span", "riesgo__tooltip-pct", extra)] : [])]));
    const r = mapa.getBoundingClientRect();
    tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`;
    tooltip.style.top = `${e.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  });
  capaSub.addEventListener("pointerleave", () => { tooltip.hidden = true; });

  const cuerpo = root.querySelector(".riesgo__cuerpo");
  const grid = el("div", "riesgo__grid");
  const izquierda = el("div", "riesgo__izq"); izquierda.append(mapa, leyenda);
  grid.append(izquierda, panel);
  const hoy = PEL.filter(p => disponibles.has(p.id)).map(p => p.nombre.toLowerCase());
  const prelim = ["viento", "calor", "frio"].filter(id => disponibles.has(id)).map((id, i) => { const c = PELIGROS.find(p => p.id === id).corto; return i ? c.toLowerCase() : c; });
  const pie = el("p", "riesgo__pie", `Experimental · Laboratorio meteorológico de Fenómenos Media, con el superensamble (GEFS, IFS-ENS, AIFS-ENS y AIGEFS). ` +
    `Por ahora incluye ${hoy.length ? hoy.join(", ") : "ningún peligro"}; los demás se irán sumando.` +
    (prelim.length ? ` ${prelim.join(", ").replace(/, ([^,]*)$/, " y $1")} ${prelim.length > 1 ? "son una versión preliminar" : "es una versión preliminar"} (V0.1, sin calibrar).` : "") + " No es un aviso oficial. ");
  pie.append("Cómo se calcula: ");
  PEL.filter(p => METODO[p.id] && disponibles.has(p.id)).forEach((p, i, xs) => {
    const a = el("a", null, p.corto.toLowerCase()); a.href = METODO[p.id]; pie.append(a, i < xs.length - 1 ? " · " : ".");
  });
  cuerpo.replaceChildren(peligrosBar, dias, meta, grid, serieBox, pie);
  if (!datos) { dias.hidden = true; meta.hidden = true; peligrosBar.hidden = true; }
  const inicial = location.hash.slice(1);
  if (datos && formas.has(inicial)) selec = inicial;
  pintar();
  if (datos) cargarFina();
}

// Una página puede tener varios mapas (Sudamérica: uno por sala); cada uno se monta por separado.
// Página de Sudamérica abierta con #sudamerica_oeste (desde una flecha de otra página): esa pestaña.
{ const t = location.hash && document.getElementById(`pestana-${location.hash.slice(1)}`); if (t) t.click(); }
document.querySelectorAll("[data-riesgo]").forEach(root => {
  cargar(root.dataset.riesgo).then(d => montar(root, d)).catch(e => {
    console.warn(e);
    root.querySelector(".riesgo__cuerpo").replaceChildren(el("p", "riesgo__vacio", "No se pudo cargar el mapa de riesgo."));
  });
});
