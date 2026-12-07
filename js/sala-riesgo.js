/* Riesgo de eventos significativos por provincia/departamento/estado (Laboratorio meteorológico de Fenómenos Media).
   Un nivel de 1 a 6 por peligro y división. Regla del mapa: la división se pinta con el nivel más alto que cubre más
   del 10 % de su territorio (contando ese nivel o peor); si ninguno pasa el 10 %, queda sin color. El nivel máximo
   que aparece en la división, aunque cubra menos, se cuenta en la ficha. «Todos» es el más alto entre los peligros.
   Geometría: data/pls-geo-<sala>.json (Natural Earth, estática). Niveles: provincias.json de la última edición del
   Laboratorio: lluvia (PLS V0.1) más viento, calor y frío (V0.1-borrador). Tormentas y oleaje aparecen como «pronto» hasta que el Laboratorio
   los publique dentro de cada división como { peligros: { calor: {...}, viento: {...} } }.
   En local se puede apuntar a otra fuente con ?pls_base=outputs/pls-local/ */
import { cargarSerie, dibujarSerie } from "./sala-serie.js?v=20";
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("pls_base");
const BASE = LOCAL || "https://150.230.24.24/severe-weather/pls/";
const DIAS_WEB = 3;
const MAX_EDAD_H = 36;
const UMBRAL = 10;   // % del territorio que debe cubrir un nivel (o peor) para pintar la división de ese color
const NIVELES = ["Sin categoría", "Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];
const COLOR = ["#f5f0e6", "#7cc47f", "#fcd05a", "#f5a046", "#e0524b", "#c64fae", "#2b2b2b"];
const TEXTO = ["#10243a", "#10243a", "#10243a", "#10243a", "#ffffff", "#ffffff", "#ffffff"];

const PELIGROS = [
  { id: "lluvia", nombre: "Lluvias significativas", corto: "Lluvias" },
  { id: "calor", nombre: "Calor extremo", corto: "Calor" },
  { id: "frio", nombre: "Frío", corto: "Frío" },
  { id: "viento", nombre: "Vientos y ráfagas", corto: "Viento" },
  { id: "tormentas", nombre: "Tormentas y tiempo severo", corto: "Tormentas" },
  { id: "costa", nombre: "Oleaje e inundación costera", corto: "Oleaje" },
];
const NOMBRE_PELIGRO = Object.fromEntries(PELIGROS.map(p => [p.id, p.nombre]));
const QUE = {
  lluvia: [
    "Ningún escenario del superensamble deja 25 mm o más en 24 horas en una parte apreciable del territorio.",
    "Algún escenario deja 25 mm o más, pero es poco probable o poco intenso.",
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
  Netherlands: "Países Bajos", France: "Francia", "US Naval Base Guantanamo Bay": "Base naval de Guantánamo",
  "United States Minor Outlying Islands": "Islas menores de EE. UU.", Belize: "Belice", "Costa Rica": "Costa Rica",
  "El Salvador": "El Salvador", Guatemala: "Guatemala", Honduras: "Honduras", Nicaragua: "Nicaragua", Panama: "Panamá", Mexico: "México",
};
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const SVG = "http://www.w3.org/2000/svg";
const PLURAL = { caribe: ["Provincias", "provincia"], centroamerica: ["Departamentos", "departamento"], mexico: ["Estados", "estado"] };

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
  for (let n = 6; n >= 1; n--) if (acum[n] > UMBRAL || (x?.celdas && (acum[n] * x.celdas) / 100 >= MIN_CELDAS - 1e-6)) return { n, pct: acum[n] };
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
const horaRD = iso => {
  const d = new Date(fechaZ(iso).getTime() - 4 * 3600e3), h = d.getUTCHours();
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
function chip(n) {
  const c = el("span", "riesgo__chip", n > 0 ? `${n} · ${NIVELES[n]}` : NIVELES[0]);
  c.style.background = COLOR[n]; c.style.color = TEXTO[n];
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
const OTROS = ["viento", "calor", "frio"];

async function edicion(base) {
  const u = await json(base + "ultima.json", { cache: "no-cache" });
  const edad = (Date.now() - Date.parse(u.emitida.replace(/Z$/, ":00Z"))) / 3600e3;
  if (!u.provincias) return { aviso: "La última edición del Laboratorio todavía no trae datos por provincia." };
  if (edad > MAX_EDAD_H) return { aviso: "No hay una perspectiva reciente del Laboratorio. Vuelve a mirar más tarde." };
  const p = await json(base + u.edicion + "/" + u.provincias, { cache: "no-cache" });
  return { u, p };
}

async function cargar(sala) {
  const geo = await json(`data/pls-geo-${sala}.json?v=3`);
  let datos = null, aviso = null;
  const fuentes = [["lluvia", BASE], ...(LOCAL ? [] : OTROS.map(id => [id, `${RAIZ}${id}/`]))];
  const leidas = await Promise.all(fuentes.map(([id, base]) => edicion(base).then(r => ({ id, ...r })).catch(e => {
    console.warn("Riesgo no disponible", id, e); return { id, aviso: "No se pudo leer el Laboratorio ahora mismo." };
  })));
  const validas = leidas.filter(r => r.p?.salas?.[sala]);
  if (!validas.length) aviso = leidas[0].aviso || "El Laboratorio no trae datos para esta sala en la última edición.";
  else {
    // Un registro por división y día con todos los peligros: { peligros: { lluvia: {...}, viento: {...} } }.
    const dias = {}, ventanas = {}, contornos = {};
    for (const { id, p } of validas) {
      for (const [d, dd] of Object.entries(p.salas[sala].dias)) {
        const destino = dias[d] ||= { divisiones: {} };
        if (id === "lluvia" || !destino.valida_desde) Object.assign(destino, { valida_desde: dd.valida_desde, valida_hasta: dd.valida_hasta, sistemas: dd.sistemas ?? 4 });
        (ventanas[id] ||= {})[d] = { desde: dd.valida_desde, hasta: dd.valida_hasta };
        if (dd.contornos) (contornos[id] ||= {})[d] = dd.contornos;
        for (const [div, x] of Object.entries(dd.divisiones)) ((destino.divisiones[div] ||= { peligros: {} }).peligros)[id] = x;
      }
    }
    const lluvia = validas.find(r => r.id === "lluvia");
    datos = { dias, ventanas, contornos, peligros: validas.map(r => r.id), emitida: (lluvia || validas[0]).u.emitida, edicion: (lluvia || validas[0]).u.edicion };
  }
  return { geo, datos, aviso };
}

function montar(root, { geo, datos, aviso }) {
  const [plural, singular] = PLURAL[geo.sala] || ["Divisiones", "división"];
  const art = singular === "provincia" ? "de la provincia" : `del ${singular}`;
  const disponibles = new Set(datos?.peligros || []);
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
  // Fronteras de país encima de las divisiones (línea gruesa con halo blanco), sin captar el ratón.
  if (geo.paises?.length) {
    const fronteras = document.createElementNS(SVG, "g"); fronteras.setAttribute("class", "riesgo__fronteras"); fronteras.setAttribute("aria-hidden", "true");
    for (const cls of ["riesgo__frontera-halo", "riesgo__frontera"])
      geo.paises.forEach(pa => { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", pa.d); p.setAttribute("class", cls); fronteras.append(p); });
    svg.append(fronteras);
  }

  // Contornos de riesgo (opcional): las zonas de cada nivel tal como salen del cálculo, encima de las divisiones.
  const capaContornos = document.createElementNS(SVG, "g"); capaContornos.setAttribute("class", "riesgo__contornos");
  capaContornos.setAttribute("aria-hidden", "true");
  svg.append(capaContornos);
  let conContornos = false;
  const hayContornos = Object.keys(datos?.contornos || {}).length > 0;
  function pintarContornos() {
    capaContornos.replaceChildren();
    svg.classList.toggle("con-contornos", conContornos);
    if (!conContornos || !datos) return;
    const ids = peligroSel === "todos" ? Object.keys(datos.contornos) : [peligroSel];
    for (const pid of ids) {
      const c = datos.contornos[pid]?.[String(diaSel)]; if (!c) continue;
      for (const k of Object.keys(c).map(Number).sort((a, b) => a - b)) {
        const p = document.createElementNS(SVG, "path"); p.setAttribute("d", c[String(k)]);
        p.setAttribute("class", "riesgo__contorno" + (peligroSel === "todos" ? " es-linea" : ""));
        p.style.setProperty("--c", COLOR[k]); p.dataset.n = String(k);
        capaContornos.append(p);
      }
    }
  }
  const mapa = el("figure", "riesgo__mapa");
  mapa.append(svg, tooltip);
  const panel = el("div", "riesgo__panel");
  const peligrosBar = el("div", "riesgo__peligros"); peligrosBar.setAttribute("role", "group"); peligrosBar.setAttribute("aria-label", "Peligro");
  const dias = el("div", "riesgo__dias"); dias.setAttribute("role", "group"); dias.setAttribute("aria-label", "Día");
  const leyenda = el("ul", "riesgo__leyenda");
  NIVELES.forEach((n, i) => { const li = el("li"); li.append(muestra(i), el("span", null, n)); leyenda.append(li); });
  leyenda.append(el("li", "riesgo__leyenda-nota",
    `Cada ${singular} se pinta con el nivel más alto que cubre más del ${UMBRAL} % de su territorio o al menos unos 2.500 km² (así cuentan las lluvias y vientos localizados).`));
  const meta = el("p", "riesgo__meta");
  const serieBox = el("section", "serie"); serieBox.hidden = true; serieBox.setAttribute("aria-live", "polite");

  const listaDias = datos ? Object.keys(datos.dias).map(Number).filter(d => d <= DIAS_WEB).sort((a, b) => a - b) : [];
  let diaSel = listaDias[0], selec = null, peligroSel = "todos";

  const crudo = (id, d = diaSel) => (datos && d ? datos.dias[String(d)].divisiones[id] : null);
  /* {id del peligro, registro, nivel visible} para la división: el del peligro elegido o el peor de todos. */
  function registro(id, d = diaSel) {
    const ps = peligrosDe(crudo(id, d));
    if (peligroSel === "todos") return peor(ps) || { id: null, x: null, v: { n: 0, pct: 0 } };
    const x = ps[peligroSel] || null;
    return { id: peligroSel, x, v: visible(x) };
  }

  function pintar() {
    pintarContornos();
    formas.forEach(({ dv, p }, id) => {
      const { id: pid, v } = registro(id);
      p.style.fill = COLOR[v.n];
      p.classList.toggle("es-atenuada", selec != null && selec !== id);
      p.classList.toggle("es-seleccionada", selec === id);
      p.setAttribute("aria-label", `${dv.nombre}, ${PAIS[dv.pais] || dv.pais}: ${NIVELES[v.n]}` +
        (v.n && pid ? ` por ${NOMBRE_PELIGRO[pid].toLowerCase()}, en ${porc(v.pct)} del territorio` : ""));
      p.setAttribute("aria-pressed", String(selec === id));
    });
    if (selec) capa.append(formas.get(selec).p);          // el borde de la seleccionada por encima de los vecinos
    [...dias.children].forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.dia) === diaSel)));
    [...peligrosBar.children].filter(b => b.dataset.peligro).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.peligro === peligroSel)));
    if (datos && diaSel) {
      const d = datos.dias[String(diaSel)];
      const ids = peligroSel === "todos" ? datos.peligros : [peligroSel];
      const lluviaV = ids.includes("lluvia") && datos.ventanas.lluvia?.[diaSel];
      const otro = ids.find(id => id !== "lluvia" && datos.ventanas[id]?.[diaSel]);
      const otroV = otro && datos.ventanas[otro][diaSel];
      const partes = [];
      if (lluviaV) partes.push(`${otroV ? "Lluvia: " : ""}${horaRD(lluviaV.desde)} → ${horaRD(lluviaV.hasta)}`);
      if (otroV) partes.push(`${lluviaV ? "Viento, calor y frío: " : ""}${horaRD(otroV.desde)} → ${horaRD(otroV.hasta)}`);
      meta.textContent = partes.length ? `Válida ${partes.join(" · ")} (hora de RD)` +
        (lluviaV && d.sistemas < 4 ? ` · lluvia con cobertura reducida (${d.sistemas} de 4 sistemas)` : "") : "";
    }
    grid.classList.toggle("es-ficha", !!selec);   // con una división elegida, la ficha va debajo del mapa, a todo lo ancho
    panel.replaceChildren(selec ? ficha(selec) : resumen());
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
        return { desde: w.desde, hasta: w.hasta, n: visible(peligrosDe(crudo(id, d))[pid] || null).n,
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
      const ul = el("ul", "riesgo__lista");
      filas.forEach(({ dv, id: pid, v }) => {
        const b = el("button", "riesgo__fila"); b.type = "button";
        const pais = (PAIS[dv.pais] || dv.pais) + (peligroSel === "todos" && pid ? ` · ${PELIGROS.find(p => p.id === pid).corto}` : "");
        b.append(muestra(v.n), el("span", "riesgo__fila-nombre", dv.nombre), el("span", "riesgo__fila-pais", pais),
          el("span", "riesgo__fila-nivel", `${NIVELES[v.n]} · ${pctCorto(v.pct)}`));
        b.addEventListener("click", () => seleccionar(dv.id));
        const li = el("li"); li.append(b); ul.append(li);
      });
      box.append(ul);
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
  const ICONO = { lluvia: "🌧️", calor: "🌡️", frio: "🥶", viento: "💨", tormentas: "⛈️", costa: "🌊" };

  /* Barra de probabilidad: etiqueta, barra proporcional y el %. */
  function barra(lista, etiqueta, valor) {
    const li = el("li", "ficha__prob");
    const pista = el("span", "ficha__pista"); const relleno = el("span", "ficha__relleno");
    relleno.style.width = `${Math.max(0, Math.min(100, valor || 0))}%`; pista.append(relleno);
    li.append(el("span", "ficha__prob-txt", `${etiqueta} o más`), pista, el("strong", null, pct(valor)));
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
  };
  function cifrasOtro(box, pid, x) {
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
    const volver = el("button", "riesgo__volver", plural === "Provincias" ? "← Todas las provincias" : `← Todos los ${plural.toLowerCase()}`); volver.type = "button";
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
    PELIGROS.forEach(pl => {
      if (!disponibles.has(pl.id)) { pronto.push(pl.nombre.toLowerCase()); return; }
      const y = ps[pl.id]; const w = visible(y);
      const li = el("li", "ficha__pp" + (w.n ? " es-activo" : ""));
      li.style.setProperty("--nivel", COLOR[w.n]);
      li.append(el("span", "ficha__pp-icono", ICONO[pl.id] || "⚠️"), el("span", "ficha__pp-nombre", pl.corto),
        el("span", "ficha__pp-nivel", w.n ? `${w.n} · ${NIVELES[w.n]}` : "Nada"));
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
      b.append(el("span", "ficha__dia-fecha", d === 1 ? "Hoy" : dia(datos.dias[String(d)].valida_desde)), el("strong", null, n ? NIVELES[n] : "Nada"));
      b.title = `Día ${d} · ${dia(datos.dias[String(d)].valida_desde)}`;
      b.addEventListener("click", () => { diaSel = d; pintar(); });
      li.append(b); evol.append(li);
    });
    der.append(el("h4", "riesgo__subtitulo", "Los próximos días"), evol,
      el("p", "riesgo__ayuda", `Las cifras son los valores más altos dentro ${art}. Es un cálculo automático: sigue siempre los avisos oficiales de tu país.`));
    box.append(der);
    return box;
  }

  function seleccionar(id) { selec = selec === id ? null : id; pintar(); }

  [{ id: "todos", corto: "Todos", nombre: "Nivel más alto entre todos los peligros" }, ...PELIGROS].forEach(pl => {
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
    t.addEventListener("click", () => { conContornos = !conContornos; t.setAttribute("aria-pressed", String(conContornos)); pintarContornos(); });
    peligrosBar.append(t);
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
    const extra = v.n ? ` en ${porc(v.pct)}` + (peligroSel === "todos" && pid ? ` · ${NOMBRE_PELIGRO[pid]}` : "")
      : x?.n ? ` · puntual ${NIVELES[x.n]}` : "";
    tooltip.replaceChildren(el("strong", null, dv.nombre), el("span", null, ` · ${PAIS[dv.pais] || dv.pais}`), el("br"), chip(v.n),
      ...(extra ? [el("span", "riesgo__tooltip-pct", extra)] : []));
    const r = mapa.getBoundingClientRect();
    tooltip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 220)}px`;
    tooltip.style.top = `${e.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  });
  capa.addEventListener("pointerleave", () => { tooltip.hidden = true; });

  const cuerpo = root.querySelector(".riesgo__cuerpo");
  const grid = el("div", "riesgo__grid");
  const izquierda = el("div", "riesgo__izq"); izquierda.append(mapa, leyenda);
  grid.append(izquierda, panel);
  const hoy = PELIGROS.filter(p => disponibles.has(p.id)).map(p => p.nombre.toLowerCase());
  const pie = el("p", "riesgo__pie", `Experimental · Laboratorio meteorológico de Fenómenos Media, con el superensamble (GEFS, IFS-ENS, AIFS-ENS y AIGEFS). ` +
    `Por ahora incluye ${hoy.length ? hoy.join(", ") : "ningún peligro"}; los demás se irán sumando.` +
    (datos?.peligros.some(id => OTROS.includes(id)) ? " Viento, calor y frío son una versión preliminar (V0.1, sin calibrar)." : "") + " No es un aviso oficial. ");
  const que = el("a", null, "Cómo se calcula la lluvia →"); que.href = "perspectiva-lluvias-significativas.html"; pie.append(que);
  cuerpo.replaceChildren(peligrosBar, dias, meta, grid, serieBox, pie);
  if (!datos) { dias.hidden = true; meta.hidden = true; peligrosBar.hidden = true; }
  pintar();
}

const root = document.querySelector("[data-riesgo]");
if (root) {
  cargar(root.dataset.riesgo).then(d => montar(root, d)).catch(e => {
    console.warn(e);
    root.querySelector(".riesgo__cuerpo").replaceChildren(el("p", "riesgo__vacio", "No se pudo cargar el mapa de riesgo."));
  });
}
