// Próximos fenómenos del cielo calculados para la ciudad elegida: lluvias de
// meteoros (con la Luna y la altura del radiante), eclipses y fases de la Luna.
import { ciudad, hora, fecha, fechaLarga, diaMes, num, esc } from "./comun.js";
import { LLUVIAS } from "./catalogo.js";
import { observador, posicion, noche, fase } from "./cielo.js";

const H = 3600000, DIA = 24 * H;
let A;

// La mejor de las dos noches alrededor del máximo: radiante alto, cielo oscuro y poca Luna.
function evaluarLluvia(ll, obs, anio) {
  const pico = new Date(Date.UTC(anio, ll.m - 1, ll.d, 12));
  let mejor = null;
  for (const desplazo of [-1, 0]) {
    const n = noche(obs, new Date(+pico + desplazo * DIA - 6 * H));
    let top = null;
    for (let t = +n.oscuro; t <= +n.alba; t += 15 * 60000) {
      const d = new Date(t);
      const h = A.Horizon(d, obs, ll.ra, ll.dec, "normal").altitude;
      const lunaAlt = posicion("Moon", d, obs).alt;
      const luna = lunaAlt > 0 ? fase(d).ilum : 0;
      const puntos = Math.max(0, Math.sin((h * Math.PI) / 180)) * (1 - 0.7 * luna);
      if (!top || puntos > top.puntos) top = { t: d, h, luna, puntos };
    }
    if (top && (!mejor || top.puntos > mejor.top.puntos)) mejor = { n, top };
  }
  const { n, top } = mejor;
  const tasa = Math.round(ll.thz * Math.max(0, Math.sin((top.h * Math.PI) / 180)) * (1 - 0.6 * top.luna));
  const calidad = top.h < 15 || tasa < 10 ? "Pobre" : tasa >= 25 && top.puntos > 0.45 ? "Buena" : "Regular";
  return { ...ll, noche: n, ...top, tasa, calidad };
}

function lluvias(obs) {
  const hoy = new Date();
  const anio = hoy.getUTCFullYear();
  return LLUVIAS.map((ll) => {
    const pasado = Date.UTC(anio, ll.m - 1, ll.d + 1) < +hoy;
    return evaluarLluvia(ll, obs, pasado ? anio + 1 : anio);
  }).sort((a, b) => a.noche.puesta - b.noche.puesta).slice(0, 6);
}

const TIPO_LUNAR = { penumbral: "penumbral (apenas se nota)", partial: "parcial", total: "total (Luna roja)" };
const TIPO_SOLAR = { partial: "parcial", annular: "anular", total: "total" };

function eclipses(obs) {
  const out = [];
  let e = A.SearchLunarEclipse(new Date());
  for (let i = 0; i < 4; i++) {
    const alt = posicion("Moon", e.peak.date, obs).alt;
    const ini = new Date(+e.peak.date - (e.sd_partial || e.sd_penum) * 60000);
    const fin = new Date(+e.peak.date + (e.sd_partial || e.sd_penum) * 60000);
    const visible = alt > 0 ? "Visible" : posicion("Moon", ini, obs).alt > 0 || posicion("Moon", fin, obs).alt > 0 ? "En parte" : "No visible";
    out.push({ t: e.peak.date, tipo: `Eclipse de Luna ${TIPO_LUNAR[e.kind] || e.kind}`, visible, detalle: visible === "No visible" ? "La Luna estará bajo el horizonte." : `Máximo a las ${hora(e.peak.date)}${e.sd_total ? `; totalidad de ${Math.round(e.sd_total * 2)} min` : ""}. Se ve a simple vista y sin riesgo.` });
    e = A.NextLunarEclipse(e.peak);
  }
  let s = A.SearchLocalSolarEclipse(new Date(), obs);
  for (let i = 0; i < 2; i++) {
    out.push({ t: s.peak.time.date, tipo: `Eclipse de Sol ${TIPO_SOLAR[s.kind] || s.kind}`, visible: s.peak.altitude > 0 ? "Visible" : "No visible", detalle: `Desde ${esc(ciudad().n)} la Luna tapa el ${num((s.obscuration || 0) * 100)} % del Sol, a las ${hora(s.peak.time.date)}. Mirarlo solo con filtro ISO 12312-2.` });
    s = A.NextLocalSolarEclipse(s.peak.time, obs);
  }
  return out.sort((a, b) => a.t - b.t);
}

const CUARTOS = ["Luna nueva", "Cuarto creciente", "Luna llena", "Cuarto menguante"];
function fasesLuna() {
  const out = [];
  let q = A.SearchMoonQuarter(new Date());
  for (let i = 0; i < 6; i++) { out.push(q); q = A.NextMoonQuarter(q); }
  return out;
}

function pintar(raiz, obs) {
  const ll = lluvias(obs);
  raiz.querySelector("[data-cal-lluvias]").innerHTML = `<div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th>Lluvia</th><th>Mejor noche</th><th>Radiante</th><th>Luna</th><th>Por hora*</th><th>Desde ${esc(ciudad().n)}</th></tr></thead><tbody>${ll.map((x) => `
    <tr><td><strong>${x.n}</strong>${x.nota ? `<br><small>${esc(x.nota)}</small>` : ""}</td>
    <td>${diaMes(x.noche.puesta)} al ${diaMes(x.noche.salida)}<br><small>mejor hacia las ${hora(x.t)}</small></td>
    <td>${Math.round(x.h)}°</td><td>${x.luna ? `${num(x.luna * 100)} %` : "No estorba"}</td><td>${x.tasa}</td>
    <td><span class="cal__calidad cal__calidad--${x.calidad.toLowerCase()}">${x.calidad}</span></td></tr>`).join("")}</tbody></table></div>
    <p class="monitor__note">* Meteoros por hora que podrías ver en el mejor momento con cielo oscuro, lejos de la ciudad. Es un cálculo con la tasa de la Organización Internacional de Meteoros (IMO), la altura del radiante y la Luna; con luces de ciudad se ven muchos menos.</p>`;
  raiz.querySelector("[data-cal-eclipses]").innerHTML = `<ul class="cal__lista">${eclipses(obs).map((e) => `
    <li class="cal__item${e.visible === "No visible" ? " is-off" : ""}"><span class="cal__fecha">${fechaLarga(e.t)}</span><strong>${e.tipo}</strong> <span class="cal__vis">${e.visible}</span><br><span>${e.detalle}</span></li>`).join("")}</ul>`;
  raiz.querySelector("[data-cal-fases]").innerHTML = `<ul class="cal__fases">${fasesLuna().map((q) => `<li><span class="cal__icono cal__icono--${q.quarter}" aria-hidden="true"></span><strong>${CUARTOS[q.quarter]}</strong><span>${fecha(q.time.date)}, ${hora(q.time.date)}</span></li>`).join("")}</ul>`;
}

export function iniciarCalendario(raiz, astro) {
  A = astro;
  const go = () => { try { pintar(raiz, observador()); } catch (e) { console.error(e); } };
  document.addEventListener("espacio:ciudad", go);
  go();
}
