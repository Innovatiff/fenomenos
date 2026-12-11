/* Resumen de los mapas de riesgo de la región: pestaña desplegable justo debajo del mapa (antes de la serie cada
   6 horas). El texto es /datos-lab/resumen/<región>.md, en el servidor del Laboratorio: lo envía el equipo de agentes
   (Muse) en horario programado, el servidor lo valida contra los datos de la región antes de guardarlo y deja una
   copia por envío en su historial. Nada de esto pasa por Netlify. Formato:
     ---
     region: caribe
     actualizado: 2026-12-11T18:40Z
     ---
     Párrafos de texto plano separados por una línea en blanco.
   Si falta, no es de esta región o tiene más de MAX_EDAD_H horas, no se enseña nada.
   En local se puede probar con ?resumen_base=<carpeta>/ */
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("resumen_base");
const BASE = LOCAL || "/datos-lab/resumen/";
const MAX_EDAD_H = 36;

export function leerMd(md) {
  const m = /^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/.exec(md.replace(/\r\n/g, "\n"));
  if (!m) return null;
  const meta = {};
  for (const linea of m[1].split("\n")) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(linea.trim());
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  // Solo texto: se quitan las marcas de Markdown más comunes; nunca se interpreta HTML.
  const parrafos = m[2].split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, " ")
    .replace(/[*_`#>]+/g, "").trim()).filter(Boolean);
  return { meta, parrafos };
}

function fechaLarga(iso) {
  return new Date(iso).toLocaleString("es", { weekday: "long", day: "numeric", month: "long", hour: "2-digit",
    minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";
}

function pestaña(region, r) {
  const det = document.createElement("details");
  det.className = "resumen";
  const sum = document.createElement("summary");
  sum.className = "resumen__cab";
  sum.textContent = "Resumen de los próximos días";
  const cuerpo = document.createElement("div");
  cuerpo.className = "resumen__texto";
  cuerpo.append(...r.parrafos.map(t => Object.assign(document.createElement("p"), { textContent: t })));
  const pie = document.createElement("p");
  pie.className = "resumen__pie";
  pie.textContent = `Actualizado el ${fechaLarga(r.meta.actualizado)} · Fenómenos Media`;
  det.append(sum, cuerpo, pie);
  det.dataset.region = region;
  return det;
}

function colocar(caja, det) {
  // Mapa de riesgo: entre el mapa y la serie cada 6 horas (la dibuja sala-riesgo.js, puede llegar más tarde).
  if (caja.matches(".riesgo")) {
    const poner = () => {
      const serie = caja.querySelector(":scope .serie");
      if (!serie) return false;
      if (det.parentNode !== serie.parentNode || det.nextSibling !== serie) serie.before(det);
      return true;
    };
    const obs = new MutationObserver(poner);   // el cuerpo del mapa se reconstruye: se vuelve a colocar
    obs.observe(caja, { childList: true, subtree: true });
    poner();
  } else {
    caja.after(det);                            // EE. UU.: debajo de las perspectivas oficiales
  }
}

async function cargar(caja) {
  const region = caja.dataset.resumen;
  try {
    const resp = await fetch(`${BASE}${encodeURIComponent(region)}.md`, { cache: "no-cache" });
    if (!resp.ok) return;
    const r = leerMd(await resp.text());
    const edad = r && (Date.now() - Date.parse(r.meta.actualizado)) / 36e5;
    if (!r || r.meta.region !== region || !r.parrafos.length || !(edad >= -1 && edad <= MAX_EDAD_H)) return;
    colocar(caja, pestaña(region, r));
  } catch { /* sin resumen: no se enseña nada */ }
}

document.querySelectorAll("[data-resumen]").forEach(cargar);
