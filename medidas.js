/* medidas.js — Medidas compartidas (peso, cintura, cadera, estatura) entre Mi rutina, AyuNova y Calorías.
   La misma copia va en las 3 apps. Comparten el origen cluimi14.github.io, por eso comparten localStorage.
   Clave: cl_medidas_v1 = { v:1, est:{v,t,s}|null, per:{nac:{v,t},sexo:{v,t}}, plan:{obj,target,grams,start,startW,gnow?,cambios?,t}|null, reg:{ 'AAAA-MM-DD': { peso:{v,t}, cint:{v,t}, cad:{v,t} } } }
   per.nac = fecha de nacimiento AAAA-MM-DD (la edad se calcula, nunca se guarda); per.sexo = H | M | N (no definido) | P (prefiere no contestar).
   plan = plan de peso de Gramo a Gramo (se muestra igual en las 3 apps). grams/start/startW = plan INICIAL (fijo hasta reiniciar);
   gnow = g/semana vigente (0 = igual a grams); cambios = [{f:fecha, g:g/sem, rate}] cada cambio de ritmo (máx. 60).
   v = valor (null = borrado), t = momento de la edición (manda el más nuevo por campo). Un registro por fecha.
   Si algo falla (almacenamiento bloqueado, versión futura), las funciones no hacen nada y cada app sigue sola. */
(function (root) {
  'use strict';
  var KEY = 'cl_medidas_v1', KEY_APPS = 'cl_medidas_v1_apps', VERSION = 1;
  var FIELDS = ['peso', 'cint', 'cad'];
  var RANGE = { peso: [20, 400], cint: [30, 250], cad: [30, 250], est: [100, 230] };
  var RE_DATE = /^\d{4}-\d{2}-\d{2}$/;

  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function round2(x) { return Math.round(x * 100) / 100; }
  function okVal(k, v) { return v === null ? k !== 'est' : (isNum(v) && v >= RANGE[k][0] && v <= RANGE[k][1]); }
  function validDate(f) {
    if (typeof f !== 'string' || !RE_DATE.test(f)) return false;
    var d = new Date(f + 'T12:00:00Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
  }
  function noonOf(f) { return Math.min(Date.parse(f + 'T12:00:00Z'), Date.now()); } // t de un registro importado: su fecha (nunca futuro)
  function empty() { return { v: VERSION, est: null, per: {}, plan: null, reg: {} }; }
  var SEXOS = ['H', 'M', 'N', 'P'], OBJS = ['Bajar', 'Subir', 'Mantener'];
  function hoyIso() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function nacOk(f) { return validDate(f) && f >= '1900-01-01' && f <= hoyIso(); }
  function edadDe(nac, hoy) { // años cumplidos; null si la fecha no sirve
    if (!nacOk(nac)) return null; hoy = hoy || hoyIso();
    var a = +hoy.slice(0, 4) - +nac.slice(0, 4), md = hoy.slice(5) < nac.slice(5);
    return md ? a - 1 : a;
  }
  function cambiosOk(c) {
    if (!Array.isArray(c)) return [];
    return c.filter(function (x) { return x && validDate(x.f) && isNum(x.g) && x.g >= 0 && x.g <= 3000; })
      .map(function (x) { return { f: x.f, g: Math.round(x.g), rate: String(x.rate || '').slice(0, 4) }; })
      .sort(function (a, b) { return a.f < b.f ? -1 : a.f > b.f ? 1 : 0; }).slice(-60);
  }
  function planOk(p) {
    return p && typeof p === 'object' && OBJS.indexOf(p.obj) >= 0 && isNum(p.t) && isNum(p.target) && p.target >= 0 && p.target <= 400 && (p.target === 0 || p.target >= 20) &&
      isNum(p.grams) && p.grams >= 0 && p.grams <= 3000 && validDate(p.start) && isNum(p.startW) && p.startW >= 20 && p.startW <= 400;
  }

  function clean(raw) {
    if (!raw || typeof raw !== 'object') return empty();
    if (raw.v > VERSION) return null; // la escribió una versión más nueva: no tocar
    var o = empty();
    if (raw.est && isNum(raw.est.t) && okVal('est', raw.est.v) && raw.est.v !== null) o.est = { v: raw.est.v, t: raw.est.t, s: String(raw.est.s || '').slice(0, 20) };
    if (raw.per && typeof raw.per === 'object') {
      if (raw.per.nac && isNum(raw.per.nac.t) && nacOk(raw.per.nac.v)) o.per.nac = { v: raw.per.nac.v, t: raw.per.nac.t };
      if (raw.per.sexo && isNum(raw.per.sexo.t) && SEXOS.indexOf(raw.per.sexo.v) >= 0) o.per.sexo = { v: raw.per.sexo.v, t: raw.per.sexo.t };
    }
    if (planOk(raw.plan)) o.plan = { obj: raw.plan.obj, target: raw.plan.target, grams: Math.round(raw.plan.grams), start: raw.plan.start, startW: raw.plan.startW, gnow: isNum(raw.plan.gnow) && raw.plan.gnow >= 0 && raw.plan.gnow <= 3000 ? Math.round(raw.plan.gnow) : 0, cambios: cambiosOk(raw.plan.cambios), t: raw.plan.t };
    var reg = raw.reg && typeof raw.reg === 'object' ? raw.reg : {};
    Object.keys(reg).forEach(function (f) {
      if (!validDate(f) || !reg[f] || typeof reg[f] !== 'object') return;
      var n = {};
      FIELDS.forEach(function (k) { var c = reg[f][k]; if (c && isNum(c.t) && okVal(k, c.v)) n[k] = { v: c.v, t: c.t }; });
      if (Object.keys(n).length) o.reg[f] = n;
    });
    return o;
  }

  /* ----- almacenamiento ----- */
  var lastRaw = null;
  function rawGet() { try { return root.localStorage.getItem(KEY); } catch (e) { return undefined; } }
  function load() {
    var raw = rawGet();
    if (raw === undefined) return null; // sin almacenamiento
    lastRaw = raw;
    if (!raw) return empty();
    var j;
    try { j = JSON.parse(raw); } catch (e) {
      try { root.localStorage.setItem(KEY + '_danado', raw); } catch (e2) { return null; } // si no se pudo copiar, no pisar
      return empty();
    }
    return clean(j);
  }
  function save(st) {
    var s = JSON.stringify(st);
    if (s === lastRaw) return true;
    try { root.localStorage.setItem(KEY, s); lastRaw = s; return true; } catch (e) { return false; }
  }

  /* ----- mezcla por campo: gana la edición más nueva; empate con valores distintos = el más alto ----- */
  function put(st, f, k, cell, conflicts, tieNew) {
    var r = st.reg[f] || (st.reg[f] = {}), cur = r[k];
    if (!cur || cell.t > cur.t) { r[k] = { v: cell.v, t: cell.t }; return; }
    if (cell.t === cur.t && cell.v !== cur.v && cell.v !== null && cur.v !== null) { // empate con valores distintos: queda el más alto
      var alto = Math.max(cell.v, cur.v), bajo = Math.min(cell.v, cur.v);
      cur.v = alto; if (conflicts) conflicts.push({ f: f, campo: k, quedo: alto, otro: bajo });
    }
  }

  var CLM = {
    KEY: KEY, RANGE: RANGE,
    /* ¿Se puede usar? */
    available: function () { return load() !== null; },

    /* Importa el historial propio de una app (valores simples, sin hora de edición). Devuelve los empates con valores distintos. */
    importar: function (app, recs, estCm) {
      var st = load(); if (!st) return null;
      var conflicts = [], estConf = null;
      (recs || []).forEach(function (x) {
        if (!x || !validDate(x.f)) return;
        FIELDS.forEach(function (k) {
          var v = x[k]; if (v === undefined || v === null || !isNum(v)) return; v = round2(v);
          if (!okVal(k, v)) return;
          put(st, x.f, k, { v: v, t: noonOf(x.f) }, conflicts);
        });
      });
      if (isNum(estCm) && okVal('est', estCm)) {
        if (!st.est) st.est = { v: estCm, t: 0, s: app };
        else if (st.est.t === 0 && st.est.v !== estCm) {
          if (app === 'mirutina') { estConf = { quedo: estCm, otro: st.est.v }; st.est = { v: estCm, t: 0, s: app }; }
          else estConf = { quedo: st.est.v, otro: estCm };
        }
      }
      st = clean(st); save(st);
      return { conflicts: conflicts, est: estConf };
    },

    /* Guarda campos de una fecha con la hora de ahora. undefined = no tocar, null = borrar. */
    set: function (app, f, campos) {
      if (!validDate(f)) return false;
      var st = load(); if (!st) return false;
      var t = Date.now(), any = false;
      FIELDS.forEach(function (k) {
        var v = campos ? campos[k] : undefined;
        if (v === undefined) return;
        if (v !== null) { v = isNum(v) ? round2(v) : NaN; if (!okVal(k, v)) return; }
        var r = st.reg[f] || (st.reg[f] = {}), cur = r[k];
        r[k] = { v: v, t: cur && cur.t >= t ? cur.t + 1 : t }; any = true;
      });
      if (!any) return false;
      return save(clean(st));
    },
    borrar: function (app, f, campos) {
      var c = {}; (campos || FIELDS).forEach(function (k) { c[k] = null; }); return CLM.set(app, f, c);
    },
    setEst: function (app, cm) {
      var st = load(); if (!st) return false;
      if (!isNum(cm) || !okVal('est', cm)) return false;
      var t = Date.now(); st.est = { v: cm, t: st.est && st.est.t >= t ? st.est.t + 1 : t, s: app };
      return save(clean(st));
    },

    /* Lectura */
    lista: function () { // [{f, peso, cint, cad}] ascendente por fecha; solo campos con valor
      var st = load(); if (!st) return [];
      return Object.keys(st.reg).sort().map(function (f) {
        var o = { f: f }, has = false;
        FIELDS.forEach(function (k) { var c = st.reg[f][k]; o[k] = c && c.v !== null ? c.v : null; if (o[k] !== null) has = true; });
        return has ? o : null;
      }).filter(Boolean);
    },
    ultimo: function () { // el más nuevo por fecha, campo por campo
      var out = { peso: null, cint: null, cad: null, est: null }, l = CLM.lista();
      l.forEach(function (x) { FIELDS.forEach(function (k) { if (x[k] !== null) out[k] = { v: x[k], f: x.f }; }); });
      var st = load(); if (st && st.est) out.est = st.est.v;
      return out;
    },
    /* Fecha de nacimiento y sexo (compartidos). Devuelve {nac, sexo, edad} (null si no hay). */
    persona: function () {
      var st = load(), p = st && st.per || {}, nac = p.nac ? p.nac.v : null;
      return { nac: nac, sexo: p.sexo ? p.sexo.v : null, edad: nac ? edadDe(nac) : null };
    },
    /* campos: {nac, sexo}; undefined = no tocar. Devuelve false si algo no sirve. */
    setPersona: function (app, campos) {
      var st = load(); if (!st || !campos) return false; var t = Date.now(), any = false;
      if (campos.nac !== undefined) { if (!nacOk(campos.nac)) return false; var c = st.per.nac; st.per.nac = { v: campos.nac, t: c && c.t >= t ? c.t + 1 : t }; any = true; }
      if (campos.sexo !== undefined) { if (SEXOS.indexOf(campos.sexo) < 0) return false; var d = st.per.sexo; st.per.sexo = { v: campos.sexo, t: d && d.t >= t ? d.t + 1 : t }; any = true; }
      return any ? save(clean(st)) : false;
    },
    /* Copia a la memoria compartida lo que la app tenía de antes, solo si falta ahí (no pisa nada). */
    importarPersona: function (app, nac, sexo) {
      var st = load(); if (!st) return false; var any = false;
      if (nac && !st.per.nac && nacOk(nac)) { st.per.nac = { v: nac, t: 0 }; any = true; }
      if (sexo && !st.per.sexo && SEXOS.indexOf(sexo) >= 0) { st.per.sexo = { v: sexo, t: 0 }; any = true; }
      return any ? save(clean(st)) : false;
    },
    /* Plan de peso compartido. campos: {obj,target,grams,start,startW}; completa lo que falte con el plan actual. */
    plan: function () { var st = load(); return st && st.plan ? st.plan : null; },
    setPlan: function (app, campos) {
      var st = load(); if (!st || !campos) return false; var cur = st.plan || {}, t = Date.now();
      var n = { obj: campos.obj !== undefined ? campos.obj : cur.obj, target: campos.target !== undefined ? campos.target : cur.target, grams: campos.grams !== undefined ? campos.grams : cur.grams,
        start: campos.start !== undefined ? campos.start : cur.start, startW: campos.startW !== undefined ? campos.startW : cur.startW,
        gnow: campos.gnow !== undefined ? campos.gnow : cur.gnow || 0, cambios: campos.cambios !== undefined ? cambiosOk(campos.cambios) : cur.cambios || [], t: cur.t >= t ? cur.t + 1 : t };
      if (!isNum(n.gnow) || n.gnow < 0 || n.gnow > 3000) return false;
      if (!planOk(n)) return false; st.plan = n; return save(clean(st));
    },
    importarPlan: function (app, p) { // solo si no hay plan compartido todavía
      var st = load(); if (!st || st.plan || !p) return false;
      var n = { obj: p.obj, target: p.target, grams: p.grams, start: p.start, startW: p.startW, gnow: p.gnow || 0, cambios: cambiosOk(p.cambios), t: 0 };
      if (!planOk(n)) return false; st.plan = n; return save(clean(st));
    },
    /* Fecha escrita a mano: dd/mm/aaaa (acepta 1/2/1977, 14-01-1977, 14.01.1977). Devuelve AAAA-MM-DD o null. */
    parseFecha: function (t) {
      var m = /^\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})\s*$/.exec(t || ''); if (!m) return null;
      var f = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); return nacOk(f) ? f : null;
    },
    fechaTxt: function (iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.slice(8) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; },
    /* Máscara al escribir: pone las barras solas (14011977 -> 14/01/1977). Se usa con oninput="CLM.mascaraEv(this)". */
    mascaraEv: function (el) {
      var d = String(el.value).replace(/\D/g, '').slice(0, 8), o = d;
      if (d.length > 4) o = d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4); else if (d.length > 2) o = d.slice(0, 2) + '/' + d.slice(2);
      if (el.value !== o) el.value = o;
    },
    /* Texto de estado bajo la fecha: confirma que quedó en la memoria compartida y qué apps ya la vieron. */
    estadoNac: function (app) {
      var p = CLM.persona(), N = { mirutina: 'Mi rutina', ayunova: 'AyuNova', calorias: 'Gramo a Gramo' };
      if (!p.nac) return 'Aún no hay fecha guardada en la memoria compartida.';
      var v = CLM.vistoEn(app).map(function (x) { return N[x.app] || x.app; });
      return '✓ Guardada y compartida' + (v.length ? ' · ya vista en ' + v.join(' y ') : ' · aún no veo a las otras apps abiertas en este teléfono: la leerán al abrirse');
    },
    edadDe: edadDe, hoy: hoyIso, SEXOS: SEXOS,
    estatura: function () { var st = load(); return st && st.est ? st.est.v : null; },

    /* Copia de seguridad única de lo que tenía la app antes de mezclar */
    copiaUnica: function (app, payload) {
      try { var k = KEY + '_antes_' + app; if (root.localStorage.getItem(k) === null) root.localStorage.setItem(k, JSON.stringify({ t: Date.now(), d: payload })); return true; } catch (e) { return false; }
    },

    /* Quién más usa las medidas (para el aviso "visto en…") */
    marcar: function (app) {
      try { var j = JSON.parse(root.localStorage.getItem(KEY_APPS) || '{}') || {}; if (Date.now() - (j[app] || 0) < 60000) return; j[app] = Date.now(); root.localStorage.setItem(KEY_APPS, JSON.stringify(j)); } catch (e) {}
    },
    vistoEn: function (app) { // [{app, t}] de las otras apps, la más reciente primero
      try { var j = JSON.parse(root.localStorage.getItem(KEY_APPS) || '{}') || {}; return Object.keys(j).filter(function (a) { return a !== app && isNum(j[a]); }).map(function (a) { return { app: a, t: j[a] }; }).sort(function (a, b) { return b.t - a.t; }); } catch (e) { return []; }
    },

    /* Avisa cuando otra pestaña/app cambia las medidas (o al volver a la app) */
    vigilar: function (cb) {
      if (!root.addEventListener) return;
      root.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) cb(); });
      if (root.document) root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'visible' && rawGet() !== lastRaw) cb(); });
    },
    _clean: clean
  };
  root.CLM = CLM;
  if (typeof module !== 'undefined' && module.exports) module.exports = CLM;
})(typeof window !== 'undefined' ? window : globalThis);
