#!/usr/bin/env node
// Genera img/mapa-sismos-base.svg (tierra y costas) a partir de data/mapa-base-caribe.json. Solo hace falta si cambia ese mapa.
import { readFile, writeFile } from "node:fs/promises";
import { MAPA, xy } from "../js/monitores/sismos-publico.js";
const g = JSON.parse(await readFile(new URL("../data/mapa-base-caribe.json", import.meta.url), "utf8"));
const anillo = (r) => "M" + r.map(([lon, lat]) => xy(lon, lat).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z";
const poligonos = (geo) => geo.type === "Polygon" ? [geo.coordinates] : geo.type === "MultiPolygon" ? geo.coordinates : [];
const d = (g.features || [g]).flatMap((f) => poligonos(f.geometry || f)).flat().map(anillo).join("");
await writeFile(new URL("../img/mapa-sismos-base.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAPA.w} ${MAPA.h}"><rect width="100%" height="100%" fill="#0d2a47"/><path d="${d}" fill="#32496b" stroke="#6f8bb3" stroke-width=".9" stroke-linejoin="round" fill-rule="evenodd"/></svg>\n`);
