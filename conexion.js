/* Conexión de la página con la hoja de Google de su dueña.
   Aquí no hay datos ni claves: la dirección y la clave se guardan solo en cada dispositivo. */
window.base = (() => {
  const leeL = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
  const ponL = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } };
  const CON = 'mg.con', DAT = 'mg.datos', COLA = 'mg.cola', VISTO = 'mg.enlace';
  const $ = i => document.getElementById(i);
  const cel = matchMedia('(pointer:coarse)').matches;
  const instalada = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
  let con = leeL(CON, null), datos = leeL(DAT, {}), fresco = false, ocupado = false, otra = false, reintento = 0, abrir = null, abierta = false;
  const oyentes = [];

  /* ---------- datos ---------- */
  const cola = () => leeL(COLA, []);
  const conCola = d => { const r = { ...d }; for (const q of cola()) { if (q.o) r[q.r] = q.o; else delete r[q.r] } return r };
  const emite = () => oyentes.forEach(f => f());
  function cambia(r, o) {
    const q = { n: crypto.randomUUID(), r, o };
    if (!ponL(COLA, [...cola(), q])) return Promise.reject(new Error('sin espacio'));
    datos = conCola(datos); ponL(DAT, datos); emite(); sincroniza();
    return Promise.resolve();
  }
  const db = {
    doc: r => ({ set: o => cambia(r, o), delete: () => cambia(r, null) }),
    collection: c => ({
      onSnapshot(f) {
        const g = () => {
          const docs = Object.keys(datos).filter(k => k.startsWith(c + '/')).map(k => ({ id: k.slice(c.length + 1), data: () => JSON.parse(JSON.stringify(datos[k])) }));
          f({ docs, empty: !docs.length, metadata: { fromCache: !fresco } });
        };
        oyentes.push(g); g();
      }
    })
  };

  async function pide(accion, extra, c = con) {
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), 40000);
    try {
      /* text/plain: así el navegador no hace una consulta previa que Apps Script no contesta */
      const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave: c.clave, accion, ...extra }), signal: corta.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      return JSON.parse(await r.text());
    } finally { clearTimeout(t) }
  }
  function barra(t) { const e = $('sube'); e.textContent = t; e.hidden = !t }

  async function sincroniza() {
    if (!con) return;
    if (ocupado) { otra = true; return }
    ocupado = true; otra = false; clearTimeout(reintento);
    const van = cola(), lento = setTimeout(() => van.length && barra('Guardando en tu hoja…'), 5000);
    let r = null;
    try { r = await pide(van.length ? 'guardar' : 'leer', van.length ? { ops: van.map(({ r, o }) => ({ r, o })) } : {}) } catch { }
    clearTimeout(lento); ocupado = false;
    if (r?.ok) {
      const ya = new Set(van.map(q => q.n)); ponL(COLA, cola().filter(q => !ya.has(q.n)));
      const antes = JSON.stringify(datos), eraFresco = fresco;
      datos = conCola(r.datos); ponL(DAT, datos); fresco = true; barra('');
      if (!Object.keys(datos).length && !leeL('mg.cero', 0)) return panelVacia();
      if (!eraFresco || JSON.stringify(datos) !== antes) emite();
      if (cola().length || otra) sincroniza();
    } else if (r?.clave) {
      barra(''); panelConecta('Tu clave cambió. Conecta otra vez esta página.');
    } else {
      const n = cola().length;
      barra(r?.error ? 'Tu hoja contestó: ' + r.error : n ? `Sin conexión con tu hoja. ${n === 1 ? 'Hay 1 cambio guardado' : `Hay ${n} cambios guardados`} en este dispositivo; se suben solos.` : 'Sin conexión con tu hoja. Ves lo último que se guardó aquí.');
      reintento = setTimeout(sincroniza, 15000);
    }
  }
  addEventListener('online', sincroniza);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && abierta) sincroniza() });

  /* ---------- pantallas de conexión ---------- */
  function panel(h) { const e = $('con'); e.innerHTML = `<div class="caja">${h}</div>`; e.hidden = false; document.body.style.overflow = 'hidden'; e.scrollTop = 0 }
  function entra() {
    $('con').hidden = true; $('con').innerHTML = ''; document.body.style.overflow = '';
    if (/^#u=/.test(location.hash)) history.replaceState(null, '', '#inicio');
    if (!abierta) { abierta = true; abrir() } else emite();
    sincroniza();
  }
  const valida = u => /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(u);
  const enlace = () => location.origin + location.pathname + '#u=' + encodeURIComponent(con.url) + '&k=' + encodeURIComponent(con.clave);
  function usa(c) {
    if (con && con.url !== c.url) { ponL(DAT, null); ponL(COLA, null); ponL('mg.cero', null); datos = {}; fresco = false }
    con = c; return ponL(CON, c);
  }
  function panelConecta(aviso = '') {
    panel(`<h2>Conecta tu página</h2><p>En tu hoja de Google abre el menú <b>Mis gastos</b> y elige <b>Conectar mi página</b>. También puedes escribir aquí los datos.</p>
      <p class="mal" id="c-mal" role="alert" ${aviso ? '' : 'hidden'}></p>
      <form id="c-f"><label for="c-u">Dirección de la aplicación web<input id="c-u" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/…/exec"></label>
      <label for="c-k">Clave secreta<input id="c-k" type="password" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn" id="c-b">Conectar</button></form>`);
    const mal = t => { $('c-mal').textContent = t; $('c-mal').hidden = !t };
    mal(aviso); if (con) $('c-u').value = con.url;
    $('c-f').addEventListener('submit', async e => {
      e.preventDefault();
      const c = { url: $('c-u').value.trim(), clave: $('c-k').value.trim().toUpperCase() };
      if (!valida(c.url)) return mal('La dirección debe empezar con https://script.google.com y terminar en /exec.');
      if (!c.clave) return mal('Escribe tu clave.');
      $('c-b').disabled = true; $('c-b').textContent = 'Conectando…';
      let r = null; try { r = await pide('leer', {}, c) } catch { }
      if (r?.ok) { usa(c); return cel ? entra() : panelCel() }
      $('c-b').disabled = false; $('c-b').textContent = 'Conectar';
      mal(r?.clave ? 'Esa clave no es correcta.' : 'No se pudo conectar. Revisa la dirección y tu internet.');
    });
  }
  const traeQR = () => window.qrcode ? Promise.resolve() : new Promise((si, no) => {
    const e = document.createElement('script');
    e.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; e.integrity = 'sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k'; e.crossOrigin = 'anonymous';
    e.onload = si; e.onerror = no; document.head.append(e);
  });
  async function panelCel() {
    try { await traeQR() } catch { return abierta ? barra('No se pudo crear el código. Revisa tu internet.') : entra() }
    const q = qrcode(0, 'M'); q.addData(enlace()); q.make();
    panel(`<h2>Ábrela en tu celular</h2><p>Apunta la cámara de tu celular a este código y toca el aviso.</p><div class="qr">${q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}</div>
      <p class="soft">Este código abre tus datos. No lo compartas ni le tomes captura.</p><button class="btn" id="c-s">Usarla en esta computadora</button><button class="link" id="c-d">Desconectar este dispositivo</button>`);
    $('c-s').onclick = entra;
    $('c-d').onclick = () => {
      if ($('c-d').dataset.si) { for (const k of [CON, DAT, COLA, VISTO, 'mg.cero']) ponL(k, null); location.replace(location.pathname); return }
      $('c-d').dataset.si = 1; const n = cola().length;
      $('c-d').textContent = n ? `Hay ${n} sin subir y se perderían. Toca otra vez para desconectar` : 'Toca otra vez para desconectar. Tus datos siguen en tu hoja';
    };
  }
  /* En iPhone el icono guarda la dirección que está abierta: por eso el enlace se queda puesto hasta tocar el botón */
  function panelIcono() {
    panel(`<h2>Ponla como app</h2><ol><li>Toca <b>Compartir</b>, el cuadrito con la flecha hacia arriba.</li><li>Elige <b>Agregar a pantalla de inicio</b>.</li><li>Toca <b>Agregar</b> y ábrela desde el icono.</li></ol><button class="btn" id="c-s">Seguir aquí por ahora</button>`);
    $('c-s').onclick = entra;
  }
  function panelVacia() {
    panel(`<h2>Tu hoja está vacía</h2><p>Pega aquí la copia de tus datos. Solo se hace una vez.</p><p class="mal" id="c-mal" role="alert" hidden></p>
      <label for="c-t">Copia de tus datos<textarea id="c-t" rows="6" autocomplete="off" spellcheck="false"></textarea></label><button class="btn" id="c-i">Pasar mis datos</button><button class="link" id="c-c">Empezar desde cero</button>`);
    const mal = t => { $('c-mal').textContent = t; $('c-mal').hidden = !t };
    $('c-c').onclick = () => { ponL('mg.cero', 1); entra() };
    $('c-i').onclick = async () => {
      let d; try { d = JSON.parse($('c-t').value) } catch { return mal('Esa copia está incompleta. Cópiala otra vez completa.') }
      $('c-i').disabled = true; let r = null; try { r = await pide('importar', { datos: d }) } catch { }
      $('c-i').disabled = false;
      if (!r?.ok) return mal(r?.error || 'No se pudo. Revisa tu internet y vuelve a intentar.');
      entra();
    };
  }

  /* ---------- arranque ---------- */
  function listo(f) {
    abrir = f;
    const h = location.hash;
    if (/^#u=/.test(h)) {
      const p = new URLSearchParams(h.slice(1)), c = { url: p.get('u') || '', clave: (p.get('k') || '').toUpperCase() };
      const nuevo = leeL(VISTO, '') !== h;
      const sigue = () => { usa(c); ponL(VISTO, h); instalada ? entra() : cel ? panelIcono() : panelCel() };
      if (!valida(c.url) || !c.clave) return con ? entra() : panelConecta('Ese enlace está incompleto.');
      if (con && !nuevo) return instalada ? entra() : cel ? panelIcono() : panelCel();
      if (con && con.url !== c.url) {
        panel('<h2>¿Cambiar de hoja?</h2><p>Este dispositivo ya está conectado a otra hoja. Cámbialo solo si tú abriste este enlace desde tu hoja.</p><button class="btn" id="c-s">Seguir con la que tengo</button><button class="link" id="c-x">Cambiar a esta</button>');
        $('c-s').onclick = entra; $('c-x').onclick = sigue; return;
      }
      return sigue();
    }
    con ? entra() : panelConecta();
  }
  document.addEventListener('click', e => { if (e.target.closest?.('[data-con]')) panelCel() });
  return { listo, abre: () => db };
})();
