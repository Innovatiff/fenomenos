// Espacio Caribe: arranque del laboratorio y selector de ciudad.
import { CIUDADES, ciudad, cambiarCiudad, esc } from "./espacio/comun.js";
import { iniciarSol } from "./espacio/sol.js";

const sel = document.querySelector("[data-ciudad]");
const pintarSelector = () => {
  const c = ciudad();
  const propia = !CIUDADES.some((x) => x.id === c.id);
  sel.innerHTML = CIUDADES.map((x) => `<option value="${x.id}"${x.id === c.id ? " selected" : ""}>${esc(x.n)}</option>`).join("")
    + (propia ? `<option value="${esc(c.id)}" selected>${esc(c.n)}</option>` : "");
};
pintarSelector();
sel.addEventListener("change", () => {
  const c = CIUDADES.find((x) => x.id === sel.value);
  if (c) cambiarCiudad(c);
});

const btn = document.querySelector("[data-mi-ubicacion]");
if (btn && "geolocation" in navigator) {
  btn.addEventListener("click", () => {
    btn.disabled = true;
    // La ubicación se usa solo en este navegador para los cálculos; no se envía a ningún sitio.
    navigator.geolocation.getCurrentPosition((p) => {
      const lat = Math.round(p.coords.latitude * 100) / 100, lon = Math.round(p.coords.longitude * 100) / 100;
      cambiarCiudad({ id: "mi-ubicacion", n: "tu ubicación", lat, lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
      pintarSelector();
      btn.disabled = false;
    }, () => { btn.disabled = false; btn.textContent = "No se pudo obtener tu ubicación"; }, { timeout: 10000, maximumAge: 3600000 });
  });
} else if (btn) btn.hidden = true;

const raiz = (s) => document.querySelector(s);
iniciarSol(raiz("#clima-espacial"));
import("./espacio/cielo.js").then(async ({ iniciarCielo }) => {
  const A = await iniciarCielo(raiz("#cielo"));
  import("./espacio/calendario.js").then((m) => m.iniciarCalendario(raiz("#calendario"), A));
  import("./espacio/orbitas.js").then((m) => m.iniciarOrbitas(raiz("#eei"), A));
}).catch((e) => {
  console.error(e);
  raiz("[data-cielo-resumen]").innerHTML = `<p class="monitor__note">No pudimos cargar los cálculos del cielo. Recarga la página para intentarlo de nuevo.</p>`;
});

// Las horas terminan en «a. m.»/«p. m.»: evita el punto doble cuando cierran una frase.
const DOBLE = /([ap]\.\s?m\.)\./g;
const HAY = /[ap]\.\s?m\.\./;
const limpiar = (raizNodo) => {
  if (!raizNodo || !raizNodo.isConnected) return;
  const w = document.createTreeWalker(raizNodo, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (HAY.test(n.data)) n.data = n.data.replace(DOBLE, "$1");
};
const principal = document.querySelector("main.espacio");
new MutationObserver((cambios) => { for (const c of cambios) for (const n of c.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) limpiar(n.nodeType === 3 ? n.parentNode : n); })
  .observe(principal, { childList: true, subtree: true, characterData: false });
