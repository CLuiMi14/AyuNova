/* AyuNova - pantallas. La lógica está en engine.js. Datos solo en este dispositivo (localStorage + IndexedDB). */
(function () {
  'use strict';
  const E = window.Engine, H = E.H, DAY = E.DAY, APP_VERSION = '1.0.0';
  const KEY = 'ayunova:data', KEY_LIB = 'ayunova:premios';
  const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const now = () => Date.now();
  const $ = s => document.querySelector(s);
  const pad = n => String(Math.floor(n)).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtHMS = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 3600) + ':' + pad(s % 3600 / 60) + ':' + pad(s % 60); };
  const fmtHM = ms => { const m = Math.max(0, Math.floor(ms / 60000)); return Math.floor(m / 60) + ':' + pad(m % 60); };
  const fmtDT = ts => new Date(ts).toLocaleString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fmtD = ts => new Date(ts).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
  const toInput = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fromInput = v => { const t = new Date(v).getTime(); return isNaN(t) ? null : t; };
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };

  /* ---------- datos ---------- */
  let D;
  function load() {
    try { const raw = localStorage.getItem(KEY); D = raw ? E.migrate(JSON.parse(raw), now()) : E.defaultData(now()); }
    catch (e) { D = E.defaultData(now()); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('No se pudo guardar: el almacenamiento está lleno.'); } }
  load();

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
  function fireAlert(ev) {
    const msg = ev.type === 'start' ? ['Hora de iniciar tu ayuno', 'Empieza tu ayuno de ' + D.cur.hours + ' h. ¡Tú puedes!'] : ['Terminó tu ayuno', 'Ya puedes comer. Entra a Ayuno y toca «Terminar ayuno» para confirmar.'];
    if (D.settings.alertBanner) { banners.push({ id: ev.key, t: msg[0], b: msg[1] }); renderBanners(); }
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
    const title = c.phase === 'fasting' ? 'Terminó tu ayuno' : 'Hora de iniciar tu ayuno';
    navigator.serviceWorker.ready.then(r => r.showNotification(title, { tag: 'ayunova-prog', icon: 'icon-192.png', showTrigger: new window.TimestampTrigger(t) })).catch(() => {});
  }
  function renderBanners() {
    const el = $('#banners'); let h = banners.map((b, i) => `<div class="banner alert" role="alert">🚩<div style="flex:1"><b>${esc(b.t)}</b>${esc(b.b)}</div><button data-act="closeBanner" data-i="${i}">OK</button></div>`).join('');
    const since = now() - (D.lastBackup || D.createdTs);
    if (since >= 6 * DAY) h += `<div class="banner info">💾<div style="flex:1"><b>Respaldo pendiente</b>Han pasado ${Math.floor(since / DAY)} días sin respaldar tus datos.</div><button data-act="goto" data-tab="datos">Ir</button></div>`;
    el.innerHTML = h;
  }

  /* ---------- navegación ---------- */
  const TABS = [['inicio', '🏠', 'Inicio'], ['plan', '📅', 'Plan'], ['ayuno', '⏱️', 'Ayuno'], ['peso', '⚖️', 'Peso'], ['premios', '🎁', 'Premios'], ['datos', '⚙️', 'Datos']];
  let tab = 'inicio', editPlan = null, pesoRange = 30;
  function renderNav() { $('#nav').innerHTML = TABS.map(t => `<button data-act="goto" data-tab="${t[0]}" class="${tab === t[0] ? 'sel' : ''}" aria-label="${t[2]}"><span>${t[1]}</span>${t[2]}</button>`).join(''); }
  function render() {
    document.documentElement.dataset.theme = D.settings.theme;
    renderNav(); renderBanners();
    const v = $('#view'); v.innerHTML = ({ inicio: vInicio, plan: vPlan, ayuno: vAyuno, peso: vPeso, premios: vPremios, datos: vDatos })[tab]();
    if (tab === 'plan') refreshPlanLive();
    live();
  }
  function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3500); }
  function modal(html) { const m = $('#modal'); m.className = 'modal'; m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }

  /* ---------- anillo con silueta ---------- */
  const BODY = 'M50 34 Q66 34 74 44 L86 98 L76 101 L66 66 L66 192 L54 192 L50 118 L46 192 L34 192 L34 66 L24 101 L14 98 L26 44 Q34 34 50 34 Z';
  function ringSVG(st) {
    const R = 140, C = 2 * Math.PI * R, p = st.progress || 0, red = st.overdue, col = red ? 'var(--red)' : 'var(--green)';
    const fill = red ? '#d33a2c' : '#3f9d66';
    const fast = st.phase === 'fasting';
    const L = fast ? ['faltan para comer', st.overdue ? '0:00:00' : fmtHMS(st.leftMs)] : ['faltan para iniciar ayuno', fmtHMS(st.leftMs)];
    const Rr = fast ? ['llevas de ayuno', fmtHMS(st.doneMs)] : ['llevas comiendo', fmtHMS(st.doneMs)];
    const over = st.overdue ? `<text x="150" y="228" text-anchor="middle" font-size="14" font-weight="700" fill="#b3261e">+${fmtHM(st.overMs)} te pasaste del término</text><text x="150" y="82" text-anchor="middle" font-size="22">🚩</text>` : '';
    return `<svg viewBox="0 0 300 300" role="img" aria-label="Reloj de ayuno">
      <circle cx="150" cy="150" r="${R}" fill="none" stroke="var(--line)" stroke-width="12"/>
      <circle cx="150" cy="150" r="${R}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 150 150)"/>
      <circle cx="150" cy="150" r="128" fill="#faebd7"/>
      <svg x="118" y="88" width="64" height="128" viewBox="0 0 100 200">
        <defs><clipPath id="cp"><rect x="0" y="${(200 * (1 - p)).toFixed(1)}" width="100" height="${(200 * p).toFixed(1)}"/></clipPath></defs>
        <circle cx="50" cy="16" r="15" fill="none" stroke="#b9a98f" stroke-width="3"/><path d="${BODY}" fill="none" stroke="#b9a98f" stroke-width="3" stroke-linejoin="round"/>
        <g clip-path="url(#cp)"><circle cx="50" cy="16" r="15" fill="${fill}"/><path d="${BODY}" fill="${fill}"/></g>
      </svg>
      <g fill="#3a2f22" text-anchor="middle"><text x="70" y="134" font-size="11">${L[0]}</text><text x="70" y="156" font-size="17" font-weight="700" fill="${red ? '#b3261e' : '#3a2f22'}">${L[1]}</text>
      <text x="230" y="134" font-size="11">${Rr[0]}</text><text x="230" y="156" font-size="17" font-weight="700">${Rr[1]}</text></g>${over}</svg>`;
  }
  function stateText(st) {
    if (st.phase === 'none') return '';
    if (st.phase === 'fasting') return st.overdue ? '🚩 Confirma el fin de tu ayuno' : '🟢 Ayunando';
    return '🍽️ Ventana de comida';
  }
  function ringMsg(st) {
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
    else if (st.phase === 'fasting') estado = `<div class="status ${st.overdue ? 'red' : ''}">${stateText(st)}</div><p class="muted" style="text-align:center">${st.overdue ? 'Terminaba ' : 'Termina '}${fmtDT(st.endTs)}</p><button class="primary fld" data-act="goto" data-tab="ayuno">Ver mi reloj</button>`;
    else estado = `<div class="status">${stateText(st)}</div><p class="muted" style="text-align:center">Tu próximo ayuno empieza ${fmtDT(st.nextStartTs)} (${st.nextHours} h)</p><button class="primary fld" data-act="goto" data-tab="ayuno">Ver mi reloj</button>`;
    return `<div class="card"><div class="muted">Frase del día</div><div class="big">${fr ? '“' + esc(fr.texto) + '”' : '…'}</div></div>
    <div class="card"><h2>Estado</h2>${estado}</div>
    <div class="card"><h2>Elegir ayuno (todos los días)</h2><div class="presets">${[12, 14, 16, 18, 20, 24, 36, 48].map(h => {
      const lock = (h === 36 && !u.u36) || (h === 48 && !u.u48) || h > u.maxHours; return `<button data-act="preset" data-h="${h}" class="${sel === h ? 'sel' : ''}" ${lock ? 'aria-disabled="true" style="opacity:.5"' : ''}>${lock ? '🔒' : ''}${h} h</button>`;
    }).join('')}</div><p class="muted">36 h se abre al completar un ayuno de 24 h al 100%; 48 h al completar uno de 36 h al 100%. Puedes ajustar cada día en <b>Plan</b>.</p></div>
    <div class="card"><h2>Meta de la semana</h2><div class="row" style="justify-content:space-between"><b>${Math.floor(wp.done)} h de ${wp.goal} h</b><span class="muted">${pct}%</span></div><div class="bar"><i style="width:${pct}%"></i></div>
    <p class="muted">Cumple el 100% de tus horas de la semana y ganas 1 premio 🎁 (tienes ${E.prizesAvailable(D)}).</p></div>
    ${da ? `<div class="card"><div class="muted">Para saber</div><h3 style="margin-top:2px">${esc(da.titulo)}</h3><div>${esc(da.texto)}</div></div>` : ''}`;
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
      <p class="muted">Meta semanal: <b id="goalTxt">${E.weeklyGoal({ days: planView() })} h</b>${e ? ` · máximo por día: ${u.maxHours} h (según lo que hayas desbloqueado)` : ''}</p>
      <div class="row">${e ? '<button class="primary" data-act="planSave">Guardar</button><button data-act="planCancel">Cancelar</button>' : '<button data-act="planEdit">✏ Editar</button>'}</div></div>
    <div class="card">${planTable('Inicio', [
      { lab: 'Hr.', cell: (d, i, ed) => ed ? inp('h', i, d.h) : `<span class="cell">${pad(d.h)}</span>` },
      { lab: 'Min.', cell: (d, i, ed) => ed ? inp('m', i, d.m) : `<span class="cell">${pad(d.m)}</span>` }], e)}
      ${planTable('Horas de ayuno', [{ lab: 'Hrs.', cell: (d, i, ed) => ed ? inp('hours', i, d.hours) : `<span class="cell">${pad(d.hours)}</span>` }], e)}
      ${planTable('Fin automático', [{ lab: 'Hr.', cell: fin('h') }, { lab: 'Min.', cell: fin('m') }, { lab: 'Día', cell: fin('dia') }], e)}
      <p class="muted">Día: 0 = termina el mismo día, +1 = al día siguiente. El fin se calcula solo (inicio + horas).</p></div>`;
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
      if (d.hours > u.maxHours) return toast(DAYS[i] + ': ' + d.hours + ' h aún está bloqueado. Máximo por ahora: ' + u.maxHours + ' h.'); }
    D.plan.days = editPlan.map(x => ({ h: x.h, m: x.m, hours: x.hours })); editPlan = null; save(); render(); toast('Plan guardado.');
  }

  /* ---------- AYUNO ---------- */
  function vAyuno() {
    const st = E.status(D, now());
    const hist = D.history.slice(-10).reverse();
    if (st.phase === 'none') return `<div class="card"><h2>Ayuno</h2><p>Aún no has empezado un ayuno.</p><button class="primary fld" data-act="startFirst">Comenzar mi primer ayuno</button></div>`;
    return `<div class="card"><div class="ringbox" id="ringBox"></div><div class="status" id="stTxt"></div><div class="ringmsg" id="ringMsg"></div>
      <div class="muted" style="text-align:center" id="nextTxt"></div>
      <div class="row" style="margin-top:10px">${st.phase === 'fasting' ? '<button class="primary" data-act="finish">Terminar ayuno</button><button data-act="adjStart">Ajustar inicio</button>' : ''}<button data-act="stages">ⓘ Etapas</button></div></div>
      <div class="card"><h3 style="margin-top:0">Últimos ayunos</h3>${hist.length ? hist.map(h => `<div class="hist"><span>${fmtDT(h.startTs)}</span><span>${(h.actualH).toFixed(1)} h de ${h.plannedH} h ${h.completed ? '✅' : '▫️'}</span></div>`).join('') : '<p class="muted">Aquí verás tus ayunos terminados.</p>'}</div>`;
  }
  function liveAyuno() {
    const st = E.status(D, now()), rb = $('#ringBox'); if (!rb) return;
    rb.innerHTML = ringSVG(st); $('#stTxt').textContent = stateText(st); $('#stTxt').className = 'status' + (st.overdue ? ' red' : '');
    $('#ringMsg').textContent = ringMsg(st);
    $('#nextTxt').textContent = st.phase === 'eating' ? 'Próximo ayuno: ' + fmtDT(st.nextStartTs) + ' (' + st.nextHours + ' h)' : (st.overdue ? 'Terminaba ' : 'Termina ') + fmtDT(st.endTs) + ' · ayuno de ' + st.hours + ' h';
  }
  function stagesModal() {
    const st = E.status(D, now()), cur = st.phase === 'fasting' ? st.stage : -1;
    modal(`<h2>Etapas del ayuno</h2><p class="muted">Tiempos aproximados: varían según la persona, su última comida y su actividad.</p>${E.STAGES.map((s, i) => `<div class="stage ${i === cur ? 'cur' : ''}"><b>${s.to === Infinity ? s.from + ' h o más' : s.from + ' a ' + s.to + ' h'}: ${s.name}</b>${i === cur ? ' ← estás aquí' : ''}<div class="muted">${s.desc}</div></div>`).join('')}
      <p class="muted">Fuentes: Healthline, «What Are the Different Stages of Fasting?» (healthline.com/nutrition/stages-of-fasting) y Mindbodygreen, «Stages of fasting». No es consejo médico.</p><button class="fld primary" data-act="closeModal">Cerrar</button>`);
  }
  function finishModal() {
    const c = D.cur, pe = E.plannedEnd(c), can = pe <= now();
    modal(`<h2>Terminar ayuno</h2><p class="muted">Indica a qué hora dejaste de ayunar (puede ser antes de ahora).</p><label for="endIn">Hora real de término</label>
      <input type="datetime-local" id="endIn" class="fld" value="${toInput(now())}" max="${toInput(now())}">
      ${can ? `<button class="fld" style="margin-top:8px" data-act="endPlan" data-v="${toInput(pe)}">Terminó a la hora del plan (${fmtDT(pe)})</button>` : `<p class="muted">Aún no llega la hora del plan (${fmtDT(pe)}). Si terminas antes, el ayuno no contará como completado al 100%.</p>`}
      <div class="row" style="margin-top:12px"><button class="primary" data-act="finishOk">Confirmar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function adjModal() {
    modal(`<h2>Ajustar hora de inicio</h2><label for="stIn">Hora real de inicio del ayuno</label><input type="datetime-local" id="stIn" class="fld" value="${toInput(D.cur.startTs)}" max="${toInput(now())}">
      <p class="muted">El fin se recalcula con las ${D.cur.hours} h de este ayuno.</p><div class="row"><button class="primary" data-act="adjOk">Guardar</button><button data-act="closeModal">Cancelar</button></div>`);
  }
  function startModal() {
    modal(`<h2>Comenzar ayuno</h2><p class="muted">¿Desde qué hora estás ayunando? (la hora en que terminaste de comer)</p><label for="fsIn">Hora de inicio</label>
      <input type="datetime-local" id="fsIn" class="fld" value="${toInput(now())}" max="${toInput(now())}"><div class="row" style="margin-top:12px"><button class="primary" data-act="startOk">Comenzar</button><button data-act="closeModal">Cancelar</button></div>`);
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
    const last = p[p.length - 1]; g += `<text x="${W - R}" y="15" font-size="12" font-weight="700" text-anchor="end">${last.v} ${unit}</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${title}">${g}</svg>`;
  }
  function vPeso() {
    const w = D.weights, ranges = [[14, '2 sem'], [30, '1 mes'], [90, '3 meses'], [180, '6 meses'], [365, '12 meses']];
    return `<div class="card"><h2>Registrar</h2><div class="row"><div><label for="wDate">Fecha</label><input type="date" id="wDate" value="${toInput(now()).slice(0, 10)}"></div></div>
      <div class="row nw"><div><label for="wPeso">Peso (kg)</label><input id="wPeso" inputmode="decimal" class="fld" placeholder="70,5"></div><div><label for="wCin">Cintura (cm)</label><input id="wCin" inputmode="decimal" class="fld"></div><div><label for="wCad">Cadera (cm)</label><input id="wCad" inputmode="decimal" class="fld"></div></div>
      <p class="muted">${D.profile.alturaCm ? 'IMC se calcula con tu altura: ' + D.profile.alturaCm + ' cm.' : 'Anota tu altura en Datos para calcular el IMC.'}</p><button class="primary fld" data-act="addW">Guardar registro</button></div>
    <div class="card"><div class="ranges">${ranges.map(r => `<button data-act="range" data-d="${r[0]}" class="${pesoRange === r[0] ? 'sel' : ''}" style="padding:6px 4px;min-height:38px">${r[1]}</button>`).join('')}</div></div>
    <div class="card">${lineChart('Peso', 'kg', w.map(x => ({ ts: x.ts, v: x.peso })), pesoRange)}<div style="height:10px"></div>${lineChart('Cintura', 'cm', w.map(x => ({ ts: x.ts, v: x.cintura })), pesoRange)}<div style="height:10px"></div>${lineChart('Cadera', 'cm', w.map(x => ({ ts: x.ts, v: x.cadera })), pesoRange)}</div>
    <div class="card"><h3 style="margin-top:0">Historial</h3>${w.length ? w.slice().reverse().map(x => `<div class="hist"><span>${fmtD(x.ts)}</span><span>${x.peso} kg${x.cintura != null ? ' · cint. ' + x.cintura : ''}${x.cadera != null ? ' · cad. ' + x.cadera : ''}${x.imc ? ' · IMC ' + x.imc : ''}</span><button data-act="delW" data-id="${esc(x.id)}" aria-label="Borrar" style="min-height:30px;padding:0 8px">✕</button></div>`).join('') : '<p class="muted">Aún no hay registros.</p>'}</div>`;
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
    return `<div class="card"><h2>Mis datos</h2><div class="row nw"><div><label for="alt">Altura (cm)</label><input id="alt" inputmode="numeric" class="fld" value="${D.profile.alturaCm || ''}"></div><div><label for="edad">Edad</label><input id="edad" inputmode="numeric" class="fld" value="${D.profile.edad || ''}"></div></div><button class="fld primary" style="margin-top:10px" data-act="saveProfile">Guardar</button></div>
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
    <div class="card"><h2>Respaldo</h2><p class="muted">Último respaldo: ${D.lastBackup ? fmtDT(D.lastBackup) : 'nunca'}. Tus datos solo existen en este teléfono: respalda cada semana (te avisamos a los 6 días).</p>
      <div class="row"><button class="primary" data-act="export">⬇ Exportar respaldo</button><button data-act="share">📤 Enviar…</button></div>
      <label for="impF">Restaurar desde un archivo</label><input type="file" id="impF" accept="application/json,.json" class="fld"></div>
    <div class="card"><h2>Apariencia</h2><select id="theme" class="fld"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Automático</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Claro</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Oscuro</option></select></div>
    <div class="card"><h2>Acerca de</h2><p class="muted">AyuNova ${APP_VERSION} · formato de datos v${E.VERSION}. Tus datos no se envían a ningún servidor; solo se descarga la lista de premios. El ayuno no es adecuado para todas las personas: consulta a tu médico, sobre todo si tomas medicamentos o tienes una condición de salud.</p><button class="danger fld" data-act="wipe">Borrar todos mis datos</button></div>`;
  }
  function backupBlob() { return new Blob([JSON.stringify(Object.assign({ app: 'AyuNova', exportado: new Date().toISOString() }, D), null, 1)], { type: 'application/json' }); }
  const backupName = () => 'ayunova-respaldo-' + toInput(now()).slice(0, 10) + '.json';

  /* ---------- acciones ---------- */
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
    ctx();
    if (a === 'goto') { tab = b.dataset.tab; editPlan = null; render(); window.scrollTo(0, 0); }
    else if (a === 'closeBanner') { banners.splice(+b.dataset.i, 1); renderBanners(); }
    else if (a === 'closeModal') closeModal();
    else if (a === 'startFirst') startModal();
    else if (a === 'startOk') { const t = fromInput($('#fsIn').value); if (t == null) return toast('Indica una hora válida.'); const r = E.startFirst(D, t, now()); if (r.error) return toast(r.error); if (!D.cur) toast('Tu plan no tiene días con ayuno.'); save(); closeModal(); tab = 'ayuno'; render(); }
    else if (a === 'preset') { const h = +b.dataset.h, u = E.unlocks(D); if (h > u.maxHours) return toast(h === 36 ? 'Se desbloquea al completar un ayuno de 24 h al 100%.' : h === 48 ? 'Se desbloquea al completar un ayuno de 36 h al 100%.' : 'Aún bloqueado.'); D.plan.days.forEach(d => d.hours = h); save(); render(); toast('Todos los días quedaron en ' + h + ' h.'); }
    else if (a === 'planEdit') { editPlan = D.plan.days.map(x => Object.assign({}, x)); render(); }
    else if (a === 'planCancel') { editPlan = null; render(); }
    else if (a === 'planSave') planSave();
    else if (a === 'stages') stagesModal();
    else if (a === 'finish') finishModal();
    else if (a === 'endPlan') $('#endIn').value = b.dataset.v;
    else if (a === 'finishOk') {
      const t = fromInput($('#endIn').value); if (t == null) return toast('Indica una hora válida.'); const before = E.prizesAvailable(D);
      const r = E.finishFast(D, t, now()); if (r.error) return toast(r.error); save(); closeModal(); banners = []; render(); scheduleSystem();
      toast(r.completed ? (E.prizesAvailable(D) > before ? '🎁 ¡Completaste tu meta semanal! Ganaste un premio.' : '✅ ¡Ayuno completado al 100%!') : 'Ayuno terminado (no llegó al 100% de las horas).');
    }
    else if (a === 'adjStart') adjModal();
    else if (a === 'adjOk') { const t = fromInput($('#stIn').value); if (t == null) return toast('Indica una hora válida.'); const r = E.setStart(D, t, now()); if (r.error) return toast(r.error); save(); closeModal(); render(); }
    else if (a === 'addW') {
      const p = num($('#wPeso').value), c = num($('#wCin').value), cd = num($('#wCad').value), d = $('#wDate').value;
      if (p == null || p < 20 || p > 400) return toast('Anota un peso válido en kg.'); if (!d) return toast('Elige la fecha.');
      const ts = new Date(d + 'T12:00').getTime(); E.addWeight(D, { ts, peso: p, cintura: c, cadera: cd }); save(); render(); toast('Registro guardado.');
    }
    else if (a === 'delW') { if (confirm('¿Borrar este registro?')) { D.weights = D.weights.filter(x => x.id !== b.dataset.id); save(); render(); } }
    else if (a === 'range') { pesoRange = +b.dataset.d; render(); }
    else if (a === 'cat') { selCat = b.dataset.id; render(); }
    else if (a === 'redeem') { const r = E.redeem(D, lib, selCat, now()); if (r.error) return toast(r.error); save(); render(); toast('🎁 ¡Premio canjeado! Míralo en «Mis premios».'); }
    else if (a === 'saveProfile') { const h = num($('#alt').value), e = num($('#edad').value); if (h != null && (h < 100 || h > 230)) return toast('La altura va entre 100 y 230 cm.'); D.profile.alturaCm = h; D.profile.edad = e; save(); toast('Datos guardados.'); }
    else if (a === 'testSound') playSound(readSound());
    else if (a === 'testAlert') { fireAlert({ type: 'end', key: 'test' + now() }); }
    else if (a === 'notif') toggleNotif();
    else if (a === 'export') { const url = URL.createObjectURL(backupBlob()), l = document.createElement('a'); l.href = url; l.download = backupName(); l.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); D.lastBackup = now(); save(); render(); toast('Respaldo descargado. Guárdalo o envíalo a tu correo o nube.'); }
    else if (a === 'share') { const f = new File([backupBlob()], backupName(), { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Respaldo AyuNova' }).then(() => { D.lastBackup = now(); save(); render(); }).catch(() => {}); else toast('Tu navegador no permite compartir archivos: usa «Exportar respaldo».'); }
    else if (a === 'wipe') { if (confirm('Se borrarán TODOS tus datos de este dispositivo. ¿Seguro?') && confirm('Última confirmación: no se puede deshacer. ¿Borrar todo?')) { localStorage.removeItem(KEY); idbDel('sound'); load(); hasCustom = false; tab = 'inicio'; render(); } }
    else if (a === 'importOk') { D = pendingImport; pendingImport = null; save(); closeModal(); render(); toast('Datos restaurados.'); }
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
    if (t.dataset && t.dataset.f && editPlan) { t.value = t.value.replace(/\D/g, '').slice(0, 2); editPlan[+t.dataset.i][t.dataset.f] = t.value === '' ? 0 : +t.value; refreshPlanLive(); }
    else if (t.id === 'vol') { $('#volTxt').textContent = t.value + '%'; D.settings.volume = +t.value; save(); }
  });
  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id === 'aBan') { D.settings.alertBanner = t.checked; save(); }
    else if (t.id === 'aSnd') { D.settings.alertSound = t.checked; save(); }
    else if (t.id === 'tone') { D.settings.tone = t.value; save(); playSound({ tone: t.value, useCustom: false }); }
    else if (t.id === 'theme') { D.settings.theme = t.value; save(); render(); }
    else if (t.name === 'snd') { if (t.value === 'custom' && !hasCustom) { t.checked = false; document.querySelector('input[name=snd][value=app]').checked = true; return toast('Primero elige un audio.'); } D.settings.useCustom = t.value === 'custom'; save(); render(); }
    else if (t.id === 'sndFile' && t.files[0]) { const f = t.files[0]; if (f.size > 5e6) return toast('El audio es muy pesado (máximo 5 MB).'); try { await idbSet('sound', f); hasCustom = true; D.settings.useCustom = true; save(); render(); toast('Sonido guardado.'); } catch (e) { toast('No se pudo guardar el audio.'); } }
    else if (t.id === 'impF' && t.files[0]) {
      try { const j = JSON.parse(await t.files[0].text()); pendingImport = E.migrate(j, now());
        modal(`<h2>Restaurar respaldo</h2><p>Se reemplazarán los datos actuales por los del archivo: ${pendingImport.history.length} ayunos, ${pendingImport.weights.length} registros de peso, ${pendingImport.prizes.redeemed.length} premios canjeados.</p><div class="row"><button class="primary" data-act="importOk">Restaurar</button><button data-act="closeModal">Cancelar</button></div>`);
      } catch (e) { toast(e.message || 'Archivo no válido.'); } t.value = '';
    }
  });

  /* ---------- reloj ---------- */
  function live() { if (tab === 'ayuno') liveAyuno(); }
  function loop() {
    const ev = E.tick(D, now());
    if (ev.length) { save(); ev.forEach(fireAlert); scheduleSystem(); if (tab === 'inicio' || tab === 'ayuno') render(); }
    live();
  }
  setInterval(loop, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { loop(); renderBanners(); } });

  /* ---------- arranque ---------- */
  idbGet('sound').then(b => { hasCustom = !!b; if (tab === 'datos') render(); }).catch(() => {});
  loadLib(); render(); loop(); scheduleSystem();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
