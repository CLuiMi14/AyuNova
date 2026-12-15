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
console.log(n + ' pruebas OK');
