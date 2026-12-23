import test from "node:test";
import assert from "node:assert/strict";
import { traducirLugar, renderSismos, clase } from "../js/monitores/sismos.js";
import { renderCiclones, categoria, textoPerspectiva } from "../js/monitores/ciclones.js";
import { horaRD } from "../js/monitores/comun.js";

test("traduce lugares del USGS", () => {
  assert.deepEqual(traducirLugar("1 km WNW of Cabo Rojo, Puerto Rico"), { lugar: "a 1 km al oeste-noroeste de Cabo Rojo, Puerto Rico", pais: "Puerto Rico" });
  assert.equal(traducirLugar("12 km N of Punta Cana, Dominican Republic").pais, "República Dominicana");
  assert.equal(traducirLugar("Oranjestad, Bonaire, Saint Eustatius and Saba ").lugar, "Oranjestad, Caribe Neerlandés");
  assert.equal(traducirLugar("Puerto Rico region").lugar, "región de Puerto Rico");
});

test("hora de RD es UTC−4", () => {
  assert.equal(horaRD(Date.UTC(2026, 11, 10, 11, 29)), "jue 10 dic, 7:29 a. m.");
  assert.equal(horaRD(Date.UTC(2026, 11, 10, 2, 6), { dia: false }), "10:06 p. m.");
});

test("sismos: respuesta directa y vacío", () => {
  const ahora = Date.UTC(2026, 11, 10, 12);
  const f = (mag, horas, place) => ({ id: String(mag), properties: { mag, time: ahora - horas * 3600000, place, type: "earthquake", url: "https://x" }, geometry: { coordinates: [0, 0, 10] } });
  const html = renderSismos({ features: [f(3.1, 2, "5 km S of Ponce, Puerto Rico"), f(4.2, 30, "Haiti region")] }, ahora);
  assert.match(html, /<strong>1<\/strong> sismo de magnitud/);
  assert.match(html, /M 3,1/);
  assert.match(renderSismos({ features: [] }, ahora), /no se registraron sismos/);
  assert.equal(clase(6.4), "fuerte");
});

test("ciclones: sin actividad y con huracán", () => {
  const ahora = Date.UTC(2026, 11, 10);
  assert.match(renderCiclones({ storms: { activeStorms: [] }, twoEs: "", ahora }), /faltan <strong>173<\/strong> días/);
  const storms = { activeStorms: [{ id: "al052027", name: "Ana", classification: "HU", intensity: "100", pressure: "960", latitudeNumeric: 18.2, longitudeNumeric: -66.1, movementDir: 290, movementSpeed: 12 }] };
  const html = renderCiclones({ storms, twoEs: "", ahora: Date.UTC(2027, 8, 1) });
  assert.match(html, /Huracán mayor de categoría 3/);
  assert.match(html, /185 km\/h/);
  assert.match(html, /hacia el oeste-noroeste a 19 km\/h/);
  assert.equal(categoria(64), 1);
  assert.equal(textoPerspectiva("x<br />700 PM EST lunes 30 de noviembre de 2026<br /><br />Para el Atlántico Norte<br />linea<br /><br />Otra.<br />$$").parrafos.length, 2);
});

import { combinar, traducirRegion } from "../js/monitores/sismos.js";
test("combina USGS y EMSC sin duplicar", () => {
  const t = Date.UTC(2026, 11, 10, 12);
  const usgs = { features: [{ id: "pr1", properties: { mag: 3.1, time: t, place: "5 km S of Ponce, Puerto Rico", type: "earthquake", net: "pr", url: "u" }, geometry: { coordinates: [-66.6, 17.9, 10] } }] };
  const emsc = { features: [
    { properties: { unid: "a", mag: 3.0, time: new Date(t + 20000).toISOString(), lat: 17.95, lon: -66.55, depth: 12, auth: "PR", flynn_region: "PUERTO RICO REGION", evtype: "ke" } },
    { properties: { unid: "b", mag: 2.8, time: new Date(t - 3600000).toISOString(), lat: 9, lon: -82, depth: 20, auth: "IGC", flynn_region: "PANAMA", evtype: "ke" } },
  ] };
  const lista = combinar(usgs, emsc);
  assert.equal(lista.length, 2);
  assert.deepEqual(lista[0].fuentes.map((f) => f.catalogo), ["USGS", "EMSC"]);
  assert.equal(lista[1].fuentes[0].red, "Instituto de Geociencias (Panamá)");
  assert.equal(lista[1].lugar, "Panamá");
  assert.equal(traducirRegion("OFFSHORE GUATEMALA").lugar, "frente a la costa de Guatemala");
});

// Laboratorio Huracanes Caribe: situación tropical
{
  const t = await import("../js/monitores/tropico.js");
  const fs = await import("node:fs");
  const d = JSON.parse(fs.readFileSync(new URL("../data/tropico-ejemplos.json", import.meta.url)));
  const al98 = d.ejemplos.find((e) => e.clave === "al98-2025");
  const inv = t.investsEnTexto(al98.textos);
  if (inv[0]?.id !== "AL98" || inv[0].p7 !== 90) throw new Error("invest AL98 no detectado en el TWO");
  if (!t.renderSituacion({ ...al98, invests: inv }).includes("Invest AL98")) throw new Error("tarjeta del invest");
  const mel = d.ejemplos.find((e) => e.clave === "melissa-2025").ciclones[0];
  const h = t.tarjetaCiclon(mel);
  if (!h.includes("categoría 5") || !h.includes("nor-noreste a 11 km/h")) throw new Error("ficha de Melissa");
  if (!t.renderSituacion({ zonas: [], ciclones: [], invests: [] }).includes("Todo tranquilo")) throw new Error("estado tranquilo");
  console.log("ok tropico");
}

// Laboratorio Terremotos Caribe: sismogramas y sismología
{
  const fs = await import("node:fs");
  const m = await import("../js/monitores/mseed.js");
  const b = fs.readFileSync(new URL("./fixtures/dr-sdd-bhz.mseed", import.meta.url));
  const regs = m.leerMiniSEED(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  if (regs.length !== 12 || regs[0].est !== "SDD" || regs[0].sr !== 40) throw new Error("cabeceras miniSEED");
  for (const r of regs) if (r.datos.xn !== r.datos[r.datos.length - 1]) throw new Error("Steim2 mal decodificado");
  const t = m.trazas(regs)[0];
  if (t.datos.some((v) => Number.isNaN(v))) throw new Error("huecos falsos al unir registros");
  const s = await import("../js/sismologia.js");
  const a = s.llegadas(82, 140);
  if (Math.abs(a.p - 22.3) > 1.5) throw new Error(`P de un sismo profundo: ${a.p}`);
  if (!s.tipoFalla(90).startsWith("inversa") || !s.tipoFalla(-90).startsWith("normal") || !s.tipoFalla(175).startsWith("de desgarre")) throw new Error("tipo de falla");
  if (!s.pelota(96, 85, 15).includes("<rect")) throw new Error("mecanismo focal");
  const tr = await import("../js/monitores/tropico.js");
  if (tr.claseTW(150, "HU") !== "C5" || tr.claseTW(30, "EX") !== "POST" || tr.claseTW(40, "TS") !== "TS") throw new Error("clases del TWO");
  if (tr.colorRiesgo(60) !== "#ff9845" || tr.colorRiesgo(70) !== "#ef4444") throw new Error("colores del TWO");
  console.log("ok sismologia");
}

// Página pública de sismos
import { renderSismosPublico, regionDe, sinRepetir } from "../js/monitores/sismos-publico.js";
test("página pública: separa las regiones y avisa si falta un catálogo", () => {
  const ahora = Date.UTC(2026, 11, 10, 12);
  const e = (mag, horas, pais) => ({ id: `${mag}${pais}`, mag, tiempo: ahora - horas * 3600000, lugar: `cerca de ${pais}`, pais, prof: 10, lon: -70, lat: 18, url: "https://x", sentido: 0, fuentes: [{ catalogo: "USGS", red: "x", mag }] });
  const eventos = [e(3.1, 2, "Puerto Rico"), e(5.2, 30, "Guatemala"), e(6, 24 * 40, "Cuba")];
  const html = renderSismosPublico({ eventos, catalogos: { USGS: true, EMSC: false } }, ahora);
  assert.match(html, /Sí, 1 sismo</);
  assert.match(html, /<p class="hoy__si">No<\/p>/);
  assert.match(html, /no responde el EMSC/);
  assert.ok(html.indexOf("Los 2 más fuertes") > 0);
  assert.doesNotMatch(html, /6,0/);
  assert.deepEqual(eventos.map(regionDe), ["caribe", "centro", "caribe"]);
  assert.match(renderSismosPublico({ eventos: [] }, ahora), /Sin sismos de magnitud 2,5 o más en 7 días/);
  const doble = [{ ...e(4.9, 1, "Panamá"), fuentes: [{ catalogo: "EMSC" }] }, { ...e(4.7, 1, "Panamá"), lon: -71.5 }, e(3, 1.5, "Panamá")];
  assert.deepEqual(sinRepetir(doble).map((s) => s.mag), [4.7, 3]);
});

test("regiones: México, EE. UU. y Sudamérica con nombres en español", () => {
  const flynn = (t) => { const r = traducirRegion(t); return [r.lugar, r.pais]; };
  assert.deepEqual(flynn("OFFSHORE GUERRERO, MEXICO"), ["frente a la costa de Guerrero, México", "México"]);
  assert.deepEqual(flynn("OFF COAST OF CHIAPAS, MEXICO"), ["frente a la costa de Chiapas, México", "México"]);
  assert.deepEqual(flynn("NEW MEXICO"), ["Nuevo México", "Estados Unidos"]);
  assert.deepEqual(flynn("SAN FRANCISCO BAY AREA, CALIF."), ["California", "Estados Unidos"]);
  assert.deepEqual(flynn("NEAR COAST OF CENTRAL PERU"), ["frente a la costa central de Perú", "Perú"]);
  assert.deepEqual(flynn("PANAMA-COSTA RICA BORDER REGION"), ["frontera entre Panamá y Costa Rica", "Panamá"]);
  assert.deepEqual(traducirLugar("5 km NNE of Ridgecrest, CA"), { lugar: "a 5 km al nor-noreste de Ridgecrest, California", pais: "Estados Unidos" });
  assert.equal(traducirLugar("10 km S of Mexicali, B.C., MX").pais, "México");
  assert.equal(traducirLugar("Haiti region").lugar, "región de Haití");
  const r = (pais, lat = 0, lon = -70) => regionDe({ pais, lat, lon });
  assert.deepEqual([r("México"), r("Estados Unidos"), r("Perú"), r("norte de Colombia"), r("Chile"), r("Panamá"), r("Dominica"), r("Algo raro", 40, -60)], ["mexico", "usa", "sur", "sur", null, "centro", "caribe", null]);
});

// Página pública de huracanes
import { renderHuracanesPublico, renderTemporadaPublico } from "../js/monitores/huracanes-publico.js";
import { readFileSync } from "node:fs";
test("página pública de huracanes: calma, huracán, formación y NHC sin respuesta", () => {
  const { ejemplos } = JSON.parse(readFileSync(new URL("../data/tropico-ejemplos.json", import.meta.url)));
  const ej = (c) => ejemplos.find((e) => e.clave === c), dic = Date.UTC(2026, 11, 23, 12), oct = Date.UTC(2025, 9, 28, 12);
  const calma = renderHuracanesPublico({ ciclones: [], zonas: [] }, dic);
  assert.equal(calma.match(/hoy__si">No</g).length, 2);
  assert.match(calma, /temporada 2027 del Atlántico empieza el 1 de junio/);
  assert.doesNotMatch(calma, /<svg/);
  const mel = renderHuracanesPublico(ej("melissa-2025"), oct);
  assert.match(mel, /Sí, huracán Melissa/);
  assert.match(mel, /aviso de huracán/);
  assert.match(mel, /mié 29/);
  assert.match(renderHuracanesPublico(ej("al98-2025"), oct), /probabilidad alta \(90 %\)/);
  const sin = renderHuracanesPublico({ ciclones: [], zonas: [], sinLista: true, incompleto: true }, oct);
  assert.doesNotMatch(sin, /hoy__si">No</);
  assert.match(sin, /Sin datos ahora/);
  for (const h of [calma, mel, sin]) assert.doesNotMatch(h, /NaN|undefined|Infinity/);
  const t = JSON.parse(readFileSync(new URL("../data/temporada-2026-atlantico.json", import.meta.url)));
  assert.match(renderTemporadaPublico(t, dic), /Isaías/);
  assert.equal(renderTemporadaPublico(t, Date.UTC(2027, 5, 2)), "");
});
