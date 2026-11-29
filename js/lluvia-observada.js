/* Lluvia observada (NOAA Stage IV + NASA IMERG) desde el Laboratorio meteorológico de Fenómenos Media.
 *
 * Los mapas vienen terminados del Laboratorio (mapa base, lluvia, escala y marca): aquí solo se eligen y se muestran.
 * · Página completa: <div id="obs-app"> en lluvia-observada.html (región, 24/48/72 h y días).
 * · Bloque de sala: <section data-obs-region="caribbean|mexico|united_states"> con el último mapa de 24 h.
 */
(() => {
  "use strict";
  // En vista previa local (localhost) se puede apuntar a una copia local: ?obs_base=http://localhost:8021/
  const LOCAL_BASE = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("obs_base");
  const BASE = LOCAL_BASE || "https://150.230.24.24/severe-weather/";
  const INDEX = BASE + "observaciones/imerg/indice.json";
  const REGIONS = { caribbean: "Caribe", mexico: "México", united_states: "Estados Unidos" };
  const PERIODS = ["24", "48", "72"];
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

  const fecha = (iso) => { const d = new Date(iso); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };
  const hora = (iso) => { const d = new Date(iso); return `${d.getUTCDate()} ${MESES[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}Z`; };
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    n.append(...kids.filter((k) => k != null));
    return n;
  };

  let indexPromise = null;
  const loadIndex = () => (indexPromise ??= fetch(INDEX, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error("índice no disponible");
    return r.json();
  }));
  const list = (idx, period, region) => ((idx.periods || { 24: idx.regions })[period] || {})[region] || [];
  const imageUrl = (item) => item.web_image ? BASE + item.web_image : null;

  /* ── Bloque de sala: mapas recortados a su zona (ciudades con su valor), 24/48/72 h ── */
  const SALA_NAMES = { caribe: "Antillas", centroamerica: "Centroamérica", mexico: "México", usa: "Todo EE. UU.",
    "usa-noreste": "Noreste", "usa-sureste": "Sureste", "usa-medio-oeste": "Medio Oeste", "usa-llanuras": "Llanuras",
    "usa-suroeste": "Suroeste", "usa-noroeste": "Noroeste" };
  async function salaBlock(section) {
    const region = section.dataset.obsRegion;
    const views = (section.dataset.obsSalas || "").split(",").filter(Boolean);
    const slot = section.querySelector("[data-obs-slot]");
    let idx;
    try { idx = await loadIndex(); } catch { return; }
    const st = { view: views[0], period: "24" };
    const itemFor = () => list(idx, st.period, region).find((it) => it.salas && it.salas[st.view]);
    if (!list(idx, "24", region).some((it) => it.salas && it.salas[views[0]])) return;
    const pill = (label, active, onclick) => el("button", { type: "button", class: "obs-pill" + (active ? " is-active" : ""), "aria-pressed": String(active), onclick }, label);
    function draw() {
      const item = itemFor();
      const controls = el("div", { class: "obs-controls" },
        views.length > 1 ? el("div", { class: "obs-group", role: "group", "aria-label": "Zona" },
          ...views.map((v) => pill(SALA_NAMES[v] || v, v === st.view, () => { st.view = v; draw(); }))) : null,
        el("div", { class: "obs-group", role: "group", "aria-label": "Acumulado" },
          ...PERIODS.map((p) => pill(`${p} h`, p === st.period, () => { st.period = p; draw(); }))));
      if (!item) { slot.replaceChildren(controls, el("p", { class: "obs-status" }, `Todavía no hay mapa de ${st.period} h para esta zona.`)); return; }
      const src = BASE + item.salas[st.view];
      slot.replaceChildren(controls,
        el("figure", { class: "obs-figure obs-figure--sala" },
          el("a", { href: src, target: "_blank", rel: "noopener" },
            el("img", { src, alt: `Lluvia observada en ${st.period} h, ${SALA_NAMES[st.view]}, hasta el ${fecha(item.valid_end)} a las 12Z, con el valor en las ciudades principales`, loading: "lazy", decoding: "async", class: "obs-figure__img" })),
          el("figcaption", { class: "obs-figure__caption" },
            `${st.period} h hasta el ${fecha(item.valid_end)} · ${hora(item.valid_start)} → ${hora(item.valid_end)} UTC. `,
            el("a", { href: `lluvia-observada.html?region=${region}&horas=${st.period}` }, "Ver más días y toda la región →")),
          el("p", { class: "obs-update" }, "Cada día nuevo aparece esa misma noche, hacia las 11 p. m. – 12 a. m. hora de República Dominicana y Puerto Rico, con la lluvia del día que terminó a las 8:00 a. m.")));
    }
    draw();
    section.hidden = false;
  }

  /* ── Página completa ── */
  async function app(root) {
    const params = new URLSearchParams(location.search);
    const state = {
      region: REGIONS[params.get("region")] ? params.get("region") : "caribbean",
      period: PERIODS.includes(params.get("horas")) ? params.get("horas") : "24",
      i: 0,
    };
    const status = root.querySelector("[data-obs-status]");
    const regionBox = root.querySelector("[data-obs-regions]");
    const periodBox = root.querySelector("[data-obs-periods]");
    const dayBox = root.querySelector("[data-obs-days]");
    const figure = root.querySelector("[data-obs-figure]");
    let idx;
    try { idx = await loadIndex(); } catch {
      status.textContent = "No se pudo cargar la lluvia observada. Inténtalo de nuevo en unos minutos.";
      return;
    }
    const pill = (label, active, onclick) => el("button", { type: "button", class: "obs-pill" + (active ? " is-active" : ""), "aria-pressed": String(active), onclick }, label);

    function draw() {
      const items = list(idx, state.period, state.region).filter(imageUrl);
      state.i = Math.min(state.i, Math.max(0, items.length - 1));
      regionBox.replaceChildren(...Object.entries(REGIONS).map(([k, v]) => pill(v, k === state.region, () => { state.region = k; state.i = 0; draw(); })));
      periodBox.replaceChildren(...PERIODS.map((p) => pill(`${p} h`, p === state.period, () => { state.period = p; state.i = 0; draw(); })));
      dayBox.replaceChildren(...items.slice(0, state.period === "24" ? 14 : 7).map((it, k) =>
        pill(k === 0 ? `Último · ${fecha(it.valid_end)}` : fecha(it.valid_end), k === state.i, () => { state.i = k; draw(); })));
      const item = items[state.i];
      const url = new URL(location.href);
      url.searchParams.set("region", state.region); url.searchParams.set("horas", state.period);
      history.replaceState(null, "", url);
      if (!item) {
        status.textContent = `Todavía no hay mapas de ${state.period} h para ${REGIONS[state.region]}.`;
        figure.replaceChildren();
        return;
      }
      status.textContent = `${REGIONS[state.region]} · ${state.period} h hasta el ${fecha(item.valid_end)} · ${hora(item.valid_start)} → ${hora(item.valid_end)} UTC`;
      const src = imageUrl(item);
      figure.replaceChildren(
        el("img", { src, alt: `Mapa de lluvia observada en ${state.period} h, ${REGIONS[state.region]}, hasta el ${fecha(item.valid_end)} a las 12Z`, class: "obs-figure__img", decoding: "async" }),
        el("figcaption", { class: "obs-figure__caption" },
          el("a", { href: src, download: `lluvia-observada-${state.region}-${state.period}h-${item.date}.webp`, class: "btn btn--ghost" }, "Descargar imagen")));
      // Precarga del día anterior para que el cambio sea inmediato.
      if (items[state.i + 1]) { const pre = new Image(); pre.src = imageUrl(items[state.i + 1]); }
    }
    root.addEventListener("keydown", (e) => {
      const n = list(idx, state.period, state.region).filter(imageUrl).length;
      if (e.key === "ArrowLeft" && state.i < n - 1) { state.i++; draw(); }
      if (e.key === "ArrowRight" && state.i > 0) { state.i--; draw(); }
    });
    draw();
  }

  document.querySelectorAll("[data-obs-region]").forEach(salaBlock);
  const root = document.getElementById("obs-app");
  if (root) app(root);
})();
