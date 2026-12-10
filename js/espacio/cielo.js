// «El cielo esta noche»: horas del Sol y la Luna, planetas visibles y un mapa del
// cielo interactivo (cúpula vista desde la ciudad elegida) con control de hora.
import { ASTRO, ciudad, hora, fecha, rumbo, rumboLargo, num, esc } from "./comun.js";
import { ESTRELLAS, CON_NOMBRE, FIGURAS, PLANETAS } from "./catalogo.js";

let A;
const H = 3600000;

export const observador = (c = ciudad()) => new A.Observer(c.lat, c.lon, 0);

export function posicion(cuerpo, t, obs) {
  const eq = A.Equator(cuerpo, t, obs, true, true);
  const h = A.Horizon(t, obs, eq.ra, eq.dec, "normal");
  return { alt: h.altitude, az: h.azimuth };
}
const posEstrella = (ra, dec, t, obs) => {
  const h = A.Horizon(t, obs, ra, dec, "normal");
  return { alt: h.altitude, az: h.azimuth };
};

// La noche que importa ahora: la que está en curso o la próxima.
export function noche(obs, ahora = new Date()) {
  const sol = posicion("Sun", ahora, obs).alt;
  const desde = sol < -0.83 ? new Date(ahora - 16 * H) : ahora;
  const puesta = A.SearchRiseSet("Sun", obs, -1, desde, 1.2).date;
  const salida = A.SearchRiseSet("Sun", obs, +1, puesta, 1).date;
  const oscuro = A.SearchAltitude("Sun", obs, -1, puesta, 1, -18)?.date || new Date(+puesta + 1.3 * H);
  const alba = A.SearchAltitude("Sun", obs, +1, puesta, 1, -18)?.date || new Date(+salida - 1.3 * H);
  return { puesta, salida, oscuro, alba, enCurso: ahora > puesta && ahora < salida };
}

const FASES = [
  [0.02, "Luna nueva"], [0.23, "Creciente"], [0.27, "Cuarto creciente"], [0.48, "Gibosa creciente"], [0.52, "Luna llena"],
  [0.73, "Gibosa menguante"], [0.77, "Cuarto menguante"], [0.98, "Menguante"], [1.01, "Luna nueva"],
];
export function fase(t) {
  const ang = A.MoonPhase(t) / 360;
  const ilum = A.Illumination("Moon", t).phase_fraction;
  return { nombre: FASES.find(([f]) => ang < f)[1], ilum, creciente: ang < 0.5 };
}

// Ventana de observación de un planeta: cuándo está a más de 10° con el cielo oscuro.
function ventana(id, n, obs) {
  let ini = null, fin = null, mejor = null;
  for (let t = +n.puesta + 0.5 * H; t <= +n.salida - 0.5 * H; t += 10 * 60000) {
    const d = new Date(t);
    if (posicion("Sun", d, obs).alt > -8) continue;
    const p = posicion(id, d, obs);
    if (p.alt >= 10) {
      ini ??= d; fin = d;
      if (!mejor || p.alt > mejor.alt) mejor = { ...p, t: d };
    }
  }
  return ini ? { ini, fin, mejor, mag: A.Illumination(id, mejor.t).mag } : null;
}

// ---------- mapa del cielo ----------
const C = 300, R = 270;
const proyectar = ({ alt, az }) => {
  const r = (R * (90 - alt)) / 90, a = (az * Math.PI) / 180;
  return [C - r * Math.sin(a), C - r * Math.cos(a)]; // norte arriba, este a la izquierda (mirando hacia arriba)
};
const radioMag = (m) => Math.max(1, 3.6 - 0.75 * m);

function lunaPath(x, y, r, f, creciente) {
  const rx = Math.abs(2 * f - 1) * r;
  const ext = creciente ? 1 : 0;
  const int = creciente ? (f > 0.5 ? 1 : 0) : (f > 0.5 ? 0 : 1);
  return `M${x},${y - r}A${r},${r} 0 0 ${ext} ${x},${y + r}A${rx},${r} 0 0 ${int} ${x},${y - r}Z`;
}

function colorCielo(sol) {
  if (sol > -0.8) return ["#3d6fb0", "#86b4e8"];
  if (sol > -6) return ["#1d3566", "#c9774a"];
  if (sol > -12) return ["#0d1a3d", "#3a3f6b"];
  if (sol > -18) return ["#070f28", "#18204a"];
  return ["#040915", "#0b1430"];
}

function dibujarCupula(svg, t, obs, sel) {
  const sol = posicion("Sun", t, obs).alt;
  const [arriba, abajo] = colorCielo(sol);
  const objetos = [];
  const pos = {};
  for (const [k, [n, ra, dec, m]] of Object.entries(ESTRELLAS)) {
    const p = posEstrella(ra, dec, t, obs);
    pos[k] = p;
    if (p.alt > 0) objetos.push({ k, tipo: "estrella", n, m, ...p });
  }
  for (const pl of PLANETAS) {
    const p = posicion(pl.id, t, obs);
    if (p.alt > -1) objetos.push({ k: pl.id, tipo: "planeta", n: pl.n, c: pl.c, m: A.Illumination(pl.id, t).mag, ...p });
  }
  const luna = posicion("Moon", t, obs);
  const fl = fase(t);
  if (luna.alt > -1) objetos.push({ k: "Moon", tipo: "luna", n: "Luna", ...luna, fase: fl });
  const s = posicion("Sun", t, obs);
  if (s.alt > -1) objetos.push({ k: "Sun", tipo: "sol", n: "Sol", ...s });

  const lineas = FIGURAS.flatMap((f) => f.l.filter(([a, b]) => pos[a].alt > 0 && pos[b].alt > 0).map(([a, b]) => {
    const [x1, y1] = proyectar(pos[a]), [x2, y2] = proyectar(pos[b]);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  })).join("");

  // Etiquetas de planetas, Luna y Sol: si dos quedan juntas, la siguiente baja una línea.
  const ocupadas = [];
  const bajar = (x, y) => {
    let dy = 0;
    while (ocupadas.some(([ox, oy]) => Math.abs(ox - x) < 70 && Math.abs(oy - (y + dy)) < 16)) dy += 17;
    ocupadas.push([x, y + dy]);
    return dy;
  };
  objetos.sort((a, b) => (a.tipo === "estrella") - (b.tipo === "estrella"));
  const marcas = objetos.map((o) => {
    const [x, y] = proyectar(o);
    const dy = o.tipo === "estrella" ? 0 : bajar(x, y);
    const act = sel === o.k ? " is-sel" : "";
    let forma = "", etiqueta = "";
    if (o.tipo === "estrella") {
      forma = `<circle r="${radioMag(o.m).toFixed(1)}" fill="#fff"/>`;
      if (CON_NOMBRE.has(o.k)) etiqueta = `<text x="6" y="-5" class="cielo__nombre">${esc(o.n.replace(/ \(.*/, ""))}</text>`;
    } else if (o.tipo === "planeta") {
      forma = `<circle r="${Math.max(3.5, 5.5 - 0.6 * o.m).toFixed(1)}" fill="${o.c}" class="cielo__planeta"/>`;
      etiqueta = `<text x="9" y="${4 + dy}" class="cielo__nombre cielo__nombre--planeta">${esc(o.n)}</text>`;
    } else if (o.tipo === "luna") {
      forma = `<circle r="11" fill="#2a3150"/><path d="${lunaPath(0, 0, 11, o.fase.ilum, o.fase.creciente)}" fill="#f4f1e6"/>`;
      etiqueta = `<text x="15" y="${4 + dy}" class="cielo__nombre cielo__nombre--planeta">Luna</text>`;
    } else {
      forma = `<circle r="13" fill="#ffd34d"/>`;
      etiqueta = `<text x="17" y="${4 + dy}" class="cielo__nombre cielo__nombre--planeta">Sol</text>`;
    }
    return `<g class="cielo__obj${act}" data-k="${o.k}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(o.n)}"><circle r="14" fill="transparent"/>${forma}${etiqueta}</g>`;
  }).join("");

  const anillos = [30, 60].map((a) => `<circle cx="${C}" cy="${C}" r="${(R * (90 - a)) / 90}" class="cielo__anillo"/>`).join("");
  svg.innerHTML = `
    <defs><radialGradient id="cielo-fondo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${arriba}"/><stop offset="100%" stop-color="${abajo}"/></radialGradient></defs>
    <circle cx="${C}" cy="${C}" r="${R}" fill="url(#cielo-fondo)" class="cielo__horizonte"/>
    ${anillos}
    <g class="cielo__figuras">${lineas}</g>
    ${marcas}
    <text x="${C}" y="${C - R - 10}" class="cielo__punto">N</text>
    <text x="${C}" y="${C + R + 22}" class="cielo__punto">S</text>
    <text x="${C - R - 16}" y="${C + 6}" class="cielo__punto">E</text>
    <text x="${C + R + 16}" y="${C + 6}" class="cielo__punto">O</text>`;
  return { objetos, sol };
}

function ficha(o, t, obs) {
  if (!o) return `<p class="cielo__ayuda">Toca una estrella, un planeta o la Luna para ver dónde buscarlo.</p>`;
  const dir = `a <strong>${Math.round(o.alt)}°</strong> sobre el horizonte, hacia el <strong>${rumboLargo(o.az)}</strong> (${rumbo(o.az)}, ${Math.round(o.az)}°)`;
  let extra = "";
  if (o.tipo === "planeta" || o.tipo === "luna") {
    const sale = A.SearchRiseSet(o.k, obs, +1, new Date(+t - 12 * H), 1);
    const pone = A.SearchRiseSet(o.k, obs, -1, t, 1);
    extra = `<br>${sale && sale.date < t ? `Salió a las ${hora(sale.date)}` : sale ? `Sale a las ${hora(sale.date)}` : ""}${pone ? ` · se pone a las ${hora(pone.date)}` : ""}.`;
  }
  if (o.tipo === "luna") extra = `<br>${o.fase.nombre}, iluminada al ${num(o.fase.ilum * 100)} %.` + extra;
  if (o.tipo === "planeta") extra = `<br>Brillo: magnitud ${num(o.m, 1)} (cuanto más baja, más brilla).` + extra;
  if (o.tipo === "estrella") extra = `<br>Brillo: magnitud ${num(o.m, 1)}.${FIGURAS.find((f) => f.l.flat().includes(o.k)) ? ` Parte de ${FIGURAS.find((f) => f.l.flat().includes(o.k)).n}.` : ""}`;
  return `<p><strong>${esc(o.n)}</strong>: ${dir} a las ${hora(t)}.${extra}</p>`;
}

export async function iniciarCielo(raiz) {
  A = await import(ASTRO);
  const svg = raiz.querySelector("[data-cielo-svg]");
  const rango = raiz.querySelector("[data-cielo-hora]");
  const etiqueta = raiz.querySelector("[data-cielo-hora-texto]");
  const info = raiz.querySelector("[data-cielo-ficha]");
  let obs, n, sel = null, objetos = [];

  const pintar = () => {
    const t = new Date(+n.puesta + Number(rango.value) * 60000);
    etiqueta.textContent = `${fecha(t)}, ${hora(t)}`;
    ({ objetos } = dibujarCupula(svg, t, obs, sel));
    info.innerHTML = ficha(objetos.find((o) => o.k === sel), t, obs);
  };

  const resumen = () => {
    const ahora = new Date();
    const fl = fase(n.enCurso ? ahora : n.oscuro);
    const lunaPuesta = posicion("Moon", n.puesta, obs).alt > 0;
    const lunaSale = A.SearchRiseSet("Moon", obs, +1, n.puesta, 1)?.date;
    const lunaSePone = A.SearchRiseSet("Moon", obs, -1, n.puesta, 1)?.date;
    const lunaTexto = lunaPuesta
      ? `Ya está arriba al anochecer${lunaSePone && lunaSePone < n.salida ? ` y se pone a las ${hora(lunaSePone)}` : " y sigue toda la noche"}.`
      : lunaSale && lunaSale < n.salida ? `Sale a las ${hora(lunaSale)}.` : "No sale durante la noche: cielo oscuro.";
    const planetas = PLANETAS.map((p) => ({ ...p, v: ventana(p.id, n, obs) }));
    const visibles = planetas.filter((p) => p.v).sort((a, b) => a.v.mag - b.v.mag);
    raiz.querySelector("[data-cielo-resumen]").innerHTML = `
      <div class="monitor__card"><span class="monitor__label">Sol</span>
        <dl class="monitor__facts"><div><dt>Se pone</dt><dd>${hora(n.puesta)}</dd></div><div><dt>Noche cerrada</dt><dd>${hora(n.oscuro)} a ${hora(n.alba)}</dd></div><div><dt>Sale</dt><dd>${fecha(n.salida)}, ${hora(n.salida)}</dd></div></dl></div>
      <div class="monitor__card"><span class="monitor__label">Luna</span>
        <p class="monitor__big">${num(fl.ilum * 100)} %</p><p class="monitor__note">${fl.nombre}. ${lunaTexto}</p></div>
      <div class="monitor__card"><span class="monitor__label">Planetas a simple vista</span>
        <p class="monitor__big">${visibles.length}</p><p class="monitor__note">${visibles.length ? visibles.map((p) => p.n).join(", ") : "Ninguno bien colocado esta noche"}.</p></div>`;
    raiz.querySelector("[data-cielo-planetas]").innerHTML = `<table class="monitor__table"><thead><tr><th>Planeta</th><th>Cuándo verlo</th><th>Mejor momento</th><th>Brillo</th></tr></thead><tbody>${planetas.map((p) => p.v
      ? `<tr><td><span class="cielo__punto-color" style="--c:${p.c}"></span>${p.n}</td><td>${hora(p.v.ini)} a ${hora(p.v.fin)}</td><td>${hora(p.v.mejor.t)}, a ${Math.round(p.v.mejor.alt)}° hacia el ${rumboLargo(p.v.mejor.az)}</td><td>${num(p.v.mag, 1)}</td></tr>`
      : `<tr class="is-off"><td><span class="cielo__punto-color" style="--c:${p.c}"></span>${p.n}</td><td colspan="3">No se ve esta noche (${posicion(p.id, n.oscuro, obs).alt < 0 && posicion(p.id, n.alba, obs).alt < 0 ? "bajo el horizonte o junto al Sol" : "demasiado bajo"})</td></tr>`).join("")}</tbody></table>`;
  };

  const preparar = () => {
    obs = observador();
    n = noche(obs);
    const total = Math.round((n.salida - n.puesta) / 60000);
    rango.max = String(total);
    const ahora = Date.now();
    const ini = n.enCurso && ahora > +n.oscuro ? ahora : +n.oscuro;
    rango.value = String(Math.round((ini - n.puesta) / 60000 / 10) * 10);
    raiz.querySelector("[data-cielo-titulo]").textContent = `${n.enCurso ? "Esta noche" : "La noche del"} ${fecha(n.puesta)} desde ${ciudad().n}`;
    resumen();
    pintar();
  };

  rango.addEventListener("input", pintar);
  raiz.querySelectorAll("[data-cielo-salto]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.cieloSalto;
    const t = k === "ahora" ? Date.now() : k === "oscuro" ? +n.oscuro : k === "medianoche" ? (+n.puesta + +n.salida) / 2 : +n.alba;
    rango.value = String(Math.max(0, Math.min(Number(rango.max), Math.round((t - n.puesta) / 60000))));
    pintar();
  }));
  const elegir = (e) => {
    const g = e.target.closest(".cielo__obj");
    if (!g) return;
    sel = g.dataset.k;
    pintar();
  };
  svg.addEventListener("click", elegir);
  svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(e); } });
  document.addEventListener("espacio:ciudad", preparar);
  preparar();
  return A;
}
