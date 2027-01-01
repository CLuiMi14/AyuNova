// Pruebas de grafico.js: node tests/grafico.test.js
const assert = require('assert'); const G = require('../grafico.js'); let n = 0; const t = (m, f) => { f(); n++; console.log('ok -', m); };
const plan = { obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 103.6 };
t('hitos desde el último pesaje', () => { const h = G.hitos(plan, { f: '2026-12-17', v: 103 }); assert.strictEqual(h.lograda, false); assert.ok(Math.abs(h.pesoMitad - 96.5) < 1e-9); assert.strictEqual(h.fMeta, '2027-03-18'); assert.strictEqual(h.fMitad, '2027-02-01'); });
t('si no avanzó, la fecha se corre (ejemplo de Christopher)', () => { const a = G.hitos({ obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-01', startW: 100 }, { f: '2026-12-01', v: 100 }), b = G.hitos({ obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-01', startW: 100 }, { f: '2026-12-22', v: 100 }); assert.strictEqual(G.hitos(plan, { f: '2026-12-22', v: 100 }).fMeta > G.hitos(plan, { f: '2026-12-01', v: 100 }).fMeta, true); assert.strictEqual(a.fMeta, '2027-02-09'); assert.strictEqual(b.fMeta, '2027-03-02'); });
t('meta lograda y sin plan', () => { assert.strictEqual(G.hitos(plan, { f: '2027-01-01', v: 90 }).lograda, true); assert.strictEqual(G.hitos(null, { f: '2027-01-01', v: 90 }), null); assert.strictEqual(G.hitos({ obj: 'Mantener', target: 0, grams: 0, start: '2026-12-15', startW: 100 }, { f: '2027-01-01', v: 90 }), null); });
t('subir y esperado', () => { const p = { obj: 'Subir', target: 75, grams: 500, start: '2026-12-01', startW: 70 }; assert.strictEqual(G.hitos(p, { f: '2026-12-01', v: 70 }).fMeta, '2027-02-09'); assert.ok(Math.abs(G.esperado(plan, '2026-12-22') - 102.6) < 1e-9); assert.strictEqual(G.esperado(plan, '2030-01-01'), 90); assert.strictEqual(G.esperado(plan, '2026-12-01'), 103.6); });
t('marcas: 1 mes por semana, resto por mes', () => { const w = G.marcas('2026-12-17', -30, 30, 30); assert.ok(w.every(k => k.x % 7 === 0) && w.length === 9); const m = G.marcas('2026-12-17', -91, 30, 91); assert.deepStrictEqual(m.map(k => k.t), ['oct', 'nov', 'dic', 'ene']); });
t('mensaje de ánimo adelante/atrás/justo', () => { const p = { obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 103.6 }; assert.ok(/adelante/.test(G.animo(p, { v: 102 }, '2026-12-22').t)); assert.ok(/atrás/.test(G.animo(p, { v: 104 }, '2026-12-22').t)); assert.ok(/justo/.test(G.animo(p, { v: 102.62 }, '2026-12-22').t)); });
t('plan inicial fijo y ritmo vigente (cambios)', () => {
  const p = { obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 100, gnow: 500, cambios: [{ f: '2026-12-29', g: 500, rate: 'lig' }] };
  const pi = G.planInicial(p); assert.strictEqual(pi.fMeta, '2027-02-23'); assert.strictEqual(pi.fMitad, '2027-01-19');
  assert.ok(Math.abs(G.esperadoVig(p, '2026-12-29') - 98) < 1e-9); assert.ok(Math.abs(G.esperadoVig(p, '2027-01-12') - 97) < 1e-9);
  assert.ok(Math.abs(G.esperadoVig({ obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 100 }, '2026-12-29') - 98) < 1e-9);
  const h = G.hitos(p, { f: '2026-12-29', v: 98 }); assert.strictEqual(h.kgSem, 0.5); assert.strictEqual(h.fMeta, '2027-04-20'); // 8 kg a 0,5 kg/sem = 16 sem desde el último pesaje
});
t('pesaje anterior al inicio del plan: misma fecha que el plan inicial', () => {
  const p = { obj: 'Bajar', target: 90, grams: 750, start: '2026-12-31', startW: 103.1 };
  assert.strictEqual(G.hitos(p, { f: '2026-12-17', v: 103.1 }).fMeta, G.planInicial(p).fMeta);
});
console.log(n + ' pruebas OK');
