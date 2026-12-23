// Actualiza en vivo los monitores que la publicación dejó ya escritos en el HTML.
import { renderSismos, renderResumenSismos, renderAnalisisSismos, cargarSismos } from "./monitores/sismos.js";
import { renderSismosPublico, cargarPublico } from "./monitores/sismos-publico.js";
import { renderCiclones, renderResumenCiclones, extraerCDATA } from "./monitores/ciclones.js";

const cajas = (tipo) => [...document.querySelectorAll(`[data-monitor="${tipo}"]`)];
const RENDER = { sismos: renderSismos, "resumen-sismos": renderResumenSismos, "analisis-sismos": renderAnalisisSismos };

async function sismos() {
  try {
    const g = await cargarSismos();
    if (!g) return;
    for (const [tipo, fn] of Object.entries(RENDER)) for (const box of cajas(tipo)) box.innerHTML = fn(g);
    const mapa = document.querySelector("[data-mapa-sismos]");
    if (mapa) {
      const lienzo = await (await import("./mapa-sismos.js?v=7")).iniciarMapa(mapa, g);
      if (document.getElementById("ficha-sismo")) (await import("./sismologia.js?v=5")).iniciarSismologia(g.eventos || [], lienzo).catch(() => {});
    }
  } catch (_) { /* se queda la última versión publicada */ }
}

async function ciclones() {
  try {
    const [s, two] = await Promise.all([
      fetch("/datos-nhc/CurrentStorms.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/datos-nhc/xml/TWOSAT.xml", { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")),
    ]);
    if (!s) return;
    const datos = { storms: s, twoEs: extraerCDATA(two) };
    for (const box of cajas("ciclones")) box.innerHTML = renderCiclones(datos);
    for (const box of cajas("resumen-ciclones")) box.innerHTML = renderResumenCiclones(datos);
  } catch (_) { /* idem */ }
}

if (Object.keys(RENDER).some((t) => cajas(t).length) || document.querySelector("[data-mapa-sismos]")) { sismos(); setInterval(sismos, 5 * 60000); }
if (cajas("ciclones").length || cajas("resumen-ciclones").length) { ciclones(); setInterval(ciclones, 30 * 60000); }

async function sismosPublico() {
  try {
    const g = await cargarPublico();
    if (g) for (const box of cajas("sismos-publico")) box.innerHTML = renderSismosPublico(g);
  } catch (_) { /* se queda la última versión publicada */ }
}
if (cajas("sismos-publico").length) { sismosPublico(); setInterval(sismosPublico, 5 * 60000); }

// Página pública de huracanes: si el NHC no responde lo dice, en vez de dejar un «No» viejo.
async function huracanes() {
  try {
    const [{ cargarTropico }, { renderHuracanesPublico }] = await Promise.all([import("./monitores/tropico.js"), import("./monitores/huracanes-publico.js")]);
    const s = await cargarTropico();
    for (const box of cajas("huracanes-publico")) box.innerHTML = renderHuracanesPublico(s);
  } catch (_) { /* se queda la última versión publicada, con su hora */ }
}
if (cajas("huracanes-publico").length) { huracanes(); setInterval(huracanes, 15 * 60000); }

const mapaCiclones = document.querySelector("[data-mapa-ciclones]");
if (mapaCiclones) import("./mapa-ciclones.js?v=8").then((m) => m.iniciarMapaCiclones(mapaCiclones)).catch(() => {});
