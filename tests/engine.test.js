// Pruebas del motor: simulan el paso del tiempo. Ejecutar: node tests/engine.test.js
const assert = require('assert'); const E = require('../engine.js');
const H = E.H, at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// Lunes 7-dic-2026 es lunes? (comprobación)
assert.strictEqual(E.dayIdx(at(2026, 12, 7)), 0);

t('ayuno 12 h lunes 20:00 -> ventana de comida -> martes 20:00 ayuno de 24 h', () => {
  const d = E.defaultData(at(2026, 12, 7, 19)); const mon = at(2026, 12, 7, 20);
  E.startFirst(d, mon, mon); assert.strictEqual(d.cur.hours, 12);
  let s = E.status(d, mon + 6 * H); assert.ok(!s.overdue && Math.abs(s.progress - .5) < 1e-9);
  assert.strictEqual(E.tick(d, mon + 12 * H + 1).map(e => e.type).join(), 'end'); // pasó la hora de término
  s = E.status(d, mon + 12 * H + 90 * 60000); assert.ok(s.overdue && s.overMs === 90 * 60000);
  const r = E.finishFast(d, mon + 12 * H, mon + 13 * H); assert.ok(r.completed);
  assert.strictEqual(d.cur.phase, 'eating'); assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 8, 20));
  assert.strictEqual(E.tick(d, at(2026, 12, 8, 19, 59)).length, 0);
  assert.strictEqual(E.tick(d, at(2026, 12, 8, 20, 0)).map(e => e.type).join(), 'remind'); // ya no parte solo
  assert.strictEqual(d.cur.phase, 'eating'); E.startFirst(d, at(2026, 12, 8, 20, 0), at(2026, 12, 8, 20, 0));
  assert.strictEqual(d.cur.phase, 'fasting'); assert.strictEqual(d.cur.hours, 24);
});
t('terminar tarde con hora editada: el próximo ayuno sale de la hora real de término (24 h -> 12 h de comida)', () => {
  const d = E.defaultData(0); const mon = at(2026, 12, 7, 20); E.startFirst(d, mon, mon);
  const now = at(2026, 12, 8, 12); // se olvidó confirmar; en realidad terminó a las 10:30
  assert.ok(E.finishFast(d, at(2026, 12, 8, 10, 30), now).ok);
  assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 8, 22, 30)); assert.ok(!d.history[0].completed === false);
});
t('terminar antes del plan = no completado; no se puede terminar antes del inicio ni en el futuro', () => {
  const d = E.defaultData(0); const mon = at(2026, 12, 7, 20); E.startFirst(d, mon, mon);
  assert.ok(E.finishFast(d, mon - 1, mon + H).error); assert.ok(E.finishFast(d, mon + 5 * H, mon + H).error);
  assert.ok(!E.finishFast(d, mon + 11 * H, mon + 12 * H).completed);
});
t('ayuno de 24 h que se pasa del siguiente inicio: queda en comida y espera que el usuario inicie', () => {
  const d = E.defaultData(0); const tue = at(2026, 12, 8, 20); E.startFirst(d, tue, tue); assert.strictEqual(d.cur.hours, 24);
  E.finishFast(d, tue + 25 * H, tue + 25 * H); // se pasó 1 h
  assert.strictEqual(d.cur.phase, 'eating'); assert.strictEqual(d.cur.manual, true);
});
t('semana completa al 100% da 1 premio y se canjea sin repetir', () => {
  const d = E.defaultData(0); d.plan.days.forEach(x => x.hours = 12); // meta 84 h
  let ts = at(2026, 12, 7, 20); E.startFirst(d, ts, ts); let credited = false;
  for (let i = 0; i < 7; i++) { const start = d.cur.startTs; const r = E.finishFast(d, start + 12 * H, start + 12 * H); credited = r.credited || credited; const nx = d.cur.nextStartTs; E.startFirst(d, nx, nx); }
  assert.ok(credited || d.prizes.credited.length === 1); assert.strictEqual(E.prizesAvailable(d), 1);
  const lib = { premios: [{ id: 'a', categoria: 'ia', titulo: 'A', texto: 'x' }, { id: 'b', categoria: 'ia', titulo: 'B', texto: 'y' }] };
  assert.ok(E.redeem(d, lib, 'ia', 1).ok); assert.ok(E.redeem(d, lib, 'ia', 2).error); // sin premios disponibles
});
t('desbloqueo en cadena 36 h y 48 h', () => {
  const d = E.defaultData(0); assert.strictEqual(E.unlocks(d).maxHours, 24);
  d.history.push({ plannedH: 24, completed: false }); assert.strictEqual(E.unlocks(d).maxHours, 24);
  d.history.push({ plannedH: 24, completed: true }); assert.strictEqual(E.unlocks(d).maxHours, 24, 'sin edad anotada no se abre 36/48');
  d.profile.edad = 30; assert.strictEqual(E.unlocks(d).maxHours, 36);
  d.history.push({ plannedH: 36, completed: true }); assert.strictEqual(E.unlocks(d).maxHours, 48);
  d.profile.edad = 15; assert.strictEqual(E.unlocks(d).maxHours, E.MINOR_MAX);
  d.plan.days[0].hours = 16; assert.strictEqual(E.hoursFor(d, 0, 0), E.MINOR_MAX, 'menor: el plan se recorta al tope');
});
t('fin automático y IMC', () => {
  assert.deepStrictEqual(E.finCalc({ h: 20, m: 0, hours: 12 }), { h: 8, m: 0, dia: 1 });
  assert.deepStrictEqual(E.finCalc({ h: 8, m: 30, hours: 4 }), { h: 12, m: 30, dia: 0 });
  assert.strictEqual(E.finCalc({ h: 20, m: 0, hours: 48 }).dia, 2);
  const d = E.defaultData(0); d.profile.alturaCm = 170; E.addWeight(d, { ts: 1, peso: 80, cintura: 90, cadera: 100 }); assert.strictEqual(d.weights[0].imc, 27.7);
});
t('migración de respaldo', () => {
  assert.throws(() => E.migrate({ v: 99 }, 0)); assert.throws(() => E.migrate({}, 0));
  const o = E.migrate({ v: 1, profile: { alturaCm: 170 } }, 0); assert.strictEqual(o.profile.alturaCm, 170); assert.strictEqual(o.plan.days.length, 7);
});
t('avisos no se repiten ni se disparan si pasaron más de 6 h', () => {
  const d = E.defaultData(0); const mon = at(2026, 12, 7, 20); E.startFirst(d, mon, mon);
  assert.strictEqual(E.tick(d, mon + 13 * H).length, 1); assert.strictEqual(E.tick(d, mon + 14 * H).length, 0);
  const d2 = E.defaultData(0); E.startFirst(d2, mon, mon); assert.strictEqual(E.tick(d2, mon + 40 * H).length, 0);
});
t('respaldo dañado o manipulado: se limpian tipos y se descartan registros malos', () => {
  const info = {};
  const o = E.migrate({ v: 1, history: 'x', weights: [{ ts: 1, peso: '<img src=x onerror=alert(1)>' }, { ts: 2, peso: 70, cintura: '<b>' }, null],
    prizes: { credited: [1, '2026-12-07'], redeemed: [{ id: 'a', titulo: 5 }] }, settings: { theme: '"><script>', volume: 'x' },
    plan: { days: [1, 2, 3, 4, 5, 6, 7] }, cur: { phase: 'fasting', startTs: 'x' } }, 0, info);
  assert.deepStrictEqual(o.history, []); assert.strictEqual(o.weights.length, 1); assert.strictEqual(o.weights[0].cintura, null);
  assert.strictEqual(info.dropped, 2); assert.deepStrictEqual(o.prizes.credited, ['2026-12-07']); assert.strictEqual(o.prizes.redeemed[0].titulo, '');
  assert.strictEqual(o.settings.theme, 'auto'); assert.strictEqual(o.settings.volume, 80); assert.strictEqual(o.plan.days[0].hours, 12); assert.strictEqual(o.cur, null);
  assert.throws(() => E.migrate([], 0));
});
t('editar un registro de peso recalcula IMC y orden', () => {
  const d = E.defaultData(0); d.profile.alturaCm = 170; E.addWeight(d, { ts: 5, peso: 80 }); E.addWeight(d, { ts: 10, peso: 79 });
  const id = d.weights[1].id; assert.ok(E.editWeight(d, id, { ts: 1, peso: 85, cintura: 95, cadera: null }).ok);
  assert.strictEqual(d.weights[0].peso, 85); assert.strictEqual(d.weights[0].imc, 29.4); assert.ok(E.editWeight(d, 'nada', { ts: 1, peso: 1 }).error);
});
t('registro solo con cintura (sin peso) se guarda y sobrevive a migrate', () => {
  const d = E.defaultData(0); d.profile.alturaCm = 170; E.addWeight(d, { ts: 5, peso: null, cintura: 91, cadera: null });
  assert.strictEqual(d.weights[0].peso, null); assert.strictEqual(d.weights[0].imc, null);
  const m = E.migrate(JSON.parse(JSON.stringify(d)), 0); assert.strictEqual(m.weights.length, 1); assert.strictEqual(m.weights[0].cintura, 91); assert.strictEqual(m.weights[0].peso, null);
  assert.ok(E.editWeight(m, m.weights[0].id, { ts: 5, peso: 80, cintura: 91, cadera: null }).ok); assert.strictEqual(m.weights[0].imc, 27.7);
  assert.strictEqual(E.migrate({ v: 1, weights: [{ ts: 1 }] }, 0).weights.length, 0);
});
t('inicio a futuro queda programado y arranca solo', () => {
  const d = E.defaultData(at(2026, 12, 7, 19)), now = at(2026, 12, 7, 20), fut = at(2027, 1, 1, 20);
  const r = E.startFirst(d, fut, now); assert.ok(r.ok && r.scheduled);
  assert.strictEqual(d.cur.phase, 'eating'); assert.strictEqual(d.cur.nextStartTs, fut);
  assert.strictEqual(E.tick(d, fut + 60000).filter(e => e.type === 'start').length, 1); assert.strictEqual(d.cur.phase, 'fasting');
});
t('progresivo: sube 1 h por semana si se cumple y se repite si no', () => {
  const d = E.defaultData(at(2026, 12, 7, 9)); d.plan.days.forEach(x => x.hours = 16);
  E.setProg(d, true, at(2026, 12, 7, 9)); d.plan.prog.days = [1, 3];
  assert.strictEqual(E.hoursFor(d, 1, at(2026, 12, 8)), 16); assert.strictEqual(E.hoursFor(d, 0, at(2026, 12, 14)), 16);
  const done = (day, ok) => d.history.push({ id: 'x' + day, startTs: day, endTs: day + 16 * H, plannedH: 16, actualH: ok ? 16 : 10, completed: ok });
  done(at(2026, 12, 8, 20), true); done(at(2026, 12, 10, 20), true);
  assert.strictEqual(E.hoursFor(d, 1, at(2026, 12, 15)), 17); assert.strictEqual(E.hoursFor(d, 2, at(2026, 12, 15)), 16);
  assert.strictEqual(E.goalFor(d, at(2026, 12, 14)), 114);
  done(at(2026, 12, 15, 20), true); done(at(2026, 12, 17, 20), false); // jueves no cumplido: se repite
  assert.strictEqual(E.hoursFor(d, 1, at(2026, 12, 22)), 17);
  d.plan.prog.cap = 17; done(at(2026, 12, 22, 20), true); done(at(2026, 12, 24, 20), true); assert.strictEqual(E.hoursFor(d, 1, at(2026, 12, 29)), 17); // tope
});
t('progresivo: el siguiente ayuno usa las horas de su semana', () => {
  const d = E.defaultData(at(2026, 12, 7, 9)); d.plan.days.forEach(x => { x.hours = 16; x.h = 20; });
  E.setProg(d, true, at(2026, 12, 7, 9)); d.plan.prog.days = [1];
  E.startFirst(d, at(2026, 12, 7, 20), at(2026, 12, 7, 20)); assert.strictEqual(d.cur.hours, 16);
  E.finishFast(d, at(2026, 12, 8, 12), at(2026, 12, 8, 12)); // lunes cumplido (lunes no es progresivo)
  E.startFirst(d, at(2026, 12, 8, 20), at(2026, 12, 8, 20, 1)); assert.strictEqual(d.cur.hours, 16); E.finishFast(d, at(2026, 12, 9, 13), at(2026, 12, 9, 13)); // martes cumplido
  const w2 = at(2026, 12, 14, 20); E.tick(d, w2 + 1); assert.strictEqual(E.goalFor(d, E.weekStart(w2)), 113);
});
t('estadísticas: horas por semana/mes y meta guardada', () => {
  const d = E.defaultData(at(2026, 11, 2, 9)); d.plan.days.forEach(x => x.hours = 10);
  const w = at(2026, 12, 7, 8); d.history.push({ id: 'a', startTs: w, endTs: w + 12 * H, plannedH: 10, actualH: 12, completed: true });
  const now = at(2026, 12, 9, 12); E.snapGoal(d, now);
  const m = E.monthStat(d, 2026, 11, now); assert.strictEqual(m.hours, 12); assert.ok(m.goal >= 70); assert.ok(m.weeks.length >= 2);
  const w1 = m.weeks.find(x => x.wk === E.weekStart(w)); assert.strictEqual(w1.goal, 70); assert.ok(!w1.ok);
  d.plan.days.forEach(x => x.hours = 20); E.snapGoal(d, now + 1000); assert.strictEqual(E.monthStat(d, 2026, 11, now).weeks.find(x => x.wk === E.weekStart(w)).goal, 140);
  assert.strictEqual(E.monthsStat(d, now, 12).length, 12);
  const mg = E.migrate(JSON.parse(JSON.stringify(d)), 0); assert.deepStrictEqual(mg.goals, d.goals);
});
t('edad desde fecha de nacimiento (cumpleaños) y migrate la recalcula', () => {
  assert.strictEqual(E.ageFromBirth('1985-12-18', '2026-12-17'), 40); assert.strictEqual(E.ageFromBirth('1985-12-17', '2026-12-17'), 41); assert.strictEqual(E.ageFromBirth('2999-01-01', '2026-12-17'), null); assert.strictEqual(E.ageFromBirth(null), null);
  const d = E.migrate({ v: 1, profile: { alturaCm: 175, edad: 99, nac: '2015-06-01', sexo: 'P' } }); assert.strictEqual(d.profile.sexo, 'P'); assert.ok(d.profile.edad < 20);
  const v = E.migrate({ v: 1, profile: { edad: 30, nac: 'basura', sexo: 'Z' } }); assert.strictEqual(v.profile.edad, 30); assert.strictEqual(v.profile.nac, null); assert.strictEqual(v.profile.sexo, null);
});
t('historial: editar, agregar y borrar ayunos recalcula horas y cumplimiento', () => {
  const d = E.defaultData(at(2026, 11, 2, 9)); const now = at(2026, 12, 17, 20);
  const s = at(2026, 12, 16, 14); d.history.push({ id: 'x', startTs: s, endTs: s + 33 * H, plannedH: 16, actualH: 33, completed: true });
  assert.ok(E.editFast(d, 'x', s, s + 5 * H, 16, now).ok); assert.strictEqual(d.history[0].actualH, 5); assert.strictEqual(d.history[0].completed, false);
  assert.ok(E.editFast(d, 'x', s, s + 16 * H, 16, now).ok); assert.strictEqual(d.history[0].completed, true);
  assert.ok(E.editFast(d, 'x', s, s - H, 16, now).error); assert.ok(E.editFast(d, 'x', s, now + 5 * H, 16, now).error); assert.ok(E.editFast(d, 'zz', s, s + H, 16, now).error);
  assert.ok(E.addFast(d, s, s + 14 * H, 16, now).ok); assert.strictEqual(d.history.length, 2); assert.notStrictEqual(d.history[0].id, d.history[1].id);
  assert.ok(E.deleteFast(d, 'x').ok); assert.strictEqual(d.history.length, 1);
  d.cur = { phase: 'fasting', startTs: s, hours: 16, slotDate: s }; E.discardCurrent(d); assert.strictEqual(d.cur, null);
});
t('terminar ayuno deja fase de comida manual: no parte solo ni aunque pase la hora del plan', () => {
  const d = E.defaultData(at(2026, 11, 2, 9)); const s = at(2026, 12, 17, 20);
  d.cur = { phase: 'fasting', startTs: s, hours: 16, slotDate: E.startOfDay(s) };
  const end = at(2026, 12, 18, 11, 30); assert.ok(E.finishFast(d, end, end).ok);
  assert.strictEqual(d.cur.phase, 'eating'); assert.strictEqual(d.cur.manual, true);
  const late = d.cur.nextStartTs + 3 * H; const ev = E.tick(d, late);
  assert.strictEqual(d.cur.phase, 'eating'); assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].type, 'remind'); assert.strictEqual(E.tick(d, late + H).length, 0);
  assert.strictEqual(E.migrate(JSON.parse(JSON.stringify(d)), late).cur.manual, true);
  assert.ok(E.startFirst(d, late, late).ok); assert.strictEqual(d.cur.phase, 'fasting'); assert.strictEqual(d.cur.startTs, late);
});
t('terminar ayuno registrado con inicio errado (00:10 del domingo) igual propone hoy 20:00', () => {
  const d = E.defaultData(at(2026, 12, 19, 19)); d.plan.days.forEach(x => { x.hours = 16; x.h = 20; x.m = 0; }); const sat = at(2026, 12, 19, 20);
  E.startFirst(d, sat, sat); E.setStart(d, at(2026, 12, 20, 0, 10), at(2026, 12, 20, 1)); // inicio mal puesto: domingo 00:10
  const end = at(2026, 12, 20, 10, 15); assert.ok(E.finishFast(d, end, end + 20 * 60000).ok);
  assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 20, 18, 15)); // 10:15 + 8 h
  const e2 = E.defaultData(at(2026, 12, 19, 19)); e2.plan.days.forEach(x => { x.hours = 16; x.h = 20; x.m = 0; }); E.startFirst(e2, sat, sat);
  E.finishFast(e2, at(2026, 12, 20, 22), at(2026, 12, 20, 22)); // ya pasó el 20:00 de hoy -> mañana
  assert.strictEqual(e2.cur.nextStartTs, at(2026, 12, 21, 6)); // 22:00 + 8 h
});

t('dato guardado con el cálculo viejo (lunes) se corrige solo al abrir la app', () => {
  const d = E.defaultData(at(2026, 12, 19, 19)); d.plan.days.forEach(x => { x.hours = 16; x.h = 20; x.m = 0; }); const sat = at(2026, 12, 19, 20); E.startFirst(d, sat, sat);
  const end = at(2026, 12, 20, 10, 15); E.finishFast(d, end, end);
  d.cur.nextStartTs = at(2026, 12, 21, 20); // como quedó guardado antes del arreglo
  E.tick(d, at(2026, 12, 20, 10, 30)); assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 20, 18, 15));
  assert.strictEqual(E.status(d, at(2026, 12, 20, 10, 30)).leftMs, 7.75 * H);
});

t('ciclo dinámico: comida = 24 − horas; inicio real manda; fin = inicio + horas', () => {
  const d = E.defaultData(at(2026, 12, 19, 19)); d.plan.days.forEach(x => { x.hours = 16; x.h = 20; x.m = 0; }); const sat = at(2026, 12, 19, 20); E.startFirst(d, sat, sat);
  const end = at(2026, 12, 20, 10, 15); E.finishFast(d, end, end);
  assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 20, 18, 15)); assert.strictEqual(d.cur.nextHours, 16);
  assert.strictEqual(E.tick(d, at(2026, 12, 20, 19)).map(e => e.type).join(), 'remind'); // avisa, no parte solo
  assert.strictEqual(d.cur.phase, 'eating');
  const ini = at(2026, 12, 20, 18, 30); E.startFirst(d, ini, ini + 60000);
  assert.strictEqual(d.cur.phase, 'fasting'); assert.strictEqual(E.plannedEnd(d.cur), at(2026, 12, 21, 10, 30));
});
t('ciclo dinámico: otras horas de ayuno cambian la comida (12 h -> 12 h; 18 h -> 6 h)', () => {
  const d = E.defaultData(at(2026, 12, 7, 19)); d.plan.days.forEach(x => { x.hours = 18; });
  const mon = at(2026, 12, 7, 20); E.startFirst(d, mon, mon); const end = at(2026, 12, 8, 14);
  E.finishFast(d, end, end); assert.strictEqual(d.cur.nextStartTs, at(2026, 12, 8, 20)); assert.strictEqual(d.cur.nextHours, 18);
});

console.log(n + ' pruebas OK');
