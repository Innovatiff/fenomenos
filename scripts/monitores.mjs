#!/usr/bin/env node
// Escribe en el HTML la última foto de los monitores (sismos y ciclones) para que
// buscadores y lectores sin JavaScript vean datos reales. Nunca hace fallar la
// publicación: si una fuente no responde, se queda la versión anterior.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { renderResumenSismos, cargarSismos } from "../js/monitores/sismos.js";
import { renderSismosPublico, cargarPublico } from "../js/monitores/sismos-publico.js";
import { renderResumenCiclones, renderTemporada } from "../js/monitores/ciclones.js";
import { cargarTropico, renderSituacion, renderTextosTWO } from "../js/monitores/tropico.js";
import { generarEstaciones } from "./estaciones.mjs";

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
  ["temporada", async () => inyectar("laboratorio-huracanes.html", "temporada", renderTemporada(JSON.parse(await readFile(path.join(ROOT, "data/temporada-2026-atlantico.json"), "utf8"))))],
  ["sismos", async () => {
    const opciones = { signal: AbortSignal.timeout(25000), headers: { "User-Agent": "FenomenosMedia-build (fenomenosmedia.org)" } };
    const [g, amplio] = await Promise.all([cargarSismos(Date.now(), opciones), cargarPublico(Date.now(), opciones)]);
    if (!g || !amplio) throw new Error("USGS y EMSC sin respuesta");
    await inyectar("laboratorio-terremotos.html", "sismos-publico", renderSismosPublico(amplio));
    await inyectar("terremotos-caribe.html", "resumen-sismos", renderResumenSismos(g));
  }],
  ["ciclones", async () => {
    // Las rutas /datos-nhc/ son proxies de Netlify; aquí se piden directo al NHC.
    const directo = (u, o) => fetch(u.replace("/datos-nhc/atcf/", "https://ftp.nhc.noaa.gov/atcf/").replace(/^\/datos-nhc\//, "https://www.nhc.noaa.gov/"),
      { signal: AbortSignal.timeout(25000), headers: { "User-Agent": "FenomenosMedia-build (fenomenosmedia.org)" }, ...o });
    const s = await cargarTropico(directo);
    if (s.incompleto) throw new Error("el servidor de mapas del NHC no respondió");
    await inyectar("laboratorio-huracanes.html", "tropico", renderSituacion(s));
    await inyectar("laboratorio-huracanes.html", "two", renderTextosTWO(s.textos));
    const storms = await get("https://www.nhc.noaa.gov/CurrentStorms.json");
    await inyectar("huracanes-caribe.html", "resumen-ciclones", renderResumenCiclones({ storms }));
  }],
  ["estaciones", async () => {
    // Catálogo de estaciones sísmicas y cuáles transmiten; si algo falla se queda el anterior.
    const d = await generarEstaciones();
    if (d.estaciones.filter((e) => e.vivo).length < 20) throw new Error("muy pocas estaciones respondieron");
    await writeFile(path.join(ROOT, "data/estaciones-caribe.json"), JSON.stringify(d));
  }],
];

const resultado = {};
for (const [nombre, tarea] of tareas) {
  try { await tarea(); resultado[nombre] = "ok"; } catch (e) { resultado[nombre] = `sin cambios (${e.message})`; }
}
console.log(JSON.stringify({ monitores: resultado }));
