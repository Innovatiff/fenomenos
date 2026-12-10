// Monitor de ciclones del Atlántico y el Caribe a partir del NHC.
import { esc, horaRD, MESES } from "./comun.js";

const TIPOS = {
  TD: "Depresión tropical", TS: "Tormenta tropical", HU: "Huracán", MH: "Huracán mayor", STD: "Depresión subtropical",
  STS: "Tormenta subtropical", PTC: "Ciclón tropical potencial", PC: "Ciclón postropical", TC: "Ciclón tropical",
};
const RUMBOS = ["norte", "nor-noreste", "noreste", "este-noreste", "este", "este-sureste", "sureste", "sur-sureste", "sur", "sur-suroeste", "suroeste", "oeste-suroeste", "oeste", "oeste-noroeste", "noroeste", "nor-noroeste"];

export function categoria(kt) {
  if (kt >= 137) return 5;
  if (kt >= 113) return 4;
  if (kt >= 96) return 3;
  if (kt >= 83) return 2;
  if (kt >= 64) return 1;
  return 0;
}

const kmh = (kt) => Math.round((Number(kt) * 1.852) / 5) * 5;

export function textoPerspectiva(cuerpo) {
  // Texto oficial en español del NHC: de «Para el Atlántico» hasta «$$».
  const limpio = String(cuerpo || "").replace(/<br\s*\/?>/gi, "\n").replace(/&nbsp;/g, " ");
  const ini = limpio.search(/Para el Atl[aá]ntico/i);
  const fin = limpio.indexOf("$$");
  const bloque = limpio.slice(ini >= 0 ? ini : 0, fin > 0 ? fin : undefined);
  const emitida = (limpio.match(/^\s*(\d{3,4} [AP]M [A-Z]{3,4} .+ de \d{4})\s*$/m) || [])[1];
  return { emitida, parrafos: bloque.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean) };
}

export function extraerCDATA(xml) {
  const m = String(xml || "").match(/<!\[CDATA\[([\s\S]*?)\]\]>/);
  return m ? m[1] : "";
}

function proximaTemporada(ahora) {
  const d = new Date(ahora);
  let anio = d.getUTCFullYear();
  const enTemporada = d.getUTCMonth() >= 5 && d.getUTCMonth() <= 10;
  if (d.getUTCMonth() > 10) anio += 1;
  const inicio = Date.UTC(anio, 5, 1);
  return { enTemporada, anio, dias: Math.ceil((inicio - ahora) / 86400000) };
}

function tormenta(s) {
  const kt = Number(s.intensity);
  const cat = s.classification === "HU" ? categoria(kt) : 0;
  const tipo = cat >= 3 ? `Huracán mayor de categoría ${cat}` : cat ? `Huracán de categoría ${cat}` : (TIPOS[s.classification] || "Ciclón");
  const rumbo = Number.isFinite(Number(s.movementDir)) ? RUMBOS[Math.round(Number(s.movementDir) / 22.5) % 16] : null;
  const vel = Number(s.movementSpeed) ? Math.round(Number(s.movementSpeed) * 1.609) : null;
  const pos = `${Math.abs(s.latitudeNumeric).toFixed(1).replace(".", ",")}° ${s.latitudeNumeric >= 0 ? "N" : "S"}, ${Math.abs(s.longitudeNumeric).toFixed(1).replace(".", ",")}° ${s.longitudeNumeric < 0 ? "O" : "E"}`;
  const enlace = s.publicAdvisory?.url || "https://www.nhc.noaa.gov/";
  return `<div class="monitor__card monitor__card--main"><span class="monitor__label">${esc(tipo)}</span>
<p class="monitor__big">${esc(s.name)}</p>
<dl class="monitor__facts"><div><dt>Vientos máximos</dt><dd>${kmh(kt)} km/h</dd></div><div><dt>Presión</dt><dd>${esc(s.pressure)} hPa</dd></div><div><dt>Posición</dt><dd>${esc(pos)}</dd></div>${rumbo ? `<div><dt>Movimiento</dt><dd>hacia el ${rumbo}${vel ? ` a ${vel} km/h` : ""}</dd></div>` : ""}<div><dt>Último boletín</dt><dd><a href="${esc(enlace)}" rel="noopener">NHC</a>${s.lastUpdate ? ` · ${esc(horaRD(Date.parse(s.lastUpdate)))}` : ""}</dd></div></dl></div>`;
}

export function renderCiclones({ storms, twoEs, ahora = Date.now() }) {
  const activos = (storms?.activeStorms || []).filter((s) => String(s.id || "").startsWith("al"));
  const t = proximaTemporada(ahora);
  const respuesta = activos.length
    ? `<p class="monitor__answer"><strong>Sí.</strong> Hay ${activos.length === 1 ? "un ciclón tropical activo" : `${activos.length} ciclones tropicales activos`} en el Atlántico: ${activos.map((s) => esc(s.name)).join(", ")}.</p>`
    : `<p class="monitor__answer"><strong>No.</strong> Ahora mismo no hay ciclones tropicales activos en el Atlántico, el mar Caribe ni el golfo.${t.enTemporada ? "" : ` La temporada de huracanes ${t.anio} empieza el 1 de junio: faltan <strong>${t.dias}</strong> días.`}</p>`;
  const tarjetas = activos.map(tormenta).join("");
  const { parrafos, emitida } = textoPerspectiva(twoEs);
  const perspectiva = parrafos.length
    ? `<h3 class="monitor__h3">Perspectiva tropical del NHC (próximos 7 días)</h3>${emitida ? `<p class="monitor__note">Emitida: ${esc(emitida)} (hora de Miami).</p>` : ""}<div class="monitor__quote">${parrafos.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
<p class="monitor__note">Texto oficial del Centro Nacional de Huracanes en español, traducido automáticamente por el propio NHC; ante cualquier duda manda la versión en inglés.</p>`
    : "";
  return `${tarjetas ? `<div class="monitor__grid">${tarjetas}</div>` : ""}
${respuesta}
${perspectiva}
<p class="monitor__updated" data-monitor-updated>Datos del NHC consultados el ${esc(horaRD(ahora))} (hora de RD y PR).</p>`;
}

export function renderResumenCiclones({ storms, ahora = Date.now() }) {
  const activos = (storms?.activeStorms || []).filter((s) => String(s.id || "").startsWith("al"));
  const t = proximaTemporada(ahora);
  return activos.length
    ? `<p class="monitor__answer"><strong>Sí.</strong> Ciclones activos en el Atlántico: ${activos.map((s) => esc(s.name)).join(", ")}.</p>`
    : `<p class="monitor__answer"><strong>No</strong> hay ciclones tropicales activos en el Atlántico ni en el Caribe.${t.enTemporada ? "" : ` La temporada ${t.anio} empieza el 1 de junio (faltan ${t.dias} días).`}</p>`;
}
