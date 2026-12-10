/* Hora a hora en la sala: al tocar una provincia o estado, sus próximos 3 días cada 6 horas.
   Severidad (franja de colores por peligro), y del peligro elegido: intensidad con la distribución de los escenarios
   (caja y bigotes) y la probabilidad de superar el umbral. Datos: series/<sala>.json del Laboratorio (6 dic 2026). */

const SVGNS = "http://www.w3.org/2000/svg";
/* Las celdas son bloques de 6 h: se colorean por la probabilidad de superar el umbral del bloque, no con los niveles
   de riesgo 1–6, que son para el día completo (mapa). */
const PROB_CORTES = [10, 20, 40, 60, 80];
const PROB_TXT = ["menos de 10 %", "10–20 %", "20–40 %", "40–60 %", "60–80 %", "80 % o más"];
// Probabilidad de pasar el umbral mínimo en el bloque, con los colores del mapa de riesgo (crema, verde, amarillo,
// naranja, rojo, morado). Ojo: no es el nivel de riesgo; ese va en la banda del día.
const PCOLOR = ["#f5f0e6", "#7cc47f", "#fcd05a", "#f5a046", "#e0524b", "#c64fae"];
const PTINTA = ["#10243a", "#10243a", "#10243a", "#10243a", "#ffffff", "#ffffff"];
const clase = p => PROB_CORTES.filter(c => (p || 0) >= c).length;
/* Tormentas: el NBM da ventanas de 12 h (00Z–12Z, 12Z–00Z). Bloques que empiezan una ventana y la comparten con el
   siguiente: se dibujan como una sola celda o barra de doble ancho. */
const ancho12 = (pasos, pr, k, vh = 6) => (vh === 12 && new Date(pasos[k]).getUTCHours() % 12 === 6 && k + 1 < pasos.length && pr[k + 1] === pr[k] ? 2 : 1);
const INFO = {
  lluvia: { icono: "🌧️", nombre: "Lluvia", que: "Lluvia en 6 horas", umbralTxt: u => `${u} mm o más en 6 h` },
  viento: { icono: "💨", nombre: "Viento", que: "Viento sostenido (el más fuerte del bloque)", umbralTxt: u => `${u} km/h o más` },
  calor: { icono: "🌡️", nombre: "Calor", que: "Temperatura más alta del bloque", umbralTxt: u => `más de ${u} °C` },
  frio: { icono: "🥶", nombre: "Frío", que: "Temperatura más baja del bloque", umbralTxt: u => `menos de ${u} °C` },
  tormentas: { icono: "⚡", nombre: "Tormentas", que: "Probabilidad de rayos", umbralTxt: () => "al menos un rayo cerca" },
};
const ORDEN = ["lluvia", "tormentas", "viento", "calor", "frio"];
const SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

const cache = new Map();
export function cargarSerie(url) {
  if (!cache.has(url)) cache.set(url, fetch(url, { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url);
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function s(tag, attrs = {}, text) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
/* Hora local de cada zona: la de su país (y en México, la de su estado). */
const ZONA_PAIS = {
  CUB: "America/Havana", JAM: "America/Jamaica", HTI: "America/Port-au-Prince", DOM: "America/Santo_Domingo",
  PRI: "America/Puerto_Rico", BHS: "America/Nassau", TCA: "America/Grand_Turk", CYM: "America/Cayman",
  BLZ: "America/Belize", GTM: "America/Guatemala", SLV: "America/El_Salvador", HND: "America/Tegucigalpa",
  NIC: "America/Managua", CRI: "America/Costa_Rica", PAN: "America/Panama", MEX: "America/Mexico_City",
};
const ZONA_ESTADO_MX = {
  "Baja California": "America/Tijuana", "Baja California Sur": "America/Mazatlan", "Sinaloa": "America/Mazatlan",
  "Nayarit": "America/Mazatlan", "Sonora": "America/Hermosillo", "Chihuahua": "America/Chihuahua", "Quintana Roo": "America/Cancun",
};
export function zonaHoraria(id, nombre) {
  const pais = id.split("-")[0];
  return (pais === "MEX" && ZONA_ESTADO_MX[nombre]) || ZONA_PAIS[pais] || "America/Puerto_Rico";   // resto de las Antillas: UTC−4
}
function relojes(tz) {
  const fh = new Intl.DateTimeFormat("es", { timeZone: tz, hour: "numeric", hour12: true });
  const fd = new Intl.DateTimeFormat("es", { timeZone: tz, weekday: "short", day: "numeric" });
  const fk = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const fz = new Intl.DateTimeFormat("es", { timeZone: tz, timeZoneName: "short" });
  const limpia = t => t.replace(/\u00a0|\u202f/g, " ").replace(/\./g, "").replace(/\s?a\s?m$/i, " a. m.").replace(/\s?p\s?m$/i, " p. m.");
  return {
    hora: iso => limpia(fh.format(new Date(iso))),
    dia: iso => fd.format(new Date(iso)).replace(/\./g, "").replace(",", ""),
    clave: iso => fk.format(new Date(iso)),
    sigla: () => (fz.formatToParts(new Date()).find(p => p.type === "timeZoneName")?.value || tz),
  };
}

/* Tormentas (v4.1): de las probabilidades por clase del día, la más severa que llega al 5 % (o la más probable). */
// Sin la clase «Tronadas»: la probabilidad de rayos del bloque (NBM) ya lo dice, y dos «tronadas» con cifras distintas confundían.
const SEV_ORDEN = ["Severas intensas", "Severas", "Severas aisladas", "Tronadas fuertes"];
function sevPrincipal(sev) {
  const c = SEV_ORDEN.find(k => (sev[k] || 0) >= 5);
  return c ? `${c} ${sev[c]} %` : null;
}
// Clases de intensidad del día; si todas son 0 %, una sola línea en lugar de una lista de ceros.
// Tormentas: intensidad en este bloque de 6 h (serie «int»), la más severa primero y solo las que tienen señal.
function intensidadBloque(d, k) {
  if (!Array.isArray(d.int)) return "";
  const filas = [...d.int].reverse().filter(c => (c.p[k] || 0) > 0);
  return "\nIntensidad en este bloque:\n" + (filas.length ? filas.map(c => `${c.u}: ${c.p[k]} %`).join("\n") : "Sin señal de tormentas intensas");
}
function intensidadTxt(dd) {
  // Solo las clases con señal, la más severa primero (el globo enseña 3: así nunca se corta «Severas intensas»).
  const filas = SEV_ORDEN.filter(c => (dd.sev[c] || 0) > 0);
  if (!filas.length) return dd.tron ? "Tronadas comunes, sin señal de tormentas fuertes" : "Sin señal de tormentas fuertes";
  return filas.map(c => `${c}: ${dd.sev[c]} %`).join("\n");
}

export function dibujarSerie(caja, serie, id, diario = {}) {
  const dv = serie?.divisiones?.[id];
  if (!serie) { caja.hidden = true; caja.replaceChildren(); return; }   // la serie aún no está publicada: no mostrar nada
  if (!dv) { caja.replaceChildren(el("p", "serie__vacio", "Todavía no hay datos hora a hora para esta zona.")); return; }
  const reloj = relojes(zonaHoraria(id, dv.nombre));
  const horaCorta = reloj.hora, diaCorto = reloj.dia;
  // Cada columna es un bloque de 6 horas: de pasos[k] − 6 h a pasos[k]. Las horas se escriben en los bordes.
  const inicio = k => new Date(Date.parse(pasos[k]) - 6 * 3600e3).toISOString();
  const borde = k => (k < N ? inicio(k) : pasos[N - 1]);
  const rango = k => `${horaCorta(inicio(k))} a ${horaCorta(pasos[k])}`;
  const horasEnBordes = (svg, yy) => {
    for (let k = 0; k <= N; k++)
      svg.append(s("text", { x: x(k), y: yy, class: "serie__hora", "text-anchor": k === 0 ? "start" : k === N ? "end" : "middle" }, horaCorta(borde(k))));
  };
  const pasos = serie.pasos, N = pasos.length;
  const ahora = Date.now();
  const peligros = ORDEN.filter(p => dv[p]);
  // El peligro que se abre primero: el de nivel más alto; a igual nivel, el de mayor probabilidad.
  const puntaje = p => Math.max(...dv[p].p.map(v => v || 0));
  let sel = [...peligros].sort((a, b) => puntaje(b) - puntaje(a))[0];

  const cab = el("div", "serie__cab");
  cab.append(el("h3", "serie__titulo", `Hora a hora · ${dv.nombre}`),
    el("p", "serie__sub", `Cada 6 horas, próximos 3 días · ${serie.miembros} escenarios de los modelos GEFS, IFS-ENS y AIFS-ENS · hora local (${reloj.sigla()})`),
    el("p", "serie__sub-nota", "Probabilidades de sobrepasar el umbral mínimo"));

  // Geometría común: columnas de tiempo.
  const W = 960, IZQ = 118, DER = 16, colW = (W - IZQ - DER) / N;
  const x = k => IZQ + k * colW;
  const ahoraK = (() => {   // posición de «ahora» en columnas (fracción)
    for (let k = 0; k < N; k++) { const fin = Date.parse(pasos[k]), ini = fin - 6 * 3600e3; if (ahora <= fin) return k + Math.max(0, (ahora - ini) / (6 * 3600e3)); }
    return N;
  })();

  function ejeTiempo(svg, y0, alto, conDias, yDia = 14) {
    // Separadores de día: el día de riesgo va de 12Z a 12Z (8 a. m. en RD, 6 a. m. en el centro de México), igual en
    // todos los peligros; así las bandas del día y los bloques empiezan juntos.
    pasos.forEach((t, k) => {
      if (k === 0 || new Date(inicio(k)).getUTCHours() === 12) {
        svg.append(s("text", { x: x(k) + 4, y: yDia, class: "serie__dia" }, diaCorto(inicio(k))));
        if (k) svg.append(s("line", { x1: x(k), x2: x(k), y1: conDias ? 0 : y0 === 0 ? 0 : y0, y2: Math.max(y0 + alto, yDia - 10), class: "serie__sep" }));
      }
    });
    if (ahoraK > 0 && ahoraK < N) {
      const xa = IZQ + ahoraK * colW;
      svg.append(s("line", { x1: xa, x2: xa, y1: conDias ? 18 : 0, y2: y0 + alto, class: "serie__ahora" }));
      if (conDias) svg.append(s("text", { x: xa + 4, y: 30, class: "serie__ahora-txt" }, "ahora"));
    }
  }

  // ── 1 · Severidad: una fila por peligro, una celda por bloque de 6 h. ──
  // Cada peligro: una banda fina con su riesgo de 24 h (el del mapa) y debajo sus bloques de 6 h.
  const RIESGO = ["#f5f0e6", "#7cc47f", "#fcd05a", "#f5a046", "#e0524b", "#c64fae", "#2b2b2b"];
  const RTINTA = ["#10243a", "#10243a", "#10243a", "#10243a", "#ffffff", "#ffffff", "#ffffff"];
  const RNOMBRE = ["Sin categoría", "Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];
  const iso = v => Date.parse(String(v).replace(/T(\d\d)Z$/, "T$1:00Z"));
  const col = t => (t - (Date.parse(pasos[0]) - 6 * 3600e3)) / (6 * 3600e3);   // tiempo → columna (fracción)
  const BANDA = 16, filaH = 34 + BANDA, top = 50;
  const sev = s("svg", { viewBox: `0 0 ${W} ${top + peligros.length * filaH + 6}`, class: "serie__svg", role: "img",
    "aria-label": `Severidad cada 6 horas en ${dv.nombre}` });
  horasEnBordes(sev, top - 8);
  peligros.forEach((p, r) => {
    const y = top + r * filaH;
    const fila = s("g", { class: "serie__fila" + (p === sel ? " es-sel" : ""), tabindex: "0", role: "button", "data-peligro": p });
    fila.append(s("text", { x: 0, y: y + BANDA + (filaH - BANDA) / 2 + 5, class: "serie__fila-txt" }, `${INFO[p].icono} ${INFO[p].nombre}`));
    for (const dd of diario[p] || []) {
      const a = Math.max(0, col(iso(dd.desde))), b = Math.min(N, col(iso(dd.hasta)));
      if (b <= a) continue;
      const bx = x(a) + 1.5, bw = x(b) - x(a) - 3;
      const r = s("rect", { x: bx, y: y + 1, width: bw, height: BANDA - 3, rx: 4, fill: dd.n ? RIESGO[dd.n] : dd.tron ? "#d3ebc9" : "rgba(255,255,255,.07)",
        class: "serie__dia-banda" });
      const sevTxt = dd.sev ? "\n" + intensidadTxt(dd) : "";
      r.append(s("title", {}, `Riesgo del día (24 h, como el mapa): ${dd.n ? `nivel ${dd.n} · ${RNOMBRE[dd.n]}` : dd.tron ? "Tronadas" : "sin categoría"}${sevTxt ? " · intensidad de las tormentas en el día:" : ""}${sevTxt}\n${diaCorto(new Date(iso(dd.desde)).toISOString())} ${horaCorta(new Date(iso(dd.desde)).toISOString())} → ${diaCorto(new Date(iso(dd.hasta)).toISOString())} ${horaCorta(new Date(iso(dd.hasta)).toISOString())}`));
      fila.append(r);
      const top1 = dd.sev ? sevPrincipal(dd.sev) : null;
      if (bw > 90) fila.append(s("text", { x: bx + 6, y: y + BANDA - 5, class: "serie__dia-banda-txt", fill: dd.n ? RTINTA[dd.n] : dd.tron ? "#1f3a24" : "rgba(255,255,255,.45)" },
        `${dd.etiqueta || diaCorto(new Date(iso(dd.desde)).toISOString())} · ${dd.n ? `nivel ${dd.n} · ${RNOMBRE[dd.n]}` : dd.tron ? "Tronadas" : "sin categoría"}${top1 && bw > 220 ? ` · ${top1}` : ""}`));
    }
    const pr = dv[p].p, umb = INFO[p].umbralTxt(dv[p].umbral ?? serie.peligros[p].umbral);
    for (let k = 0; k < N; k++) {
      // Tormentas: el NBM da ventanas de 12 h (00Z–12Z, 12Z–00Z): una sola celda que cubre sus dos bloques.
      const ancho = p === "tormentas" ? ancho12(pasos, pr, k, dv[p].ventana_h) : 1;
      const fin = pasos[k + ancho - 1], c0 = clase(pr[k]);   // tormentas también: color por la probabilidad, como los demás
      const pasado = Date.parse(fin) < ahora;
      const c = s("rect", { x: x(k) + 1.5, y: y + BANDA + 1, width: colW * ancho - 3, height: filaH - BANDA - 4, rx: 6, fill: PCOLOR[c0],
        class: "serie__celda" + (pasado ? " es-pasado" : "") });
      // Al pasar el ratón: también la probabilidad de los umbrales más altos (pu), en el mismo punto más afectado.
      const mas = (dv[p].pu || []).map(u => `\n${u.p[k] ?? 0} % de ${u.u}`).join("") + (p === "tormentas" ? intensidadBloque(dv[p], k) : "");
      c.append(s("title", {}, `${INFO[p].nombre} · ${diaCorto(inicio(k))}, de ${horaCorta(inicio(k))} a ${horaCorta(fin)}${pr[k] == null ? " · sin dato" : ""}:\n${pr[k] ?? 0} % de ${umb}${mas}`));
      fila.append(c);
      if ((pr[k] || 0) >= 10) fila.append(s("text", { x: x(k) + (colW * ancho) / 2, y: y + BANDA + (filaH - BANDA) / 2 + 3, "text-anchor": "middle",
        class: "serie__celda-txt", fill: PTINTA[c0] }, `${pr[k]}%`));
      k += ancho - 1;
    }
    fila.addEventListener("click", () => { sel = p; pintarDetalle(); });
    fila.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = p; pintarDetalle(); } });
    sev.append(fila);
  });
  ejeTiempo(sev, top, peligros.length * filaH, true);

  const leyenda = el("ul", "serie__leyenda");
  leyenda.append(el("li", "serie__leyenda-titulo", "Probabilidad de pasar el umbral mínimo en cada bloque:"));
  PROB_TXT.forEach((t, i) => { const li = el("li"); const m = el("span", "serie__muestra"); m.style.background = PCOLOR[i]; li.append(m, el("span", null, t)); leyenda.append(li); });
  leyenda.append(el("li", "serie__leyenda-nota", "Banda fina: nivel de riesgo del día (el del mapa). Cuadros: probabilidad de pasar el umbral mínimo en esas 6 h (p. ej. 25 mm o 37 km/h); un cuadro rojo no es riesgo alto, porque el nivel también mide intensidad y área. Toca un peligro para ver su detalle."));

  // ── 2 · Detalle del peligro elegido: distribución de la intensidad + probabilidad. ──
  const pestanas = el("div", "serie__pestanas"); pestanas.setAttribute("role", "tablist");
  const detalle = el("div", "serie__detalle");

  function pintarDetalle() {
    sev.querySelectorAll(".serie__fila").forEach(g => g.classList.toggle("es-sel", g.dataset.peligro === sel));
    pestanas.replaceChildren(...peligros.map(p => {
      const b = el("button", "serie__pestana", `${INFO[p].icono} ${INFO[p].nombre}`); b.type = "button";
      b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(p === sel));
      b.addEventListener("click", () => { sel = p; pintarDetalle(); });
      return b;
    }));
    const d = dv[sel], info = INFO[sel], u = serie.peligros[sel].unidad;
    const umbral = d.umbral ?? serie.peligros[sel].umbral, extremo = serie.peligros[sel].extremo;
    const q = d.q, conQ = Array.isArray(q);   // las tormentas solo traen probabilidad
    // Escala vertical: datos + umbral, con margen.
    let lo = conQ ? Math.min(...q.map(v => v[0]), umbral) : 0, hi = conQ ? Math.max(...q.map(v => v[4]), umbral) : 1;
    if (sel === "lluvia" || sel === "viento") lo = 0;
    if (hi - lo < 1) hi = lo + 1;
    const pad = (hi - lo) * 0.12; hi += pad; if (lo !== 0) lo -= pad;
    const H = 200, T = 24, B = T + H, PH = conQ ? (Array.isArray(d.pa) ? 110 : 60) : 140, PT = conQ ? B + 34 : 24;
    const y = v => T + H - ((v - lo) / (hi - lo)) * H;
    const svg = s("svg", { viewBox: `0 0 ${W} ${PT + PH + 46}`, class: "serie__svg", role: "img",
      "aria-label": `${info.que} y probabilidad cada 6 horas en ${dv.nombre}` });
    if (conQ) {
    // Rejilla y eje Y.
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = lo + ((hi - lo) * i) / ticks, yy = y(v);
      svg.append(s("line", { x1: IZQ, x2: W - DER, y1: yy, y2: yy, class: "serie__rejilla" }),
        s("text", { x: IZQ - 8, y: yy + 4, "text-anchor": "end", class: "serie__eje" }, `${Math.round(v)} ${u}`));
    }
    svg.append(s("text", { x: 0, y: 14, class: "serie__eje-titulo" }, info.que));
    // Umbrales.
    const linea = (v, cls, txt) => {
      if (v < lo || v > hi) return;
      svg.append(s("line", { x1: IZQ, x2: W - DER, y1: y(v), y2: y(v), class: cls }),
        s("text", { x: IZQ + 6, y: y(v) - 5, class: cls + "-txt" }, txt));
    };
    linea(umbral, "serie__umbral", `umbral: ${info.umbralTxt(umbral)}`);
    linea(extremo, "serie__extremo", `extremo: ${info.umbralTxt(extremo)}`);
    // Cajas: bigote p10–p90, caja p25–p75, mediana.
    const med = [];
    q.forEach((v, k) => {
      const cx = x(k) + colW / 2, w = Math.min(26, colW * 0.42), c0 = clase(d.p[k]);
      const g = s("g", { class: "serie__caja" + (Date.parse(pasos[k]) < ahora ? " es-pasado" : "") });
      g.append(s("line", { x1: cx, x2: cx, y1: y(v[4]), y2: y(v[0]), class: "serie__bigote" }),
        s("line", { x1: cx - w / 3, x2: cx + w / 3, y1: y(v[4]), y2: y(v[4]), class: "serie__bigote" }),
        s("line", { x1: cx - w / 3, x2: cx + w / 3, y1: y(v[0]), y2: y(v[0]), class: "serie__bigote" }),
        s("rect", { x: cx - w / 2, y: y(v[3]), width: w, height: Math.max(1.5, y(v[1]) - y(v[3])), rx: 4,
          fill: c0 ? PCOLOR[c0] : "rgba(255,255,255,.18)", class: "serie__iqr" }));
      g.append(s("title", {}, `${diaCorto(inicio(k))}, de ${rango(k)} · mediana ${v[2]} ${u} · la mitad de los escenarios entre ${v[1]} y ${v[3]} ${u} · 8 de cada 10 entre ${v[0]} y ${v[4]} ${u}`));
      svg.append(g);
      med.push(`${cx},${y(v[2])}`);
    });
    svg.append(s("polyline", { points: med.join(" "), class: "serie__mediana" }));
    med.forEach(pt => { const [cx, cy] = pt.split(","); svg.append(s("circle", { cx, cy, r: 3.5, class: "serie__punto" })); });
    }
    // Probabilidad: barras.
    svg.append(s("text", { x: 0, y: PT + 12, class: "serie__eje-titulo" }, "Probabilidad"),
      s("text", { x: 0, y: PT + 28, class: "serie__eje" }, info.umbralTxt(umbral)));
    svg.append(s("line", { x1: IZQ, x2: W - DER, y1: PT + PH, y2: PT + PH, class: "serie__rejilla" }));
    for (let k = 0; k < N; k++) {
      const a = conQ ? 1 : ancho12(pasos, d.p, k, d.ventana_h);
      const p = d.p[k] || 0, h = (p / 100) * PH, bx = x(k) + colW * 0.2;
      svg.append(s("rect", { x: bx, y: PT + PH - h, width: colW * (a - 0.4), height: Math.max(h, p ? 1.5 : 0), rx: 3,
        fill: (conQ ? clase(p) : d.n[k]) ? PCOLOR[conQ ? clase(p) : d.n[k]] : "rgba(255,255,255,.25)", class: "serie__barra" }));
      svg.append(s("text", { x: x(k) + (colW * a) / 2, y: PT + PH - h - 5, "text-anchor": "middle", class: "serie__barra-txt" }, `${p}%`));
      k += a - 1;
    }
    // Acumulada: escenarios que lo superan al menos una vez desde el primer bloque (línea escalonada, solo sube).
    // Lluvia: acumulada dentro del día de riesgo (se reinicia cada día; al final del día es «25 mm o más en 24 h»,
    // la misma pregunta que el nivel del mapa). Resto: al menos una vez desde ahora.
    // Tormentas: la línea es el primer umbral de intensidad (tronadas fuertes) en cada bloque, como «pa» en los demás.
    const fuerte1 = sel === "tormentas" && Array.isArray(d.int) ? d.int[0] : null;
    const acum = fuerte1 ? fuerte1.p.map(v => v ?? 0) : sel === "lluvia" && Array.isArray(d.pd) ? d.pd : d.pa;
    if (Array.isArray(acum)) {
      const yp = v => PT + PH - (v / 100) * PH;
      let pts = "";
      acum.forEach((v, k) => { pts += `${x(k)},${yp(v)} ${x(k + 1)},${yp(v)} `; });
      svg.append(s("polyline", { points: pts.trim(), class: "serie__acum" }));
      svg.append(s("line", { x1: 0, x2: 18, y1: PT + 46, y2: PT + 46, class: "serie__acum" }),
        s("text", { x: 22, y: PT + 50, class: "serie__acum-txt" }, fuerte1 ? "intensidad:" : sel === "lluvia" ? "lluvia del día:" : "acumulada:"),
        s("text", { x: 0, y: PT + 64, class: "serie__acum-txt" }, fuerte1 ? fuerte1.u.toLowerCase() : sel === "lluvia" ? `${umbral} mm o más` : "al menos una vez"),
        s("text", { x: 0, y: PT + 78, class: "serie__acum-txt" }, fuerte1 ? "en el bloque" : sel === "lluvia" ? "sumando el día" : "desde ahora"));
      acum.forEach((v, k) => { if (v >= 3 && (k === N - 1 || (k && Math.abs(v - acum[k - 1]) >= 3)))
        svg.append(s("text", { x: x(k) + colW / 2, y: yp(v) - 4, "text-anchor": "middle", class: "serie__acum-num" }, `${v}%`)); });
    }
    horasEnBordes(svg, PT + PH + 18);
    ejeTiempo(svg, 0, PT + PH, false, PT + PH + 40);

    // Frase resumen: el bloque más severo de los que aún no terminan (los ya pasados no cuentan).
    const vienen = pasos.map((f, k) => k).filter(k => Date.parse(pasos[k]) > ahora);
    const cand = vienen.length ? vienen : pasos.map((f, k) => k);
    const med = k => (conQ ? q[k][2] : 0) * (sel === "frio" ? -1 : 1);
    let kmax = cand[0]; cand.forEach(k => { if ((d.p[k] || 0) > (d.p[kmax] || 0) || (d.p[k] === d.p[kmax] && med(k) > med(kmax))) kmax = k; });
    // Tormentas: si hay señal de tronadas fuertes, manda el bloque con más probabilidad de ese primer umbral.
    const pf = fuerte1 ? k => fuerte1.p[k] || 0 : null;
    if (pf && cand.some(k => pf(k) > 0)) { kmax = cand[0]; cand.forEach(k => { if (pf(k) > pf(kmax) || (pf(k) === pf(kmax) && (d.p[k] || 0) > (d.p[kmax] || 0))) kmax = k; }); }
    // Tormentas: la frase da la ventana de 12 h completa.
    if (!conQ && !pf && kmax > 0 && ancho12(pasos, d.p, kmax - 1, d.ventana_h) === 2) kmax -= 1;
    const fin = pasos[conQ ? kmax : kmax + ancho12(pasos, d.p, kmax, d.ventana_h) - 1], ini = new Date(Date.parse(pasos[kmax]) - 6 * 3600e3).toISOString();
    const cuando = reloj.clave(ini) === reloj.clave(new Date(Date.parse(fin) - 1).toISOString())
      ? `${diaCorto(ini)}, de ${horaCorta(ini)} a ${horaCorta(fin)}` : `${diaCorto(ini)}, ${horaCorta(ini)} → ${diaCorto(fin)}, ${horaCorta(fin)}`;
    const frase = d.p[kmax] > 0
      ? !conQ ? (pf && pf(kmax) > 0 ? `Lo más fuerte: ${cuando} · ${d.p[kmax]} % de al menos un rayo cerca · ${pf(kmax)} % de ${fuerte1.u.toLowerCase()}.`
        : `Lo más probable: ${cuando} · ${d.p[kmax]} % de que caiga al menos un rayo cerca${pf ? " · sin señal de tronadas fuertes" : ""}.`)
      : `Lo más fuerte: ${cuando} · ${d.p[kmax]} % de ${info.umbralTxt(umbral)} · valor típico ${q[kmax][2]} ${u} (8 de cada 10 escenarios entre ${q[kmax][0]} y ${q[kmax][4]} ${u}).`
      : `Sin señal de ${info.umbralTxt(umbral)} en los próximos días (0 % en todos los bloques que vienen).`;
    const resumen = el("p", "serie__resumen"); resumen.append(el("strong", null, frase));
    const ayuda = el("p", "serie__ayuda",
      "Cómo leerlo: cada columna es un bloque de 6 horas, entre las dos horas de sus bordes. " +
      (sel === "tormentas" ? "Tormentas: probabilidad calibrada del NBM (NOAA) de al menos un rayo cerca, en el mismo bloque de 6 horas. Esa probabilidad dice cuántas tormentas habrá, no qué tan intensas. La intensidad (tronadas fuertes y tormentas severas) sale al tocar cada cuadro, para ese bloque, y en la banda del día, para las 24 h. " :
        sel === "lluvia" ? "Lluvia: el total del bloque. " : sel === "viento" ? "Viento: el más fuerte del bloque. " :
        sel === "calor" ? "Temperatura: la más alta del bloque. " : "Temperatura: la más baja del bloque. ") +
      (conQ ? "El punto es la mediana; la caja, la mitad central de los escenarios; la línea vertical, 8 de cada 10. " : "") +
      (sel === "lluvia" ? "La línea discontinua suma la lluvia de cada día de riesgo (desde la misma hora del mapa): al final del día es la probabilidad de 25 mm o más en 24 h, la de la ficha. " : "") +
      (sel === "frio" ? "Todo se mide en el punto más frío de la zona, como en «En números»." : "Todo se mide en el punto más afectado de la zona, como en «En números»."));
    detalle.replaceChildren(resumen, svg, ayuda);
  }

  const marco = el("div", "serie__marco"); marco.append(sev);
  caja.replaceChildren(cab, marco, leyenda, pestanas, detalle);
  pintarDetalle();
  globo(caja, sev);
}

/* Globo con estilo para los cuadros de 6 h y las bandas del día (ratón y toque en el teléfono): reemplaza el <title>
   nativo. Primera línea = encabezado; las líneas «Etiqueta: valor» van en dos columnas. */
function globo(caja, svg) {
  caja.style.position = "relative";
  const g = el("div", "serie__globo"); g.hidden = true; g.setAttribute("role", "tooltip"); caja.append(g);
  svg.querySelectorAll("title").forEach(t => { t.parentNode.dataset.tip = t.textContent; t.remove(); });
  let fijo = null;
  const mostrar = (objetivo, ev) => {
    const lineas = objetivo.dataset.tip.split("\n").filter(Boolean);
    const [cab0, ...resto] = lineas; const cab = cab0.replace(/:$/, "");
    const partes = cab.split(/:\s*(?=\d|nivel|sin)/);
    // Filas «valor %» como barras compactas; de cada sección solo las 3 primeras (los umbrales más bajos).
    const barra = (etq, val) => {
      const f = el("div", "serie__globo-barra"), pct = parseFloat(val) || 0;
      const pista = el("span", "serie__globo-pista"), relleno = el("i"); relleno.style.width = `${Math.min(100, pct)}%`; pista.append(relleno);
      f.append(el("span", "serie__globo-etq", etq), pista, el("strong", null, val)); return f;
    };
    const cuerpo = []; let enSeccion = 0;
    for (const l of resto) {
      const m = l.match(/^(.*?):\s*(\d.*)$/), u = l.match(/^(\d+ %) de (.+)$/);
      if (m || u) { if (enSeccion++ < 3) cuerpo.push(m ? barra(m[1], m[2]) : barra(u[2], u[1])); }
      else if (/:$/.test(l)) { enSeccion = 0; cuerpo.push(el("div", "serie__globo-sub", l.replace(/:$/, ""))); }
      else cuerpo.push(el("div", "serie__globo-txt", l));
    }
    g.replaceChildren(el("div", "serie__globo-cab", partes[0]), ...(partes[1] ? [el("div", "serie__globo-dato", partes[1])] : []), ...cuerpo);
    g.hidden = false;
    const rc = caja.getBoundingClientRect(), ro = objetivo.getBoundingClientRect();
    const x = (ev?.clientX ?? ro.left + ro.width / 2) - rc.left, yv = ro.bottom - rc.top + 8;
    const w = g.offsetWidth;
    g.style.left = `${Math.max(4, Math.min(x - w / 2, rc.width - w - 4))}px`; g.style.top = `${yv}px`;
  };
  svg.addEventListener("pointermove", e => { if (fijo || e.pointerType === "touch") return; const o = e.target.closest("[data-tip]"); if (o) mostrar(o, e); else g.hidden = true; });
  svg.addEventListener("pointerleave", () => { if (!fijo) g.hidden = true; });
  svg.addEventListener("click", e => {
    const o = e.target.closest("[data-tip]");
    if (!o || fijo === o) { fijo = null; g.hidden = true; return; }
    fijo = o; mostrar(o, e);
  });
  document.addEventListener("click", e => { if (fijo && !svg.contains(e.target)) { fijo = null; g.hidden = true; } });
}
