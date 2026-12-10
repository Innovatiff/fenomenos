// Espacio Caribe: ciudad elegida, formato de horas y utilidades compartidas.
export { esc } from "../monitores/comun.js";

export const ASTRO = "https://unpkg.com/astronomy-engine@2.1.19/esm/astronomy.js";

export const CIUDADES = [
  { id: "santo-domingo", n: "Santo Domingo", lat: 18.47, lon: -69.89, tz: "America/Santo_Domingo" },
  { id: "santiago-rd", n: "Santiago (RD)", lat: 19.45, lon: -70.69, tz: "America/Santo_Domingo" },
  { id: "punta-cana", n: "Punta Cana", lat: 18.58, lon: -68.4, tz: "America/Santo_Domingo" },
  { id: "san-juan", n: "San Juan", lat: 18.47, lon: -66.11, tz: "America/Puerto_Rico" },
  { id: "la-habana", n: "La Habana", lat: 23.11, lon: -82.37, tz: "America/Havana" },
  { id: "santiago-cuba", n: "Santiago de Cuba", lat: 20.02, lon: -75.82, tz: "America/Havana" },
  { id: "puerto-principe", n: "Puerto Príncipe", lat: 18.54, lon: -72.34, tz: "America/Port-au-Prince" },
  { id: "kingston", n: "Kingston", lat: 17.97, lon: -76.79, tz: "America/Jamaica" },
  { id: "nassau", n: "Nasáu", lat: 25.05, lon: -77.35, tz: "America/Nassau" },
  { id: "caracas", n: "Caracas", lat: 10.49, lon: -66.88, tz: "America/Caracas" },
  { id: "panama", n: "Ciudad de Panamá", lat: 8.98, lon: -79.52, tz: "America/Panama" },
  { id: "san-jose", n: "San José (CR)", lat: 9.93, lon: -84.08, tz: "America/Costa_Rica" },
  { id: "guatemala", n: "Ciudad de Guatemala", lat: 14.63, lon: -90.51, tz: "America/Guatemala" },
  { id: "cancun", n: "Cancún", lat: 21.16, lon: -86.85, tz: "America/Cancun" },
  { id: "miami", n: "Miami", lat: 25.77, lon: -80.19, tz: "America/New_York" },
];

const CLAVE = "espacio-ciudad";
let actual = CIUDADES[0];
try {
  const g = JSON.parse(localStorage.getItem(CLAVE) || "null");
  if (g && Number.isFinite(g.lat)) actual = CIUDADES.find((c) => c.id === g.id) || g;
} catch (_) { /* sin almacenamiento */ }

export const ciudad = () => actual;
export function cambiarCiudad(c) {
  actual = c;
  try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch (_) { /* idem */ }
  document.dispatchEvent(new CustomEvent("espacio:ciudad", { detail: c }));
}

const fmt = (opts) => (d, tz = actual.tz) => new Intl.DateTimeFormat("es", { timeZone: tz, ...opts }).format(d);
export const hora = fmt({ hour: "numeric", minute: "2-digit", hour12: true });
export const fecha = fmt({ weekday: "short", day: "numeric", month: "short" });
export const fechaLarga = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const fechaHora = (d, tz) => `${fecha(d, tz)}, ${hora(d, tz)}`;
export const diaMes = fmt({ day: "numeric", month: "short" });

const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
const RUMBOS_LARGOS = { N: "norte", NE: "noreste", E: "este", SE: "sureste", S: "sur", SO: "suroeste", O: "oeste", NO: "noroeste" };
export const rumbo = (az) => RUMBOS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
export const rumboLargo = (az) => RUMBOS_LARGOS[["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round((((az % 360) + 360) % 360) / 45) % 8]];

export const num = (v, d = 0) => Number(v).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });

// Pide JSON con una copia local de respaldo (para APIs con límite de consultas).
export async function json(url, { guardar, minutos = 0 } = {}) {
  if (guardar && minutos) {
    try {
      const g = JSON.parse(localStorage.getItem(guardar) || "null");
      if (g && Date.now() - g.t < minutos * 60000) return g.d;
    } catch (_) { /* idem */ }
  }
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const d = url.endsWith(".txt") || /FORMAT=TLE/.test(url) ? await r.text() : await r.json();
  if (guardar) try { localStorage.setItem(guardar, JSON.stringify({ t: Date.now(), d })); } catch (_) { /* idem */ }
  return d;
}

export function falla(caja, texto) {
  if (caja) caja.innerHTML = `<p class="monitor__note">${texto}</p>`;
}
