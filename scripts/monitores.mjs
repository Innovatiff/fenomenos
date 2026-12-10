#!/usr/bin/env node
// Escribe en el HTML la última foto de los monitores (sismos y ciclones) para que
// buscadores y lectores sin JavaScript vean datos reales. Nunca hace fallar la
// publicación: si una fuente no responde, se queda la versión anterior.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { renderSismos, urlUSGS } from "../js/monitores/sismos.js";
import { renderCiclones, extraerCDATA } from "../js/monitores/ciclones.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function get(url, tipo = "json") {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "FenomenosMedia-build (fenomenosmedia.org)" } });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return tipo === "json" ? r.json() : r.text();
}

async function inyectar(archivo, clave, html) {
  const ruta = path.join(ROOT, archivo);
  const texto = await readFile(ruta, "utf8");
  const re = new RegExp(`(<!-- monitor:${clave} -->)[\\s\\S]*?(<!-- /monitor:${clave} -->)`);
  if (!re.test(texto)) throw new Error(`${archivo} no tiene el marcador monitor:${clave}`);
  await writeFile(ruta, texto.replace(re, (_, a, b) => `${a}\n${html}\n${b}`));
}

const tareas = [
  ["sismos", async () => inyectar("terremotos-caribe.html", "sismos", renderSismos(await get(urlUSGS())))],
  ["ciclones", async () => {
    const [storms, two] = await Promise.all([get("https://www.nhc.noaa.gov/CurrentStorms.json"), get("https://www.nhc.noaa.gov/xml/TWOSAT.xml", "text")]);
    await inyectar("huracanes-caribe.html", "ciclones", renderCiclones({ storms, twoEs: extraerCDATA(two) }));
  }],
];

const resultado = {};
for (const [nombre, tarea] of tareas) {
  try { await tarea(); resultado[nombre] = "ok"; } catch (e) { resultado[nombre] = `sin cambios (${e.message})`; }
}
console.log(JSON.stringify({ monitores: resultado }));
