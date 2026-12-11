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
   data-resumen admite varias regiones separadas por comas (México: norte, centro y sur): una pestaña por cada una.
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

// Regiones con varias partes (México): una pestaña por parte dentro del mismo desplegable.
const TITULOS = { "mexico-norte": "Norte", "mexico-centro": "Centro y Occidente", "mexico-sur": "Sur y Península" };

function cuerpoDe(r) {
  const div = document.createElement("div");
  div.className = "resumen__texto";
  div.append(...r.parrafos.map(t => Object.assign(document.createElement("p"), { textContent: t })));
  const pie = document.createElement("p");
  pie.className = "resumen__pie";
  pie.textContent = `Actualizado el ${fechaLarga(r.meta.actualizado)} · Fenómenos Media`;
  div.append(pie);
  return div;
}

function pestaña(regiones) {
  const det = document.createElement("details");
  det.className = "resumen";
  const sum = document.createElement("summary");
  sum.className = "resumen__cab";
  sum.textContent = "Resumen de los próximos días";
  det.append(sum);
  det.dataset.region = regiones.map(([region]) => region).join(",");
  if (regiones.length === 1) {
    det.append(cuerpoDe(regiones[0][1]));
    return det;
  }
  const lista = document.createElement("div");
  lista.className = "resumen__tabs";
  lista.setAttribute("role", "tablist");
  const paneles = regiones.map(([region, r]) => {
    const id = `resumen-${region}`;
    const b = Object.assign(document.createElement("button"), { type: "button", id: `${id}-tab`,
      textContent: TITULOS[region] || region, className: "resumen__tab" });
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", id);
    const panel = cuerpoDe(r);
    panel.id = id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", b.id);
    lista.append(b);
    return [b, panel];
  });
  const elegir = k => paneles.forEach(([b, panel], i) => {
    b.setAttribute("aria-selected", String(i === k));
    b.tabIndex = i === k ? 0 : -1;
    panel.hidden = i !== k;
  });
  paneles.forEach(([b], i) => {
    b.addEventListener("click", () => elegir(i));
    b.addEventListener("keydown", e => {
      const k = { ArrowRight: i + 1, ArrowLeft: i - 1 }[e.key];
      if (k === undefined) return;
      const j = (k + paneles.length) % paneles.length;
      elegir(j);
      paneles[j][0].focus();
    });
  });
  elegir(0);
  det.append(lista, ...paneles.map(([, panel]) => panel));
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

async function leer(region) {
  try {
    const resp = await fetch(`${BASE}${encodeURIComponent(region)}.md`, { cache: "no-cache" });
    if (!resp.ok) return null;
    const r = leerMd(await resp.text());
    const edad = r && (Date.now() - Date.parse(r.meta.actualizado)) / 36e5;
    if (!r || r.meta.region !== region || !r.parrafos.length || !(edad >= -1 && edad <= MAX_EDAD_H)) return null;
    return r;
  } catch { return null; }      // sin resumen: no se enseña nada
}

async function cargar(caja) {
  const regiones = caja.dataset.resumen.split(",").map(x => x.trim()).filter(Boolean);
  const leidos = (await Promise.all(regiones.map(async region => [region, await leer(region)])))
    .filter(([, r]) => r);
  if (leidos.length) colocar(caja, pestaña(leidos));
}

document.querySelectorAll("[data-resumen]").forEach(cargar);
