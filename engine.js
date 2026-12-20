/* AyuNova - motor (lógica pura, sin pantalla). Se usa en el navegador y en las pruebas de Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const H = 3600000, MIN = 60000, DAY = 86400000;
  const VERSION = 1; // versión del formato de datos
  const DEFAULT_HOURS = [12, 24, 12, 24, 12, 12, 12]; // Lun..Dom (martes y jueves 24 h)

  const defaultProg = () => ({ on: false, days: [], step: 1, cap: 24, startWk: null });
  function defaultData(now) {
    return {
      v: VERSION, createdTs: now, lastBackup: null,
      profile: { alturaCm: null, edad: null, nac: null, sexo: null },
      settings: { alertBanner: true, alertSound: true, tone: 'campana', useCustom: false, volume: 80, theme: 'auto', notif: false },
      plan: { days: DEFAULT_HOURS.map(h => ({ h: 20, m: 0, hours: h })), prog: defaultProg() },
      cur: null, history: [], weights: [], goals: {},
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
  /* ---------- ayuno progresivo: 1 o 2 días suben cada semana si se cumplió la anterior (si no, se repite) ---------- */
  const progOn = d => !!(d.plan.prog && d.plan.prog.on && d.plan.prog.days.length && d.plan.prog.startWk != null);
  function weekMet(d, wk) { // ¿se cumplieron los ayunos de los días progresivos de esa semana?
    return d.plan.prog.days.every(di => d.plan.days[di].hours <= 0 || d.history.some(h => h.completed && h.startTs >= wk && h.startTs < wk + 8 * DAY && weekStart(h.startTs) === wk && dayIdx(h.startTs) === di));
  }
  function progLevel(d, wk) { // cuántos aumentos lleva la semana que empieza en wk
    const p = d.plan.prog; let n = 0, w = p.startWk, guard = 0;
    while (w < wk && guard++ < 300) { if (weekMet(d, w)) n++; w = atDay(w, 7, 0, 0); }
    return n;
  }
  function hoursFor(d, di, ts) { // horas de ayuno del día di en la semana de ts (con progresivo)
    const base = d.plan.days[di].hours, age = ageOf(d);
    if (age != null && age < ADULT) return Math.min(base, MINOR_MAX); // menores: nunca más del tope
    if (base <= 0 || !progOn(d) || !d.plan.prog.days.includes(di)) return base;
    const p = d.plan.prog;
    return Math.min(base + progLevel(d, weekStart(ts)) * p.step, Math.max(p.cap, base));
  }
  const progExtra = (d, di, ts) => hoursFor(d, di, ts) - d.plan.days[di].hours;
  function goalFor(d, wk) { let s = 0; for (let i = 0; i < 7; i++) s += hoursFor(d, i, wk); return s; }
  function setProg(d, on, now) { // activar/desactivar: al activar, esta semana es el nivel 0
    const p = d.plan.prog || (d.plan.prog = defaultProg());
    p.on = !!on; p.startWk = on ? weekStart(now) : null;
  }
  function nextSlot(plan, afterTs, d) {
    for (let i = 1; i <= 7; i++) {
      const t = atDay(afterTs, i, 0, 0), di = dayIdx(t), p = plan.days[di], hrs = d ? hoursFor(d, di, t) : p.hours;
      if (hrs > 0) return { startTs: atDay(afterTs, i, p.h, p.m), hours: hrs, dateTs: startOfDay(t) };
    }
    return null;
  }
  function finCalc(day) { // fin automático de un día del plan
    const tot = day.h * 60 + day.m + day.hours * 60;
    return { h: Math.floor((tot % 1440) / 60), m: tot % 60, dia: Math.floor(tot / 1440) };
  }

  /* ---------- desbloqueos ---------- */
  /* Edad: menores de 18 quedan con tope MINOR_MAX h; 36 y 48 h exigen edad (18+) anotada en Datos. */
  const MINOR_MAX = 12, ADULT = 18;
  const ageOf = d => d.profile && typeof d.profile.edad === 'number' && isFinite(d.profile.edad) ? d.profile.edad : null;
  function unlocks(d) {
    const age = ageOf(d), minor = age != null && age < ADULT, adult = age != null && age >= ADULT;
    if (minor) return { u36: false, u48: false, maxHours: MINOR_MAX, minor: true, needAge: false };
    const u36 = adult && d.history.some(x => x.plannedH >= 24 && x.completed);
    const u48 = adult && d.history.some(x => x.plannedH >= 36 && x.completed);
    return { u36, u48, maxHours: u48 ? 48 : u36 ? 36 : 24, minor: false, needAge: !adult };
  }

  /* ---------- ciclo ---------- */
  // Primer inicio del plan posterior a un instante (puede ser hoy mismo si la hora aún no pasa).
  function nextSlotFrom(d, ts) {
    for (let i = 0; i <= 7; i++) {
      const t = atDay(ts, i, 0, 0), di = dayIdx(t), p = d.plan.days[di], hrs = hoursFor(d, di, t);
      if (hrs <= 0) continue;
      const st = atDay(ts, i, p.h, p.m);
      if (st > ts) return { startTs: st, hours: hrs, dateTs: startOfDay(t) };
    }
    return null;
  }
  // Comida dinámica: tras terminar un ayuno, la comida dura 24 − horas del próximo ayuno (si es de 24 h o más, 12 h).
  // Así el próximo inicio sale de la hora real en que terminaste, no de la hora fija del plan.
  const eatWindowH = h => h >= 24 ? 12 : 24 - h;
  function nextAfterEnd(d, endTs) {
    let h = hoursFor(d, dayIdx(endTs), endTs);
    if (h <= 0) h = hoursFor(d, dayIdx(endTs + 8 * H), endTs + 8 * H);
    for (let k = 0; k < 3; k++) { // el día del inicio puede tener otras horas: se afina
      if (h <= 0) break;
      const cs = endTs + eatWindowH(h) * H, h2 = hoursFor(d, dayIdx(cs), cs);
      if (h2 === h) return { startTs: cs, hours: h, dateTs: startOfDay(cs) };
      if (h2 <= 0) break;
      h = h2;
    }
    return nextSlotFrom(d, endTs); // día sin ayuno: el siguiente día con ayuno según el plan
  }
  function beginAt(d, startTs) { // empieza un ayuno en startTs según el plan de ese día
    const hrs = hoursFor(d, dayIdx(startTs), startTs);
    if (hrs > 0) { d.cur = { phase: 'fasting', startTs, hours: hrs, slotDate: startOfDay(startTs) }; return; }
    const n = nextSlot(d.plan, startTs, d);
    d.cur = n ? { phase: 'eating', startTs, nextStartTs: n.startTs, nextHours: n.hours, nextSlotDate: n.dateTs } : null;
  }
  function startFirst(d, startTs, now) {
    if (startTs > now) { // inicio programado a futuro: queda en espera y arranca solo a esa hora
      const hrs = hoursFor(d, dayIdx(startTs), startTs), n = hrs > 0 ? { startTs, hours: hrs, dateTs: startOfDay(startTs) } : nextSlot(d.plan, startTs, d);
      d.cur = n ? { phase: 'eating', startTs: now, nextStartTs: n.startTs, nextHours: n.hours, nextSlotDate: n.dateTs } : null;
      return { ok: true, scheduled: true };
    }
    beginAt(d, startTs); return { ok: true };
  }
  const plannedEnd = cur => cur.startTs + cur.hours * H;

  // Avanza el reloj: ventana de comida -> ayuno a la hora fija. Devuelve eventos nuevos (para alertas).
  function tick(d, now) {
    const ev = [];
    const c = d.cur; if (!c) return ev;
    if (c.phase === 'eating' && c.manual) { // el próximo inicio se recalcula siempre desde el término (corrige datos guardados con el cálculo viejo)
      const n = nextAfterEnd(d, c.startTs);
      if (n && (n.startTs !== c.nextStartTs || n.hours !== c.nextHours)) { c.nextStartTs = n.startTs; c.nextHours = n.hours; c.nextSlotDate = n.dateTs; }
    }
    if (c.phase === 'eating' && c.manual) { // tras terminar un ayuno el inicio es manual: solo se avisa a la hora del plan
      if (now >= c.nextStartTs) pushEv(d, ev, 'remind', c.nextStartTs, now);
      return ev;
    }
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
    const n = nextAfterEnd(d, endTs);
    if (!n) d.cur = null;
    else d.cur = { phase: 'eating', manual: true, startTs: endTs, nextStartTs: n.startTs, nextHours: n.hours, nextSlotDate: n.dateTs }; // fase de comida: el ayuno nuevo lo inicia el usuario
    const credited = creditWeek(d, c.startTs);
    return { ok: true, completed: d.history[d.history.length - 1].completed, credited };
  }
  // Historial editable: corregir, agregar o borrar ayunos ya terminados.
  function fastCheck(start, end, plannedH, now) {
    if (typeof start !== 'number' || typeof end !== 'number') return 'Indica fechas válidas.';
    if (end <= start) return 'El término debe ser posterior al inicio.';
    if (end > now + MIN) return 'El término no puede estar en el futuro.';
    if ((end - start) / H > 96) return 'Un ayuno no puede durar más de 96 h. Revisa las fechas.';
    if (!(plannedH > 0 && plannedH <= 48)) return 'Las horas planificadas van de 1 a 48.';
    return null;
  }
  function fastFill(h, start, end, plannedH) {
    h.startTs = start; h.endTs = end; h.plannedH = plannedH; h.actualH = (end - start) / H; h.completed = end - start >= plannedH * H;
  }
  function editFast(d, id, start, end, plannedH, now) {
    const h = d.history.find(x => x.id === id); if (!h) return { error: 'No encontré ese ayuno.' };
    const er = fastCheck(start, end, plannedH, now); if (er) return { error: er };
    fastFill(h, start, end, plannedH); d.history.sort((a, b) => a.startTs - b.startTs); return { ok: true };
  }
  function addFast(d, start, end, plannedH, now) {
    const er = fastCheck(start, end, plannedH, now); if (er) return { error: er };
    let id = 'f' + start; while (d.history.some(x => x.id === id)) id += 'b';
    const h = { id }; fastFill(h, start, end, plannedH); d.history.push(h); d.history.sort((a, b) => a.startTs - b.startTs); return { ok: true };
  }
  function deleteFast(d, id) {
    const n = d.history.length; d.history = d.history.filter(x => x.id !== id); return { ok: d.history.length < n };
  }
  function discardCurrent(d) { d.cur = null; return { ok: true }; }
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
    const wk = weekStart(ts), goal = goalFor(d, wk), key = weekKey(ts);
    if (goal > 0 && !d.prizes.credited.includes(key) && weekHoursDone(d, wk) >= goal - 1e-9) { d.prizes.credited.push(key); return true; }
    return false;
  }
  function weekProgress(d, now) {
    const wk = weekStart(now); let done = weekHoursDone(d, wk);
    const c = d.cur;
    if (c && c.phase === 'fasting' && c.startTs >= wk && c.startTs < now) done += Math.min((now - c.startTs) / H, c.hours);
    return { done, goal: goalFor(d, wk) };
  }
  /* ---------- estadísticas (horas reales por semana y mes) ---------- */
  function snapGoal(d, now) { // guarda la meta de la semana en curso (así el historial no cambia si luego cambias el plan)
    if (!d.goals) d.goals = {};
    const k = weekKey(now), g = goalFor(d, weekStart(now));
    if (d.goals[k] === g) return false;
    d.goals[k] = g; const ks = Object.keys(d.goals).sort(); while (ks.length > 160) delete d.goals[ks.shift()]; return true;
  }
  function firstWeek(d) { const t = [d.createdTs].concat(d.history.map(h => h.startTs)).filter(x => typeof x === 'number'); return weekStart(Math.min.apply(null, t)); }
  function weekStat(d, wk, now) {
    const end = wk + 7 * DAY, fs = d.history.filter(h => h.startTs >= wk && h.startTs < end);
    let hours = fs.reduce((s, h) => s + h.actualH, 0);
    const c = d.cur; if (c && c.phase === 'fasting' && c.startTs >= wk && c.startTs < end && now > c.startTs) hours += (now - c.startTs) / H;
    let goal = d.goals && d.goals[weekKey(wk)];
    if (goal == null) goal = fs.reduce((s, h) => s + h.plannedH, 0) || goalFor(d, wk);
    return { key: weekKey(wk), wk, hours, goal, partial: now < end, ok: goal > 0 && hours >= goal - 1e-9 };
  }
  const monthOfWeek = wk => { const t = new Date(atDay(wk, 3, 12, 0)); return { y: t.getFullYear(), m: t.getMonth() }; }; // la semana pertenece al mes de su jueves
  function monthStat(d, y, m, now) {
    const fw = firstWeek(d), weeks = [];
    let wk = weekStart(new Date(y, m, 1).getTime()); wk = atDay(wk, -7, 0, 0);
    for (let i = 0; i < 8; i++, wk = atDay(wk, 7, 0, 0)) { const o = monthOfWeek(wk); if (o.y === y && o.m === m && wk <= now && wk >= fw) weeks.push(weekStat(d, wk, now)); }
    const hours = weeks.reduce((s, w) => s + w.hours, 0), goal = weeks.reduce((s, w) => s + w.goal, 0);
    return { y, m, weeks, hours, goal, pct: goal > 0 ? hours / goal * 100 : null, ok: goal > 0 && hours >= goal - 1e-9 };
  }
  function monthsStat(d, now, n) { // últimos n meses terminando en el mes actual
    const c = new Date(now), out = [];
    for (let i = n - 1; i >= 0; i--) { const x = new Date(c.getFullYear(), c.getMonth() - i, 1); out.push(monthStat(d, x.getFullYear(), x.getMonth(), now)); }
    return out;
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
    return { phase: 'eating', overdue: false, progress: total > 0 ? Math.max(0, (total - el) / total) : 0, leftMs: Math.max(0, c.nextStartTs - now), doneMs: el, nextStartTs: c.nextStartTs, nextHours: c.nextHours, manual: c.manual === true };
  }

  /* ---------- peso ---------- */
  function addWeight(d, w) {
    const alt = d.profile.alturaCm, imc = alt && w.peso != null ? +(w.peso / Math.pow(alt / 100, 2)).toFixed(1) : null;
    d.weights.push({ id: 'w' + w.ts + '-' + d.weights.length, ts: w.ts, peso: w.peso == null ? null : w.peso, cintura: w.cintura, cadera: w.cadera, imc, alturaCm: alt || null });
    d.weights.sort((a, b) => a.ts - b.ts);
  }
  function editWeight(d, id, w) { // corrige un registro; el IMC se recalcula con la altura actual (o la del registro)
    const x = d.weights.find(r => r.id === id); if (!x) return { error: 'No se encontró el registro.' };
    const alt = d.profile.alturaCm || x.alturaCm;
    Object.assign(x, { ts: w.ts, peso: w.peso == null ? null : w.peso, cintura: w.cintura, cadera: w.cadera, alturaCm: alt || null, imc: alt && w.peso != null ? +(w.peso / Math.pow(alt / 100, 2)).toFixed(1) : null });
    d.weights.sort((a, b) => a.ts - b.ts); return { ok: true };
  }

  /* ---------- migraciones / respaldo ---------- */
  // Revisa y limpia los datos (de este teléfono o de un respaldo). info.dropped cuenta los registros descartados por estar dañados.
  const isNum = x => typeof x === 'number' && isFinite(x);
  const numOrNull = x => isNum(x) ? x : null;
  const str = (x, max) => typeof x === 'string' ? x.slice(0, max || 2000) : '';
  const okDay = x => x && isNum(x.h) && isNum(x.m) && isNum(x.hours) && x.h >= 0 && x.h <= 23 && x.m >= 0 && x.m <= 59 && x.hours >= 0 && x.hours <= 48;
  function cleanCur(c) {
    if (!c || typeof c !== 'object') return null;
    if (c.phase === 'fasting' && isNum(c.startTs) && isNum(c.hours) && c.hours > 0 && c.hours <= 48) return { phase: 'fasting', startTs: c.startTs, hours: c.hours, slotDate: isNum(c.slotDate) ? c.slotDate : startOfDay(c.startTs) };
    if (c.phase === 'eating' && isNum(c.startTs) && isNum(c.nextStartTs) && isNum(c.nextHours)) return { phase: 'eating', manual: c.manual === true, startTs: c.startTs, nextStartTs: c.nextStartTs, nextHours: c.nextHours, nextSlotDate: isNum(c.nextSlotDate) ? c.nextSlotDate : startOfDay(c.nextStartTs) };
    return null;
  }
  function migrate(raw, now, info) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Archivo no válido.');
    if (typeof raw.v !== 'number') throw new Error('No parece un respaldo de AyuNova.');
    if (raw.v > VERSION) throw new Error('Este respaldo es de una versión más nueva de AyuNova.');
    // aquí irán las migraciones: if (raw.v < 2) { ...; raw.v = 2; }
    const base = defaultData(now), arr = x => Array.isArray(x) ? x : [];
    let dropped = 0; const keep = (list, ok) => list.filter(x => { const g = !!(x && typeof x === 'object' && ok(x)); if (!g) dropped++; return g; });
    const out = base;
    out.createdTs = isNum(raw.createdTs) ? raw.createdTs : now;
    out.lastBackup = numOrNull(raw.lastBackup);
    const pr = raw.profile || {}; out.profile = { alturaCm: numOrNull(pr.alturaCm), edad: numOrNull(pr.edad), nac: /^\d{4}-\d{2}-\d{2}$/.test(pr.nac || '') ? pr.nac : null, sexo: ['H', 'M', 'N', 'P'].indexOf(pr.sexo) >= 0 ? pr.sexo : null };
    if (out.profile.nac) out.profile.edad = ageFromBirth(out.profile.nac); // la edad siempre se calcula desde la fecha
    const s = raw.settings || {}, bs = base.settings, bool = (k) => typeof s[k] === 'boolean' ? s[k] : bs[k];
    out.settings = { alertBanner: bool('alertBanner'), alertSound: bool('alertSound'), useCustom: bool('useCustom'), notif: bool('notif'),
      tone: ['campana', 'pulso', 'suave'].includes(s.tone) ? s.tone : bs.tone, theme: ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : bs.theme,
      volume: isNum(s.volume) ? Math.max(0, Math.min(100, Math.round(s.volume))) : bs.volume };
    if (raw.plan && Array.isArray(raw.plan.days) && raw.plan.days.length === 7 && raw.plan.days.every(okDay)) out.plan = { days: raw.plan.days.map(x => ({ h: Math.round(x.h), m: Math.round(x.m), hours: Math.round(x.hours) })) };
    if (!out.plan.prog) out.plan.prog = defaultProg();
    const rp = raw.plan && raw.plan.prog;
    if (rp && typeof rp === 'object') {
      const dd = [...new Set(arr(rp.days).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))].slice(0, 2);
      out.plan.prog = { on: rp.on === true && dd.length > 0 && isNum(rp.startWk), days: dd, step: isNum(rp.step) ? Math.max(1, Math.min(3, Math.round(rp.step))) : 1, cap: isNum(rp.cap) ? Math.max(12, Math.min(48, Math.round(rp.cap))) : 24, startWk: isNum(rp.startWk) ? rp.startWk : null };
    }
    out.goals = {}; if (raw.goals && typeof raw.goals === 'object' && !Array.isArray(raw.goals)) Object.keys(raw.goals).slice(-160).forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && isNum(raw.goals[k])) out.goals[k] = raw.goals[k]; });
    out.cur = cleanCur(raw.cur);
    out.history = keep(arr(raw.history), x => isNum(x.startTs) && isNum(x.endTs) && isNum(x.plannedH) && isNum(x.actualH))
      .map(x => ({ id: str(x.id, 60) || 'f' + x.startTs, startTs: x.startTs, endTs: x.endTs, plannedH: x.plannedH, actualH: x.actualH, completed: x.completed === true }));
    out.weights = keep(arr(raw.weights), x => isNum(x.ts) && (isNum(x.peso) || isNum(x.cintura) || isNum(x.cadera)))
      .map((x, i) => ({ id: str(x.id, 60) || 'w' + x.ts + '-' + i, ts: x.ts, peso: numOrNull(x.peso), cintura: numOrNull(x.cintura), cadera: numOrNull(x.cadera), imc: numOrNull(x.imc), alturaCm: numOrNull(x.alturaCm) }))
      .sort((a, b) => a.ts - b.ts);
    const pz = raw.prizes || {};
    out.prizes = { credited: arr(pz.credited).filter(k => typeof k === 'string').map(k => k.slice(0, 20)),
      redeemed: keep(arr(pz.redeemed), x => typeof x.id === 'string').map(x => ({ id: str(x.id, 100), cat: str(x.cat, 60), ts: isNum(x.ts) ? x.ts : now, titulo: str(x.titulo, 300), texto: str(x.texto, 5000), ejemplo: x.ejemplo === true })) };
    out.alerts = {}; if (raw.alerts && typeof raw.alerts === 'object') Object.keys(raw.alerts).slice(-60).forEach(k => { out.alerts[String(k).slice(0, 40)] = true; });
    out.v = VERSION;
    if (info) info.dropped = dropped;
    return out;
  }

  /* años cumplidos desde una fecha AAAA-MM-DD (null si no sirve). today = AAAA-MM-DD opcional, para pruebas */
  function ageFromBirth(nac, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nac || '')) return null;
    const t = today || (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
    if (nac > t || nac < '1900-01-01') return null;
    return +t.slice(0, 4) - +nac.slice(0, 4) - (t.slice(5) < nac.slice(5) ? 1 : 0);
  }
  return { ageFromBirth, H, MIN, DAY, VERSION, MINOR_MAX, ADULT, defaultData, dayIdx, startOfDay, atDay, weekStart, weekKey, weeklyGoal, nextSlot, nextSlotFrom, nextAfterEnd, finCalc, unlocks, startFirst, beginAt, plannedEnd, tick, finishFast, editFast, addFast, deleteFast, discardCurrent, setStart, editWeight, weekHoursDone, weekProgress, hoursFor, progExtra, progLevel, progOn, goalFor, setProg, defaultProg, snapGoal, weekStat, monthStat, monthsStat, prizesAvailable, redeem, daily, STAGES, stageIndex, status, addWeight, migrate };
});
