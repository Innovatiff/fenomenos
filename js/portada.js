/* Portada: rellena «Ahora mismo» con datos propios: países en riesgo (Laboratorio, nuestro servidor),
   Perspectiva de Lluvias y último reporte de Terremotos Caribe (artículos de la web). */
const NIVELES = ['Muy alto', 'Mínimo', 'Leve', 'Elevado', 'Alto', 'Extremo']; // «Muy alto» antes que «Alto»
const fecha = s => new Date(s).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function articulos() {
  let lista = [];
  try { lista = JSON.parse(document.getElementById('initial-articles')?.textContent || '[]'); } catch {}
  try { const { fetchPublished } = await import('./db.js'); lista = lista.concat(await fetchPublished()); } catch (e) { console.warn('Sin fuente en vivo de artículos', e); }
  return lista;
}

async function lluvias() {
  const todos = await articulos();
  for (const li of document.querySelectorAll('.ahora__item[data-region]')) {
    const region = li.dataset.region;
    const propios = todos.filter(a => (a.title || '').startsWith('Perspectiva de Lluvias Significativas') && (a.title || '').includes(region))
      .sort((a, b) => new Date(b.publishedAt || b.createdAt || 0) - new Date(a.publishedAt || a.createdAt || 0));
    const a = propios[0], val = li.querySelector('.ahora__val'), det = li.querySelector('.ahora__det');
    li.classList.remove('ahora__item--cargando');
    if (!a) { val.textContent = 'Sin perspectiva reciente'; continue; }
    const texto = `${a.excerpt || ''} ${a.title || ''}`;
    const m = new RegExp(`(${NIVELES.join('|')})[\\s,(]*(\\d) de 6`).exec(texto); // «Mínimo (1 de 6)» o «(Mínimo, 1 de 6)»
    val.textContent = m ? `${m[1]} · ${m[2]} de 6` : 'Ver perspectiva';
    if (m) val.dataset.nivel = m[2];
    det.textContent = (a.title.split('·').slice(1).join('·').trim() || 'Perspectiva de Lluvias Significativas');
    const enlace = a.archivePath || (a.slug ? `/articulo.html?id=${a.slug}` : a.id ? `/articulo.html?id=${a.id}` : 'articulos.html');
    li.innerHTML = `<a href="${enlace}">${li.innerHTML}</a>`;
  }
}

// Último sismo: el último artículo de Terremotos Caribe publicado en la web (no un servicio externo).
async function sismo() {
  const li = document.getElementById('ahora-sismo');
  const val = li.querySelector('.ahora__val'), det = li.querySelector('.ahora__det');
  const todos = await articulos();
  const a = todos.filter(x => [...(x.categories || []), ...(x.tags || [])].some(c => /terremotos caribe|temblores|sismo/i.test(String(c))))
    .sort((x, y) => new Date(y.publishedAt || y.createdAt || 0) - new Date(x.publishedAt || x.createdAt || 0))[0];
  li.classList.remove('ahora__item--cargando');
  if (!a) { val.textContent = 'Sin reportes recientes'; det.textContent = 'Terremotos Caribe'; li.innerHTML = `<a href="laboratorio-terremotos.html">${li.innerHTML}</a>`; return; }
  const m = /M\s?(\d(?:[.,]\d)?)/.exec(a.title || '');
  val.textContent = m ? `M${m[1].replace(',', '.')}` : fecha(a.publishedAt || a.createdAt);
  det.textContent = a.title;
  const enlace = a.archivePath || (a.slug ? `/articulo.html?id=${a.slug}` : 'laboratorio-terremotos.html');
  li.innerHTML = `<a href="${enlace}">${li.innerHTML}</a>`;
}

// Países en riesgo de lluvia fuerte (próximos 3 días): resumen del gran ensamble del Laboratorio, en nuestro servidor.
const OBS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('obs_base');
const RIESGO_URL = (OBS_LOCAL || '/datos-lab/') + 'datos/v1/riesgo-paises.json';  // ?obs_base= solo en local
const SALA = { 'Fenómenos México': 'fenomenos-mexico.html', 'Fenómenos Centroamérica': 'fenomenos-centroamerica.html', 'Fenómenos Caribe': 'fenomenos-caribe.html' };
const NIVEL_TXT = { muy_probable: 'Muy probable', probable: 'Probable', posible: 'Posible', atencion: 'Atención' };
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dia = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };

function renderizar(ul, paises, salaDe) {
  // Titular + 3 tarjetas con lo más importante; «Ver todos» despliega las filas por evento.
  const ORDEN = ['muy_probable', 'probable', 'posible', 'atencion'];
  const RANGO = n => ORDEN.length - ORDEN.indexOf(n);
  // Nivel de peligro real (escala 1–6 de las salas: Mínimo … Extremo), el que trae el Laboratorio en «riesgo». Un evento
  // sin nivel real (EE. UU. automático: solo probabilidad de superar un umbral) queda como mucho en Leve: una
  // probabilidad alta de ráfagas de 40 mph no es un peligro «Muy alto».
  const NIVEL_DE = e => e.riesgo || (RANGO(e.nivel) >= 2 ? 2 : 1);
  // Decisión del usuario (11 dic 2026): arriba (titular y tarjetas) solo desde Elevado; los Leve, en «Ver todos».
  const MIN_LISTA = 2, MIN_DESTACADO = 3;
  const TIPOS = [['tormentas', '⛈️', 'Tormentas'], ['lluvia', '🌧️', 'Lluvia fuerte'], ['nieve', '❄️', 'Nieve'], ['calor', '🌡️', 'Calor'], ['frio', '🥶', 'Frío'], ['viento', '💨', 'Viento / ráfagas']];
  const DIA_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  // Peligros inminentes: solo lo que cae en las próximas 12–24 horas (decisión del 6 dic 2026). Cada evento trae su
  // ventana (lluvia de la PLS: 12Z–12Z; calor, frío y viento: 00Z–00Z). Cuenta la ventana en curso y la siguiente si
  // al menos 12 de las próximas 24 horas caen dentro de ella.
  const ahora = new Date();
  const hoyISO = ahora.toISOString().slice(0, 10);
  // Día de riesgo = 12Z → 12Z, nombrado por la fecha en que empieza: antes de las 12Z sigue en curso el de ayer.
  const diaMas = (f, k) => new Date(Date.parse(f + 'T00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const diaRiesgo = new Date(ahora.getTime() - 12 * 3600e3).toISOString().slice(0, 10);
  const mananaISO = diaMas(diaRiesgo, 1);
  const H = 3600e3, t0 = ahora.getTime(), t24 = t0 + 24 * H;
  const ventana = (e, f) => {
    const ini = Date.parse(e.inicio || `${f}T00:00Z`), fin = Date.parse(e.fin || '') || ini + 24 * H;
    return { ini, fin };
  };
  const inminente = (e, f) => {
    const { ini, fin } = ventana(e, f);
    if (fin <= t0) return false;
    return ini <= t0 || Math.min(fin, t24) - Math.max(ini, t0) >= 12 * H;
  };
  const ICONO = Object.fromEntries(TIPOS.map(([t, i]) => [t, i]));
  const todos = [];
  for (const p of paises) {
    for (const [tipo, porDia] of Object.entries(p.diario || {})) {
      let mejor = null;   // un evento por país y tipo: el más grave de la ventana
      for (const [f, e] of Object.entries(porDia)) {
        if (!inminente(e, f)) continue;
        // Serie de 6 h (la del hora a hora): la lluvia toma también el peor bloque de 6 h; el viento solo cuenta si el
        // 2.º umbral (65 km/h) tiene probabilidad en algún bloque (si no, es alisio normal).
        const inm = p.inminente?.[tipo];
        let n = NIVEL_DE({ ...e, tipo });
        if (inm && tipo === 'lluvia') n = Math.max(n, inm.n6 || 0);
        if (inm && tipo === 'viento' && (inm.p2 || 0) < 10) n = 0;
        if (n < MIN_LISTA) continue;
        if (!mejor || n > mejor.n || (n === mejor.n && e.probabilidad > mejor.probabilidad))
          mejor = { ...e, n, inm, tipo, icono: /helada/i.test(e.evento) ? '🥶' : ICONO[tipo] || '⚠️', dia: f, p };
      }
      if (mejor) todos.push(mejor);
    }
  }
  todos.sort((x, y) => y.n - x.n || y.probabilidad - x.probabilidad);
  const destacados = todos.filter(e => e.n >= MIN_DESTACADO);
  // Sin nada desde Elevado, las tarjetas no quedan vacías: van los riesgos leves, más discretas, con un aviso encima.
  const enCartel = destacados.length ? destacados : todos;
  const enlace = e => salaDe(e.p);
  const nombres = xs => xs.length < 2 ? xs[0] : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

  // Titular: los dos eventos más graves (mismo evento, nivel y día agrupan países; hasta 3 por evento).
  const hoy = diaRiesgo;
  const cuando = d => d === hoy ? 'hoy' : d === mananaISO ? 'mañana' : `el ${DIA_LARGO[new Date(d + 'T12:00:00Z').getUTCDay()]}`;
  const frases = [];
  for (const e of destacados) {
    if (frases.length === 2) break;
    if (frases.some(f => f.evento === e.evento)) continue;
    if (frases.length && e.n < frases[0].n) break;   // la segunda, solo si es igual de grave
    const ps = [...new Set(destacados.filter(x => x.evento === e.evento && x.n === e.n && x.dia === e.dia).map(x => x.p.pais_frase || x.p.pais))];
    frases.push({ evento: e.evento, n: e.n,
      texto: `riesgo ${RIESGO_TXT[e.n].toLowerCase()} de ${e.evento.toLowerCase()} en ${nombres(ps.slice(0, 3))}${ps.length > 3 ? ` y ${ps.length - 3} más` : ''} ${cuando(e.dia)}` });
  }
  const texto = frases.map(f => f.texto).join('; ') || `sin peligros inminentes en ${zonaActual === 'usa' ? 'EE. UU.' : 'la región'} para las próximas 24 horas`;
  const titular = document.createElement('li');
  titular.className = 'ahora__titular';
  titular.textContent = texto.charAt(0).toUpperCase() + texto.slice(1);

  // Cuándo: el momento del día en que suele darse (frío de madrugada, calor por la tarde) y la ventana en la hora del visitante.
  const fmtHora = new Intl.DateTimeFormat('es', { weekday: 'short', hour: 'numeric', hour12: true });
  const hora = t => fmtHora.format(new Date(t)).replace(/\./g, '').replace(/\s?a\s?m$/i, ' a. m.').replace(/\s?p\s?m$/i, ' p. m.');
  const diaTxt = d => d === hoyISO ? 'hoy' : d === mananaISO ? 'mañana' : `el ${DIA_LARGO[new Date(d + 'T12:00:00Z').getUTCDay()]}`;
  const MOMENTO = { frio: 'de madrugada y al amanecer', calor: 'a mediodía y por la tarde' };
  const horario = e => {
    const cuandoDia = diaTxt(e.dia);
    const momento = MOMENTO[e.tipo] || (/helada/i.test(e.evento) ? MOMENTO.frio : '');
    // El gran ensamble publica viento, calor y frío en días de 00Z a 00Z: si el evento no trae su ventana, es esa.
    if (!e.inicio && ['viento', 'calor', 'frio'].includes(e.tipo)) e = { ...e, inicio: `${e.dia}T00:00Z`, fin: new Date(Date.parse(`${e.dia}T00:00Z`) + 24 * H).toISOString() };
    const ventanaTxt = e.inicio && e.fin ? `${hora(Date.parse(e.inicio)).replace(/^./, c => c.toUpperCase())} → ${hora(Date.parse(e.fin))} (tu hora)` : '';
    const base = momento ? `${cuandoDia.charAt(0).toUpperCase() + cuandoDia.slice(1)}, sobre todo ${momento}` : `${cuandoDia.charAt(0).toUpperCase() + cuandoDia.slice(1)}`;
    return momento ? base : ventanaTxt || base;
  };
  // Textos para todo el público: qué puede pasar, cuándo (momento del día, a partir del peor bloque de 6 h de la serie
  // del hora a hora) y dónde. Sin porcentajes ni milímetros.
  const QUE = {
    lluvia: n => n >= 4 ? 'Aguaceros fuertes que pueden causar inundaciones' : n === 3 ? 'Lluvias fuertes en algunos momentos' : 'Algunos aguaceros fuertes',
    tormentas: n => n >= 4 ? 'Tormentas fuertes con rayos y ráfagas' : 'Tormentas con rayos',
    viento: n => n >= 4 ? 'Viento muy fuerte que puede tumbar ramas' : 'Rachas de viento fuerte',
    calor: n => n >= 4 ? 'Calor peligroso' : 'Mucho calor',
    frio: n => n >= 4 ? 'Frío intenso' : 'Noches y madrugadas frías',
  };
  const queTxt = e => (QUE[e.tipo] || (() => e.evento))(e.n);
  const momento = e => {
    const fin = e.inm?.fin && Date.parse(e.inm.fin); if (!fin) return '';
    const t = new Date(fin - 3 * H), h = t.getHours();
    const hoy = new Date(); const dd = Math.round((new Date(t.toDateString()) - new Date(hoy.toDateString())) / 864e5);
    const parte = h < 6 ? 'de madrugada' : h < 12 ? 'por la mañana' : h < 19 ? 'por la tarde' : 'por la noche';
    if (dd <= 0) return h < 6 ? 'esta madrugada' : h < 12 ? 'esta mañana' : h < 19 ? 'esta tarde' : 'esta noche';
    if (dd === 1 && h < 6) return 'esta noche y de madrugada';
    return `${dd === 1 ? 'mañana' : t.toLocaleDateString('es', { weekday: 'long' })} ${parte}`;
  };
  const dondeTxt = e => {
    const lugares = (e.ciudad || '').split(/,\s*| y /).filter(Boolean);
    if (e.inm?.donde && !lugares.some(l => e.inm.donde.includes(l) || l.includes(e.inm.donde))) lugares.unshift(e.inm.donde.replace(/^Estado de /, ''));
    const l = lugares.map(x => x.replace(/^Estado de /, '')).slice(0, 3);
    return l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || '';
  };
  // 3 tarjetas.
  const tarjetas = document.createElement('li');
  tarjetas.className = `ahora__tarjetas ahora__tarjetas--${Math.min(enCartel.length, 3)}${destacados.length ? '' : ' ahora__tarjetas--leves'}`;
  tarjetas.innerHTML = enCartel.slice(0, 3).map(e => `<a class="tarjeta" data-n="${e.n}" href="${enlace(e)}">
      <span class="tarjeta__pais"><span class="tarjeta__bandera" role="img" aria-label="Bandera de ${e.p.pais_frase ? 'EE. UU.' : e.p.pais}">${e.p.bandera}</span>${e.p.pais}</span>
      <span class="tarjeta__evento">${e.icono} ${e.evento} <em class="pais__nivel" data-n="${e.n}">${e.n} · ${RIESGO_TXT[e.n]}</em></span>
      <span class="tarjeta__dato">${queTxt(e)}</span>
      <span class="tarjeta__cuando">🕒 ${momento(e) || horario(e)}</span>
      <span class="tarjeta__donde">📍 ${dondeTxt(e)}</span></a>`).join('');

  // Todos los eventos, agrupados por evento y nivel (desplegable).
  const nPaises = new Set(todos.map(e => e.p.pais)).size;
  const resto = document.createElement('li');
  resto.className = 'ahora__todos';
  const enTarjetas = Math.min(enCartel.length, 3);
  if (todos.length > enTarjetas) {
    const maxN = t => Math.max(...todos.filter(e => e.tipo === t).map(e => e.n));
    const filas = TIPOS.filter(([t]) => todos.some(e => e.tipo === t)).sort(([a], [b]) => maxN(b) - maxN(a)).map(([tipo, icono, nombre]) => {
      const xs = todos.filter(e => e.tipo === tipo);
      const grupos = [6, 5, 4, 3, 2].map(n => [n, xs.filter(e => e.n === n)]).filter(([, g]) => g.length);
      return `<div class="evento" data-n="${grupos[0][0]}"><span class="evento__icono" aria-hidden="true">${icono}</span><strong class="evento__nombre">${nombre}</strong>` +
        grupos.map(([n, g]) => `<span class="evento__grupo"><em class="pais__nivel" data-n="${n}">${RIESGO_TXT[n]}</em>` +
          g.map(e => { const d = `${e.p.pais} · ${e.evento} · nivel ${e.n} (${RIESGO_TXT[e.n]})${e.condicion ? ` · ${e.calibrada ? '≈ ' : ''}${e.probabilidad} % de ${e.condicion}` : ''} · ${dia(e.dia)} · ${e.ciudad}`;
            return e.p.pais_frase  // EE. UU.: todas las banderas serían iguales, se muestra la región
              ? `<a class="evento__region" href="${enlace(e)}" title="${d}" aria-label="${d}">${e.p.pais}</a>`
              : `<a class="evento__bandera" href="${enlace(e)}" title="${d}" aria-label="${d}">${e.p.bandera}</a>`; }).join('') + '</span>').join('') + '</div>';
    }).join('');
    resto.innerHTML = `<details><summary>Ver todos los eventos (${nPaises} ${zonaTxt(nPaises)})</summary><div class="ahora__filas">${filas}</div></details>`;
  }
  // Niveles de riesgo (escala 1–6 de la PLS): filas = tipo, columnas = día, con selector de región.
  const lista = document.createElement('li');
  lista.className = 'ahora__riesgos';
  const regiones = zonaActual === 'usa'
    ? [['noreste', 'Noreste'], ['sureste', 'Sureste'], ['medio_oeste', 'Medio Oeste'], ['llanuras', 'Llanuras'], ['suroeste', 'Suroeste'], ['noroeste', 'Noroeste']]
    : [['Fenómenos Caribe', 'Caribe'], ['Fenómenos Centroamérica', 'Centroamérica'], ['Fenómenos México', 'México']];
  const regionDe = p => zonaActual === 'usa' ? p.zona : p.division;
  const SEVEROS = /extremo|helada|nevada fuerte|huracanado|dañinas/i;
  const auto = (tipo, e) => !e ? 1 : e.riesgo ? e.riesgo : Math.min(6, { atencion: 2, posible: 3, probable: 4, muy_probable: 5 }[e.nivel] +
    ((SEVEROS.test(e.evento) || (tipo === 'lluvia' && e.probabilidad >= 60)) && RANGO(e.nivel) >= 3 ? 1 : 0));
  // Lluvia, tormentas, viento, calor y frío del Laboratorio van de 12Z a 12Z: «Hoy» es el día de riesgo en curso.
  const fechas = zonaActual === 'usa' ? (fechasActual.length ? fechasActual : [...new Set(todos.map(e => e.dia))].sort())
    : [0, 1, 2, 3].map(k => diaMas(diaRiesgo, k));
  const corto = f => f === hoy ? 'hoy' : dia(f).split(' ').slice(0, 2).join(' ');
  // Una tarjeta por región, del color de su nivel más alto (hoy a 3 días): simple y legible en el teléfono.
  const tipos = TIPOS.filter(([t]) => zonaActual === 'usa' || t !== 'nieve');
  const nivelDe = (id, etiqueta, tipo, f) => {
    let r = { n: 0 };  // 0 = sin aviso; en tormentas el nivel 1 (Mínimo) ya es riesgo y cuenta
    for (const p of paises.filter(p => regionDe(p) === id)) {
      const e = (p.diario || {})[tipo]?.[f];
      // Hoy, el viento sin probabilidad de 65 km/h en la serie de 6 h no cuenta (alisio normal), como en las tarjetas.
      if (tipo === 'viento' && f === diaRiesgo && p.inminente?.viento && (p.inminente.viento.p2 || 0) < 10) continue;
      const v = auto(tipo, e);
      if (e && v > r.n) r = { n: v, tipo, evento: e.evento, donde: p.pais_frase ? e.ciudad : p.pais, f };
    }
    return r;
  };
  // Tres bloques, uno por día (hoy, mañana, pasado): en cada uno, un cuadro por región con su riesgo más alto del día.
  const DIAS3 = fechas.slice(0, 3);
  const nombreDia = (f, k) => k === 0 ? 'Hoy' : k === 1 ? 'Mañana' : DIA_LARGO[new Date(f + 'T12:00:00Z').getUTCDay()].replace(/^./, c => c.toUpperCase());
  const cuadro = (href, region, num, nivel, estilo, detalle, extra = '') =>
    `<li><a class="riesgo-cuadro" ${estilo} href="${href}" title="${detalle}" aria-label="${region}: ${nivel}. ${detalle}">
      <span class="riesgo-cuadro__region">${region}</span><span class="riesgo-cuadro__num">${num}</span><span class="riesgo-cuadro__nivel">${nivel}</span>${extra}</a></li>`;
  const oficial = zonaActual === 'usa' && oficialActual;
  // Un bloque por región («Niveles de riesgo en el Caribe»), con un cuadro por día (hoy, mañana, pasado).
  const EN = { 'Caribe': 'el Caribe', 'Centroamérica': 'Centroamérica', 'México': 'México' };
  const enRegion = r => EN[r] || `el ${r}`;
  const rotuloDia = (f, k) => `${nombreDia(f || hoy, k)}${f ? ` · ${dia(f).split(' ').slice(1).join(' ')}` : ''}`;
  let bloques, escala, nota;
  if (oficial) {
    // EE. UU.: niveles OFICIALES del NWS (SPC tormentas 1–5, WPC lluvia excesiva 1–4), con sus colores.
    const ICONO = { spc: '⛈️', ero: '🌧️' };
    bloques = oficialActual.regiones.map(r => ({ titulo: `Niveles de riesgo en ${enRegion(r.region)}`, href: 'fenomenos-usa.html',
      items: [0, 1, 2].map(k => {
        const x = r.dias[k], f = x?.fecha || oficialActual.regiones[0]?.dias[k]?.fecha || DIAS3[k] || '';
        if (!x) return cuadro('fenomenos-usa.html', rotuloDia(f, k), '', 'Sin riesgo', 'data-oficial data-n="0"', 'Sin riesgo en las perspectivas del SPC y el WPC');
        return cuadro('fenomenos-usa.html', rotuloDia(f, k), x.n, x.categoria, `data-oficial style="--oc:${x.color}"`,
          `${x.riesgo} · ${x.categoria} (${x.categoria_en}) ${x.n} de ${x.de} · ${x.centro}`,
          `<span class="riesgo-cuadro__fuente">${ICONO[x.producto]} ${x.centro} ${x.n}/${x.de}</span>`);
      }) }));
    escala = '<span class="riesgo-oficial">Niveles oficiales del NWS · <abbr title="Centro de Predicción de Tormentas: tormentas severas, 1–5">SPC</abbr> y <abbr title="Centro de Predicción del Tiempo: lluvia excesiva, 1–4">WPC</abbr></span>';
    nota = 'Fuente: NOAA/NWS. Perspectivas de tormentas severas del SPC (1 Marginal – 5 Alto) y de lluvia excesiva del WPC (1 Marginal – 4 Alto); en cada día se muestra la más alta. Toca un día para ver el detalle en la sala.';
  } else {
    bloques = regiones.map(([id, etiqueta]) => ({ titulo: `Niveles de riesgo en ${enRegion(etiqueta)}`, href: salaDe({ division: id, zona: id }),
      items: DIAS3.map((f, k) => {
        let top = { n: 0 };
        for (const [tipo] of tipos) { const r = nivelDe(id, etiqueta, tipo, f); if (r.n > top.n) top = r; }
        const por = top.n >= 1 ? `${top.evento}${top.donde ? ` · ${top.donde}` : ''}` : 'Sin riesgos destacados';
        // Sin riesgo destacado: cuadro en blanco (sin número ni color).
        if (top.n < 1) return cuadro(salaDe({ division: id, zona: id }), rotuloDia(f, k), '', 'Sin riesgo', 'data-n="0"', por);
        return cuadro(salaDe({ division: id, zona: id }), rotuloDia(f, k), top.n, RIESGO_TXT[top.n], `data-n="${top.n}"`, por,
          top.n >= 1 ? `<span class="riesgo-cuadro__fuente">${(TIPOS.find(([t]) => t === top.tipo) || [])[1] || ''} ${top.evento}${top.donde ? ` · ${top.donde}` : ''}</span>` : '');
      }) }));
    escala = `<span class="riesgo-escala" aria-label="Escala de riesgo de 1 a 6">${[1, 2, 3, 4, 5, 6].map(n => `<span data-n="${n}" title="${n} · ${RIESGO_TXT[n]}">${n}</span>`).join('')}<em>1 mínimo · 6 extremo</em></span>`;
    nota = `${zonaActual === 'usa' ? 'Automático según los modelos (lluvia, calor, frío, nieve y viento)' : 'Perspectivas automáticas del Laboratorio por provincia: tormentas, lluvia (PLS), viento, calor y frío'}. Costas, próximamente. Toca un día para ver el detalle en la sala.`;
  }
  lista.innerHTML = `<div class="riesgos__cabeza"><p class="ahora__seccion">Riesgo por región</p>${escala}</div>
    <div class="riesgo-dias">${bloques.map(b => `<section class="riesgo-dia" aria-label="${b.titulo}"><h3 class="riesgo-dia__titulo">${b.titulo}</h3><ul class="riesgo-cuadros">${b.items.join('')}</ul></section>`).join('')}</div>
    <p class="riesgos__nota">${nota}</p>`;
  if (!destacados.length) titular.classList.add('ahora__titular--tranquilo');
  // Sin peligros inminentes: un anuncio claro en lugar de las tarjetas.
  const anuncio = document.createElement('li');
  if (!destacados.length && todos.length) {
    anuncio.className = 'ahora__anuncio ahora__anuncio--leve';
    anuncio.setAttribute('role', 'status');
    anuncio.innerHTML = `<span class="ahora__anuncio-icono" aria-hidden="true">✓</span><span class="ahora__anuncio-texto"><strong>Sin peligros importantes</strong>` +
      `<span>Nada llega a nivel Elevado en las próximas 24 horas. Estos son los riesgos leves a tener en cuenta:</span></span>`;
  } else if (!destacados.length) {
    anuncio.className = 'ahora__anuncio';
    anuncio.setAttribute('role', 'status');
    anuncio.innerHTML = `<span class="ahora__anuncio-icono" aria-hidden="true">✓</span><span class="ahora__anuncio-texto"><strong>Sin peligros inminentes</strong>` +
      `<span>Ningún peligro significativo en ${zonaActual === 'usa' ? 'Estados Unidos' : 'el Caribe, Centroamérica ni México'} en las próximas 24 horas. Abajo, el riesgo de los próximos días.</span></span>`;
  }
  // «Busca tu país» va entre los peligros inminentes y el riesgo por región (sin JS queda debajo, tal cual en el HTML).
  const buscar = document.getElementById('buscar-pais');
  let buscarLi = null;
  if (buscar) { buscarLi = buscar.closest('li') || document.createElement('li'); buscarLi.className = 'ahora__buscar-li'; buscarLi.append(buscar); }
  // Anuncios: entre «Busca tu país» y «Riesgo por región».
  const anuncios = document.getElementById('anuncios');
  let anunciosLi = null;
  if (anuncios) { anunciosLi = anuncios.closest('li') || document.createElement('li'); anunciosLi.className = 'ahora__anuncios-li'; anunciosLi.append(anuncios); rotarAnuncios(anuncios); }
  ul.replaceChildren(...(destacados.length ? [tarjetas] : todos.length ? [anuncio, tarjetas] : [anuncio]), ...(todos.length > enTarjetas ? [resto] : []), ...(buscarLi ? [buscarLi] : []), ...(anunciosLi ? [anunciosLi] : []), lista);  // riesgos al final, separados
}


// El patrocinio alterna cada 10 s (sin movimiento si la persona lo pidió así en su sistema).
function rotarAnuncios(caja) {
  if (caja.dataset.rotando) return;
  caja.dataset.rotando = '1';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const grupos = [...caja.querySelectorAll('[data-rota]')].map(g => [...g.querySelectorAll('.patro__item')]).filter(xs => xs.length > 1);
  let i = 0;
  setInterval(() => {
    for (const xs of grupos) {
      const a = xs[i % xs.length], b = xs[(i + 1) % xs.length];
      a.classList.remove('es-visible'); a.setAttribute('aria-hidden', 'true'); a.tabIndex = -1;
      b.classList.add('es-visible'); b.removeAttribute('aria-hidden'); b.removeAttribute('tabindex');
    }
    i++;
  }, 10000);
}

// Pestañas: Caribe · Centroamérica · México | Estados Unidos. La primera que se abre depende de la zona
// horaria del visitante (sin pedir permisos) y luego se recuerda su elección.
const RIESGO_OFICIAL_URL = (OBS_LOCAL || '/datos-lab/') + 'datos/v1/riesgo-usa-oficial.json';  // niveles SPC/WPC
let oficialActual = null;
const RIESGO_USA_URL = (OBS_LOCAL || '/datos-lab/') + 'datos/v1/riesgo-usa.json';
const TZ_USA = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Yakutat|Metlakatla|Menominee|Adak|Indiana|Kentucky|North_Dakota)|Pacific\/Honolulu)/;
let zonaTxt = n => n === 1 ? 'país' : 'países';
let zonaActual = 'caribe';
let fechasActual = [];
const RIESGO_TXT = { 1: 'Mínimo', 2: 'Leve', 3: 'Elevado', 4: 'Alto', 5: 'Muy alto', 6: 'Extremo' };
async function riesgo() {
  const ul = document.getElementById('ahora-paises');
  const tabs = [...document.querySelectorAll('.ahora__pestanas [role=tab]')];
  if (!ul) return;
  const cargar = url => fetch(url, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  // La PLS manual del equipo (artículos) quedó descartada (6 dic 2026): todo sale del Laboratorio.
  const [caribe, usa, oficial] = await Promise.all([cargar(RIESGO_URL), cargar(RIESGO_USA_URL), cargar(RIESGO_OFICIAL_URL)]);
  oficialActual = oficial;
  // «Actualizado hace X h» con la hora de los datos de la región visible.
  const sello = document.getElementById('ahora-actualizado');
  const marcarHora = zona => {
    const t = Date.parse((zona === 'usa' ? usa : caribe)?.generated_at || '');
    if (!sello || !t) { if (sello) sello.hidden = true; return; }
    const h = Math.max(0, Math.round((Date.now() - t) / 3600e3));
    sello.textContent = h < 1 ? 'Actualizado hace menos de 1 h' : `Actualizado hace ${h} h`;
    sello.hidden = false;
  };
  if (!caribe && !usa) { ul.hidden = true; document.querySelector('.ahora__pestanas')?.setAttribute('hidden', ''); return; }
  const datos = { caribe, usa };
  const salaDe = { caribe: p => SALA[p.division] || 'lluvia-observada.html', usa: () => 'fenomenos-usa.html' };
  const mostrar = zona => {
    if (!datos[zona]) zona = zona === 'usa' ? 'caribe' : 'usa';
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.zona === zona)));
    zonaActual = zona;
    fechasActual = datos[zona]?.fechas || [];
    zonaTxt = zona === 'usa' ? (n => n === 1 ? 'región' : 'regiones') : (n => n === 1 ? 'país' : 'países');
    renderizar(ul, datos[zona]?.paises || [], salaDe[zona]);
    marcarHora(zona);
  };
  tabs.forEach(t => t.addEventListener('click', () => { try { localStorage.setItem('ahora-zona', t.dataset.zona); } catch {} mostrar(t.dataset.zona); }));
  let inicial = null;
  try { inicial = localStorage.getItem('ahora-zona'); } catch {}
  if (!inicial) { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; inicial = TZ_USA.test(tz) ? 'usa' : 'caribe'; }
  mostrar(inicial);
}

riesgo();  // las tarjetas de perspectiva y sismos se quitaron de la portada (6 dic 2026)
