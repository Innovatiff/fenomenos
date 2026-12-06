/* Perspectivas oficiales de una sala regional, en pestañas: lluvias significativas, vientos, tronadas severas y
   oleaje / inundaciones costeras, más la discusión del pronosticador.

   Se alimenta de los artículos publicados. Convención para la sección especial de artículos:
   - categoría de la región (p. ej. «Fenómenos Caribe») y, si se quiere, la categoría «Perspectivas oficiales»;
   - una etiqueta con el tipo: «Lluvias significativas», «Vientos», «Tronadas severas»,
     «Oleaje e inundaciones costeras» o «Discusión del pronosticador».
   Las perspectivas que ya existen se reconocen también por el título («Perspectiva de Lluvias Significativas — …»). */
import { formatDate, toDateValue } from "./render-article.js";

const TIPOS = [
  { id: "lluvias", nombre: "Lluvias significativas", etiqueta: "lluvias significativas", titulo: /^perspectiva de lluvias significativas/ },
  { id: "vientos", nombre: "Vientos", etiqueta: "vientos", titulo: /^perspectiva de vientos/ },
  { id: "tronadas", nombre: "Tronadas severas", etiqueta: "tronadas severas", titulo: /^perspectiva de tronadas/ },
  { id: "oleaje", nombre: "Oleaje e inundaciones costeras", etiqueta: "oleaje e inundaciones costeras", titulo: /^perspectiva de oleaje/ },
];
const DISCUSION = { etiqueta: "discusion del pronosticador", titulo: /^discusion/ };
const NIVELES = ["Muy alto", "Mínimo", "Leve", "Elevado", "Alto", "Extremo"];
const ORDEN = ["Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];

const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const enlace = a => a.archivePath || "articulo.html?id=" + encodeURIComponent(a.id);
const fecha = a => toDateValue(a.publishedAt || a.createdAt) || 0;

function deTipo(a, tipo) {
  const etiquetas = [...(a.tags || []), a.tag].map(norm);
  return etiquetas.includes(tipo.etiqueta) || tipo.titulo.test(norm(a.title));
}

function nivel(a) {
  const m = new RegExp(`(${NIVELES.join("|")})[\\s,(]*(\\d) de 6`).exec(`${a.excerpt || ""} ${a.title || ""}`);
  return m ? { nombre: m[1], numero: Number(m[2]) } : null;
}

/* PLS V0.1 del Laboratorio: mapa automático por sala. La rutina hace Día 1–5; la web enseña solo Día 1–3. En local: ?pls_base=http://localhost:8030/ */
const PLS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("pls_base");
const PLS_BASE = PLS_LOCAL || "https://150.230.24.24/severe-weather/pls/";
const PLS_DIAS_WEB = 3;
const PLS_NIVELES = ["Mínimo", "Leve", "Elevado", "Alto", "Muy alto", "Extremo"];
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const hora = iso => { const d = new Date(iso.replace(/Z$/, ":00Z")); return `${DIA[d.getUTCDay()]} ${d.getUTCDate()} ${MES[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}Z`; };

async function cargarPls(sala) {
  if (!sala) return null;
  try {
    const r = await fetch(PLS_BASE + "ultima.json", { cache: "no-cache" });
    if (!r.ok) return null;
    const u = await r.json();
    const mapas = (u.mapas || []).filter(m => m.sala === sala && m.dia <= PLS_DIAS_WEB && (m.imagen_web || m.imagen));
    // Una edición de más de 36 h no se enseña: mejor el aviso de «sin perspectiva» que un mapa viejo.
    if (!mapas.length || Date.now() - Date.parse(u.emitida.replace(/Z$/, ":00Z")) > 36 * 3600e3) return null;
    return { edicion: u.edicion, emitida: u.emitida, mapas };
  } catch (e) { console.warn("PLS no disponible", e); return null; }
}

function panelPls(pls) {
  const box = el("article", "persp__panel-contenido pls");
  const dias = el("div", "pls__dias"); dias.setAttribute("role", "group"); dias.setAttribute("aria-label", "Día");
  const enlace = el("a", "pls__mapa"); enlace.target = "_blank"; enlace.rel = "noopener";
  const img = el("img"); img.decoding = "async"; enlace.append(img);
  const meta = el("p", "pls__meta");
  const mostrar = m => {
    const src = PLS_BASE + pls.edicion + "/" + (m.imagen_web || m.imagen);
    img.src = src; enlace.href = PLS_BASE + pls.edicion + "/" + m.imagen;
    img.alt = `Perspectiva de Lluvias Significativas, ${m.nombre}, día ${m.dia}: nivel máximo ${m.nivel_max_nombre}`;
    const chip = el("span", "pls__nivel", m.nivel_max > 0 ? `${m.nivel_max_nombre} · ${m.nivel_max} de 6` : "Sin categoría");
    chip.dataset.nivel = String(m.nivel_max || 0);
    meta.replaceChildren(chip, el("span", null, `Válida ${hora(m.valida_desde)} → ${hora(m.valida_hasta)} · emitida ${hora(pls.emitida.slice(0, 13) + "Z")}`));
    [...dias.children].forEach(b => b.setAttribute("aria-pressed", String(b.dataset.dia === String(m.dia))));
  };
  pls.mapas.sort((a, b) => a.dia - b.dia).forEach(m => {
    const b = el("button", "pls__dia", `Día ${m.dia}`); b.type = "button"; b.dataset.dia = String(m.dia);
    b.addEventListener("click", () => mostrar(m)); dias.append(b);
  });
  const que = el("a", "pls__que", "Qué es la PLS y cómo se calcula →"); que.href = "perspectiva-lluvias-significativas.html";
  const pie = el("p", "pls__pie", "Experimental. Sale del superensamble del Laboratorio de Fenómenos Media. Consulta siempre los avisos oficiales de tu país. ");
  pie.append(que);
  box.append(dias, enlace, meta, pie);
  mostrar(pls.mapas[0]);
  return box;
}

function tarjeta(a, tipo) {
  const box = el("article", "persp__panel-contenido");
  if (!a) {
    box.append(el("p", "persp__vacio", `Todavía no hay perspectiva de ${tipo.nombre.toLowerCase()} para esta región. Cuando se publique aparecerá aquí.`));
    return box;
  }
  if (a.cover) { const fig = el("a", "persp__mapa"); fig.href = enlace(a); const img = el("img"); img.src = a.cover; img.alt = a.title || ""; img.loading = "lazy"; fig.append(img); box.append(fig); }
  const texto = el("div", "persp__texto");
  const meta = el("p", "persp__meta", formatDate(a.publishedAt || a.createdAt));
  const n = nivel(a);
  if (n) { const chip = el("span", "persp__nivel", `${n.nombre} · ${n.numero} de 6`); chip.dataset.nivel = String(ORDEN.indexOf(n.nombre) + 1); meta.prepend(chip); }
  texto.append(meta, el("h3", "persp__titulo", a.title || ""));
  if (a.excerpt) texto.append(el("p", "persp__resumen", a.excerpt));
  const leer = el("a", "btn btn--primary persp__leer", "Leer la perspectiva completa"); leer.href = enlace(a);
  texto.append(leer);
  box.append(texto);
  return box;
}

async function montar(root) {
  const region = norm(root.dataset.region);
  let articulos = [];
  try { const { fetchPublished } = await import("./db.js"); articulos = await fetchPublished(); }
  catch (e) { console.warn("Perspectivas: fuente de artículos no disponible", e); }
  const pls = await cargarPls(root.dataset.pls);
  const deRegion = articulos.filter(a => (a.categories || []).some(c => norm(c) === region)).sort((x, y) => fecha(y) - fecha(x));

  const lista = el("div", "persp__pestanas"); lista.setAttribute("role", "tablist"); lista.setAttribute("aria-label", "Tipo de perspectiva");
  const paneles = el("div", "persp__paneles");
  TIPOS.forEach((tipo, i) => {
    const a = deRegion.find(x => deTipo(x, tipo));
    const tab = el("button", "persp__pestana", tipo.nombre);
    tab.type = "button"; tab.id = `persp-tab-${tipo.id}`; tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", `persp-panel-${tipo.id}`); tab.setAttribute("aria-selected", String(i === 0)); tab.tabIndex = i === 0 ? 0 : -1;
    const plsTab = tipo.id === "lluvias" && pls;
    const n = !plsTab && a && nivel(a);
    if (plsTab) { const k = Math.max(...pls.mapas.map(m => m.nivel_max || 0)); if (k > 0) { const punto = el("span", "persp__punto pls__punto"); punto.dataset.nivel = String(k); punto.setAttribute("aria-hidden", "true"); tab.prepend(punto); } }
    if (n) { const punto = el("span", "persp__punto"); punto.dataset.nivel = String(ORDEN.indexOf(n.nombre) + 1); punto.setAttribute("aria-hidden", "true"); tab.prepend(punto); }
    if (!a && !plsTab) tab.classList.add("persp__pestana--vacia");
    const panel = el("div", "persp__panel"); panel.id = `persp-panel-${tipo.id}`; panel.setAttribute("role", "tabpanel"); panel.setAttribute("aria-labelledby", tab.id); panel.hidden = i !== 0;
    panel.append(plsTab ? panelPls(pls) : tarjeta(a, tipo));
    lista.append(tab); paneles.append(panel);
  });
  const tabs = [...lista.children];
  const elegir = t => { tabs.forEach(x => { const on = x === t; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !on; }); t.focus(); };
  lista.addEventListener("click", e => { const t = e.target.closest(".persp__pestana"); if (t) elegir(t); });
  lista.addEventListener("keydown", e => {
    const i = tabs.indexOf(document.activeElement); if (i < 0) return;
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (j != null) { e.preventDefault(); elegir(tabs[(j + tabs.length) % tabs.length]); }
  });

  const cuerpo = root.querySelector(".persp__cuerpo"); cuerpo.replaceChildren(lista, paneles);

  const disc = deRegion.find(x => deTipo(x, DISCUSION));
  const caja = root.querySelector(".persp__discusion");
  if (disc) {
    caja.replaceChildren(el("h3", "persp__discusion-titulo", "Discusión del pronosticador"),
      el("p", "persp__meta", `${formatDate(disc.publishedAt || disc.createdAt)}${disc.author ? " · " + disc.author : ""}`),
      el("p", "persp__resumen", disc.excerpt || ""));
    const leer = el("a", "persp__mas", "Leer la discusión completa →"); leer.href = enlace(disc); caja.append(leer);
    caja.hidden = false;
  }
  root.hidden = false;
}

document.querySelectorAll(".persp[data-region]").forEach(montar);
