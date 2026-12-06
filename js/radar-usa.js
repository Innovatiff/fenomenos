/* Radares de EE. UU.: mosaico MRMS de reflectividad (servicio WMS público de NOAA, ~1 km, nítido con zoom)
   sobre un mapa base oscuro, y los radares NEXRAD (data/radares-usa.json, de api.weather.gov) como puntos:
   al tocar uno se muestra su animación local de NWS RIDGE (radar.weather.gov/ridge/standard/<ID>_loop.gif). */
(() => {
  const WMS = "https://mapservices.weather.noaa.gov/eventdriven/services/radar/radar_base_reflectivity/MapServer/WMSServer";
  const LOOP = id => `https://radar.weather.gov/ridge/standard/${id}_loop.gif`;
  const $ = id => document.getElementById(id);

  function iniciar() {
    if (!window.L) { $("radar-usa-mapa").textContent = "No se pudo cargar el mapa."; return; }
    const mapa = L.map("radar-usa-mapa", { center: [38.5, -96], zoom: 4, minZoom: 3, maxZoom: 10, worldCopyJump: true, zoomControl: true });
    const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
    L.tileLayer(ESRI + "World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      attribution: 'Mapa base &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap', maxZoom: 16,
    }).addTo(mapa);
    const radar = L.tileLayer.wms(WMS, { layers: "0", format: "image/png", transparent: true, opacity: 0.85, version: "1.3.0",
      attribution: 'Radar: <a href="https://www.weather.gov/">NOAA / NWS</a> (MRMS)' }).addTo(mapa);
    L.tileLayer(ESRI + "World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, pane: "shadowPane" }).addTo(mapa);

    const hora = $("radar-usa-hora"), base = hora.textContent;
    const marcar = () => { hora.textContent = `${base} Última carga: ${new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}.`; };
    marcar();
    setInterval(() => { radar.setParams({ _t: Date.now() }); marcar(); }, 5 * 60e3);

    let elegido = null;
    function mostrar(id, nombre, marca) {
      if (elegido) elegido.setStyle({ radius: 5, color: "#0b1530", fillColor: "#ffcc43" });
      elegido = marca; marca.setStyle({ radius: 8, color: "#ffffff", fillColor: "#ff5a3c" });
      $("radar-local-nombre").textContent = `${nombre} · ${id}`;
      $("radar-local-ayuda").textContent = "Animación de las últimas horas de este radar (reflectividad de base). Se actualiza cada pocos minutos.";
      const caja = $("radar-local-img"); caja.hidden = false;
      const img = new Image(); img.alt = `Animación del radar ${id} (${nombre})`; img.loading = "eager";
      const estado = document.createElement("p"); estado.className = "radar-usa__estado"; estado.textContent = "Cargando animación…";
      img.onload = () => estado.remove();
      img.onerror = () => { estado.textContent = "Este radar no tiene animación disponible ahora mismo."; img.remove(); };
      img.src = `${LOOP(id)}?t=${Math.floor(Date.now() / 120e3)}`;
      const abrir = document.createElement("a"); abrir.href = LOOP(id); abrir.target = "_blank"; abrir.rel = "noopener noreferrer";
      abrir.className = "btn btn--primary radar-usa__abrir"; abrir.textContent = "Abrir en grande ↗";
      caja.replaceChildren(estado, img, abrir);
      if (window.matchMedia("(max-width: 900px)").matches) $("radar-usa-panel").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    fetch("data/radares-usa.json").then(r => r.json()).then(({ radares }) => {
      radares.forEach(([id, nombre, lat, lon]) => {
        const m = L.circleMarker([lat, lon], { radius: 5, weight: 1.5, color: "#0b1530", fillColor: "#ffcc43", fillOpacity: 1 }).addTo(mapa);
        m.bindTooltip(`${nombre} · ${id}`, { direction: "top", offset: [0, -4] });
        m.on("click", () => mostrar(id, nombre, m));
      });
    }).catch(e => console.warn("Sin lista de radares", e));
  }
  if (document.readyState === "complete") iniciar(); else window.addEventListener("load", iniciar);
})();
