// Clima espacial ahora (NOAA SWPC): escalas R/S/G, índice Kp observado y
// pronosticado, rayos X del Sol (fulguraciones) y viento solar, con su lectura
// para el Caribe.
import { json, hora, fecha, fechaHora, num, esc, falla, ciudad } from "./comun.js";

const SWPC = "https://services.swpc.noaa.gov";
const NIVEL = ["Sin actividad", "Menor", "Moderada", "Fuerte", "Severa", "Extrema"];
const COLOR = ["#3ddc97", "#ffd166", "#ffb020", "#ff7a3c", "#ff4d4d", "#c23bff"];

const ESCALAS = {
  R: { n: "Apagones de radio", q: "Fulguraciones del Sol", caribe: ["Sin efectos en la radio.", "Cortes breves de la radio de onda corta (HF) en el lado de día de la Tierra.", "Cortes de HF de decenas de minutos; afecta a radioaficionados, barcos y aviones en el lado de día.", "Apagón de HF de alrededor de una hora y errores en la navegación de baja frecuencia en todo el lado de día.", "Apagón de HF de una a dos horas en el lado de día.", "Apagón total de HF durante horas en todo el lado de día."] },
  S: { n: "Tormenta de radiación", q: "Protones del Sol", caribe: ["Sin efectos.", "Sin efectos en tierra. Afecta solo a satélites y vuelos polares.", "Riesgo para astronautas; sin efectos en el Caribe.", "Riesgo para astronautas y satélites; sin efectos en tierra.", "Daños a satélites; sin efectos en tierra.", "Daños graves a satélites; sin efectos en tierra."] },
  G: { n: "Tormenta geomagnética", q: "Viento solar y eyecciones", caribe: ["Sin efectos.", "Sin efectos en el Caribe; auroras en Canadá y el norte de EE. UU.", "Leves errores de GPS de precisión. Auroras en el norte de EE. UU.", "GPS y radio HF con errores intermitentes. Auroras hasta el centro de EE. UU.", "Errores de GPS por horas. Auroras hasta el sur de EE. UU.", "GPS degradado y riesgo para redes eléctricas. Aurora roja baja en el horizonte norte, fotografiada desde Florida, Bahamas y el norte de México (mayo de 2024)."] },
};

const claseRX = (f) => {
  if (!(f > 0)) return "–";
  const [l, base] = f >= 1e-4 ? ["X", 1e-4] : f >= 1e-5 ? ["M", 1e-5] : f >= 1e-6 ? ["C", 1e-6] : f >= 1e-7 ? ["B", 1e-7] : ["A", 1e-8];
  return `${l}${num(f / base, 1)}`;
};
const nivelKp = (kp) => (kp >= 9 ? 5 : kp >= 8 ? 4 : kp >= 7 ? 3 : kp >= 6 ? 2 : kp >= 5 ? 1 : 0);

function graficoKp(datos) {
  const W = 720, Hh = 190, pad = 26, n = datos.length;
  const bw = (W - pad * 2) / n;
  const y = (k) => Hh - pad - (k / 9) * (Hh - pad * 2);
  const ahora = Date.now();
  const barras = datos.map((d, i) => {
    const t = Date.parse(d.time_tag + "Z");
    const pred = d.observed === "predicted";
    const c = COLOR[nivelKp(d.kp)];
    return `<rect x="${(pad + i * bw + 1).toFixed(1)}" y="${y(d.kp).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${(y(0) - y(d.kp)).toFixed(1)}" fill="${c}" opacity="${pred ? 0.45 : 0.95}"><title>${fechaHora(new Date(t))}: Kp ${num(d.kp, 2)}${pred ? " (pronóstico)" : d.observed === "estimated" ? " (estimado)" : ""}</title></rect>`;
  }).join("");
  const iAhora = datos.findIndex((d) => Date.parse(d.time_tag + "Z") > ahora);
  const xAhora = pad + (iAhora < 0 ? n : iAhora) * bw;
  const dias = datos.map((d, i) => [Date.parse(d.time_tag + "Z"), i]).filter(([t]) => new Date(t).getUTCHours() === 0)
    .map(([t, i]) => `<text x="${(pad + i * bw + 2).toFixed(1)}" y="${Hh - 6}" class="sol__eje">${esc(fecha(new Date(t)))}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${Hh}" class="sol__grafico" role="img" aria-label="Índice Kp de los últimos días y pronóstico">
    ${[0, 3, 5, 7, 9].map((k) => `<line x1="${pad}" x2="${W - pad}" y1="${y(k)}" y2="${y(k)}" class="sol__rejilla${k === 5 ? " sol__rejilla--g1" : ""}"/><text x="4" y="${y(k) + 4}" class="sol__eje">${k}</text>`).join("")}
    ${barras}
    <line x1="${xAhora}" x2="${xAhora}" y1="${pad - 8}" y2="${y(0)}" class="sol__ahora"/><text x="${xAhora + 4}" y="${pad - 10}" class="sol__eje">ahora</text>
    <text x="${W - pad}" y="${y(5) - 4}" class="sol__eje" text-anchor="end">tormenta (G1)</text>
    ${dias}</svg>`;
}

function graficoRX(serie) {
  const W = 720, Hh = 170, pad = 30;
  if (!serie.length) return "";
  const t0 = serie[0].t, t1 = serie[serie.length - 1].t;
  const x = (t) => pad + ((t - t0) / (t1 - t0)) * (W - pad - 8);
  const y = (f) => Hh - 20 - ((Math.log10(Math.max(f, 1e-9)) + 9) / 6) * (Hh - 40);
  const d = serie.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.f).toFixed(1)}`).join("");
  const bandas = [["A", -8], ["B", -7], ["C", -6], ["M", -5], ["X", -4]].map(([l, e]) => `<line x1="${pad}" x2="${W - 8}" y1="${y(10 ** e)}" y2="${y(10 ** e)}" class="sol__rejilla${l === "M" ? " sol__rejilla--g1" : ""}"/><text x="8" y="${y(10 ** e) - 3}" class="sol__eje">${l}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${Hh}" class="sol__grafico" role="img" aria-label="Rayos X del Sol en las últimas 24 horas">${bandas}<path d="${d}" class="sol__linea"/><text x="${pad}" y="${Hh - 4}" class="sol__eje">${esc(hora(new Date(t0)))}</text><text x="${W - 8}" y="${Hh - 4}" class="sol__eje" text-anchor="end">${esc(hora(new Date(t1)))}</text></svg>`;
}

export async function iniciarSol(raiz) {
  const caja = raiz.querySelector("[data-sol]");
  const cargar = async () => {
    try {
      const [esc_, kp, rx, viento, mag] = await Promise.all([
        json(`${SWPC}/products/noaa-scales.json`),
        json(`${SWPC}/products/noaa-planetary-k-index-forecast.json`),
        json(`${SWPC}/json/goes/primary/xrays-1-day.json`),
        json(`${SWPC}/json/rtsw/rtsw_wind_1m.json`).catch(() => []),
        json(`${SWPC}/json/rtsw/rtsw_mag_1m.json`).catch(() => []),
      ]);
      const hoy = esc_["0"];
      const tarjetas = ["R", "S", "G"].map((k) => {
        const lv = Number(hoy[k].Scale) || 0;
        return `<div class="monitor__card sol__escala" style="--c:${COLOR[lv]}"><span class="monitor__label">${ESCALAS[k].n}</span>
          <p class="monitor__big">${k}${lv} <span class="sol__nivel">${NIVEL[lv]}</span></p>
          <p class="monitor__note"><strong>En el Caribe:</strong> ${ESCALAS[k].caribe[lv]}</p></div>`;
      }).join("");
      const pron = ["1", "2", "3"].map((i) => esc_[i]).filter(Boolean).map((d) => `<tr><td>${esc(fecha(new Date(d.DateStamp + "T12:00:00Z"), "UTC"))}</td><td>${d.R.MinorProb ?? "–"} %</td><td>${d.R.MajorProb ?? "–"} %</td><td>${d.S.Prob ?? "–"} %</td><td>${d.G.Scale && d.G.Scale !== "0" ? `G${d.G.Scale}` : "Sin tormenta"}</td></tr>`).join("");

      const largo = rx.filter((p) => p.energy === "0.1-0.8nm").map((p) => ({ t: Date.parse(p.time_tag), f: p.flux })).filter((p) => p.f > 0);
      const actual = largo[largo.length - 1];
      const max = largo.reduce((m, p) => (p.f > m.f ? p : m), largo[0] || { f: 0 });
      const v = viento.find((p) => p.active && p.proton_speed) || {};
      const b = mag.find((p) => p.active && Number.isFinite(p.bz_gsm)) || {};
      const kpVis = kp.filter((d) => Date.parse(d.time_tag + "Z") > Date.now() - 4 * 86400000);
      const kpAhora = [...kp].reverse().find((d) => d.observed !== "predicted");
      const kpMax = kp.filter((d) => d.observed === "predicted").reduce((m, d) => Math.max(m, d.kp), 0);
      const A = await import("https://unpkg.com/astronomy-engine@2.1.19/esm/astronomy.js");
      const c = ciudad();
      const obs = new A.Observer(c.lat, c.lon, 0);
      const eq = A.Equator("Sun", new Date(), obs, true, true);
      const deDia = A.Horizon(new Date(), obs, eq.ra, eq.dec, "normal").altitude > 0;

      caja.innerHTML = `
        <p class="monitor__answer">${resumen(hoy, max, kpMax, deDia)}</p>
        <div class="monitor__grid">${tarjetas}</div>
        <h3 class="monitor__h3">Índice Kp: actividad geomagnética</h3>
        <p class="monitor__note">Kp va de 0 a 9; desde 5 hay tormenta geomagnética. Barras claras: pronóstico del SWPC. Ahora: <strong>Kp ${kpAhora ? num(kpAhora.kp, 1) : "–"}</strong>; máximo previsto en 3 días: <strong>${num(kpMax, 1)}</strong>.</p>
        ${graficoKp(kpVis)}
        <h3 class="monitor__h3">Rayos X del Sol (últimas 24 horas)</h3>
        <p class="monitor__note">Ahora: <strong>${claseRX(actual?.f)}</strong>. Mayor fulguración del día: <strong>${claseRX(max?.f)}</strong>${max?.t ? ` a las ${hora(new Date(max.t))}` : ""}. Desde la clase M hay apagones de radio en el lado de día${deDia ? ", y ahora mismo es de día en " + esc(c.n) : ""}.</p>
        ${graficoRX(largo)}
        <div class="monitor__grid">
          <div class="monitor__card"><span class="monitor__label">Viento solar</span><p class="monitor__big">${v.proton_speed ? num(v.proton_speed) : "–"} <small>km/s</small></p><p class="monitor__note">${v.proton_speed > 600 ? "Rápido: puede alimentar tormentas." : "Normal (300 a 500 km/s es lo habitual)."} Densidad: ${v.proton_density ? num(v.proton_density, 1) : "–"} partículas/cm³.</p></div>
          <div class="monitor__card"><span class="monitor__label">Campo magnético (Bz)</span><p class="monitor__big">${Number.isFinite(b.bz_gsm) ? num(b.bz_gsm, 1) : "–"} <small>nT</small></p><p class="monitor__note">${b.bz_gsm < -10 ? "Muy al sur: favorece tormentas geomagnéticas." : b.bz_gsm < 0 ? "Hacia el sur: deja entrar algo de energía." : "Hacia el norte: protege a la Tierra."} Total: ${b.bt ? num(b.bt, 1) : "–"} nT.</p></div>
        </div>
        <h3 class="monitor__h3">Probabilidades del SWPC para los próximos días</h3>
        <div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th>Día</th><th>Apagón de radio menor (R1–R2)</th><th>Apagón mayor (R3+)</th><th>Tormenta de radiación</th><th>Tormenta geomagnética</th></tr></thead><tbody>${pron}</tbody></table></div>
        <p class="monitor__updated">Datos: Centro de Predicción del Clima Espacial de la NOAA (SWPC), satélites GOES y viento solar medido en el punto L1. Actualizado ${esc(fechaHora(new Date()))}.</p>`;
    } catch (e) {
      console.error(e);
      falla(caja, "No pudimos leer los datos del SWPC ahora mismo. Vuelve a intentarlo en unos minutos.");
    }
  };
  document.addEventListener("espacio:ciudad", cargar);
  await cargar();
  setInterval(cargar, 10 * 60000);
}

function resumen(hoy, max, kpMax, deDia) {
  const r = Number(hoy.R.Scale) || 0, s = Number(hoy.S.Scale) || 0, g = Number(hoy.G.Scale) || 0;
  if (!r && !s && !g) {
    const fl = max?.f >= 1e-5 ? ` En las últimas 24 horas hubo una fulguración ${claseRX(max.f)}.` : "";
    return `El Sol está tranquilo para el Caribe: no hay tormentas ni apagones de radio en curso.${fl}${kpMax >= 5 ? ` El SWPC prevé una tormenta geomagnética (Kp ${num(kpMax, 1)}) en los próximos días.` : ""}`;
  }
  const partes = [];
  if (r) partes.push(`apagón de radio R${r}${deDia ? ", que afecta ahora al Caribe porque es de día" : " (el Caribe está de noche y no le afecta)"}`);
  if (s) partes.push(`tormenta de radiación S${s}, sin efectos en tierra`);
  if (g) partes.push(`tormenta geomagnética G${g}`);
  return `Hay actividad solar en curso: ${partes.join("; ")}.`;
}
