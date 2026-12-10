// Catálogo de estaciones sísmicas del Caribe para el laboratorio Terremotos Caribe.
// Junta los metadatos FDSN de EarthScope (redes DR, LO, PR, CU, etc.) y de Raspberry
// Shake (red ciudadana AM, solo Antillas Mayores) y marca las que están transmitiendo
// ahora. Lo usa la publicación (monitores.mjs); también se puede correr solo:
//   node scripts/estaciones.mjs
import { writeFile } from "node:fs/promises";
import { leerMiniSEED } from "../js/monitores/mseed.js";

export const SERVICIOS = { ES: "https://service.earthscope.org/fdsnws", RS: "https://data.raspberryshake.org/fdsnws" };
const AREA = "minlat=7&maxlat=27.5&minlon=-92&maxlon=-58";
const AREA_RS = "minlat=17&maxlat=20.5&minlon=-74.5&maxlon=-64.5";
const PREFERIDO = ["HHZ", "BHZ", "EHZ", "SHZ"];
const FUERA = /^(SY|[0-9XYZ].)$/; // sintéticas y redes temporales

const iso = (ms) => new Date(ms).toISOString().slice(0, 19);
const pedir = (url, o = {}) => fetch(url, { signal: AbortSignal.timeout(90000), headers: { "User-Agent": "FenomenosMedia-build (fenomenosmedia.org)" }, ...o });

function leerTexto(t) {
  const [cab, ...filas] = t.trim().split("\n");
  const k = cab.replace(/^#/, "").split("|").map((x) => x.trim());
  return filas.map((f) => Object.fromEntries(f.split("|").map((v, i) => [k[i], v.trim()])));
}

async function canales(base, area, servicio) {
  const consulta = `${base}/station/1/query?${area}&format=text&endafter=${iso(Date.now())}&channel=${PREFERIDO.join(",")}`;
  const [r, rs] = await Promise.all([pedir(`${consulta}&level=channel`), pedir(`${consulta}&level=station`)]);
  if (!r.ok) throw new Error(`${servicio} station ${r.status}`);
  const sitios = rs.ok ? Object.fromEntries(leerTexto(await rs.text()).map((x) => [`${x.Network}.${x.Station}`, x.SiteName])) : {};
  const mejores = new Map();
  for (const c of leerTexto(await r.text())) {
    if (FUERA.test(c.Network)) continue;
    const k = `${c.Network}.${c.Station}`;
    const rango = PREFERIDO.indexOf(c.Channel) * 10 + (["00", ""].includes(c.Location) ? 0 : 1);
    const prev = mejores.get(k);
    if (!prev || rango < prev.rango) mejores.set(k, { rango, c });
  }
  return [...mejores.values()].map(({ c }) => ({
    red: c.Network, est: c.Station, loc: c.Location, cha: c.Channel, lat: Number(Number(c.Latitude).toFixed(4)), lon: Number(Number(c.Longitude).toFixed(4)),
    elev: Math.round(Number(c.Elevation)), sitio: sitios[`${c.Network}.${c.Station}`] || "", sensor: c.SensorDescription, escala: Number(c.Scale) || null, unidades: c.ScaleUnits, sr: Number(c.SampleRate),
    desde: Number(c.StartTime.slice(0, 4)), servicio,
  }));
}

// Pide 1 minuto de datos de todas a la vez (POST) y marca cuáles respondieron.
async function transmitiendo(base, lista, atraso) {
  const fin = Date.now() - atraso * 60000, ini = fin - 60000;
  const cuerpo = lista.map((e) => `${e.red} ${e.est} ${e.loc || "--"} ${e.cha} ${iso(ini)} ${iso(fin)}`).join("\n");
  const r = await pedir(`${base}/dataselect/1/query`, { method: "POST", body: cuerpo });
  if (r.status === 204) return new Set();
  if (!r.ok) throw new Error(`dataselect ${r.status}`);
  return new Set(leerMiniSEED(await r.arrayBuffer()).map((x) => `${x.red}.${x.est}`));
}

async function redes(base, codigos) {
  const r = await pedir(`${base}/station/1/query?network=${codigos.join(",")}&level=network&format=text`);
  return r.ok ? Object.fromEntries(leerTexto(await r.text()).map((n) => [n.Network, n.Description])) : {};
}

export async function generarEstaciones() {
  const [es, rs] = await Promise.all([canales(SERVICIOS.ES, AREA, "ES"), canales(SERVICIOS.RS, AREA_RS, "RS").catch(() => [])]);
  const [vivoES, vivoRS, desc] = await Promise.all([
    transmitiendo(SERVICIOS.ES, es, 10).catch(() => null),
    rs.length ? transmitiendo(SERVICIOS.RS, rs, 60).catch(() => null) : new Set(),
    redes(SERVICIOS.ES, [...new Set(es.map((e) => e.red))]),
  ]);
  if (!vivoES) throw new Error("sin respuesta de EarthScope");
  const vivo = new Set([...vivoES, ...(vivoRS || [])]);
  const estaciones = [...es, ...rs].map((e) => ({ ...e, vivo: vivo.has(`${e.red}.${e.est}`) }));
  return { generado: new Date().toISOString(), redes: { ...desc, AM: "Raspberry Shake (red ciudadana)" }, estaciones };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const d = await generarEstaciones();
  await writeFile(new URL("../data/estaciones-caribe.json", import.meta.url), JSON.stringify(d));
  const vivas = d.estaciones.filter((e) => e.vivo);
  console.log(d.estaciones.length, "estaciones;", vivas.length, "transmitiendo");
}
