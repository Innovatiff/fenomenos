/* Hora a hora en la sala: al tocar una provincia o estado, sus próximos 3 días cada 6 horas.
   Severidad (franja de colores por peligro), y del peligro elegido: intensidad con la distribución de los escenarios
   (caja y bigotes) y la probabilidad de superar el umbral. Datos: series/<sala>.json del Laboratorio (6 dic 2026). */

const SVGNS = "http://www.w3.org/2000/svg";
const NIVELES = ["Sin categoría", "Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];
const COLOR = ["#f5f0e6", "#7cc47f", "#fcd05a", "#f5a046", "#e0524b", "#c64fae", "#2b2b2b"];
const TINTA = ["#10243a", "#10243a", "#10243a", "#10243a", "#ffffff", "#ffffff", "#ffffff"];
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

export function dibujarSerie(caja, serie, id) {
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
  const puntaje = p => Math.max(...dv[p].n) * 1000 + Math.max(...dv[p].p.map(v => v || 0));
  let sel = [...peligros].sort((a, b) => puntaje(b) - puntaje(a))[0];

  const cab = el("div", "serie__cab");
  cab.append(el("h3", "serie__titulo", `Hora a hora · ${dv.nombre}`),
    el("p", "serie__sub", `Cada 6 horas, próximos 3 días · ${serie.miembros} escenarios de los modelos GEFS, IFS-ENS y AIFS-ENS · hora local (${reloj.sigla()})`));

  // Geometría común: columnas de tiempo.
  const W = 960, IZQ = 118, DER = 16, colW = (W - IZQ - DER) / N;
  const x = k => IZQ + k * colW;
  const ahoraK = (() => {   // posición de «ahora» en columnas (fracción)
    for (let k = 0; k < N; k++) { const fin = Date.parse(pasos[k]), ini = fin - 6 * 3600e3; if (ahora <= fin) return k + Math.max(0, (ahora - ini) / (6 * 3600e3)); }
    return N;
  })();

  function ejeTiempo(svg, y0, alto, conDias) {
    // Separadores de día (medianoche en RD) y etiquetas de hora.
    pasos.forEach((t, k) => {
      if (conDias && (k === 0 || reloj.clave(inicio(k)) !== reloj.clave(inicio(k - 1)))) {
        svg.append(s("text", { x: x(k) + 4, y: 14, class: "serie__dia" }, diaCorto(inicio(k))));
        if (k) svg.append(s("line", { x1: x(k), x2: x(k), y1: 0, y2: y0 + alto, class: "serie__sep" }));
      }
    });
    if (ahoraK > 0 && ahoraK < N) {
      const xa = IZQ + ahoraK * colW;
      svg.append(s("line", { x1: xa, x2: xa, y1: conDias ? 18 : 0, y2: y0 + alto, class: "serie__ahora" }));
      if (conDias) svg.append(s("text", { x: xa + 4, y: 30, class: "serie__ahora-txt" }, "ahora"));
    }
  }

  // ── 1 · Severidad: una fila por peligro, una celda por bloque de 6 h. ──
  const filaH = 34, top = 50;
  const sev = s("svg", { viewBox: `0 0 ${W} ${top + peligros.length * filaH + 6}`, class: "serie__svg", role: "img",
    "aria-label": `Severidad cada 6 horas en ${dv.nombre}` });
  horasEnBordes(sev, top - 8);
  peligros.forEach((p, r) => {
    const y = top + r * filaH;
    const fila = s("g", { class: "serie__fila" + (p === sel ? " es-sel" : ""), tabindex: "0", role: "button", "data-peligro": p });
    fila.append(s("text", { x: 0, y: y + filaH / 2 + 5, class: "serie__fila-txt" }, `${INFO[p].icono} ${INFO[p].nombre}`));
    dv[p].n.forEach((n, k) => {
      const pasado = Date.parse(pasos[k]) < ahora;
      const c = s("rect", { x: x(k) + 1.5, y: y + 2, width: colW - 3, height: filaH - 4, rx: 6, fill: COLOR[n],
        class: "serie__celda" + (pasado ? " es-pasado" : "") });
      c.append(s("title", {}, `${INFO[p].nombre} · ${diaCorto(inicio(k))}, de ${rango(k)}${dv[p].p[k] == null ? " · sin dato" : ""}: ${NIVELES[n]} · ${dv[p].p[k] ?? 0} % de ${INFO[p].umbralTxt(dv[p].umbral ?? serie.peligros[p].umbral)}`));
      fila.append(c);
      if ((dv[p].p[k] || 0) >= 10) fila.append(s("text", { x: x(k) + colW / 2, y: y + filaH / 2 + 4, "text-anchor": "middle",
        class: "serie__celda-txt", fill: TINTA[n] }, `${dv[p].p[k]}%`));
    });
    fila.addEventListener("click", () => { sel = p; pintarDetalle(); });
    fila.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = p; pintarDetalle(); } });
    sev.append(fila);
  });
  ejeTiempo(sev, top, peligros.length * filaH, true);

  const leyenda = el("ul", "serie__leyenda");
  NIVELES.forEach((n, i) => { const li = el("li"); const m = el("span", "serie__muestra"); m.style.background = COLOR[i]; li.append(m, el("span", null, n)); leyenda.append(li); });
  leyenda.append(el("li", "serie__leyenda-nota", "El número es la probabilidad. Toca un peligro para ver su detalle."));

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
    const H = 200, T = 24, B = T + H, PH = conQ ? 60 : 140, PT = conQ ? B + 34 : 24;
    const y = v => T + H - ((v - lo) / (hi - lo)) * H;
    const svg = s("svg", { viewBox: `0 0 ${W} ${PT + PH + 26}`, class: "serie__svg", role: "img",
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
      const cx = x(k) + colW / 2, w = Math.min(26, colW * 0.42), n = d.n[k];
      const g = s("g", { class: "serie__caja" + (Date.parse(pasos[k]) < ahora ? " es-pasado" : "") });
      g.append(s("line", { x1: cx, x2: cx, y1: y(v[4]), y2: y(v[0]), class: "serie__bigote" }),
        s("line", { x1: cx - w / 3, x2: cx + w / 3, y1: y(v[4]), y2: y(v[4]), class: "serie__bigote" }),
        s("line", { x1: cx - w / 3, x2: cx + w / 3, y1: y(v[0]), y2: y(v[0]), class: "serie__bigote" }),
        s("rect", { x: cx - w / 2, y: y(v[3]), width: w, height: Math.max(1.5, y(v[1]) - y(v[3])), rx: 4,
          fill: n ? COLOR[n] : "rgba(255,255,255,.18)", class: "serie__iqr" }));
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
    d.p.forEach((p0, k) => {
      const p = p0 || 0, h = (p / 100) * PH, bx = x(k) + colW * 0.2;
      svg.append(s("rect", { x: bx, y: PT + PH - h, width: colW * 0.6, height: Math.max(h, p ? 1.5 : 0), rx: 3,
        fill: COLOR[d.n[k]] === COLOR[0] ? "rgba(255,255,255,.25)" : COLOR[d.n[k]], class: "serie__barra" }));
      svg.append(s("text", { x: x(k) + colW / 2, y: PT + PH - h - 5, "text-anchor": "middle", class: "serie__barra-txt" }, `${p}%`));
    });
    horasEnBordes(svg, PT + PH + 18);
    ejeTiempo(svg, 0, PT + PH, false);

    // Frase resumen: el bloque más severo.
    let kmax = 0; d.n.forEach((n, k) => { if (n > d.n[kmax] || (n === d.n[kmax] && d.p[k] > d.p[kmax])) kmax = k; });
    const fin = pasos[kmax], ini = new Date(Date.parse(fin) - 6 * 3600e3).toISOString();
    const frase = d.p[kmax] > 0
      ? !conQ ? `Lo más probable: ${diaCorto(ini)}, de ${horaCorta(ini)} a ${horaCorta(fin)} · ${d.p[kmax]} % de que caiga al menos un rayo cerca.`
      : `Lo más fuerte: ${diaCorto(ini)}, de ${horaCorta(ini)} a ${horaCorta(fin)} · ${d.p[kmax]} % de ${info.umbralTxt(umbral)} · valor típico ${q[kmax][2]} ${u} (8 de cada 10 escenarios entre ${q[kmax][0]} y ${q[kmax][4]} ${u}).`
      : `Sin señal de ${info.umbralTxt(umbral)} en los próximos 3 días (0 % en todos los bloques).`;
    const resumen = el("p", "serie__resumen"); resumen.append(el("strong", null, frase));
    const ayuda = el("p", "serie__ayuda",
      "Cómo leerlo: cada columna es un bloque de 6 horas, entre las dos horas de sus bordes. " +
      (sel === "tormentas" ? "Tormentas: probabilidad calibrada del NBM (NOAA) de al menos un rayo cerca, en ventanas de 12 horas (dos bloques seguidos comparten la cifra). No hay intensidad ni distribución. " :
        sel === "lluvia" ? "Lluvia: el total del bloque. " : sel === "viento" ? "Viento: el más fuerte del bloque. " :
        sel === "calor" ? "Temperatura: la más alta del bloque. " : "Temperatura: la más baja del bloque. ") +
      (conQ ? "El punto es la mediana; la caja, la mitad central de los escenarios; la línea vertical, 8 de cada 10. " : "") +
      (sel === "frio" ? "Se toman los valores más bajos dentro de la zona." : "Se toman los valores más altos dentro de la zona."));
    detalle.replaceChildren(resumen, svg, ayuda);
  }

  const marco = el("div", "serie__marco"); marco.append(sev);
  caja.replaceChildren(cab, marco, leyenda, pestanas, detalle);
  pintarDetalle();
}
