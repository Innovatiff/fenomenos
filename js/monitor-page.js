// Actualiza en vivo los monitores que la publicación dejó ya escritos en el HTML.
import { renderSismos, urlUSGS } from "./monitores/sismos.js";
import { renderCiclones } from "./monitores/ciclones.js";

async function sismos(box) {
  try {
    const r = await fetch(urlUSGS(), { cache: "no-store" });
    if (!r.ok) return;
    box.innerHTML = renderSismos(await r.json());
  } catch (_) { /* se queda la última versión publicada */ }
}

async function ciclones(box) {
  try {
    const [s, two] = await Promise.all([
      fetch("/datos-nhc/CurrentStorms.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/datos-nhc/xml/TWOSAT.xml", { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")),
    ]);
    if (!s) return;
    const { extraerCDATA } = await import("./monitores/ciclones.js");
    box.innerHTML = renderCiclones({ storms: s, twoEs: extraerCDATA(two) });
  } catch (_) { /* idem */ }
}

for (const box of document.querySelectorAll("[data-monitor]")) {
  const run = box.dataset.monitor === "sismos" ? () => sismos(box) : () => ciclones(box);
  run();
  setInterval(run, box.dataset.monitor === "sismos" ? 5 * 60000 : 30 * 60000);
}
