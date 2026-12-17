/* grafico.js — Gráfico de peso, cintura y cadera compartido (misma copia en Mi rutina, AyuNova y Gramo a Gramo).
   Lee todo de medidas.js (CLM). Se usa así:  html = CLG.html('ayunova')  y  CLG.afterRender() no hace falta: los botones se redibujan solos.
   Cálculos puros (se prueban con node): CLG.hitos, CLG.esperado. */
(function (root) {
  'use strict';
  var DAY = 864e5, SEM = 7;
  function toD(f) { return new Date(f + 'T12:00:00Z'); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function add(f, n) { return iso(new Date(toD(f).getTime() + n * DAY)); }
  function diff(a, b) { return Math.round((toD(b) - toD(a)) / DAY); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  var MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function fmt(f) { return +f.slice(8) + ' ' + MES[+f.slice(5, 7) - 1]; }
  function fmtL(f) { return fmt(f) + ' ' + f.slice(0, 4); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Peso que toca según el plan original (recta desde el inicio del plan, sin pasarse de la meta). */
  function esperado(plan, f) {
    if (!plan || !plan.grams || !plan.target) return null;
    var kg = plan.grams / 1000 * Math.max(0, diff(plan.start, f) / SEM);
    return plan.obj === 'Subir' ? Math.min(plan.startW + kg, plan.target) : Math.max(plan.startW - kg, plan.target);
  }
  /* Hitos recalculados desde el ÚLTIMO pesaje {f,v} al ritmo del plan:
     mitad = punto medio entre ese peso y la meta; meta = llegada a la meta. Si cambia el último pesaje, cambian las fechas. */
  function hitos(plan, ult) {
    if (!plan || !ult || !plan.grams || !plan.target || plan.obj === 'Mantener') return null;
    var gap = Math.abs(ult.v - plan.target), r = plan.grams / 1000; // kg por semana
    if (gap < 0.05) return { lograda: true };
    var semMeta = gap / r;
    return { lograda: false, pesoMitad: (ult.v + plan.target) / 2, fMitad: add(ult.f, Math.ceil(semMeta / 2 * SEM)), fMeta: add(ult.f, Math.ceil(semMeta * SEM)), desde: ult.f, kgSem: r };
  }

  /* ----- pantalla ----- */
  var ST = { tab: 'peso', r: 91, fut: 30, ed: false, err: '' };
  var APP = 'app';
  var RANGOS = [[30, '1 mes'], [91, '3 meses'], [182, '6 meses'], [365, '1 año']];
  var G = '#2f6b4f', AZ = '#3b6ea5', RO = '#c0552f', OR = '#e0a82e';

  function chip(on, label, call) { return '<button type="button" onclick="' + call + '" style="min-height:38px;padding:6px 12px;margin:3px 4px 0 0;border-radius:18px;border:1.5px solid ' + (on ? G : '#c9c0ad') + ';background:' + (on ? G : '#fff') + ';color:' + (on ? '#fff' : '#333') + ';font:inherit;font-size:14px;cursor:pointer">' + label + '</button>'; }

  function svg(o) {
    var W = 360, H = 240, l = 40, r = 12, t = 14, b = 30, xs = (o.x1 - o.x0) || 1, sp = (o.y1 - o.y0) || 1;
    var X = function (d) { return l + (W - l - r) * (d - o.x0) / xs; }, Y = function (v) { return t + (H - t - b) * (o.y1 - v) / sp; };
    var g = '', st = sp / 4 > 5 ? 5 : sp / 4 > 2 ? 2 : sp / 4 > 1 ? 1 : 0.5, v;
    for (v = Math.ceil(o.y0 / st) * st; v <= o.y1 + 1e-9; v += st) g += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#e4e8e1"/><text x="' + (l - 5) + '" y="' + (Y(v) + 4) + '" font-size="11" text-anchor="end" fill="#5b6a60">' + f1(v) + '</text>';
    var step = [7, 14, 30, 61, 91].filter(function (s) { return s >= xs / 5; })[0] || 91, d;
    for (d = Math.ceil(o.x0 / step) * step; d <= o.x1; d += step) g += '<text x="' + X(d) + '" y="' + (H - 8) + '" font-size="11" text-anchor="middle" fill="#5b6a60">' + fmt(add(o.hoy, d)) + '</text>';
    g += '<line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + t + '" y2="' + (H - b) + '" stroke="#999" stroke-dasharray="3 3"/><text x="' + (X(0) + 3) + '" y="' + (t + 9) + '" font-size="10" fill="#888">hoy</text>';
    (o.vl || []).forEach(function (m) { if (m.x >= o.x0 && m.x <= o.x1) g += '<line x1="' + X(m.x) + '" x2="' + X(m.x) + '" y1="' + t + '" y2="' + (H - b) + '" stroke="' + m.c + '" stroke-dasharray="3 3"/><text x="' + (X(m.x) + 3) + '" y="' + (H - b - 4) + '" font-size="10" fill="' + m.c + '">' + esc(m.t) + '</text>'; });
    (o.hl || []).forEach(function (h) { g += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(h.v) + '" y2="' + Y(h.v) + '" stroke="' + h.c + '" stroke-width="1.5" stroke-dasharray="6 4"/><text x="' + (W - r) + '" y="' + (Y(h.v) - 4) + '" font-size="11" text-anchor="end" fill="' + h.c + '">' + esc(h.t) + '</text>'; });
    o.series.forEach(function (s) {
      if (s.pts.length > 1) g += '<polyline points="' + s.pts.map(function (p) { return X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1); }).join(' ') + '" fill="none" stroke="' + s.c + '" stroke-width="' + (s.w || 3) + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + ' stroke-linejoin="round"/>';
      if (s.dot) g += s.pts.map(function (p) { return '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + s.dot + '" fill="' + s.c + '"/>'; }).join('');
    });
    (o.pts || []).forEach(function (p) { if (p.x >= o.x0 && p.x <= o.x1) g += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="6" fill="' + p.c + '" stroke="#fff" stroke-width="2"/>'; });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(o.aria) + '">' + g + '</svg>';
  }

  function html(app) {
    if (app) APP = app;
    if (!root.CLM || !CLM.available()) return '<div id="clg" style="padding:10px;font-size:14px">Este teléfono no permite compartir medidas entre apps.</div>';
    var hoy = CLM.hoy(), L = CLM.lista(), plan = CLM.plan(), key = ST.tab === 'peso' ? 'peso' : ST.tab === 'cint' ? 'cint' : 'cad';
    var name = { peso: 'Peso', cint: 'Cintura', cad: 'Cadera' }[key], un = key === 'peso' ? 'kg' : 'cm';
    var x0 = -ST.r, x1 = key === 'peso' ? ST.fut : 0;
    var real = L.filter(function (x) { return x[key] != null; }).map(function (x) { return { f: x.f, x: diff(hoy, x.f), y: x[key] }; });
    var vis = real.filter(function (p) { return p.x >= x0; });
    var out = '<div id="clg" style="font-family:inherit;color:#2b2b2b">';
    out += '<div>' + chip(key === 'peso', 'Peso', "CLG.go('tab','peso')") + chip(key === 'cint', 'Cintura', "CLG.go('tab','cint')") + chip(key === 'cad', 'Cadera', "CLG.go('tab','cad')") + '</div>';
    out += '<div>' + RANGOS.map(function (r) { return chip(ST.r === r[0], r[1], "CLG.go('r'," + r[0] + ")"); }).join('') + '</div>';
    if (key === 'peso') out += '<div style="font-size:13px;color:#777;margin-top:4px">Futuro: ' + chip(ST.fut === 0, 'Sin futuro', "CLG.go('fut',0)") + chip(ST.fut === 7, '+1 semana', "CLG.go('fut',7)") + chip(ST.fut === 30, '+1 mes', "CLG.go('fut',30)") + '</div>';
    if (!vis.length) return out + '<div style="padding:14px 4px;font-size:14px;color:#666">Aún no hay registros de ' + name.toLowerCase() + ' en este período.</div></div>';
    var ult = real.length ? real[real.length - 1] : null, ser = [{ pts: vis, c: key === 'peso' ? G : key === 'cint' ? RO : AZ, w: 3.5, dot: vis.length > 40 ? 0 : 3.5 }], ys = vis.map(function (p) { return p.y; });
    var hl = [], vl = [], pts = [], h = null, tarjetas = '';
    if (key === 'peso' && plan && plan.obj !== 'Mantener' && plan.target) {
      hl.push({ v: plan.target, c: '#1d8a5b', t: 'Meta ' + f1(plan.target) + ' kg' }); ys.push(plan.target);
      var xi = diff(hoy, plan.start); if (xi >= x0 && xi <= x1) vl.push({ x: xi, c: AZ, t: 'Inicio plan ' + fmt(plan.start) });
      var pe = diff(hoy, add(plan.start, Math.ceil(Math.abs(plan.startW - plan.target) / (plan.grams / 1000) * SEM))); // fin del plan original
      var a = Math.max(x0, xi), z = Math.min(x1, pe);
      if (z > a) { var pa = { x: a, y: esperado(plan, add(hoy, a)) }, pz = { x: z, y: esperado(plan, add(hoy, z)) }; ser.unshift({ pts: [pa, pz], c: AZ, w: 2, dash: '2 3' }); ys.push(pa.y, pz.y); }
      h = ult ? hitos(plan, { f: ult.f, v: ult.y }) : null;
      if (h && !h.lograda) {
        var xu = ult.x, xm = diff(hoy, h.fMitad), xf = diff(hoy, h.fMeta), xe = Math.min(x1, xf);
        if (xe > xu) { var ye = ult.y + (plan.target - ult.y) * ((xe - xu) / (xf - xu)); ser.push({ pts: [{ x: xu, y: ult.y }, { x: xe, y: ye }], c: AZ, w: 2.5, dash: '8 4' }); }
        pts.push({ x: xm, y: h.pesoMitad, c: OR }, { x: xf, y: plan.target, c: '#1d8a5b' });
        tarjetas = '<div style="background:#fff;border:1px solid #e3dccb;border-radius:14px;padding:10px 12px;margin-top:10px;font-size:14px;line-height:1.5">🎯 <b>50% de la meta</b>: ' + fmtL(h.fMitad) + ' (peso ' + f1(h.pesoMitad) + ' kg)<br>🏁 <b>Meta de ' + f1(plan.target) + ' kg</b>: ' + fmtL(h.fMeta) +
          '<div style="font-size:12px;color:#777;margin-top:4px">Calculado desde tu último pesaje (' + fmtL(h.desde) + ', ' + f1(ult.y) + ' kg) al ritmo de tu plan (' + f1(h.kgSem) + ' kg por semana). Si te pesas de nuevo, las fechas se recalculan. El 50% = mitad de la brecha entre tu peso y la meta.</div></div>';
      } else if (h && h.lograda) tarjetas = '<div style="background:#fff;border:1px solid #e3dccb;border-radius:14px;padding:10px 12px;margin-top:10px;font-size:14px">🏁 <b>¡Llegaste a tu meta de ' + f1(plan.target) + ' kg!</b></div>';
      ys.push(plan.target);
    } else if (key === 'peso') tarjetas = '<div style="background:#fff;border:1px solid #e3dccb;border-radius:14px;padding:10px 12px;margin-top:10px;font-size:13px;color:#666">Define tu plan en Gramo a Gramo (meta y ritmo) para ver la línea esperada, la meta y las fechas del 50% y de llegada.</div>';
    var y0 = Math.min.apply(null, ys) - 0.6, y1 = Math.max.apply(null, ys) + 0.6; if (y1 - y0 < 2) { var m = (y0 + y1) / 2; y0 = m - 1; y1 = m + 1; }
    out += svg({ x0: x0, x1: x1, y0: y0, y1: y1, series: ser, hl: hl, vl: vl, pts: pts, hoy: hoy, aria: name + ' en el tiempo' });
    out += '<div style="font-size:12px;margin-top:2px;color:#555"><b style="color:' + ser[ser.length > 1 && key === 'peso' ? ser.length - 1 : 0].c + '"></b>' + (key === 'peso' ? '<b style="color:' + G + '">━</b> Peso real' + (plan && plan.target ? ' &nbsp; <b style="color:' + AZ + '">┅</b> Esperado por plan &nbsp; <b style="color:' + AZ + '">╌</b> Desde último pesaje &nbsp; <b style="color:#1d8a5b">╌</b> Meta' : '') : '<b style="color:' + ser[0].c + '">━</b> ' + name + ' (' + un + ')') + '</div>';
    out += tarjetas;
    if (key === 'peso' && plan && plan.target) {
      out += '<div style="background:#fff;border:1px solid #e3dccb;border-radius:14px;padding:10px 12px;margin-top:10px;font-size:14px">📍 <b>Inicio del plan:</b> ' + fmtL(plan.start) + ' · ' + f1(plan.startW) + ' kg ' +
        '<button type="button" onclick="CLG.go(\'ed\',' + (ST.ed ? 0 : 1) + ')" style="min-height:36px;padding:4px 10px;border-radius:12px;border:1.5px solid #c9c0ad;background:#fff;font:inherit;cursor:pointer;margin-left:6px">✏️ ' + (ST.ed ? 'Cerrar' : 'Editar') + '</button>';
      if (ST.ed) out += '<div style="margin-top:8px"><label style="font-size:12px;color:#777">Fecha de inicio<input id="clg-f" type="date" value="' + plan.start + '" style="display:block;width:100%;box-sizing:border-box;min-height:40px;font:inherit;margin-top:2px"></label>' +
        '<label style="font-size:12px;color:#777;display:block;margin-top:8px">Peso ese día (kg)<input id="clg-w" type="text" inputmode="decimal" value="' + String(plan.startW).replace('.', ',') + '" style="display:block;width:100%;box-sizing:border-box;min-height:40px;font:inherit;margin-top:2px"></label>' +
        '<button type="button" onclick="CLG.guardarInicio()" style="width:100%;min-height:44px;margin-top:8px;border-radius:14px;border:0;background:' + G + ';color:#fff;font:inherit;font-weight:600;cursor:pointer">Guardar inicio</button>' + (ST.err ? '<div style="color:#b3261e;font-size:12px;margin-top:4px">' + esc(ST.err) + '</div>' : '') + '</div>';
      out += '<div style="font-size:12px;color:#777;margin-top:4px">Se comparte con las 3 apps. Los pesajes anteriores a esa fecha se ven como historia real.</div></div>';
    }
    return out + '</div>';
  }

  function redraw() { var el = root.document && root.document.getElementById('clg'); if (el) el.outerHTML = html(); }
  var CLG = {
    esperado: esperado, hitos: hitos, html: html, _st: ST,
    go: function (k, v) { ST[k] = k === 'ed' ? !!v : v; ST.err = ''; redraw(); },
    guardarInicio: function () {
      var d = root.document, f = d.getElementById('clg-f').value, w = parseFloat(String(d.getElementById('clg-w').value).replace(',', '.'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || !(w >= 20 && w <= 400)) { ST.err = 'Revisa la fecha y el peso (20 a 400 kg).'; return redraw(); }
      if (!CLM.setPlan(APP, { start: f, startW: Math.round(w * 10) / 10 })) { ST.err = 'No se pudo guardar el inicio del plan.'; return redraw(); }
      ST.ed = false; ST.err = ''; redraw(); if (root.CLG_onPlan) root.CLG_onPlan();
    }
  };
  root.CLG = CLG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CLG;
})(typeof window !== 'undefined' ? window : globalThis);
