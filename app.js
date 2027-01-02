/* AyuNova - pantallas. La lógica está en engine.js. Datos solo en este dispositivo (localStorage + IndexedDB). */
(function () {
  'use strict';
  const E = window.Engine, H = E.H, DAY = E.DAY, APP_VERSION = '1.6.1';
  const KEY = 'ayunova:data', KEY_LIB = 'ayunova:premios', KEY_UNDO = 'ayunova:antes-restaurar', KEY_PIN = 'ayunova:pin', KEY_WAIT = 'ayunova:pin-espera', KEY_BAD = 'ayunova:danado:';
  const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const now = () => Date.now();
  const $ = s => document.querySelector(s);
  const pad = n => String(Math.floor(n)).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtHMS = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 3600) + ':' + pad(s % 3600 / 60) + ':' + pad(s % 60); };
  const fmtHM = ms => { const m = Math.max(0, Math.floor(ms / 60000)); return Math.floor(m / 60) + ':' + pad(m % 60); };
  const fmtDT = ts => new Date(ts).toLocaleString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const fmtD = ts => new Date(ts).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
  const toInput = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fromInput = v => { const t = new Date(v).getTime(); return isNaN(t) ? null : t; };
  /* selector propio día/mes/año + hora 00-23 + minutos (no depende del formato 12 h del teléfono) */
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dtField = (id, v, dateOnly) => {
    const d = new Date(v.length === 10 ? v + 'T00:00' : v), y0 = new Date().getFullYear();
    const opt = (a, b, sel, f) => { let o = ''; for (let i = a; i <= b; i++) o += `<option value="${i}"${i === sel ? ' selected' : ''}>${f ? f(i) : pad(i)}</option>`; return o; };
    const sel = (k, a, b, cur, f, lab) => `<select id="${id}_${k}" aria-label="${lab}">${opt(a, b, cur, f)}</select>`;
    return `<div class="dtf" id="${id}"><div class="row nw">${sel('d', 1, 31, d.getDate(), String, 'Día')}${sel('m', 1, 12, d.getMonth() + 1, i => MESES[i - 1].slice(0, 3), 'Mes')}${sel('y', y0 - 1, y0 + 2, d.getFullYear(), String, 'Año')}</div>`
      + (dateOnly ? '' : `<div class="row nw" style="margin-top:6px"><span class="muted">Hora</span><input type="time" id="${id}_t" value="${pad(d.getHours())}:${pad(d.getMinutes())}" aria-label="Hora" class="tm"></div>`) + '</div>';
  };
  /* fecha de nacimiento: se escribe a mano como dd/mm/aaaa (las barras se ponen solas) */
  const nacField = (id, v) => `<input id="${id}" class="fld" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd/mm/aaaa" value="${window.CLM ? CLM.fechaTxt(v) : ''}">`;
  const nacRead = id => { const t = (document.getElementById(id) || {}).value || ''; const f = t.trim() ? CLM.parseFecha(t) : null; return { txt: t.trim(), iso: f }; };
  function nacAuto() { // se guarda apenas se escribe una fecha válida (no hace falta apretar Guardar)
    const r = nacRead('nac'); if (!r.txt) return;
    if (!r.iso) return toast('Escribe la fecha así: 14/01/1977');
    const e = E.ageFromBirth(r.iso); if (e == null || e < 8 || e > 120) return toast('Con esa fecha la edad queda fuera de 8 a 120 años.');
    D.profile.nac = r.iso; D.profile.edad = e; if (cmOk()) CLM.setPersona('ayunova', { nac: r.iso }); save();
    const ro = document.getElementById('edadro'); if (ro) ro.textContent = e + ' años 🔒'; const st = document.getElementById('nacst'); if (st && cmOk()) st.textContent = CLM.estadoNac('ayunova');
    toast(e < E.ADULT ? 'Fecha guardada. Menores de 18: ayunos de máximo ' + E.MINOR_MAX + ' h.' : 'Fecha de nacimiento guardada y compartida.');
  }
  const dtGet = (id, dateOnly) => {
    const g = k => { const e = document.getElementById(id + '_' + k); return e ? parseInt(e.value, 10) : 0; };
    const y = g('y'), m = g('m'), dm = new Date(y, m, 0).getDate(), d = Math.min(g('d'), dm);
    const ds = y + '-' + pad(m) + '-' + pad(d);
    if (dateOnly) return ds;
    const te = document.getElementById(id + '_t'), tv = te && /^\d{2}:\d{2}/.test(te.value) ? te.value.slice(0, 5) : null;
    if (tv == null) return ''; // sin hora no se adivina 00:00: queda inválido y se pide la hora
    return ds + 'T' + tv;
  };
  const dtSet = (id, v) => {
    const d = new Date(v), set = (k, n) => { const e = document.getElementById(id + '_' + k); if (e) e.value = String(n); };
    set('d', d.getDate()); set('m', d.getMonth() + 1); set('y', d.getFullYear()); set('t', pad(d.getHours()) + ':' + pad(d.getMinutes()));
  };
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  /* Edad y ayunos largos: mensaje de bloqueo y aviso de salud antes de 24 h o más */
  function lockMsg(h, u) {
    if (u.minor) return 'Menores de 18 años: máximo ' + E.MINOR_MAX + ' h. Consulta a tu médico.';
    if (h > 24 && u.needAge) return 'Para ' + h + ' h anota tu edad (18 o más) en Datos.';
    return h === 36 ? 'Se desbloquea al completar un ayuno de 24 h al 100%.' : h === 48 ? 'Se desbloquea al completar un ayuno de 36 h al 100%.' : 'Aún bloqueado. Máximo por ahora: ' + u.maxHours + ' h.';
  }
  const longOk = h => h < 24 || confirm('⚕ Ayunar ' + h + ' h o más puede causar mareos, baja de azúcar o deshidratación. No lo hagas si tomas medicamentos, tienes diabetes u otra condición, estás embarazada, en lactancia o tuviste un trastorno alimentario. Toma agua y detente si te sientes mal. ¿Continuar?');

  /* ---------- datos ---------- */
  let D, badRaw = null, badCopied = false;
  // Si los datos guardados están dañados no se pierden: se copian aparte, se avisa y se ofrece descargarlos.
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) { D = E.defaultData(now()); return; }
    try { D = E.migrate(JSON.parse(raw), now()); }
    catch (e) {
      badRaw = raw; D = E.defaultData(now());
      try { localStorage.setItem(KEY_BAD + now(), raw); badCopied = true; } catch (e2) { badCopied = false; }
    }
  }
  function save() {
    if (badRaw && !badCopied) return; // no pisar datos dañados que no se pudieron copiar: primero hay que descargarlos
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('No se pudo guardar: el almacenamiento está lleno.'); }
  }
  const lsKeys = () => { const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); return k; };
  function getJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function download(blob, name) { const url = URL.createObjectURL(blob), l = document.createElement('a'); l.href = url; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
  load();

  /* ---------- cifrado (PIN y respaldo protegido) ---------- */
  const hasCrypto = !!(window.crypto && crypto.subtle && window.isSecureContext !== false);
  function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const pwKey = (pw, usage) => crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, usage);
  async function pinHash(pin, salt, iter) { return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await pwKey(pin, ['deriveBits']), 256)); }
  async function aesKey(pw, salt, iter) { return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await pwKey(pw, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  const getPin = () => hasCrypto ? getJSON(KEY_PIN) : null;
  async function setPin(pin) { const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 150000; localStorage.setItem(KEY_PIN, JSON.stringify({ salt: b64(salt), iter, hash: await pinHash(pin, salt, iter) })); }
  async function checkPin(pin) { const p = getPin(); return !p || (await pinHash(pin, unb64(p.salt), p.iter)) === p.hash; }
  async function encryptText(text, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 250000;
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(pw, salt, iter), new TextEncoder().encode(text));
    return { app: 'AyuNova', cifrado: 1, alg: 'AES-GCM 256 + PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), datos: b64(ct) };
  }
  async function decryptJSON(j, pw) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, await aesKey(pw, unb64(j.salt), j.iter), unb64(j.datos));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  let lib = null; // biblioteca de premios
  function loadLib() {
    try { lib = JSON.parse(localStorage.getItem(KEY_LIB) || 'null'); } catch (e) { lib = null; }
    fetch('premios.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
      if (j && Array.isArray(j.premios)) { lib = j; try { localStorage.setItem(KEY_LIB, JSON.stringify(j)); } catch (e) {} if (tab === 'premios' || tab === 'inicio') render(); }
    }).catch(() => {});
  }

  /* ---------- IndexedDB (sonido propio) ---------- */
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('ayunova-db', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbGet = k => idb().then(db => new Promise((res, rej) => { const q = db.transaction('files').objectStore('files').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
  const idbSet = (k, v) => idb().then(db => new Promise((res, rej) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }));
  const idbDel = k => idb().then(db => new Promise((res) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').delete(k); t.oncomplete = res; }));

  /* ---------- sonido ---------- */
  let ac = null;
  function ctx() { if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
  document.addEventListener('pointerdown', () => ctx(), { once: true });
  function tone(c, f, t0, dur, vol, type, attack) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (attack || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  async function playSound(opts) {
    const s = Object.assign({}, D.settings, opts || {}), vol = Math.max(0, Math.min(100, s.volume)) / 100;
    if (s.useCustom) {
      try {
        const blob = await idbGet('sound');
        if (blob) { const a = new Audio(URL.createObjectURL(blob)); a.volume = vol; await a.play(); return; }
      } catch (e) { toast('No se pudo reproducir tu sonido; se usa el de la app.'); }
    }
    const c = ctx(); if (!c) return; const t = c.currentTime, v = vol * 0.6;
    if (s.tone === 'pulso') [0, .3, .6].forEach(o => tone(c, 740, t + o, .18, v, 'triangle', .01));
    else if (s.tone === 'suave') { tone(c, 523, t, 1.4, v, 'sine', .4); tone(c, 659, t + .6, 1.6, v, 'sine', .4); }
    else [880, 1320, 1760].forEach((f, i) => tone(c, f, t, 2 - i * .4, v / (i + 1), 'sine', .005)); // campana
  }

  /* ---------- alertas ---------- */
  let banners = [];
  // Aviso corto en rojo (junto a la «i»): sale del estado real, así desaparece solo al iniciar o terminar el ayuno.
  function alertWord(st) {
    if (st.phase === 'fasting' && st.overdue) return 'Terminar ayuno';
    if (st.phase === 'eating' && st.manual && now() >= st.nextStartTs) return 'Iniciar ayuno';
    return '';
  }
  let chipLast = null;
  function renderAlertChip() {
    const el = $('#hdrAlert'); if (!el) return;
    const w = locked || !D.settings.alertBanner ? '' : alertWord(E.status(D, now()));
    if (w === chipLast) return; chipLast = w;
    el.innerHTML = w ? `<button class="alertchip" data-act="goto" data-tab="ayuno">🚩 ${w}</button>` : '';
  }
  function fireAlert(ev) {
    const msg = ev.type === 'remind' ? ['¿Iniciamos tu ayuno?', 'Ya pasaron las horas de comida. Entra a Ayuno y toca «Iniciar ayuno» con la hora real.'] : ev.type === 'start' ? ['Hora de iniciar tu ayuno', 'Empieza tu ayuno de ' + D.cur.hours + ' h. ¡Tú puedes!'] : ['Terminó tu ayuno', 'Ya puedes comer. Entra a Ayuno y toca «Terminar ayuno» para confirmar.'];
    renderAlertChip();
    if (D.settings.alertSound) playSound();
    if (D.settings.notif && 'Notification' in window && Notification.permission === 'granted') showNote(msg[0], msg[1], ev.key);
  }
  function showNote(title, body, tag, extra) {
    const o = Object.assign({ body, icon: 'icon-192.png', tag, vibrate: [200, 100, 200] }, extra || {});
    if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(r => r.showNotification(title, o)).catch(() => { try { new Notification(title, o); } catch (e) {} });
    else try { new Notification(title, o); } catch (e) {}
  }
  // Mejor esfuerzo: avisos programados con la app cerrada (solo si el navegador lo permite; hoy casi ninguno).
  function scheduleSystem() {
    if (!D.settings.notif || !('Notification' in window) || Notification.permission !== 'granted' || !('TimestampTrigger' in window) || !D.cur) return;
    const c = D.cur, t = c.phase === 'fasting' ? E.plannedEnd(c) : c.nextStartTs;
    if (t <= now()) return;
    const title = c.phase === 'fasting' ? 'Terminó tu ayuno' : c.manual ? '¿Iniciamos tu ayuno?' : 'Hora de iniciar tu ayuno';
    navigator.serviceWorker.ready.then(r => r.showNotification(title, { tag: 'ayunova-prog', icon: 'icon-192.png', showTrigger: new window.TimestampTrigger(t) })).catch(() => {});
  }
  function renderBanners() {
    const el = $('#banners'); let h = banners.map((b, i) => `<div class="banner alert" role="alert">🚩<div style="flex:1"><b>${esc(b.t)}</b>${esc(b.b)}</div><button data-act="closeBanner" data-i="${i}">OK</button></div>`).join('');
    if (badRaw) h += `<div class="banner alert" role="alert">⚠️<div style="flex:1"><b>Tus datos guardados estaban dañados</b>${badCopied ? 'Se guardó una copia aparte. ' : 'No se pudo copiar: descárgalos antes de seguir. '}Descarga la copia y restaura tu último respaldo en Datos.</div><button data-act="dlBad">Descargar</button>${badCopied ? '<button data-act="okBad">OK</button>' : ''}</div>`;
    const since = now() - (D.lastBackup || D.createdTs);
    if (since >= 6 * DAY) h += `<div class="banner info">💾<div style="flex:1"><b>Respaldo pendiente</b>Han pasado ${Math.floor(since / DAY)} días sin respaldar tus datos.</div><button data-act="goto" data-tab="datos">Ir</button></div>`;
    el.innerHTML = h;
  }

  /* ---------- navegación ---------- */
  const TABS = [['inicio', '🏠', 'Inicio'], ['plan', '📅', 'Plan'], ['ayuno', '⏱️', 'Ayuno'], ['horas', '📊', 'Horas'], ['peso', '⚖️', 'Peso'], ['premios', '🎁', 'Premios'], ['datos', '⚙️', 'Datos']];
  let tab = 'inicio', editPlan = null, pesoRange = 30, locked = false;
  function renderNav() { $('#nav').innerHTML = TABS.map(t => `<button data-act="goto" data-tab="${t[0]}" class="${tab === t[0] ? 'sel' : ''}" aria-label="${t[2]}"><span>${t[1]}</span>${t[2]}</button>`).join(''); }
  function render() {
    document.documentElement.dataset.theme = D.settings.theme;
    if (locked) { $('#view').innerHTML = ''; return renderLock(); }
    renderNav(); renderBanners(); chipLast = null; renderAlertChip();
    const v = $('#view'); v.innerHTML = ({ inicio: vInicio, plan: vPlan, ayuno: vAyuno, horas: vHoras, peso: vPeso, premios: vPremios, datos: vDatos })[tab]();
    if (tab === 'plan') refreshPlanLive();
    live();
  }
  /* ---------- ayuda (botón i) ---------- */
  const HELP = {
    inicio: 'Ves la frase del día, el estado de tu ayuno y tu avance de la semana. «Elegir ayuno» pone las mismas horas todos los días.',
    plan: 'Define para cada día la hora de inicio y cuántas horas ayunas. El fin se calcula solo. Toca ✏ Editar para cambiarlo. «Ayuno progresivo» sube 1 o 2 días cada semana.',
    ayuno: 'El reloj muestra cuánto llevas y cuánto falta. Si te pasas aparece una bandera roja: toca «Terminar ayuno» e indica la hora real. «ⓘ Etapas» explica cada fase.',
    horas: 'Barras de tus horas reales de ayuno: un solo gráfico con selector: semanas del mes, 6 o 12 meses. Verde = cumpliste la meta, naranja = no. Toca una barra para ver el detalle.',
    peso: 'Anota peso, cintura y cadera (basta con una). Se comparten con Mi rutina y Calorías en este teléfono. El IMC usa tu altura (en Datos). ✏ corrige un registro y ✕ lo borra.',
    premios: 'Cada semana que cumples el 100% de tus horas ganas 1 premio. Elige una categoría y canjéalo; los que no uses se acumulan.',
    datos: 'Tu altura, alertas, sonido, PIN opcional, respaldo y apariencia. Respalda cada semana: tus datos solo viven en este teléfono.'
  };
  function helpModal() {
    const name = (TABS.find(t => t[0] === tab) || [])[2] || '';
    modal(`<h2>ⓘ ${esc(name)}</h2><p>${esc(HELP[tab] || '')}</p>
      <h3>Sobre AyuNova</h3><p class="muted">Versión ${APP_VERSION} · formato de datos v${E.VERSION}. Tus datos (ayunos, peso, medidas) se guardan solo en este dispositivo y no se envían a ningún servidor. Solo se descarga la lista de premios. <a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>.</p>
      <p class="muted">⚕ El ayuno no es adecuado para todas las personas. Consulta a tu médico, sobre todo si tomas medicamentos, tienes una condición de salud, estás embarazada o en lactancia, o tuviste un trastorno alimentario. No recomendado para menores de 18 años: para ellos el máximo es ${E.MINOR_MAX} h. Etapas basadas en Healthline y Mindbodygreen (aproximadas).</p>
      <button class="fld primary" data-act="closeModal">Entendido</button>`);
  }

  /* ---------- bloqueo con PIN (opcional) ---------- */
  let pinBuf = '', hiddenAt = 0;
  function lockNow() { if (!getPin()) return; locked = true; pinBuf = ''; closeModal(); render(); }
  function renderLock(msg) {
    const el = $('#lock'); el.hidden = false;
    const n = Math.max(4, pinBuf.length);
    el.innerHTML = `<div class="lockbox"><div class="brand">AyuNova</div><p>🔒 Ingresa tu PIN</p><div class="dots" aria-live="polite">${Array.from({ length: n }, (_, i) => i < pinBuf.length ? '●' : '○').join(' ')}</div>
      <p class="muted lockmsg">${esc(msg || '')}</p><div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-act="pk" data-k="${k}">${k}</button>`).join('')}<button data-act="pkDel" aria-label="Borrar">⌫</button><button data-act="pk" data-k="0">0</button><button class="primary" data-act="pkOk" aria-label="Entrar">OK</button></div>
      <button class="link" data-act="pkForgot">Olvidé mi PIN</button></div>`;
  }
  async function tryPin() {
    const wait = +(localStorage.getItem(KEY_WAIT) || 0);
    if (now() < wait) { pinBuf = ''; return renderLock('Demasiados intentos. Espera ' + Math.ceil((wait - now()) / 1000) + ' s.'); }
    if (pinBuf.length < 4) return renderLock('El PIN tiene de 4 a 6 números.');
    const ok = await checkPin(pinBuf); pinBuf = '';
    if (ok) { localStorage.removeItem('ayunova:pin-fallos'); locked = false; $('#lock').hidden = true; $('#lock').innerHTML = ''; return render(); }
    const fails = +(localStorage.getItem('ayunova:pin-fallos') || 0) + 1; localStorage.setItem('ayunova:pin-fallos', fails);
    if (fails >= 5) localStorage.setItem(KEY_WAIT, now() + 30000 * (fails - 4));
    renderLock(fails >= 5 ? 'PIN incorrecto. Espera ' + 30 * (fails - 4) + ' s.' : 'PIN incorrecto.');
  }
  function pinModal(change) {
    modal(`<h2>${change ? 'Cambiar' : 'Activar'} PIN</h2><p class="muted">Elige un PIN de 4 a 6 números. Anótalo en un lugar seguro: si lo olvidas, solo podrás borrar los datos y restaurar un respaldo.</p>
      <label for="pin1">Nuevo PIN</label><input type="password" id="pin1" inputmode="numeric" maxlength="6" autocomplete="new-password" class="fld">
      <label for="pin2">Repite el PIN</label><input type="password" id="pin2" inputmode="numeric" maxlength="6" autocomplete="new-password" class="fld">
      <div class="row" style="margin-top:12px"><button class="primary" data-act="pinSave">Guardar PIN</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function wipeAll() { lsKeys().filter(k => k && k.startsWith('ayunova:') && k !== KEY_LIB).forEach(k => localStorage.removeItem(k)); idbDel('sound').catch(() => {}); badRaw = null; load(); hasCustom = false; tab = 'inicio'; }

  function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3500); }
  function modal(html) { const m = $('#modal'); m.className = 'modal'; m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }

  /* ---------- anillo con silueta ---------- */
  const BODY = 'M50 34 Q66 34 74 44 L86 98 L76 101 L66 66 L66 192 L54 192 L50 118 L46 192 L34 192 L34 66 L24 101 L14 98 L26 44 Q34 34 50 34 Z';
  function ringSVG(st) {
    const R = 140, C = 2 * Math.PI * R, p = st.progress || 0, red = st.overdue, col = red ? 'var(--red)' : 'var(--green)';
    const fill = red ? '#d33a2c' : '#3f9d66';
    const fast = st.phase === 'fasting';
    const L = fast ? [['faltan para', 'comer'], st.overdue ? '0:00:00' : fmtHMS(st.leftMs)] : [['faltan para', 'iniciar ayuno'], fmtHMS(st.leftMs)];
    const Rr = fast ? [['llevas', 'de ayuno'], fmtHMS(st.doneMs)] : [['llevas', 'comiendo'], fmtHMS(st.doneMs)];
    const over = st.overdue ? `<text x="150" y="82" text-anchor="middle" font-size="22">🚩</text>` : '';
    return `<svg viewBox="0 0 300 300" role="img" aria-label="Reloj de ayuno">
      <circle cx="150" cy="150" r="${R}" fill="none" stroke="var(--line)" stroke-width="12"/>
      <circle cx="150" cy="150" r="${R}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 150 150)"/>
      <circle cx="150" cy="150" r="128" fill="#faebd7"/>
      <svg x="118" y="88" width="64" height="128" viewBox="0 0 100 200">
        <defs><clipPath id="cp"><rect x="0" y="${(200 * (1 - p)).toFixed(1)}" width="100" height="${(200 * p).toFixed(1)}"/></clipPath></defs>
        <circle cx="50" cy="16" r="15" fill="none" stroke="#b9a98f" stroke-width="3"/><path d="${BODY}" fill="none" stroke="#b9a98f" stroke-width="3" stroke-linejoin="round"/>
        <g clip-path="url(#cp)"><circle cx="50" cy="16" r="15" fill="${fill}"/><path d="${BODY}" fill="${fill}"/></g>
      </svg>
      <g fill="#3a2f22" text-anchor="middle"><text x="70" y="116" font-size="11">${L[0][0]}</text><text x="70" y="129" font-size="11">${L[0][1]}</text><text x="70" y="154" font-size="17" font-weight="700" fill="${red ? '#b3261e' : '#3a2f22'}">${L[1]}</text>
      <text x="230" y="116" font-size="11">${Rr[0][0]}</text><text x="230" y="129" font-size="11">${Rr[0][1]}</text><text x="230" y="154" font-size="17" font-weight="700">${Rr[1]}</text></g>${over}</svg>`;
  }
  const planRef = st => { const d = D.plan.days[E.dayIdx(st.nextStartTs)]; return d ? 'Tu plan: ' + pad(d.h) + ':' + pad(d.m) + ' (referencia)' : ''; };
  const eatLeft = st => { const m = Math.max(0, Math.round(st.leftMs / 60000)); return 'Puedes comer hasta las ' + new Date(st.nextStartTs).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) + ' (te quedan ' + Math.floor(m / 60) + ' h ' + m % 60 + ' min)'; };
  function stateText(st) {
    if (st.phase === 'none') return '';
    if (st.phase === 'fasting') return st.overdue ? '🚩 Terminar ayuno' : '🟢 Ayunando';
    if (st.phase === 'eating' && st.manual && now() >= st.nextStartTs) return '🚩 Iniciar ayuno';
    return '🍽️ Ventana de comida' + (st.manual && st.leftMs > 0 && st.leftMs < 24 * 3600000 ? ' · ' + eatLeft(st) : '');
  }
  function ringMsg(st) {
    if (alertWord(st)) return '';
    if (st.phase === 'eating' && st.manual) return 'Terminaste tu ayuno. Cuando dejes de comer, toca «Iniciar ayuno» e indica desde qué hora ayunas.';
    if (st.phase === 'eating') return 'Ventana de comida: elige comida real, come con calma y toma agua.';
    if (st.overdue) return 'Ya cumpliste tu ayuno. ¡Gran trabajo! Toca «Terminar ayuno» e indica a qué hora comiste.';
    return E.STAGES[st.stage].msg;
  }

  /* ---------- INICIO ---------- */
  function vInicio() {
    const st = E.status(D, now()), u = E.unlocks(D), wp = E.weekProgress(D, now());
    const fr = lib && E.daily(lib.frases, now(), 1), da = lib && E.daily(lib.datos, now(), 2);
    const sel = D.plan.days.every(x => x.hours === D.plan.days[0].hours) ? D.plan.days[0].hours : null;
    const pct = wp.goal ? Math.min(100, Math.round(wp.done / wp.goal * 100)) : 0;
    let estado;
    if (st.phase === 'none') estado = `<p>Aún no has empezado un ayuno.</p><button class="primary fld" data-act="startFirst">Comenzar mi primer ayuno</button>`;
    else if (st.phase === 'fasting') estado = `<div class="status ${alertWord(st) ? 'red' : ''}">${stateText(st)}</div><p class="muted" style="text-align:center">${st.overdue ? 'Terminaba ' : 'Termina '}${fmtDT(st.endTs)}</p><button class="primary fld" data-act="goto" data-tab="ayuno">Ver mi reloj</button>`;
    else estado = `<div class="status ${alertWord(st) ? 'red' : ''}">${stateText(st)}</div><p class="muted" style="text-align:center">${st.manual ? 'Tu ayuno toca ' : 'Tu próximo ayuno empieza '}${fmtDT(st.nextStartTs)} (${st.nextHours} h)${st.manual ? '<br>' + planRef(st) : ''}</p>${st.manual ? '<button class="primary fld" data-act="startFirst">Iniciar ayuno</button>' : ''}<button class="${st.manual ? '' : 'primary '}fld" data-act="goto" data-tab="ayuno">Ver mi reloj</button>`;
    return `<div class="card"><div class="muted">Frase del día</div><div class="big">${fr ? '“' + esc(fr.texto) + '”' : '…'}</div></div>
    ${da ? `<div class="card"><div class="muted">Para saber</div><h3 style="margin-top:2px">${esc(da.titulo)}</h3><div>${esc(da.texto)}</div></div>` : ''}
    <div class="card"><h2>Estado</h2>${estado}</div>
    <div class="card"><h2>Elegir ayuno (todos los días)</h2><div class="presets">${[12, 14, 16, 18, 20, 24, 36, 48].map(h => {
      const lock = (h === 36 && !u.u36) || (h === 48 && !u.u48) || h > u.maxHours; return `<button data-act="preset" data-h="${h}" class="${sel === h ? 'sel' : ''}" ${lock ? 'aria-disabled="true" style="opacity:.5"' : ''}>${lock ? '🔒' : ''}${h} h</button>`;
    }).join('')}</div><p class="muted">${u.minor ? 'Menores de 18 años: máximo ' + E.MINOR_MAX + ' h por ayuno. ' : '36 h se abre al completar un ayuno de 24 h al 100%; 48 h al completar uno de 36 h al 100% (requiere edad 18+ en Datos). '}Puedes ajustar cada día en <b>Plan</b>.</p></div>
    <div class="card"><h2>Meta de la semana</h2><div class="row" style="justify-content:space-between"><b>${Math.floor(wp.done)} h de ${wp.goal} h</b><span class="muted">${pct}%</span></div><div class="bar"><i style="width:${pct}%"></i></div>
    ${E.progOn(D) ? `<p class="muted">⬆ Ayuno progresivo esta semana: ${D.plan.prog.days.map(i => DAYS[i] + ' ' + E.hoursFor(D, i, now()) + ' h (+' + E.progExtra(D, i, now()) + ')').join(' · ')}</p>` : ''}
    <p class="muted">Cumple el 100% de tus horas de la semana y ganas 1 premio 🎁 (tienes ${E.prizesAvailable(D)}).</p></div>`;
  }

  /* ---------- PLAN ---------- */
  function planView() { return editPlan || D.plan.days; }
  function planChart(days) {
    const W = 340, Hh = 190, top = 24, bot = 26, left = 8, max = Math.max(24, ...days.map(d => d.hours || 0)), bw = 16, step = (W - left * 2) / 7;
    let g = `<rect width="${W}" height="${Hh}" fill="#faebd7" rx="12"/>`;
    days.forEach((d, i) => { const hh = (Hh - top - bot) * (d.hours || 0) / max, x = left + step * i + (step - bw) / 2, y = Hh - bot - hh;
      g += `<rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="4" fill="#3f9d66"/><text x="${x + bw / 2}" y="${y - 5}" font-size="12" font-weight="700" text-anchor="middle">${d.hours || 0}</text><text x="${x + bw / 2}" y="${Hh - 8}" font-size="12" text-anchor="middle">${DAYS[i]}</text>`; });
    return `<svg class="chart" id="planChart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Horas de ayuno por día">${g}</svg>`;
  }
  function planTable(title, rows, edit) {
    const days = planView();
    return `<table class="plan"><caption>${title}</caption><thead><tr><th></th>${DAYS.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td class="lab">${r.lab}</td>${days.map((d, i) => `<td>${r.cell(d, i, edit)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const inp = (f, i, v, max) => `<input inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" data-f="${f}" data-i="${i}" value="${pad(v)}" aria-label="${f} ${DAYS[i]}">`;
  function vPlan() {
    const e = !!editPlan, u = E.unlocks(D);
    const fin = (k) => (d, i) => { const f = E.finCalc(d); return `<span class="cell" id="fin-${k}-${i}">${k === 'dia' ? (f.dia ? '+' + f.dia : '0') : pad(f[k])}</span>`; };
    return `<div class="card"><h2>Plan semanal</h2>${planChart(planView())}
      <p class="muted">Meta semanal: <b id="goalTxt">${E.weeklyGoal({ days: planView() })} h</b>${!e && E.progOn(D) ? ` (esta semana con progresivo: <b>${E.goalFor(D, E.weekStart(now()))} h</b>)` : ''}${e ? ` · máximo por día: ${u.maxHours} h (según lo que hayas desbloqueado)` : ''}</p>
      <div class="row">${e ? '<button class="primary" data-act="planSave">Guardar</button><button data-act="planCancel">Cancelar</button>' : '<button data-act="planEdit">✏ Editar</button>'}</div></div>
    ${e ? '' : progCard()}
    <div class="card">${e ? `<table class="plan"><caption>Inicio (toca la hora para abrir el reloj)</caption><tbody>${DAYS.map((dn, i) => { const d = editPlan[i]; return `<tr><td class="lab" style="width:48px">${dn}</td><td><input type="time" class="tm" data-pt="${i}" value="${pad(d.h)}:${pad(d.m)}" aria-label="Hora de inicio ${dn}" style="width:100%;min-height:44px;font-size:18px;text-align:center"></td></tr>`; }).join('')}</tbody></table>` : planTable('Inicio', [
      { lab: 'Hr.', cell: (d, i, ed) => `<span class="cell">${pad(d.h)}</span>` },
      { lab: 'Min.', cell: (d, i, ed) => `<span class="cell">${pad(d.m)}</span>` }], e)}
      ${planTable('Horas de ayuno', [{ lab: 'Hrs.', cell: (d, i, ed) => ed ? inp('hours', i, d.hours) : `<span class="cell">${pad(d.hours)}</span>` }], e)}
      ${planTable('Fin automático', [{ lab: 'Hr.', cell: fin('h') }, { lab: 'Min.', cell: fin('m') }, { lab: 'Día', cell: fin('dia') }], e)}
      <p class="muted">Día: 0 = termina el mismo día, +1 = al día siguiente. El fin se calcula solo (inicio + horas).</p></div>`;
  }
  /* ---------- ayuno progresivo (plan) ---------- */
  function progCard() {
    const p = D.plan.prog || E.defaultProg(), u = E.unlocks(D), n = now(), wk = E.weekStart(n), on = p.on;
    let h = `<div class="card"><div class="row nw" style="justify-content:space-between"><h2 style="margin:0">Ayuno progresivo</h2><button data-act="progToggle" aria-pressed="${on}" class="${on ? 'sel' : ''}" style="flex:0 0 auto">${on ? 'Activado' : 'Desactivado'}</button></div>
      <p class="muted">Elige 1 o 2 días: cada semana suben respecto a la anterior si cumpliste esos ayunos. Si no cumples, se repiten las mismas horas.</p>`;
    if (!on) return h + '</div>';
    const stp = (act, v, unit) => `<button class="mini" data-act="${act}" data-d="-1" aria-label="menos">−</button><b style="min-width:54px;text-align:center">${v} ${unit}</b><button class="mini" data-act="${act}" data-d="1" aria-label="más">+</button>`;
    h += `<div class="row nw" style="gap:4px">${DAYS.map((x, i) => `<button data-act="progDay" data-i="${i}" class="${p.days.includes(i) ? 'sel' : ''}" style="padding:8px 0">${x}</button>`).join('')}</div>
      <div class="row nw" style="margin-top:8px;justify-content:space-between"><span>Sube</span><span class="row nw" style="flex:0 0 auto">${stp('progStep', p.step, 'h')}</span><span>por semana</span></div>
      <div class="row nw" style="margin-top:6px;justify-content:space-between"><span>Tope máximo</span><span class="row nw" style="flex:0 0 auto">${stp('progCap', p.cap, 'h')}</span></div>`;
    if (!p.days.length) return h + '<p class="muted">Marca al menos un día.</p></div>';
    const lvl = E.progLevel(D, wk), base = E.weeklyGoal(D.plan), pd = p.days.filter(i => D.plan.days[i].hours > 0);
    const hrs = (i, k) => Math.min(D.plan.days[i].hours + (lvl + k) * p.step, Math.max(p.cap, D.plan.days[i].hours));
    const cols = [0, 1, 2, 3];
    h += `<table class="plan" style="margin-top:8px"><thead><tr><th></th>${cols.map(k => `<th>${k ? 'Sem +' + k : 'Esta sem.'}</th>`).join('')}</tr></thead><tbody>
      ${pd.map(i => `<tr><td class="lab">${DAYS[i]}</td>${cols.map(k => `<td><span class="cell">${hrs(i, k)}</span></td>`).join('')}</tr>`).join('')}
      <tr><td class="lab">Meta</td>${cols.map(k => `<td><b>${base - pd.reduce((s, i) => s + D.plan.days[i].hours, 0) + pd.reduce((s, i) => s + hrs(i, k), 0)}</b></td>`).join('')}</tr></tbody></table>
      <p class="muted">Proyección si cumples cada semana. Si cambias los días, la progresión parte de nuevo esta semana. Al desactivarlo vuelves a tus horas del plan.</p>`;
    if (pd.some(i => hrs(i, 3) > 18)) h += '<div class="muted" style="background:var(--beige);color:var(--beigeText);border-radius:10px;padding:8px;margin-top:6px">⚠ Sobre ~18 h puede aparecer cetosis, pero los ayunos largos no son para todas las personas. Consulta a tu médico y detente si te sientes mal.</div>';
    return h + '</div>';
  }
  function progAct(a, b) {
    const p = D.plan.prog || (D.plan.prog = E.defaultProg()), u = E.unlocks(D);
    if (a === 'progToggle') E.setProg(D, !p.on, now());
    else if (a === 'progDay') { const i = +b.dataset.i, k = p.days.indexOf(i);
      if (k >= 0) p.days.splice(k, 1); else { if (p.days.length >= 2) return toast('Máximo 2 días progresivos.'); p.days.push(i); p.days.sort((x, y) => x - y); }
      p.startWk = E.weekStart(now()); }
    else if (a === 'progStep') p.step = Math.max(1, Math.min(3, p.step + +b.dataset.d));
    else if (a === 'progCap') { const v = p.cap + +b.dataset.d; if (v > u.maxHours) return toast(lockMsg(v, u)); if (v > p.cap && v >= 24 && !longOk(v)) return; p.cap = Math.max(12, v); }
    E.snapGoal(D, now()); save(); render();
  }

  /* ---------- HORAS (estadísticas) ---------- */
  let statM = null, statSel = null, statR = 'w';
  const fh = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
  const MES3 = m => MESES[m].slice(0, 3).replace(/^./, c => c.toUpperCase());
  function barsSVG(items, inside) {
    const W = 340, Hh = inside ? 200 : 210, n = items.length, step = (W - 16) / n, bw = Math.min(44, step * 0.72), top = 30, bot = inside ? 26 : 44, ch = Hh - top - bot;
    const max = Math.max(1, ...items.map(x => Math.max(x.hours, x.goal))), fs = n > 8 ? 10 : 12;
    let g = `<rect width="${W}" height="${Hh}" fill="#faebd7" rx="12"/>`;
    items.forEach(x => {
      const i = items.indexOf(x), cx = 8 + step * i + step / 2, hh = ch * x.hours / max, y = Hh - bot - hh, gy = Hh - bot - ch * x.goal / max, col = x.ok ? '#3f9d66' : '#e8913a', sel = statSel === x.k;
      g += `<g data-act="statSel" data-k="${x.k}" style="cursor:pointer"><rect x="${cx - step / 2}" y="2" width="${step}" height="${Hh - 4}" fill="transparent"/>
        <rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${Math.max(hh, 1)}" rx="4" fill="${col}" ${x.partial ? 'opacity=".65"' : ''} ${sel ? 'stroke="#2b2a26" stroke-width="2.5"' : ''}/>
        ${x.goal > 0 ? `<line x1="${cx - bw / 2 - 3}" x2="${cx + bw / 2 + 3}" y1="${gy}" y2="${gy}" stroke="#2b2a26" stroke-width="1.5" stroke-dasharray="4 3"/>` : ''}
        <text x="${cx}" y="${Math.min(y, gy) - 5}" font-size="${fs}" font-weight="700" text-anchor="middle">${x.goal > 0 ? Math.round(x.hours / x.goal * 100) + '%' : '–'}</text>
        ${inside ? `${hh >= 22 ? `<text x="${cx}" y="${y + 16}" font-size="12" font-weight="700" text-anchor="middle" fill="#fff" style="fill:#fff">${Math.round(x.hours)}</text>` : ''}<text x="${cx}" y="${Hh - 9}" font-size="12" text-anchor="middle">${esc(x.label)}</text>`
          : `<text x="${cx}" y="${Hh - 26}" font-size="${fs}" text-anchor="middle">${esc(x.label)}</text><text x="${cx}" y="${Hh - 10}" font-size="${fs}" font-weight="700" text-anchor="middle" style="fill:#6f6a5f">${Math.round(x.hours)}</text>`}</g>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Horas de ayuno: ${items.map(x => x.label + ' ' + Math.round(x.hours) + ' de ' + Math.round(x.goal) + ' h').join(', ')}">${g}</svg>`;
  }
  function vHoras() {
    const t = now(), c = new Date(t); if (!statM) statM = { y: c.getFullYear(), m: c.getMonth() };
    const ms = E.monthStat(D, statM.y, statM.m, t), isNow = statM.y === c.getFullYear() && statM.m === c.getMonth();
    const pv = new Date(statM.y, statM.m - 1, 1), hasPrev = E.monthStat(D, pv.getFullYear(), pv.getMonth(), t).weeks.length > 0;
    const wItems = ms.weeks.map((w, i) => ({ k: 'w:' + w.key, label: 'Sem ' + (i + 1) + (w.partial ? '*' : ''), hours: w.hours, goal: w.goal, ok: w.ok, partial: w.partial, w }));
    const mItems = n => E.monthsStat(D, t, n).map(x => ({ k: 'm:' + x.y + '-' + x.m, label: MES3(x.m), hours: x.hours, goal: x.goal, ok: x.ok, m: x }));
    const m6 = mItems(6), m12 = mItems(12);
    const sel = [].concat(wItems, m6, m12).find(x => x.k === statSel);
    let det = '<p class="muted">Toca una barra para ver el detalle.</p>';
    if (sel && sel.w) {
      const fs = D.history.filter(h => h.startTs >= sel.w.wk && h.startTs < sel.w.wk + 7 * DAY);
      det = `<b>Semana del ${fmtD(sel.w.wk)}</b><p style="margin:4px 0">Real <b>${fh(sel.hours)} h</b> de <b>${fh(sel.goal)} h</b> de meta ${sel.ok ? '🟩' : '🟧'}</p>${fs.length ? fs.map(h => `<div class="hist"><span>${fmtDT(h.startTs)}</span><span>${fh(h.actualH)} h de ${h.plannedH} h ${h.completed ? '✅' : '▫️'}</span></div>`).join('') : '<p class="muted">Sin ayunos terminados esta semana.</p>'}`;
    } else if (sel && sel.m) {
      const ok = sel.m.weeks.filter(w => w.ok).length;
      det = `<b>${esc(MESES[sel.m.m])} ${sel.m.y}</b><p style="margin:4px 0">Real <b>${fh(sel.hours)} h</b> de <b>${fh(sel.goal)} h</b> de meta ${sel.ok ? '🟩' : '🟧'}${sel.goal > 0 ? ' · ' + Math.round(sel.hours / sel.goal * 100) + '%' : ''}</p><p class="muted" style="margin:0">Semanas cumplidas: ${ok} de ${sel.m.weeks.length}</p>`;
    }
    const nav = `<div class="row nw" style="justify-content:space-between;align-items:center"><button class="mini" data-act="statPrev" ${hasPrev ? '' : 'disabled'} aria-label="Mes anterior">◀</button><h2 style="margin:0;text-align:center">${esc(MESES[statM.m].replace(/^./, x => x.toUpperCase()))} ${statM.y}</h2><button class="mini" data-act="statNext" ${isNow ? 'disabled' : ''} aria-label="Mes siguiente">▶</button></div>`;
    const rs = [['w', 'Semanas'], ['6', '6 meses'], ['12', '12 meses']];
    const chips = `<div class="ranges">${rs.map(r => `<button data-act="statR" data-r="${r[0]}" class="${statR === r[0] ? 'sel' : ''}" style="padding:6px 4px;min-height:38px">${r[1]}</button>`).join('')}</div>`;
    let body;
    if (statR === 'w') body = `${nav}<p class="muted" style="text-align:center;margin:4px 0">${ms.weeks.length ? `Real <b>${fh(ms.hours)} h</b> de <b>${fh(ms.goal)} h</b> de meta · ${Math.round(ms.pct)}%` : 'Sin datos este mes.'}</p>${ms.weeks.length ? barsSVG(wItems, true) : ''}<p class="muted">Número dentro = horas reales · arriba = % de la meta · línea punteada = meta · 🟩 cumplió 🟧 no · * semana en curso (las semanas se cuentan por su jueves).</p>`;
    else body = `<h3 style="margin:10px 0 6px">Últimos ${statR} meses</h3>${barsSVG(statR === '6' ? m6 : m12, statR === '6')}<p class="muted">${statR === '6' ? 'Número dentro = horas reales · arriba = % de la meta.' : 'Arriba el % de la meta; abajo el mes y sus horas.'}</p>`;
    return `<div class="card"><h2 style="margin-top:0">Horas de ayuno</h2>${chips}${body}</div>
    <div class="card"><h3 style="margin-top:0">Detalle</h3>${det}</div>`;
  }

  function refreshPlanLive() {
    const days = planView();
    days.forEach((d, i) => { const f = E.finCalc(d); [['h', pad(f.h)], ['m', pad(f.m)], ['dia', f.dia ? '+' + f.dia : '0']].forEach(([k, v]) => { const el = document.getElementById('fin-' + k + '-' + i); if (el) el.textContent = v; }); });
    const c = document.getElementById('planChart'); if (c) c.outerHTML = planChart(days);
    const g = document.getElementById('goalTxt'); if (g) g.textContent = E.weeklyGoal({ days }) + ' h';
  }
  function planSave() {
    const u = E.unlocks(D);
    for (let i = 0; i < 7; i++) { const d = editPlan[i];
      if (d.h < 0 || d.h > 23 || d.m < 0 || d.m > 59) return toast(DAYS[i] + ': la hora va de 0 a 23 y los minutos de 0 a 59.');
      if (d.hours < 0 || d.hours > 48) return toast(DAYS[i] + ': las horas de ayuno van de 0 a 48.');
      if (d.hours > u.maxHours) return toast(DAYS[i] + ': ' + lockMsg(d.hours, u)); }
    if (!longOk(Math.max.apply(null, editPlan.map(x => x.hours)))) return;
    D.plan.days = editPlan.map(x => ({ h: x.h, m: x.m, hours: x.hours })); editPlan = null; save(); render(); toast('Plan guardado.');
  }

  /* ---------- AYUNO ---------- */
  function vAyuno() {
    const st = E.status(D, now());
        if (st.phase === 'none') return `<div class="card"><h2>Ayuno</h2><p>Aún no has empezado un ayuno.</p><button class="primary fld" data-act="startFirst">Comenzar mi primer ayuno</button></div>`;
    return `<div class="card"><div class="ringbox" id="ringBox"></div><div class="status" id="stTxt"></div><div class="ringmsg" id="ringMsg"></div>
      <div class="muted" style="text-align:center" id="nextTxt"></div>
      <div class="row" style="margin-top:10px">${st.phase === 'fasting' ? '<button class="primary" data-act="finish">Terminar ayuno</button><button data-act="adjStart">Ajustar inicio</button><button data-act="discardCur">Descartar</button>' : st.manual ? '<button class="primary" data-act="startFirst">Iniciar ayuno</button>' : ''}<button data-act="stages">ⓘ Etapas</button></div></div>
      <div class="card"><h3 style="margin-top:0">Historial de ayunos</h3>${histList()}<button class="fld" style="margin-top:8px" data-act="addFast">＋ Agregar ayuno olvidado</button></div>`;
  }
  let histAll = false;
  function histList() {
    const all = D.history.slice().reverse(), hist = histAll ? all : all.slice(0, 10);
    if (!all.length) return '<p class="muted">Aquí verás tus ayunos terminados.</p>';
    return hist.map(h => `<div class="hist"><span>${fmtDT(h.startTs)}</span><span style="flex:1;text-align:right">${(h.actualH).toFixed(1)} h de ${h.plannedH} h ${h.completed ? '✅' : '▫️'}</span><button data-act="editFast" data-id="${esc(h.id)}" aria-label="Editar ayuno" class="mini">✏</button><button data-act="delFast" data-id="${esc(h.id)}" aria-label="Borrar ayuno" class="mini">✕</button></div>`).join('')
      + (all.length > 10 ? `<button class="fld" style="margin-top:8px" data-act="histMore">${histAll ? 'Ver solo los últimos 10' : 'Ver todos (' + all.length + ')'}</button>` : '');
  }
  function fastModal(h) {
    const e = !!h, s = e ? h.startTs : now() - 16 * 3600000, f = e ? h.endTs : now();
    modal(`<h2>${e ? 'Editar ayuno' : 'Agregar ayuno'}</h2><label for="hsIn">Inicio (cuándo dejaste de comer)</label>${dtField('hsIn', toInput(s))}
      <label for="heIn">Término (cuándo volviste a comer)</label>${dtField('heIn', toInput(f))}
      <label for="hpIn">Horas planificadas</label><input id="hpIn" inputmode="decimal" class="fld" value="${e ? h.plannedH : 16}">
      <p class="muted">Se recalculan las horas reales y si cumpliste el ayuno.</p>
      <div class="row" style="margin-top:12px"><button class="primary" data-act="saveFast" data-id="${e ? esc(h.id) : ''}">Guardar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function liveAyuno() {
    const st = E.status(D, now()), rb = $('#ringBox'); if (!rb) return;
    rb.innerHTML = ringSVG(st); $('#stTxt').textContent = stateText(st); $('#stTxt').className = 'status' + (alertWord(st) ? ' red' : '');
    $('#ringMsg').textContent = ringMsg(st);
    $('#nextTxt').textContent = st.phase === 'eating' ? (st.manual ? 'Tu ayuno toca: ' : 'Próximo ayuno: ') + fmtDT(st.nextStartTs) + ' (' + st.nextHours + ' h)' + (st.manual ? ' · ' + planRef(st) : '') : (st.overdue ? 'Terminaba ' : 'Termina ') + fmtDT(st.endTs) + ' · ayuno de ' + st.hours + ' h' + progBadge();
  }
  function progBadge() {
    const c = D.cur; if (!c || c.phase !== 'fasting' || !E.progOn(D)) return '';
    const di = E.dayIdx(c.startTs), x = D.plan.prog.days.includes(di) ? c.hours - D.plan.days[di].hours : 0;
    return x > 0 ? ' · ⬆ +' + x + ' h progresivo' : '';
  }
  function stagesModal() {
    const st = E.status(D, now()), cur = st.phase === 'fasting' ? st.stage : -1;
    modal(`<h2>Etapas del ayuno</h2><p class="muted">Tiempos aproximados: varían según la persona, su última comida y su actividad.</p>${E.STAGES.map((s, i) => `<div class="stage ${i === cur ? 'cur' : ''}"><b>${s.to === Infinity ? s.from + ' h o más' : s.from + ' a ' + s.to + ' h'}: ${s.name}</b>${i === cur ? ' ← estás aquí' : ''}<div class="muted">${s.desc}</div></div>`).join('')}
      <p class="muted">Fuentes: Healthline, «What Are the Different Stages of Fasting?» (healthline.com/nutrition/stages-of-fasting) y Mindbodygreen, «Stages of fasting». No es consejo médico.</p><button class="fld primary" data-act="closeModal">Cerrar</button>`);
  }
  function finishModal() {
    const c = D.cur, pe = E.plannedEnd(c), can = pe <= now();
    modal(`<h2>Terminar ayuno</h2><p class="muted">Indica a qué hora dejaste de ayunar (puede ser antes de ahora).</p><label for="endIn">Hora real de término</label>
      ${dtField('endIn', toInput(now()))}
      ${can ? `<button class="fld" style="margin-top:8px" data-act="endPlan" data-v="${toInput(pe)}">Terminó a la hora del plan (${fmtDT(pe)})</button>` : `<p class="muted">Aún no llega la hora del plan (${fmtDT(pe)}). Si terminas antes, el ayuno no contará como completado al 100%.</p>`}
      <div class="row" style="margin-top:12px"><button class="primary" data-act="finishOk">Confirmar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function adjModal() {
    modal(`<h2>Ajustar hora de inicio</h2><label for="stIn">Hora real de inicio del ayuno</label>${dtField('stIn', toInput(D.cur.startTs))}
      <p class="muted">El fin se recalcula con las ${D.cur.hours} h de este ayuno.</p><div class="row"><button class="primary" data-act="adjOk">Guardar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function startModal() {
    modal(`<h2>Comenzar ayuno</h2><p class="muted">¿Desde qué hora estás ayunando? (la hora en que terminaste de comer)</p><label for="fsIn">Hora de inicio</label>
      ${dtField('fsIn', toInput(now()))}<div id="fsWarn" class="banner info" hidden style="margin-top:8px">⚠️ Ojo: estás programando un ayuno a futuro. Quedará en espera y empezará solo a esa hora.</div><div class="row" style="margin-top:12px"><button class="primary" data-act="startOk">Comenzar</button><button data-act="closeModal">Cancelar</button></div>`);
  }

  /* ---------- PESO ---------- */
  function lineChart(title, unit, pts, rangeDays) {
    const W = 340, Hh = 170, L = 38, R = 12, T = 22, B = 26, t1 = now(), t0 = t1 - rangeDays * DAY;
    const p = pts.filter(x => x.ts >= t0 && x.v != null);
    let g = `<rect width="${W}" height="${Hh}" fill="#faebd7" rx="12"/><text x="10" y="15" font-size="12" font-weight="700">${title}</text>`;
    if (!p.length) return `<svg class="chart" viewBox="0 0 ${W} ${Hh}">${g}<text x="${W / 2}" y="${Hh / 2}" text-anchor="middle" font-size="13">Sin registros en este rango</text></svg>`;
    let lo = Math.min(...p.map(x => x.v)), hi = Math.max(...p.map(x => x.v)); if (hi - lo < 1) { lo -= .5; hi += .5; } const pd = (hi - lo) * .15; lo -= pd; hi += pd;
    const X = ts => L + (W - L - R) * (ts - t0) / (t1 - t0), Y = v => T + (Hh - T - B) * (1 - (v - lo) / (hi - lo));
    g += `<line x1="${L}" y1="${T}" x2="${L}" y2="${Hh - B}" stroke="#c9b99e"/><line x1="${L}" y1="${Hh - B}" x2="${W - R}" y2="${Hh - B}" stroke="#c9b99e"/>`;
    g += `<text x="${L - 4}" y="${T + 4}" font-size="10" text-anchor="end">${hi.toFixed(1)}</text><text x="${L - 4}" y="${Hh - B}" font-size="10" text-anchor="end">${lo.toFixed(1)}</text>`;
    g += `<text x="${L}" y="${Hh - 8}" font-size="10">${new Date(t0).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}</text><text x="${W - R}" y="${Hh - 8}" font-size="10" text-anchor="end">${new Date(t1).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}</text>`;
    g += `<polyline fill="none" stroke="#2e7d4f" stroke-width="2.5" points="${p.map(x => X(x.ts).toFixed(1) + ',' + Y(x.v).toFixed(1)).join(' ')}"/>`;
    g += p.map(x => `<circle cx="${X(x.ts).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="3.5" fill="#e8913a"/>`).join('');
    const last = p[p.length - 1]; g += `<text x="${W - R}" y="15" font-size="12" font-weight="700" text-anchor="end">${esc(last.v)} ${unit}</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${title}">${g}</svg>`;
  }
  function vPeso() {
    const w = D.weights, ranges = [[14, '2 sem'], [30, '1 mes'], [90, '3 meses'], [180, '6 meses'], [365, '12 meses']];
    return `${cmChip()}<div class="card"><h2>Registrar</h2><div class="row"><div><label for="wDate">Fecha</label>${dtField('wDate', toInput(now()).slice(0, 10), true)}</div></div>
      <div class="row nw"><div><label for="wPeso">Peso (kg)</label><input id="wPeso" inputmode="decimal" class="fld" placeholder="70,5"></div><div><label for="wCin">Cintura (cm)</label><input id="wCin" inputmode="decimal" class="fld"></div><div><label for="wCad">Cadera (cm)</label><input id="wCad" inputmode="decimal" class="fld"></div></div>
      <p class="muted">${D.profile.alturaCm ? 'IMC se calcula con tu altura: ' + D.profile.alturaCm + ' cm.' : 'Anota tu altura en Datos para calcular el IMC.'}</p><button class="primary fld" data-act="addW">Guardar registro</button></div>
    ${cmOk() && window.CLG ? `<div class="card">${CLG.html('ayunova')}</div>` : `<div class="card"><div class="ranges">${ranges.map(r => `<button data-act="range" data-d="${r[0]}" class="${pesoRange === r[0] ? 'sel' : ''}" style="padding:6px 4px;min-height:38px">${r[1]}</button>`).join('')}</div></div>
    <div class="card">${lineChart('Peso', 'kg', w.map(x => ({ ts: x.ts, v: x.peso })), pesoRange)}<div style="height:10px"></div>${lineChart('Cintura', 'cm', w.map(x => ({ ts: x.ts, v: x.cintura })), pesoRange)}<div style="height:10px"></div>${lineChart('Cadera', 'cm', w.map(x => ({ ts: x.ts, v: x.cadera })), pesoRange)}</div>`}
    <div class="card"><h3 style="margin-top:0">Historial</h3>${w.length ? w.slice().reverse().map(x => `<div class="hist"><span>${fmtD(x.ts)}</span><span style="flex:1;text-align:right">${esc([x.peso != null ? x.peso + ' kg' : null, x.cintura != null ? 'cint. ' + x.cintura : null, x.cadera != null ? 'cad. ' + x.cadera : null, x.imc ? 'IMC ' + x.imc : null].filter(Boolean).join(' · ') || '—')}</span><button data-act="editW" data-id="${esc(x.id)}" aria-label="Editar" class="mini">✏</button><button data-act="delW" data-id="${esc(x.id)}" aria-label="Borrar" class="mini">✕</button></div>`).join('') : '<p class="muted">Aún no hay registros.</p>'}</div>`;
  }

  function editWModal(x) {
    modal(`<h2>Editar registro</h2><label for="eDate">Fecha</label>${dtField('eDate', toInput(x.ts).slice(0, 10), true)}
      <div class="row nw"><div><label for="ePeso">Peso (kg)</label><input id="ePeso" inputmode="decimal" class="fld" value="${esc(x.peso == null ? '' : x.peso)}"></div><div><label for="eCin">Cintura (cm)</label><input id="eCin" inputmode="decimal" class="fld" value="${esc(x.cintura == null ? '' : x.cintura)}"></div><div><label for="eCad">Cadera (cm)</label><input id="eCad" inputmode="decimal" class="fld" value="${esc(x.cadera == null ? '' : x.cadera)}"></div></div>
      <p class="muted">El IMC se recalcula con tu altura actual.</p><div class="row" style="margin-top:12px"><button class="primary" data-act="saveW" data-id="${esc(x.id)}">Guardar</button><button data-act="closeModal">Cancelar</button></div>`);
  }

  /* ---------- PREMIOS ---------- */
  let selCat = null;
  function vPremios() {
    const cats = (lib && lib.categorias) || [], av = E.prizesAvailable(D), wp = E.weekProgress(D, now());
    const mine = D.prizes.redeemed.slice().reverse();
    return `<div class="card"><h2>Premios 🎁</h2><p>Premios disponibles: <b>${av}</b></p><p class="muted">Cumple el 100% de las horas de la semana (${Math.floor(wp.done)} de ${wp.goal} h) y ganas 1 premio. Los que no uses se acumulan.</p>
      ${cats.length ? `<div class="cats">${cats.map(c => `<button data-act="cat" data-id="${esc(c.id)}" class="${selCat === c.id ? 'sel' : ''}">${selCat === c.id ? '✓ ' : ''}${esc(c.emoji)} ${esc(c.nombre)}</button>`).join('')}</div>` : '<p class="muted">Cargando biblioteca de premios…</p>'}
      <button class="primary fld" style="margin-top:10px" data-act="redeem" ${av > 0 && selCat ? '' : 'disabled'}>Canjear premio</button>${av > 0 && !selCat ? '<p class="muted">Elige una categoría.</p>' : ''}</div>
    <div class="card"><h2>Mis premios</h2>${mine.length ? mine.map(r => `<div class="stage"><b>${esc(r.titulo)}</b>${r.ejemplo ? '<span class="tag">contenido de ejemplo</span>' : ''}<div class="big" style="margin-top:6px">${esc(r.texto)}</div><div class="muted">${fmtD(r.ts)}</div></div>`).join('') : '<p class="muted">Aquí verás los premios que canjees.</p>'}</div>
    ${lib ? `<p class="muted" style="text-align:center">Biblioteca actualizada el ${esc(lib.actualizado)} · ${lib.premios.length} premios</p>` : ''}`;
  }

  /* ---------- DATOS ---------- */
  let hasCustom = false;
  function vDatos() {
    const s = D.settings, notifOk = 'Notification' in window ? Notification.permission : 'no disponible';
    const per = cmOk() ? CLM.persona() : { nac: D.profile.nac || null, sexo: D.profile.sexo || null, edad: null }, nac = per.nac || D.profile.nac || null, sx = per.sexo || D.profile.sexo || null;
    const edadTxt = nac ? (E.ageFromBirth(nac) + ' años') : (D.profile.edad ? D.profile.edad + ' años (anotada antes: ingresa tu fecha de nacimiento para reemplazarla)' : 'Ingresa tu fecha de nacimiento');
    const sexos = [['H', 'Hombre'], ['M', 'Mujer'], ['N', 'No definido'], ['P', 'Prefiero no contestar']];
    return `<div class="card"><h2>Mis datos</h2><div class="row nw"><div><label for="alt">Altura (cm)</label><input id="alt" inputmode="numeric" class="fld" value="${esc(D.profile.alturaCm || '')}"></div></div>
      <label for="nac">Fecha de nacimiento (escríbela: dd/mm/aaaa)</label>${nacField('nac', nac)}<p class="muted" id="nacst">${cmOk() ? esc(CLM.estadoNac('ayunova')) : ''}</p>
      <label>Edad (solo lectura)</label><div class="fld" id="edadro" style="background:#efe9da;color:#555">${esc(edadTxt)} 🔒</div>
      <label>Sexo</label><div id="sexoSel" data-v="${sx || ''}">${sexos.map(s => `<button type="button" data-act="sexo" data-v="${s[0]}" class="${sx === s[0] ? 'sel' : ''}" style="padding:6px 12px;min-height:38px;margin:3px 4px 0 0">${s[1]}</button>`).join('')}</div>
      <p class="muted">🔗 Fecha de nacimiento y sexo se comparten con Mi rutina y Gramo a Gramo. Gana la edición más reciente.${sx === 'N' || sx === 'P' ? ' Para calorías se usa el punto medio entre Hombre y Mujer.' : ''}</p>
      <button class="fld primary" style="margin-top:10px" data-act="saveProfile">Guardar</button></div>
    <div class="card"><h2>Alertas</h2><label style="color:var(--text);font-size:15px"><input type="checkbox" id="aBan" ${s.alertBanner ? 'checked' : ''}> Mensaje en pantalla</label><label style="color:var(--text);font-size:15px"><input type="checkbox" id="aSnd" ${s.alertSound ? 'checked' : ''}> Sonido</label>
      <p class="muted">Se avisa al llegar la hora de iniciar y al pasar la hora de término.</p>
      <h3>Sonido</h3><label><input type="radio" name="snd" value="app" ${!s.useCustom ? 'checked' : ''}> Sonido de la app</label>
      <select id="tone" class="fld" ${s.useCustom ? 'disabled' : ''}><option value="campana" ${s.tone === 'campana' ? 'selected' : ''}>Campana</option><option value="pulso" ${s.tone === 'pulso' ? 'selected' : ''}>Pulso</option><option value="suave" ${s.tone === 'suave' ? 'selected' : ''}>Suave</option></select>
      <label><input type="radio" name="snd" value="custom" ${s.useCustom ? 'checked' : ''}> Mi sonido ${hasCustom ? '(guardado)' : '(sin elegir)'}</label>
      <input type="file" id="sndFile" accept="audio/*" class="fld"><p class="muted">Elige un audio de tu teléfono. Se guarda solo en este dispositivo y no va en el respaldo.</p>
      <label for="vol">Volumen: <b id="volTxt">${s.volume}%</b></label><input type="range" id="vol" min="0" max="100" value="${s.volume}" class="fld">
      <div class="row" style="margin-top:8px"><button data-act="testSound">🔊 Probar sonido</button><button data-act="testAlert">🚩 Probar alerta</button></div></div>
    <div class="card"><h2>Avisos del sistema</h2><p class="muted">Intento de avisarte con la app cerrada (mejor esfuerzo). Estado: <b>${notifOk}</b>.</p><button class="fld" data-act="notif">${s.notif ? 'Desactivar' : 'Activar'} avisos del sistema</button>
      <p class="muted">⚠ En iPhone, y con la app cerrada, los avisos pueden no llegar. Lo más seguro es dejar AyuNova abierta (puedes apagar la pantalla). En Android suelen funcionar mientras el navegador siga activo.</p></div>
    <div class="card"><h2>Bloqueo con PIN</h2><p class="muted">Opcional. Pide un PIN de 4 a 6 números al abrir AyuNova y al volver tras 1 minuto fuera. Evita que otra persona vea tus datos en la app, pero no los cifra dentro del teléfono. Si lo olvidas, solo podrás borrar y restaurar un respaldo.</p>
      ${!hasCrypto ? '<p class="muted">Este navegador no permite usar PIN.</p>' : getPin() ? '<div class="row"><button data-act="pinChange">🔑 Cambiar PIN</button><button class="danger" data-act="pinOff">Quitar PIN</button></div><p class="muted">Estado: <b>activado</b>.</p>' : '<button class="fld" data-act="pinOn">🔒 Activar PIN</button><p class="muted">Estado: <b>desactivado</b>.</p>'}</div>
    <div class="card"><h2>Respaldo</h2><p class="muted">Último respaldo: ${D.lastBackup ? fmtDT(D.lastBackup) : 'nunca'}. Tus datos solo existen en este teléfono: respalda cada semana (te avisamos a los 6 días).</p>
      ${hasCrypto ? `<label style="color:var(--text);font-size:15px"><input type="checkbox" id="encChk" ${encOn ? 'checked' : ''}> Proteger el respaldo con contraseña</label>
      ${encOn ? `<input type="password" id="encPw" class="fld" placeholder="Contraseña (mínimo 6 caracteres)" autocomplete="new-password" value="${esc(encPw)}"><p class="muted">Sin esta contraseña el respaldo no se puede abrir: anótala.</p>` : '<p class="muted">Sin contraseña, el archivo (con tu peso y medidas) se puede leer con cualquier editor de texto.</p>'}` : ''}
      <div class="row"><button class="primary" data-act="export">⬇ Exportar respaldo</button><button data-act="share">📤 Enviar…</button></div>
      <label for="impF">Restaurar desde un archivo</label><input type="file" id="impF" accept="application/json,.txt,text/plain,.json" class="fld">
      ${getJSON(KEY_UNDO) ? `<button class="fld" style="margin-top:8px" data-act="undoImport">↩ Deshacer la última restauración (${fmtDT(getJSON(KEY_UNDO).ts)})</button>` : ''}</div>
    <div class="card"><h2>Apariencia</h2><select id="theme" class="fld"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automático</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Claro</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Oscuro</option></select></div>
    <div class="card"><h2>Acerca de</h2><p class="muted">AyuNova ${APP_VERSION} · formato de datos v${E.VERSION}. Protección contra borrado automático del navegador: <b>${persisted == null ? 'desconocido' : persisted ? 'sí' : 'no'}</b>. Tus datos no se envían a ningún servidor; solo se descarga la lista de premios. El ayuno no es adecuado para todas las personas: consulta a tu médico, sobre todo si tomas medicamentos o tienes una condición de salud.</p><p><a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a></p><div id="clm-host"></div></div>`;
  }
  let encOn = false, encPw = '', persisted = null;
  async function backupBlob() {
    const text = JSON.stringify(Object.assign({ app: 'AyuNova', exportado: new Date().toISOString() }, D), null, 1);
    if (!encOn) return new Blob([text], { type: 'application/json' });
    if (encPw.length < 6) throw new Error('La contraseña del respaldo debe tener al menos 6 caracteres.');
    return new Blob([JSON.stringify(await encryptText(text, encPw))], { type: 'application/json' });
  }
  async function doExport(share) {
    let blob; try { blob = await backupBlob(); } catch (e) { return toast(e.message || 'No se pudo crear el respaldo.'); }
    const r = await CLGuardar.guardar(blob, backupName(), { titulo: 'Respaldo AyuNova' });
    if (r === 'cancelado') return toast(CLGuardar.mensaje(r));
    D.lastBackup = now(); save(); render(); toast(CLGuardar.mensaje(r) + (encOn ? ' (protegido con contraseña)' : ''));
  }
  let pendingEnc = null;
  function prepareImport(j) {
    const info = {}; pendingImport = E.migrate(j, now(), info);
    modal(`<h2>Restaurar respaldo</h2><p>Se reemplazarán los datos actuales por los del archivo: ${pendingImport.history.length} ayunos, ${pendingImport.weights.length} registros de peso, ${pendingImport.prizes.redeemed.length} premios canjeados.</p>
      ${info.dropped ? `<p class="muted">⚠ ${info.dropped} registros dañados del archivo se omitirán.</p>` : ''}<p class="muted">Antes se guarda una copia de tus datos actuales: podrás deshacerlo en Datos.</p>
      <div class="row"><button class="primary" data-act="importOk">Restaurar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  if (window.CL_MANT) window.CL_MANT.backup = () => doExport(false);
  const backupName = () => 'ayunova-respaldo-' + toInput(now()).slice(0, 10) + '.json';

  /* ---------- acciones ---------- */
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
    ctx();
    if (locked) { // con la app bloqueada solo funciona el teclado del PIN
      if (a === 'pk') { if (pinBuf.length < 6) pinBuf += b.dataset.k; renderLock(); }
      else if (a === 'pkDel') { pinBuf = pinBuf.slice(0, -1); renderLock(); }
      else if (a === 'pkOk') tryPin();
      else if (a === 'pkForgot') { if (confirm('Sin el PIN solo puedes BORRAR todos los datos de AyuNova en este teléfono y luego restaurar un respaldo. ¿Borrar?') && confirm('Última confirmación: se borrarán ayunos, peso y premios de este teléfono. ¿Seguro?')) { wipeAll(); locked = false; $('#lock').hidden = true; render(); toast('Datos borrados. Restaura tu respaldo en Datos.'); } }
      return;
    }
    if (a === 'help') return helpModal();
    if (a === 'goto') { tab = b.dataset.tab; editPlan = null; render(); window.scrollTo(0, 0); }
    else if (a === 'closeBanner') { banners.splice(+b.dataset.i, 1); renderBanners(); }
    else if (a === 'closeModal') closeModal();
    else if (a === 'startFirst') startModal();
    else if (a === 'startOk') { const t = fromInput(dtGet('fsIn')); if (t == null) return toast('Indica una hora válida.'); const r = E.startFirst(D, t, now()); if (r.error) return toast(r.error); if (!D.cur) toast('Tu plan no tiene días con ayuno.'); else if (r.scheduled) toast('Ayuno programado: empezará ' + fmtDT(D.cur.nextStartTs)); save(); closeModal(); tab = 'ayuno'; render(); }
    else if (a === 'preset') { const h = +b.dataset.h, u = E.unlocks(D); if (h > u.maxHours) return toast(lockMsg(h, u)); if (!longOk(h)) return; D.plan.days.forEach(d => d.hours = h); save(); render(); toast('Todos los días quedaron en ' + h + ' h.'); }
    else if (a.startsWith('prog')) progAct(a, b);
    else if (a === 'statR') { statR = b.dataset.r; statSel = null; render(); }
    else if (a === 'statSel') { statSel = statSel === b.dataset.k ? null : b.dataset.k; render(); }
    else if (a === 'statPrev') { statM = { y: new Date(statM.y, statM.m - 1, 1).getFullYear(), m: new Date(statM.y, statM.m - 1, 1).getMonth() }; statSel = null; render(); }
    else if (a === 'statNext') { const x = new Date(statM.y, statM.m + 1, 1); statM = { y: x.getFullYear(), m: x.getMonth() }; statSel = null; render(); }
    else if (a === 'planEdit') { editPlan = D.plan.days.map(x => Object.assign({}, x)); render(); }
    else if (a === 'planCancel') { editPlan = null; render(); }
    else if (a === 'planSave') planSave();
    else if (a === 'stages') stagesModal();
    else if (a === 'finish') finishModal();
    else if (a === 'endPlan') dtSet('endIn', b.dataset.v);
    else if (a === 'finishOk') {
      const t = fromInput(dtGet('endIn')); if (t == null) return toast('Indica una hora válida.'); const before = E.prizesAvailable(D);
      const prog = D.cur && D.cur.phase === 'fasting' && progBadge() !== '';
      const r = E.finishFast(D, t, now()); if (r.error) return toast(r.error); save(); closeModal(); banners = []; render(); scheduleSystem();
      if (prog && r.completed) return toast('⬆ ¡Ayuno progresivo cumplido! Si cumples también el otro día, la próxima semana sube.');
      toast(r.completed ? (E.prizesAvailable(D) > before ? '🎁 ¡Completaste tu meta semanal! Ganaste un premio.' : '✅ ¡Ayuno completado al 100%!') : 'Ayuno terminado (no llegó al 100% de las horas).');
    }
    else if (a === 'adjStart') adjModal();
    else if (a === 'discardCur') { if (confirm('¿Descartar el ayuno en curso? No se guarda en el historial (úsalo si lo iniciaste por error).')) { E.discardCurrent(D); save(); render(); toast('Ayuno descartado. Puedes comenzar uno nuevo.'); } }
    else if (a === 'histMore') { histAll = !histAll; render(); }
    else if (a === 'addFast') fastModal(null);
    else if (a === 'editFast') { const h = D.history.find(x => x.id === b.dataset.id); if (h) fastModal(h); }
    else if (a === 'saveFast') {
      const s = fromInput(dtGet('hsIn')), f = fromInput(dtGet('heIn')), p = parseFloat(String($('#hpIn').value).replace(',', '.'));
      const r = b.dataset.id ? E.editFast(D, b.dataset.id, s, f, p, now()) : E.addFast(D, s, f, p, now());
      if (r.error) return toast(r.error); save(); closeModal(); render(); toast('Ayuno guardado.');
    }
    else if (a === 'delFast') { if (confirm('¿Borrar este ayuno del historial?')) { E.deleteFast(D, b.dataset.id); save(); render(); toast('Ayuno borrado.'); } }
    else if (a === 'adjOk') { const t = fromInput(dtGet('stIn')); if (t == null) return toast('Indica una hora válida.'); const r = E.setStart(D, t, now()); if (r.error) return toast(r.error); save(); closeModal(); render(); }
    else if (a === 'addW') {
      const p = num($('#wPeso').value), c = num($('#wCin').value), cd = num($('#wCad').value), d = dtGet('wDate', true);
      const bad = wErr(p, c, cd); if (bad) return toast(bad); if (!d) return toast('Elige la fecha.');
      const ts = new Date(d + 'T12:00').getTime(); E.addWeight(D, { ts, peso: p, cintura: c, cadera: cd }); save();
      const o = {}; if (p != null) o.peso = p; if (c != null) o.cint = c; if (cd != null) o.cad = cd; cmSet(cmDate(ts), o); render(); toast('Registro guardado.');
    }
    else if (a === 'editW') { const x = D.weights.find(r => r.id === b.dataset.id); if (x) editWModal(x); }
    else if (a === 'saveW') {
      const p = num($('#ePeso').value), c = num($('#eCin').value), cd = num($('#eCad').value), d = dtGet('eDate', true);
      const bad = wErr(p, c, cd); if (bad) return toast(bad); if (!d) return toast('Elige la fecha.');
      const old = D.weights.find(r => r.id === b.dataset.id), oldF = old ? cmDate(old.ts) : null;
      const r = E.editWeight(D, b.dataset.id, { ts: new Date(d + 'T12:00').getTime(), peso: p, cintura: c, cadera: cd }); if (r.error) return toast(r.error);
      save(); if (oldF && oldF !== d) cmSet(oldF, { peso: null, cint: null, cad: null }); cmSet(d, { peso: p, cint: c, cad: cd }); closeModal(); render(); toast('Registro actualizado.');
    }
    else if (a === 'dlBad') { download(new Blob([badRaw], { type: 'application/json' }), 'ayunova-datos-danados-' + toInput(now()).slice(0, 10) + '.json'); badCopied = true; toast('Copia descargada. Ahora restaura tu último respaldo en Datos.'); renderBanners(); }
    else if (a === 'okBad') { badRaw = null; renderBanners(); }
    else if (a === 'pinOn') pinModal(false);
    else if (a === 'pinChange') pinModal(true);
    else if (a === 'pinSave') {
      const p1 = $('#pin1').value, p2 = $('#pin2').value;
      if (!/^\d{4,6}$/.test(p1)) return toast('El PIN debe tener de 4 a 6 números.'); if (p1 !== p2) return toast('Los PIN no coinciden.');
      setPin(p1).then(() => { closeModal(); render(); toast('PIN guardado. Se pedirá al abrir AyuNova.'); }).catch(() => toast('No se pudo guardar el PIN.'));
    }
    else if (a === 'pinOff') { if (confirm('¿Quitar el PIN? Cualquiera con tu teléfono podrá abrir AyuNova.')) { localStorage.removeItem(KEY_PIN); render(); toast('PIN quitado.'); } }
    else if (a === 'decOk') { const pw = $('#decPw').value; decryptJSON(pendingEnc, pw).then(j => { pendingEnc = null; prepareImport(j); }).catch(e => toast(e instanceof SyntaxError ? 'El contenido no es válido.' : 'Contraseña incorrecta o archivo dañado.')); }
    else if (a === 'undoImport') { const u = getJSON(KEY_UNDO); if (u && confirm('¿Volver a los datos que tenías antes de la última restauración (' + fmtDT(u.ts) + ')?')) { try { D = E.migrate(u.data, now()); localStorage.removeItem(KEY_UNDO); save(); render(); toast('Restauración deshecha.'); cmSync(); } catch (e) { toast('No se pudo deshacer: la copia está dañada.'); } } }
    else if (a === 'delW') { if (confirm('¿Borrar este registro? También se borra en Mi rutina y Calorías.')) { const x = D.weights.find(r => r.id === b.dataset.id); D.weights = D.weights.filter(r => r.id !== b.dataset.id); save(); if (x) cmSet(cmDate(x.ts), { peso: null, cint: null, cad: null }); render(); } }
    else if (a === 'range') { pesoRange = +b.dataset.d; render(); }
    else if (a === 'cat') { selCat = b.dataset.id; render(); }
    else if (a === 'redeem') { const r = E.redeem(D, lib, selCat, now()); if (r.error) return toast(r.error); save(); render(); toast('🎁 ¡Premio canjeado! Míralo en «Mis premios».'); }
    else if (a === 'sexo') { const bx = $('#sexoSel'); bx.dataset.v = b.dataset.v; bx.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); }
    else if (a === 'saveProfile') {
      const h = num($('#alt').value), nr = nacRead('nac'), nac = nr.iso, sx = ($('#sexoSel') || {}).dataset ? $('#sexoSel').dataset.v : '';
      if (h != null && (h < 100 || h > 230)) return toast('La altura va entre 100 y 230 cm.');
      if (nr.txt && !nac) return toast('Escribe la fecha de nacimiento así: 14/01/1977');
      const e = nac ? E.ageFromBirth(nac) : null;
      if (nac && (e < 8 || e > 120)) return toast('La fecha de nacimiento da una edad fuera de 8 a 120 años.');
      const h0 = D.profile.alturaCm; D.profile.alturaCm = h;
      if (nac) { D.profile.nac = nac; D.profile.edad = e; }
      if (sx) D.profile.sexo = sx;
      if (cmOk()) CLM.setPersona('ayunova', Object.assign({}, nac ? { nac } : {}, sx ? { sexo: sx } : {}));
      save(); if (h != null && h !== h0 && cmOk()) CLM.setEst('ayunova', h);
      toast(e != null && e < E.ADULT ? 'Datos guardados. Menores de 18: ayunos de máximo ' + E.MINOR_MAX + ' h.' : 'Datos guardados.'); render();
    }
    else if (a === 'testSound') playSound(readSound());
    else if (a === 'testAlert') { fireAlert({ type: 'end', key: 'test' + now() }); toast('Prueba: suena y llega el aviso. El aviso rojo solo sale cuando corresponde.'); }
    else if (a === 'notif') toggleNotif();
    else if (a === 'export') doExport(false);
    else if (a === 'share') doExport(true);
    else if (a === 'importOk') {
      try { localStorage.setItem(KEY_UNDO, JSON.stringify({ ts: now(), data: D })); } catch (e) { return toast('No hay espacio para guardar la copia previa: restauración cancelada.'); }
      D = pendingImport; pendingImport = null; badRaw = null; save(); closeModal(); render(); toast('Datos restaurados.'); cmSync();
    }
  });
  function readSound() { const r = document.querySelector('input[name=snd]:checked'); return { useCustom: r ? r.value === 'custom' : D.settings.useCustom, tone: $('#tone') ? $('#tone').value : D.settings.tone, volume: $('#vol') ? +$('#vol').value : D.settings.volume }; }
  async function toggleNotif() {
    if (!('Notification' in window)) return toast('Este navegador no permite avisos del sistema.');
    if (D.settings.notif) { D.settings.notif = false; save(); return render(); }
    const p = await Notification.requestPermission(); if (p !== 'granted') return toast('No se dio permiso para avisos.');
    D.settings.notif = true; save(); render(); showNote('AyuNova', 'Avisos del sistema activados.', 'ayunova-test'); scheduleSystem();
  }
  let pendingImport = null;
  document.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset && t.dataset.pt != null && editPlan) { const m = /^(\d{2}):(\d{2})/.exec(t.value); if (m) { editPlan[+t.dataset.pt].h = +m[1]; editPlan[+t.dataset.pt].m = +m[2]; refreshPlanLive(); } }
    else if (t.dataset && t.dataset.f && editPlan) { t.value = t.value.replace(/\D/g, '').slice(0, 2); editPlan[+t.dataset.i][t.dataset.f] = t.value === '' ? 0 : +t.value; refreshPlanLive(); }
    else if (t.id === 'encPw') encPw = t.value;
    else if (t.id === 'nac') CLM.mascaraEv(t);
    else if (t.id === 'vol') { $('#volTxt').textContent = t.value + '%'; D.settings.volume = +t.value; save(); }
  });
  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id && t.id.startsWith('fsIn_')) { const w = $('#fsWarn'); if (w) w.hidden = !(fromInput(dtGet('fsIn')) > now()); return; }
    if (t.id === 'nac') { nacAuto(); return; }
    if (t.id === 'aBan') { D.settings.alertBanner = t.checked; save(); }
    else if (t.id === 'aSnd') { D.settings.alertSound = t.checked; save(); }
    else if (t.id === 'tone') { D.settings.tone = t.value; save(); playSound({ tone: t.value, useCustom: false }); }
    else if (t.id === 'theme') { D.settings.theme = t.value; save(); render(); }
    else if (t.id === 'encChk') { encOn = t.checked; if (!encOn) encPw = ''; render(); }
    else if (t.name === 'snd') { if (t.value === 'custom' && !hasCustom) { t.checked = false; document.querySelector('input[name=snd][value=app]').checked = true; return toast('Primero elige un audio.'); } D.settings.useCustom = t.value === 'custom'; save(); render(); }
    else if (t.id === 'sndFile' && t.files[0]) { const f = t.files[0]; if (f.size > 5e6) return toast('El audio es muy pesado (máximo 5 MB).'); try { await idbSet('sound', f); hasCustom = true; D.settings.useCustom = true; save(); render(); toast('Sonido guardado.'); } catch (e) { toast('No se pudo guardar el audio.'); } }
    else if (t.id === 'impF' && t.files[0]) {
      try { const j = JSON.parse(await t.files[0].text());
        if (j && j.cifrado === 1) {
          if (!hasCrypto) throw new Error('Este navegador no puede abrir respaldos con contraseña.');
          pendingEnc = j; modal(`<h2>Respaldo protegido</h2><p class="muted">Este respaldo tiene contraseña.</p><label for="decPw">Contraseña</label><input type="password" id="decPw" class="fld" autocomplete="off"><div class="row" style="margin-top:12px"><button class="primary" data-act="decOk">Abrir</button><button data-act="closeModal">Cancelar</button></div>`);
        } else prepareImport(j);
      } catch (e) { toast(e instanceof SyntaxError ? 'El archivo no es un respaldo válido.' : (e.message || 'Archivo no válido.')); } t.value = '';
    }
  });

  /* ---------- reloj ---------- */
  function live() { if (tab === 'ayuno') liveAyuno(); }
  function loop() {
    const ev = E.tick(D, now());
    if (E.snapGoal(D, now())) save();
    if (ev.length) { save(); ev.forEach(fireAlert); scheduleSystem(); if (tab === 'inicio' || tab === 'ayuno') render(); }
    live(); renderAlertChip();
  }
  setInterval(loop, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = now(); return; }
    if (!locked && getPin() && hiddenAt && now() - hiddenAt > 60000) lockNow();
    loop(); renderBanners();
    if (cmOk()) { CLM.marcar('ayunova'); if (cmPull() && !locked) render(); }
  });

  /* ---------- medidas compartidas con Mi rutina y Calorías (medidas.js) ---------- */
  const CMN = { mirutina: 'Mi rutina', ayunova: 'AyuNova', calorias: 'Calorías' };
  const cmOk = () => !!(window.CLM && CLM.available());
  const cmDate = ts => toInput(ts).slice(0, 10);
  const cmTs = f => new Date(f + 'T12:00').getTime();
  const cmBad = (k, v) => { const R = CLM.RANGE[k]; return !(typeof v === 'number' && v >= R[0] && v <= R[1]); };
  const cmValid = x => (x.peso == null || !cmBad('peso', x.peso)) && (x.cintura == null || !cmBad('cint', x.cintura)) && (x.cadera == null || !cmBad('cad', x.cadera));
  const cmImc = (peso, alt) => peso != null && alt ? +(peso / Math.pow(alt / 100, 2)).toFixed(1) : null;
  function wErr(p, c, cd) {
    if (p == null && c == null && cd == null) return 'Anota peso, cintura o cadera.';
    if (p != null && (p < 20 || p > 400)) return 'Anota un peso válido en kg (20 a 400).';
    if (c != null && (c < 30 || c > 250)) return 'La cintura va entre 30 y 250 cm.';
    if (cd != null && (cd < 30 || cd > 250)) return 'La cadera va entre 30 y 250 cm.';
    return '';
  }
  function cmSet(f, o) { if (cmOk()) CLM.set('ayunova', f, o); }
  function cmOwn() { // por fecha, el último valor de cada medida
    const m = {};
    D.weights.forEach(x => { const f = cmDate(x.ts), r = m[f] || (m[f] = { f }); if (x.peso != null) r.peso = x.peso; if (x.cintura != null) r.cint = x.cintura; if (x.cadera != null) r.cad = x.cadera; });
    return Object.keys(m).sort().map(f => m[f]);
  }
  function cmPull() { // lo compartido pasa a AyuNova (agrega, corrige y quita lo borrado en otra app)
    if (!cmOk() || badRaw) return false;
    let ch = false; const live = {}; CLM.lista().forEach(x => { live[x.f] = x; });
    const n0 = D.weights.length; D.weights = D.weights.filter(x => live[cmDate(x.ts)] || !cmValid(x)); if (D.weights.length !== n0) ch = true;
    const alt = D.profile.alturaCm;
    Object.keys(live).forEach(f => {
      const x = live[f], same = D.weights.filter(r => cmDate(r.ts) === f && cmValid(r)), r = same[same.length - 1];
      if (!r) {
        let id, i = D.weights.length; do { id = 'w' + cmTs(f) + '-m' + (i++); } while (D.weights.some(q => q.id === id));
        D.weights.push({ id, ts: cmTs(f), peso: x.peso, cintura: x.cint, cadera: x.cad, imc: cmImc(x.peso, alt), alturaCm: alt || null }); ch = true;
      } else if (r.peso !== x.peso || r.cintura !== x.cint || r.cadera !== x.cad) {
        Object.assign(r, { peso: x.peso, cintura: x.cint, cadera: x.cad, imc: cmImc(x.peso, alt || r.alturaCm) }); ch = true;
      }
    });
    const e = CLM.estatura(); if (e != null && D.profile.alturaCm !== e) { D.profile.alturaCm = e; ch = true; }
    const pe = CLM.persona(); // fecha de nacimiento y sexo compartidos; la edad se calcula cada vez
    if (pe.nac) { if (D.profile.nac !== pe.nac) { D.profile.nac = pe.nac; ch = true; } if (D.profile.edad !== pe.edad) { D.profile.edad = pe.edad; ch = true; } }
    if (pe.sexo && D.profile.sexo !== pe.sexo) { D.profile.sexo = pe.sexo; ch = true; }
    if (ch) { D.weights.sort((a, b) => a.ts - b.ts); save(); }
    return ch;
  }
  function cmSync() {
    if (!cmOk() || badRaw) return;
    CLM.copiaUnica('ayunova', { weights: D.weights, alturaCm: D.profile.alturaCm });
    CLM.importarPersona('ayunova', D.profile.nac, D.profile.sexo); // lo de un respaldo solo entra si falta en lo compartido
    const r = CLM.importar('ayunova', cmOwn(), D.profile.alturaCm), c = r && r.conflicts[0]; let t = '';
    if (c) t = 'Medidas: el ' + c.f.split('-').reverse().join('-') + ' había ' + c.otro + ' y quedó ' + c.quedo + '.';
    else if (r && r.est) t = 'Altura distinta en otra app (' + r.est.otro + ' cm). Quedó ' + r.est.quedo + ' cm.';
    const ch = cmPull(); CLM.marcar('ayunova'); if (t) toast(t); if ((ch || t) && !locked) render();
  }
  function cmChip() {
    if (!cmOk()) return '';
    const v = CLM.vistoEn('ayunova'); let t;
    if (!v.length) t = 'aún no vistas en Mi rutina ni Calorías';
    else { const m = Math.round((now() - v[0].t) / 60000); t = 'visto en ' + CMN[v[0].app] + ' ' + (m < 2 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' d'); }
    return `<div style="font-size:12px;padding:4px 10px;border-radius:8px;background:#e3f1e8;color:#1f6b3d;display:inline-block;margin:0 0 8px">🔗 Medidas compartidas · ${t}</div>`;
  }
  if (window.CLM) CLM.vigilar(() => { if (cmPull() && !locked) render(); });

  /* ---------- arranque ---------- */
  idbGet('sound').then(b => { hasCustom = !!b; if (tab === 'datos') render(); }).catch(() => {});
  if (getPin()) locked = true;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { persisted = p; if (tab === 'datos' && !locked) render(); }).catch(() => {});
  loadLib(); render(); loop(); scheduleSystem(); cmSync();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(r => { window.__swReg = r; }).catch(() => {});
  // Versión nueva: la avisa actualizacion.js (aviso verde); ya no se recarga sola para no cortar lo que estés haciendo.
})();
