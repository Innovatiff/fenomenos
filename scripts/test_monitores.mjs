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
