// Pruebas de medidas.js: node tests/medidas.test.js
const assert = require('assert');
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const CLM = require('../medidas.js');
const reset = () => Object.keys(store).forEach(k => delete store[k]);
let n = 0; const t = (name, fn) => { reset(); fn(); n++; console.log('ok -', name); };

t('importa Mi rutina y AyuNova sin duplicar, une campos', () => {
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84.1 }, { f: '2026-12-10', peso: 83 }, { f: '2026-12-10', cint: 92 }], 172);
  CLM.importar('ayunova', [{ f: '2026-12-10', peso: 83, cad: 100 }, { f: '2026-12-12', peso: 82.5 }], 172);
  const l = CLM.lista(); assert.strictEqual(l.length, 3);
  assert.deepStrictEqual(l[1], { f: '2026-12-10', peso: 83, cint: 92, cad: 100 });
  assert.strictEqual(CLM.ultimo().peso.v, 82.5);
  assert.strictEqual(CLM.estatura(), 172);
});
t('importar dos veces no cambia nada ni escribe de más', () => {
  CLM.importar('a', [{ f: '2026-12-01', peso: 80 }], null); const s = store.cl_medidas_v1;
  const r = CLM.importar('a', [{ f: '2026-12-01', peso: 80 }], null); assert.strictEqual(store.cl_medidas_v1, s); assert.deepStrictEqual(r.conflicts, []);
});
t('edición nueva gana sobre importación vieja', () => {
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84 }], null);
  CLM.set('ayunova', '2026-12-01', { peso: 83.5 });
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84 }], null); // Mi rutina aún tiene el valor viejo
  assert.strictEqual(CLM.lista()[0].peso, 83.5);
});
t('borrar se propaga y no revive con importación vieja', () => {
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84, cint: 90 }], null);
  CLM.borrar('ayunova', '2026-12-01', ['peso']);
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84, cint: 90 }], null);
  assert.deepStrictEqual(CLM.lista(), [{ f: '2026-12-01', peso: null, cint: 90, cad: null }]);
  CLM.borrar('x', '2026-12-01'); assert.deepStrictEqual(CLM.lista(), []);
});
t('volver a anotar tras borrar revive', () => {
  CLM.set('a', '2026-12-01', { peso: 80 }); CLM.borrar('a', '2026-12-01'); CLM.set('a', '2026-12-01', { peso: 81 });
  assert.strictEqual(CLM.lista()[0].peso, 81);
});
t('empate con valores distintos: queda el más alto, sin importar el orden', () => {
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84 }], null);
  let r = CLM.importar('ayunova', [{ f: '2026-12-01', peso: 84.5 }], null);
  assert.deepStrictEqual(r.conflicts, [{ f: '2026-12-01', campo: 'peso', quedo: 84.5, otro: 84 }]);
  assert.strictEqual(CLM.lista()[0].peso, 84.5);
  reset(); CLM.importar('ayunova', [{ f: '2026-12-01', peso: 84.5 }], null); CLM.importar('mirutina', [{ f: '2026-12-01', peso: 84 }], null);
  assert.strictEqual(CLM.lista()[0].peso, 84.5);
});
t('corregir 104 a 103 en una app se mantiene en todas (no vuelve a 104)', () => {
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 104 }], null); CLM.importar('ayunova', [{ f: '2026-12-01', peso: 103 }], null);
  assert.strictEqual(CLM.lista()[0].peso, 104);
  CLM.set('ayunova', '2026-12-01', { peso: 103 }); // el usuario corrige
  CLM.importar('mirutina', [{ f: '2026-12-01', peso: 104 }], null); // Mi rutina aún guarda 104 y se abre después
  CLM.importar('ayunova', [{ f: '2026-12-01', peso: 103 }], null);
  assert.strictEqual(CLM.lista()[0].peso, 103);
});
t('estatura distinta: gana Mi rutina, sin importar el orden', () => {
  CLM.importar('ayunova', [], 173); let r = CLM.importar('mirutina', [], 172); assert.strictEqual(CLM.estatura(), 172); assert.deepStrictEqual(r.est, { quedo: 172, otro: 173 });
  reset(); CLM.importar('mirutina', [], 172); r = CLM.importar('ayunova', [], 173); assert.strictEqual(CLM.estatura(), 172); assert.deepStrictEqual(r.est, { quedo: 172, otro: 173 });
  CLM.setEst('calorias', 175); assert.strictEqual(CLM.estatura(), 175);
});
t('último valor por campo según la fecha más nueva', () => {
  CLM.importar('a', [{ f: '2026-12-01', peso: 80, cint: 90 }, { f: '2026-12-05', peso: 79 }], null);
  const u = CLM.ultimo(); assert.deepStrictEqual([u.peso.v, u.peso.f, u.cint.v, u.cint.f, u.cad], [79, '2026-12-05', 90, '2026-12-01', null]);
});
t('valores y fechas inválidos se descartan', () => {
  CLM.importar('a', [{ f: '2026-13-40', peso: 80 }, { f: '2026-12-01', peso: 5 }, { f: '2026-12-02', peso: '80', cint: NaN }, { f: '2026-12-03', peso: 80.456 }], 999);
  assert.deepStrictEqual(CLM.lista().map(x => [x.f, x.peso]), [['2026-12-03', 80.46]]); assert.strictEqual(CLM.estatura(), null);
  assert.strictEqual(CLM.set('a', '2026-12-04', { peso: 1000 }), false);
});
t('versión futura o dato dañado no se pisa', () => {
  store.cl_medidas_v1 = JSON.stringify({ v: 2, reg: {} }); assert.strictEqual(CLM.available(), false); assert.strictEqual(CLM.set('a', '2026-12-01', { peso: 80 }), false);
  assert.strictEqual(store.cl_medidas_v1, JSON.stringify({ v: 2, reg: {} }));
  store.cl_medidas_v1 = '{roto'; assert.strictEqual(CLM.available(), true); assert.strictEqual(store.cl_medidas_v1_danado, '{roto');
});
t('copia única y vistoEn', () => {
  CLM.copiaUnica('a', { x: 1 }); CLM.copiaUnica('a', { x: 2 }); assert.strictEqual(JSON.parse(store.cl_medidas_v1_antes_a).d.x, 1);
  CLM.marcar('mirutina'); CLM.marcar('ayunova'); const v = CLM.vistoEn('ayunova'); assert.deepStrictEqual(v.map(x => x.app), ['mirutina']);
});
t('fecha de nacimiento y sexo: edad calculada, no se pisa con importar', () => {
  assert.strictEqual(CLM.setPersona('mirutina', { nac: '1985-03-15', sexo: 'N' }), true);
  let p = CLM.persona(); assert.strictEqual(p.nac, '1985-03-15'); assert.strictEqual(p.sexo, 'N'); assert.ok(p.edad >= 40);
  assert.strictEqual(CLM.importarPersona('calorias', '1990-01-01', 'H'), false); // ya había: no pisa
  assert.strictEqual(CLM.persona().nac, '1985-03-15');
  assert.strictEqual(CLM.setPersona('x', { nac: '2999-01-01' }), false); assert.strictEqual(CLM.setPersona('x', { sexo: 'Z' }), false);
});
t('importarPersona llena solo si falta; edadDe cuenta cumpleaños', () => {
  assert.strictEqual(CLM.importarPersona('ayunova', '1985-12-18', 'P'), true);
  assert.strictEqual(CLM.edadDe('1985-12-18', '2026-12-17'), 40); assert.strictEqual(CLM.edadDe('1985-12-17', '2026-12-17'), 41);
  assert.strictEqual(CLM.persona().sexo, 'P');
});
t('plan compartido: valida, edita inicio y no se pierde al guardar medidas', () => {
  const p = { obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 103.6 };
  assert.strictEqual(CLM.importarPlan('calorias', p), true); assert.strictEqual(CLM.importarPlan('x', Object.assign({}, p, { target: 80 })), false);
  assert.strictEqual(CLM.setPlan('mirutina', { start: '2026-12-16' }), true); assert.strictEqual(CLM.plan().start, '2026-12-16'); assert.strictEqual(CLM.plan().target, 90);
  CLM.set('ayunova', '2026-12-17', { peso: 103 }); assert.strictEqual(CLM.plan().startW, 103.6);
  assert.strictEqual(CLM.setPlan('x', { grams: 99999 }), false);
});
t('plan compartido guarda gnow y cambios (ordenados, máx. 60) y los conserva al editar el inicio', () => {
  const p = { obj: 'Bajar', target: 90, grams: 1000, start: '2026-12-15', startW: 103.6, gnow: 600, cambios: [{ f: '2026-12-29', g: 600, rate: 'nor' }, { f: '2026-12-22', g: 800, rate: 'agr' }, { f: 'mala', g: 1 }] };
  assert.strictEqual(CLM.importarPlan('calorias', p), true); const q = CLM.plan();
  assert.strictEqual(q.gnow, 600); assert.deepStrictEqual(q.cambios.map(c => c.f), ['2026-12-22', '2026-12-29']);
  assert.strictEqual(CLM.setPlan('mirutina', { start: '2026-12-16' }), true); assert.strictEqual(CLM.plan().gnow, 600); assert.strictEqual(CLM.plan().cambios.length, 2);
  assert.strictEqual(CLM.setPlan('calorias', { gnow: 99999 }), false);
});
t('fecha escrita a mano dd/mm/aaaa, con máscara y estado compartido', () => {
  assert.strictEqual(CLM.parseFecha('14/01/1977'), '1977-01-14'); assert.strictEqual(CLM.parseFecha('1-2-1977'), '1977-02-01'); assert.strictEqual(CLM.parseFecha('31/02/1977'), null); assert.strictEqual(CLM.parseFecha('14/01/2999'), null); assert.strictEqual(CLM.parseFecha('hola'), null);
  const el = { value: '14011977' }; CLM.mascaraEv(el); assert.strictEqual(el.value, '14/01/1977'); el.value = '1401'; CLM.mascaraEv(el); assert.strictEqual(el.value, '14/01');
  assert.strictEqual(CLM.fechaTxt('1977-01-14'), '14/01/1977');
  assert.ok(/Aún no hay fecha/.test(CLM.estadoNac('ayunova'))); CLM.setPersona('mirutina', { nac: '1977-01-14' }); assert.ok(/Guardada y compartida/.test(CLM.estadoNac('ayunova')));
  CLM.marcar('calorias'); assert.ok(/Gramo a Gramo/.test(CLM.estadoNac('ayunova')));
});
console.log(n + ' pruebas OK');
