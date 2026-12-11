/* AyuNova - motor (lógica pura, sin pantalla). Se usa en el navegador y en las pruebas de Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const H = 3600000, MIN = 60000, DAY = 86400000;
  const VERSION = 1; // versión del formato de datos
  const DEFAULT_HOURS = [12, 24, 12, 24, 12, 12, 12]; // Lun..Dom (martes y jueves 24 h)

  function defaultData(now) {
    return {
      v: VERSION, createdTs: now, lastBackup: null,
      profile: { alturaCm: null, edad: null },
      settings: { alertBanner: true, alertSound: true, tone: 'campana', useCustom: false, volume: 80, theme: 'auto', notif: false },
      plan: { days: DEFAULT_HOURS.map(h => ({ h: 20, m: 0, hours: h })) },
      cur: null, history: [], weights: [],
      prizes: { credited: [], redeemed: [] },
      alerts: {}
    };
  }

  /* ---------- fechas (hora local) ---------- */
  const dayIdx = ts => (new Date(ts).getDay() + 6) % 7; // 0 = lunes
  function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function atDay(ts, add, h, m) { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); d.setHours(h, m, 0, 0); return d.getTime(); }
  function weekStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - dayIdx(ts)); return d.getTime(); }
  function weekKey(ts) { const d = new Date(weekStart(ts)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /* ---------- plan ---------- */
  const weeklyGoal = plan => plan.days.reduce((s, d) => s + (d.hours || 0), 0);
  function nextSlot(plan, afterTs) {
    for (let i = 1; i <= 7; i++) {
      const t = atDay(afterTs, i, 0, 0), di = dayIdx(t), p = plan.days[di];
      if (p.hours > 0) return { startTs: atDay(afterTs, i, p.h, p.m), hours: p.hours, dateTs: startOfDay(t) };
    }
    return null;
  }
  function finCalc(day) { // fin automático de un día del plan
    const tot = day.h * 60 + day.m + day.hours * 60;
    return { h: Math.floor((tot % 1440) / 60), m: tot % 60, dia: Math.floor(tot / 1440) };
  }

  /* ---------- desbloqueos ---------- */
  function unlocks(d) {
    const u36 = d.history.some(x => x.plannedH >= 24 && x.completed);
    const u48 = d.history.some(x => x.plannedH >= 36 && x.completed);
    return { u36, u48, maxHours: u48 ? 48 : u36 ? 36 : 24 };
  }

  /* ---------- ciclo ---------- */
  function beginAt(d, startTs) { // empieza un ayuno en startTs según el plan de ese día
    const p = d.plan.days[dayIdx(startTs)];
    if (p.hours > 0) { d.cur = { phase: 'fasting', startTs, hours: p.hours, slotDate: startOfDay(startTs) }; return; }
    const n = nextSlot(d.plan, startTs);
    d.cur = n ? { phase: 'eating', startTs, nextStartTs: n.startTs, nextHours: n.hours, nextSlotDate: n.dateTs } : null;
  }
  function startFirst(d, startTs, now) {
    if (startTs > now) return { error: 'La hora de inicio no puede estar en el futuro.' };
    beginAt(d, startTs); return { ok: true };
  }
  const plannedEnd = cur => cur.startTs + cur.hours * H;

  // Avanza el reloj: ventana de comida -> ayuno a la hora fija. Devuelve eventos nuevos (para alertas).
  function tick(d, now) {
    const ev = [];
    const c = d.cur; if (!c) return ev;
    if (c.phase === 'eating' && now >= c.nextStartTs) {
      d.cur = { phase: 'fasting', startTs: c.nextStartTs, hours: c.nextHours, slotDate: c.nextSlotDate };
      pushEv(d, ev, 'start', d.cur.startTs, now);
    }
    if (d.cur.phase === 'fasting' && now >= plannedEnd(d.cur)) pushEv(d, ev, 'end', plannedEnd(d.cur), now);
    return ev;
  }
  function pushEv(d, ev, type, ts, now) {
    const key = type + ':' + ts;
    if (d.alerts[key]) return;
    d.alerts[key] = true;
    const keys = Object.keys(d.alerts); if (keys.length > 60) delete d.alerts[keys[0]];
    if (now - ts <= 6 * H) ev.push({ type, ts, key }); // si pasó hace mucho, no se avisa
  }

  function finishFast(d, endTs, now) {
    const c = d.cur;
    if (!c || c.phase !== 'fasting') return { error: 'No hay un ayuno en curso.' };
    if (endTs <= c.startTs) return { error: 'La hora de término debe ser posterior al inicio.' };
    if (endTs > now + MIN) return { error: 'La hora de término no puede estar en el futuro.' };
    const actualH = (endTs - c.startTs) / H;
    d.history.push({ id: 'f' + c.startTs, startTs: c.startTs, endTs, plannedH: c.hours, actualH, completed: endTs - c.startTs >= c.hours * H });
    const n = nextSlot(d.plan, c.slotDate);
    if (!n) d.cur = null;
    else if (endTs >= n.startTs) d.cur = { phase: 'fasting', startTs: endTs, hours: n.hours, slotDate: n.dateTs }; // se extendió: el siguiente empieza al terminar
    else d.cur = { phase: 'eating', startTs: endTs, nextStartTs: n.startTs, nextHours: n.hours, nextSlotDate: n.dateTs };
    const credited = creditWeek(d, c.startTs);
    return { ok: true, completed: d.history[d.history.length - 1].completed, credited };
  }
  function setStart(d, newStart, now) {
    const c = d.cur;
    if (!c || c.phase !== 'fasting') return { error: 'No hay un ayuno en curso.' };
    if (newStart > now) return { error: 'La hora de inicio no puede estar en el futuro.' };
    c.startTs = newStart; return { ok: true };
  }

  /* ---------- meta semanal y premios ---------- */
  function weekHoursDone(d, wk) {
    return d.history.filter(h => h.startTs >= wk && h.startTs < wk + 7 * DAY).reduce((s, h) => s + Math.min(h.actualH, h.plannedH), 0);
  }
  function creditWeek(d, ts) {
    const goal = weeklyGoal(d.plan), wk = weekStart(ts), key = weekKey(ts);
    if (goal > 0 && !d.prizes.credited.includes(key) && weekHoursDone(d, wk) >= goal - 1e-9) { d.prizes.credited.push(key); return true; }
    return false;
  }
  function weekProgress(d, now) {
    const wk = weekStart(now); let done = weekHoursDone(d, wk);
    const c = d.cur;
    if (c && c.phase === 'fasting' && c.startTs >= wk && c.startTs < now) done += Math.min((now - c.startTs) / H, c.hours);
    return { done, goal: weeklyGoal(d.plan) };
  }
  const prizesAvailable = d => d.prizes.credited.length - d.prizes.redeemed.length;
  function redeem(d, lib, cat, now, rnd) {
    if (prizesAvailable(d) <= 0) return { error: 'No tienes premios disponibles.' };
    const owned = new Set(d.prizes.redeemed.map(r => r.id));
    const left = ((lib && lib.premios) || []).filter(p => p.categoria === cat && !owned.has(p.id));
    if (!left.length) return { error: 'Ya tienes todos los premios de esta categoría. Cuando haya una actualización aparecerán nuevos; tu premio sigue guardado.' };
    const p = left[Math.floor((rnd ? rnd() : Math.random()) * left.length)];
    const r = { id: p.id, cat: p.categoria, ts: now, titulo: p.titulo, texto: p.texto, ejemplo: !!p.ejemplo };
    d.prizes.redeemed.push(r); return { ok: true, prize: r };
  }
  function daily(list, now, everyDays) {
    if (!list || !list.length) return null;
    const dd = new Date(now), n = Math.floor(Date.UTC(dd.getFullYear(), dd.getMonth(), dd.getDate()) / DAY);
    return list[Math.floor(n / everyDays) % list.length];
  }

  /* ---------- estado para pantalla ---------- */
  const STAGES = [
    { from: 0, to: 3, name: 'Estado alimentado', desc: 'Tu cuerpo está digiriendo y usando la energía de tu última comida.', msg: '¡Buen comienzo! Tu cuerpo aún usa la energía de tu última comida.' },
    { from: 3, to: 12, name: 'Pasando a tus reservas', desc: 'Baja la insulina y tu cuerpo empieza a usar el glucógeno (azúcar guardada).', msg: '¡Lo estás haciendo excelente! Tu cuerpo ya está pasando a sus reservas.' },
    { from: 12, to: 18, name: 'Quemando grasa', desc: 'El glucógeno del hígado baja y aumenta el uso de grasa como energía.', msg: '¡Vas muy bien! Tu cuerpo está usando más grasa como energía.' },
    { from: 18, to: 48, name: 'Cetosis y limpieza celular', desc: 'Puede aparecer cetosis y algunos estudios sugieren autofagia (limpieza de células). Varía según tu cuerpo y tu última comida.', msg: '¡Gran trabajo! Estás en una etapa avanzada. Toma agua y escucha a tu cuerpo.' },
    { from: 48, to: Infinity, name: 'Ayuno prolongado', desc: 'Solo con supervisión médica.', msg: 'Ayuno prolongado: solo con supervisión médica. Si te sientes mal, termina tu ayuno.' }
  ];
  const stageIndex = hours => STAGES.findIndex(s => hours >= s.from && hours < s.to);

  function status(d, now) {
    const c = d.cur; if (!c) return { phase: 'none' };
    if (c.phase === 'fasting') {
      const total = c.hours * H, el = Math.max(0, now - c.startTs), over = Math.max(0, el - total);
      return { phase: 'fasting', overdue: over > 0, progress: Math.min(1, el / total), leftMs: Math.max(0, total - el), doneMs: el, overMs: over, endTs: plannedEnd(c), stage: stageIndex(el / H), hours: c.hours };
    }
    const total = c.nextStartTs - c.startTs, el = Math.max(0, now - c.startTs);
    return { phase: 'eating', overdue: false, progress: total > 0 ? Math.max(0, (total - el) / total) : 0, leftMs: Math.max(0, c.nextStartTs - now), doneMs: el, nextStartTs: c.nextStartTs, nextHours: c.nextHours };
  }

  /* ---------- peso ---------- */
  function addWeight(d, w) {
    const alt = d.profile.alturaCm, imc = alt ? +(w.peso / Math.pow(alt / 100, 2)).toFixed(1) : null;
    d.weights.push({ id: 'w' + w.ts + '-' + d.weights.length, ts: w.ts, peso: w.peso, cintura: w.cintura, cadera: w.cadera, imc, alturaCm: alt || null });
    d.weights.sort((a, b) => a.ts - b.ts);
  }

  /* ---------- migraciones / respaldo ---------- */
  function migrate(raw, now) {
    if (!raw || typeof raw !== 'object') throw new Error('Archivo no válido.');
    if (typeof raw.v !== 'number') throw new Error('No parece un respaldo de AyuNova.');
    if (raw.v > VERSION) throw new Error('Este respaldo es de una versión más nueva de AyuNova.');
    // aquí irán las migraciones: if (raw.v < 2) { ...; raw.v = 2; }
    const base = defaultData(now), out = Object.assign(base, raw);
    out.profile = Object.assign(base.profile, raw.profile); out.settings = Object.assign(defaultData(now).settings, raw.settings);
    out.prizes = Object.assign({ credited: [], redeemed: [] }, raw.prizes);
    if (!raw.plan || !Array.isArray(raw.plan.days) || raw.plan.days.length !== 7) out.plan = defaultData(now).plan;
    out.history = raw.history || []; out.weights = raw.weights || []; out.alerts = raw.alerts || {}; out.v = VERSION;
    return out;
  }

  return { H, MIN, DAY, VERSION, defaultData, dayIdx, startOfDay, atDay, weekStart, weekKey, weeklyGoal, nextSlot, finCalc, unlocks, startFirst, beginAt, plannedEnd, tick, finishFast, setStart, weekHoursDone, weekProgress, prizesAvailable, redeem, daily, STAGES, stageIndex, status, addWeight, migrate };
});
