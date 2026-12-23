#!/usr/bin/env node
// Genera img/mapa-tropico-base.svg (tierra y costas) a partir de data/mapa-base-atlantico.json. Solo hace falta si cambia ese mapa.
import { readFile, writeFile } from "node:fs/promises";
import { TAM, xy } from "../js/monitores/huracanes-publico.js";
const g = JSON.parse(await readFile(new URL("../data/mapa-base-atlantico.json", import.meta.url), "utf8"));
const poligonos = (geo) => (geo.type === "Polygon" ? [geo.coordinates] : geo.type === "MultiPolygon" ? geo.coordinates : []);
const d = g.features.flatMap((f) => poligonos(f.geometry)).flat().map((r) => `M${r.map(([lon, lat]) => xy(lon, lat).map((n) => n.toFixed(1)).join(" ")).join("L")}Z`).join("");
await writeFile(new URL("../img/mapa-tropico-base.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TAM.w} ${TAM.h}"><path d="${d}" fill="#32496b" stroke="#6f8bb3" stroke-width=".9" stroke-linejoin="round" fill-rule="evenodd"/></svg>\n`);
