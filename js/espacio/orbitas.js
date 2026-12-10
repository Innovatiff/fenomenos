// La Estación Espacial Internacional (EEI) sobre el Caribe: pasos visibles desde la
// ciudad elegida y su posición en vivo en el mapa, con los bólidos registrados.
// También lanzamientos cercanos (Florida, Kourou, Texas) y asteroides que se acercan.
import { ciudad, json, hora, fecha, fechaHora, rumbo, num, esc, falla } from "./comun.js";

const conAnio = (t) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: ciudad().tz }).format(t);

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
const SATJS = "https://unpkg.com/satellite.js@5.0.0/dist/satellite.min.js";
const RT = 6371, MIN = 60000;
let A, sat, mapa, capas = {};

const script = (src, global) => (window[global] ? Promise.resolve() : new Promise((ok, mal) => {
  const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = mal; document.head.append(s);
}));
function cargarLeaflet() {
  if (!document.querySelector(`link[href="${LEAFLET}leaflet.css"]`)) {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css"; document.head.append(css);
  }
  return script(LEAFLET + "leaflet.js", "L");
}

async function cargarEEI() {
  if (sat) return sat;
  await script(SATJS, "satellite");
  const tle = (await json("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE", { guardar: "espacio-tle-eei", minutos: 360 })).trim().split(/\r?\n/);
  sat = window.satellite.twoline2satrec(tle[1].trim(), tle[2].trim());
  return sat;
}

function estado(t) {
  const S = window.satellite;
  const pv = S.propagate(sat, t);
  if (!pv.position) return null;
  const gmst = S.gstime(t);
  const geo = S.eciToGeodetic(pv.position, gmst);
  return { eci: pv.position, vel: pv.velocity, gmst, lat: S.degreesLat(geo.latitude), lon: S.degreesLong(geo.longitude), alt: geo.height };
}

function mirar(e, c) {
  const S = window.satellite;
  const obs = { latitude: S.degreesToRadians(c.lat), longitude: S.degreesToRadians(c.lon), height: 0 };
  const la = S.ecfToLookAngles(obs, S.eciToEcf(e.eci, e.gmst));
  return { el: (la.elevation * 180) / Math.PI, az: (la.azimuth * 180) / Math.PI };
}

// Iluminada por el Sol: fuera del cilindro de sombra de la Tierra.
function alSol(e, t) {
  const s = A.GeoVector("Sun", t, true);
  const m = Math.hypot(s.x, s.y, s.z);
  const u = [s.x / m, s.y / m, s.z / m];
  const r = [e.eci.x, e.eci.y, e.eci.z];
  const d = r[0] * u[0] + r[1] * u[1] + r[2] * u[2];
  if (d > 0) return true;
  return Math.hypot(r[0] - d * u[0], r[1] - d * u[1], r[2] - d * u[2]) > RT;
}

function solAlt(t, c) {
  const obs = new A.Observer(c.lat, c.lon, 0);
  const eq = A.Equator("Sun", t, obs, true, true);
  return A.Horizon(t, obs, eq.ra, eq.dec, "normal").altitude;
}

function pasos(c, dias = 7) {
  const out = [];
  let paso = null;
  const fin = Date.now() + dias * 86400000;
  for (let ms = Date.now(); ms < fin; ms += 20000) {
    const t = new Date(ms);
    const e = estado(t);
    if (!e) continue;
    const m = mirar(e, c);
    if (m.el >= 10) {
      if (!paso) paso = { ini: t, azIni: m.az, max: m, tMax: t, eMax: e };
      if (m.el > paso.max.el) { paso.max = m; paso.tMax = t; paso.eMax = e; }
      paso.fin = t; paso.azFin = m.az;
    } else if (paso) {
      paso.visible = solAlt(paso.tMax, c) < -6 && alSol(paso.eMax, paso.tMax);
      out.push(paso); paso = null;
      ms += 60 * MIN; // la EEI tarda ~90 min en dar la vuelta
    }
  }
  return out;
}

function pintarPasos(caja, c) {
  const todos = pasos(c);
  const vis = todos.filter((p) => p.visible);
  const fila = (p) => `<tr><td>${esc(fecha(p.ini))}</td><td>${esc(hora(p.ini))}</td><td>${rumbo(p.azIni)} → ${rumbo(p.azFin)}</td><td>${Math.round(p.max.el)}° hacia el ${rumbo(p.max.az)}, a las ${esc(hora(p.tMax))}</td><td>${Math.max(1, Math.round((p.fin - p.ini) / MIN))} min</td><td>${p.max.el > 45 ? "Muy brillante" : p.max.el > 25 ? "Brillante" : "Baja"}</td></tr>`;
  caja.innerHTML = vis.length
    ? `<p class="monitor__answer">En los próximos 7 días la EEI se podrá ver <strong>${vis.length} ${vis.length === 1 ? "vez" : "veces"}</strong> desde ${esc(c.n)}. El próximo paso visible: <strong>${esc(fechaHora(vis[0].ini))}</strong></p>
       <div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th>Día</th><th>Aparece</th><th>Recorrido</th><th>Punto más alto</th><th>Dura</th><th>Brillo</th></tr></thead><tbody>${vis.map(fila).join("")}</tbody></table></div>`
    : `<p class="monitor__answer">En los próximos 7 días la EEI no tiene pasos visibles desde ${esc(c.n)}: pasa de día o cuando está en la sombra de la Tierra. Pasará por encima (sin verse) ${todos.length} veces.</p>`;
  return todos;
}

// ---------- mapa ----------
const ZONA = { lat: [-5, 40], lon: [-110, -40] };
const enZona = (e) => e.lat > ZONA.lat[0] && e.lat < ZONA.lat[1] && e.lon > ZONA.lon[0] && e.lon < ZONA.lon[1];
const radioVista = (alt) => { // distancia en tierra desde la que se ve a más de 10° de altura
  const el = (10 * Math.PI) / 180;
  return (Math.acos((RT / (RT + alt)) * Math.cos(el)) - el) * RT * 1000;
};

function trazo(desde, hasta) {
  const tramos = [[]];
  let prev = null;
  for (let ms = desde; ms <= hasta; ms += MIN) {
    const e = estado(new Date(ms));
    if (!e) continue;
    if (prev !== null && Math.abs(e.lon - prev) > 180) tramos.push([]);
    tramos[tramos.length - 1].push([e.lat, e.lon]);
    prev = e.lon;
  }
  return tramos;
}

function actualizarMapa(pie) {
  const L = window.L, ahora = Date.now();
  const e = estado(new Date(ahora));
  if (!e) return;
  capas.eei.clearLayers();
  const atras = trazo(ahora - 45 * MIN, ahora), adelante = trazo(ahora, ahora + 95 * MIN);
  L.polyline(atras, { color: "#10243a", weight: 4, opacity: 0.5, interactive: false }).addTo(capas.eei);
  L.polyline(atras, { color: "#bcd0ff", weight: 2, opacity: 0.9, dashArray: "4 6", interactive: false }).addTo(capas.eei);
  L.polyline(adelante, { color: "#10243a", weight: 5, opacity: 0.6, interactive: false }).addTo(capas.eei);
  L.polyline(adelante, { color: "#ffd166", weight: 2.5, opacity: 1, interactive: false }).addTo(capas.eei);
  L.circle([e.lat, e.lon], { radius: radioVista(e.alt), color: "#ffd166", weight: 1, fillOpacity: 0.07, interactive: false }).addTo(capas.eei);
  L.marker([e.lat, e.lon], { icon: L.divIcon({ className: "orb__eei", html: "<span>EEI</span>", iconSize: [44, 22] }) })
    .bindPopup(`<strong>Estación Espacial Internacional</strong><br>Altura: ${num(e.alt)} km<br>Velocidad: ${num(Math.hypot(e.vel.x, e.vel.y, e.vel.z) * 3600)} km/h<br>${num(Math.abs(e.lat), 1)}° ${e.lat >= 0 ? "N" : "S"}, ${num(Math.abs(e.lon), 1)}° ${e.lon >= 0 ? "E" : "O"}`).addTo(capas.eei);
  let texto;
  if (enZona(e)) texto = `La EEI está ahora sobre nuestra región, a ${num(e.alt)} km de altura. El círculo marca desde dónde se ve por encima de 10°.`;
  else {
    let vuelta = null;
    for (let ms = ahora; ms < ahora + 24 * 60 * MIN; ms += MIN) { const f = estado(new Date(ms)); if (f && enZona(f)) { vuelta = ms; break; } }
    texto = `La EEI está ahora lejos del Caribe (${num(Math.abs(e.lat), 0)}° ${e.lat >= 0 ? "N" : "S"}, ${num(Math.abs(e.lon), 0)}° ${e.lon >= 0 ? "E" : "O"}).${vuelta ? ` Vuelve a entrar en este mapa hacia las ${hora(new Date(vuelta))}.` : ""}`;
  }
  pie.textContent = texto;
}

async function bolidos() {
  const d = await json("/datos-jpl/fireball.api?req-loc=true", { guardar: "espacio-bolidos-todos", minutos: 720 });
  const i = Object.fromEntries(d.fields.map((f, k) => [f, k]));
  return d.data.map((r) => ({
    t: new Date(r[i.date].replace(" ", "T") + "Z"),
    lat: Number(r[i.lat]) * (r[i["lat-dir"]] === "S" ? -1 : 1),
    lon: Number(r[i.lon]) * (r[i["lon-dir"]] === "W" ? -1 : 1),
    e: Number(r[i["impact-e"]]), alt: Number(r[i.alt]), v: Number(r[i.vel]),
  })).filter((b) => b.lat > 0 && b.lat < 33 && b.lon > -100 && b.lon < -55);
}

async function iniciarMapa(caja, c) {
  await cargarLeaflet();
  const L = window.L;
  mapa = L.map(caja.querySelector(".mapa__lienzo"), { zoomSnap: 0.5, minZoom: 2.5, maxZoom: 8, worldCopyJump: false, scrollWheelZoom: false, maxBounds: [[-25, -140], [62, 15]] }).fitBounds([[2, -100], [33, -52]]);
  const vistaCaribe = () => mapa.fitBounds([[2, -100], [33, -52]]);
  // Si el contenedor cambia de tamaño (carga tardía, giro del celular), recoloca la vista.
  let primera = true;
  new ResizeObserver(() => { mapa.invalidateSize(); if (primera && caja.querySelector(".mapa__lienzo").clientWidth > 0) { primera = false; vistaCaribe(); } }).observe(caja.querySelector(".mapa__lienzo"));
  mapa.createPane("base").style.zIndex = 300;
  mapa.attributionControl.addAttribution("Mapa base: Natural Earth · Órbita: CelesTrak · Bólidos: NASA/JPL CNEOS");
  fetch("/data/mapa-base-atlantico.json").then((r) => r.json()).then((g) => {
    L.geoJSON(g, { pane: "base", interactive: false, style: { color: "#123a5c", weight: 0.6, fillColor: "#c9c2b4", fillOpacity: 1 } }).addTo(mapa);
  }).catch(() => {});
  mapa.on("focus", () => mapa.scrollWheelZoom.enable());
  mapa.on("blur", () => mapa.scrollWheelZoom.disable());
  capas.eei = L.layerGroup().addTo(mapa);
  capas.ciudad = L.layerGroup().addTo(mapa);
  capas.bolidos = L.layerGroup().addTo(mapa);
  const pie = caja.querySelector("[data-orb-pie]");
  const marcarCiudad = (c) => {
    capas.ciudad.clearLayers();
    L.circleMarker([c.lat, c.lon], { radius: 5, color: "#fff", weight: 2, fillColor: "#3fb6ff", fillOpacity: 1 }).bindTooltip(c.n).addTo(capas.ciudad);
  };
  marcarCiudad(c);
  document.addEventListener("espacio:ciudad", (ev) => marcarCiudad(ev.detail));
  actualizarMapa(pie);
  setInterval(() => actualizarMapa(pie), 15000);
  bolidos().then((lista) => {
    for (const b of lista) {
      L.circleMarker([b.lat, b.lon], { radius: Math.max(4, 4 + Math.log10(Math.max(b.e, 0.01)) * 2.2), color: "#1a0b05", weight: 1, fillColor: "#ff7a3c", fillOpacity: 0.85 })
        .bindPopup(`<strong>Bólido</strong> · ${esc(conAnio(b.t))}<br>Energía de impacto: ${num(b.e, 2)} kt (miles de toneladas de TNT)${Number.isFinite(b.alt) && b.alt ? `<br>Estalló a ${num(b.alt, 1)} km de altura` : ""}${Number.isFinite(b.v) && b.v ? `<br>Velocidad: ${num(b.v, 1)} km/s` : ""}`).addTo(capas.bolidos);
    }
    const lst = document.querySelector("[data-orb-bolidos]");
    if (lst) {
      const ult = [...lista].sort((a, b) => b.t - a.t).slice(0, 6);
      lst.innerHTML = ult.length ? `<p class="monitor__note">${lista.length} bólidos registrados por los sensores del gobierno de EE. UU. sobre el Caribe, el golfo y Centroamérica desde 1988 (puntos naranjas en el mapa). Los más recientes:</p><ul class="cal__lista">${ult.map((b) => `<li class="cal__item"><span class="cal__fecha">${esc(conAnio(b.t))}</span><strong>${num(b.e, 2)} kt</strong> · ${num(Math.abs(b.lat), 1)}° N, ${num(Math.abs(b.lon), 1)}° O${b.alt ? ` · a ${num(b.alt, 1)} km de altura` : ""}</li>`).join("")}</ul>` : "";
    }
  }).catch(() => {
    const lst = document.querySelector("[data-orb-bolidos]");
    if (lst) lst.innerHTML = `<p class="monitor__note">No pudimos leer el registro de bólidos de la NASA ahora mismo.</p>`;
  });
  caja.addEventListener("click", (e) => {
    const b = e.target.closest("[data-orb]");
    if (!b) return;
    if (b.dataset.orb === "seguir") { const s = estado(new Date()); if (s) mapa.setView([s.lat, s.lon], 3.5); }
    if (b.dataset.orb === "caribe") vistaCaribe();
    if (b.dataset.orb === "bolidos") { const on = mapa.hasLayer(capas.bolidos); on ? mapa.removeLayer(capas.bolidos) : capas.bolidos.addTo(mapa); b.setAttribute("aria-pressed", String(!on)); }
  });
}

// ---------- lanzamientos y asteroides ----------
const SITIOS = [[/FL, USA|Florida/i, "Florida"], [/French Guiana/i, "Kourou (Guayana Francesa)"], [/Starbase|TX, USA/i, "Texas"]];
const PRECISO = new Set(["SEC", "MIN", "HR"]);
const ESTADO = { Go: "Confirmado", TBC: "Por confirmar", TBD: "Fecha tentativa", Hold: "En espera", "In Flight": "En vuelo", Success: "Exitoso" };

async function lanzamientos(caja) {
  try {
    const d = await json("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=60&mode=list", { guardar: "espacio-lanzamientos", minutos: 60 });
    const lista = d.results.map((l) => ({ ...l, sitio: SITIOS.find(([re]) => re.test(l.location || ""))?.[1] }))
      .filter((l) => l.sitio && Date.parse(l.net) > Date.now() - 3 * 3600000).slice(0, 8);
    if (!lista.length) return falla(caja, "No hay lanzamientos programados desde Florida, Kourou o Texas en las próximas semanas.");
    caja.innerHTML = `<div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th>Fecha</th><th>Cohete y misión</th><th>Desde</th><th>Estado</th></tr></thead><tbody>${lista.map((l) => {
      const t = new Date(l.net);
      const preciso = PRECISO.has(l.net_precision?.abbrev);
      const [cohete, mision] = String(l.name).split(" | ");
      return `<tr><td>${preciso ? esc(fechaHora(t)) : `${esc(new Intl.DateTimeFormat("es", { month: "long", year: "numeric", timeZone: ciudad().tz }).format(t))} <small>(sin hora)</small>`}</td><td><strong>${esc(cohete)}</strong><br><small>${esc(mision || "")}</small></td><td>${esc(l.sitio)}</td><td>${esc(ESTADO[l.status?.abbrev] || l.status?.abbrev || "")}</td></tr>`;
    }).join("")}</tbody></table></div>
    <p class="monitor__note">Los lanzamientos nocturnos desde Florida se ven muchas veces desde las Bahamas, el norte de Cuba y, con cielo limpio, más al sur, como un punto brillante que sube hacia el noreste. Horas en la zona de ${esc(ciudad().n)}. Fuente: The Space Devs (Launch Library 2).</p>`;
  } catch (e) {
    falla(caja, "No pudimos leer el calendario de lanzamientos ahora mismo.");
  }
}

const tamano = (h) => { // diámetro probable a partir de la magnitud absoluta, con albedo entre 0,25 y 0,05
  const d = (p) => (1329 / Math.sqrt(p)) * 10 ** (-h / 5) * 1000;
  const r = (m) => (m >= 100 ? Math.round(m / 10) * 10 : Math.max(1, Math.round(m)));
  return `${r(d(0.25))} a ${r(d(0.05))} m`;
};

async function asteroides(caja) {
  try {
    const d = await json("/datos-jpl/cad.api?dist-max=0.05&date-min=now&date-max=%2B60&fullname=true&sort=dist", { guardar: "espacio-asteroides", minutos: 360 });
    const i = Object.fromEntries(d.fields.map((f, k) => [f, k]));
    const lista = d.data.map((r) => ({ n: r[i.fullname].trim().replace(/^\((.*)\)$/, "$1"), t: new Date(r[i.cd].replace(/(\d{4})-(\w{3})-(\d{2})/, "$2 $3 $1") + " UTC"), ld: Number(r[i.dist]) / 0.00257, km: Number(r[i.dist]) * 149597870.7, v: Number(r[i.v_rel]), h: Number(r[i.h]) }))
      .sort((a, b) => a.ld - b.ld).slice(0, 8);
    caja.innerHTML = `<p class="monitor__note">${d.count} asteroides pasarán a menos de 19,5 distancias lunares (7,5 millones de km) en los próximos 60 días. Ninguno representa peligro: el JPL de la NASA calcula sus órbitas con precisión. Los más cercanos:</p>
      <div class="monitor__table-wrap"><table class="monitor__table"><thead><tr><th>Asteroide</th><th>Máximo acercamiento</th><th>Distancia</th><th>Velocidad</th><th>Tamaño estimado</th></tr></thead><tbody>${lista.map((a) => `<tr><td>${esc(a.n)}</td><td>${esc(fecha(a.t))}</td><td>${num(a.ld, 1)} veces la distancia a la Luna<br><small>${num(a.km)} km</small></td><td>${num(a.v, 1)} km/s</td><td>${tamano(a.h)}</td></tr>`).join("")}</tbody></table></div>
      <p class="monitor__note">Fuente: NASA/JPL, base de datos de acercamientos (CNEOS).</p>`;
  } catch (e) {
    falla(caja, "No pudimos leer los acercamientos de asteroides de la NASA ahora mismo.");
  }
}

export async function iniciarOrbitas(raiz, astro) {
  A = astro;
  const cajaPasos = raiz.querySelector("[data-orb-pasos]");
  const cajaMapa = raiz.querySelector("[data-orb-mapa]");
  lanzamientos(document.querySelector("[data-lanzamientos]"));
  asteroides(document.querySelector("[data-asteroides]"));
  try {
    await cargarEEI();
  } catch (e) {
    falla(cajaPasos, "No pudimos leer la órbita de la Estación Espacial ahora mismo.");
    return;
  }
  const calcular = () => { try { pintarPasos(cajaPasos, ciudad()); } catch (e) { console.error(e); falla(cajaPasos, "No pudimos calcular los pasos."); } };
  setTimeout(calcular, 50);
  document.addEventListener("espacio:ciudad", calcular);
  if (cajaMapa) iniciarMapa(cajaMapa, ciudad()).catch((e) => console.error(e));
}
