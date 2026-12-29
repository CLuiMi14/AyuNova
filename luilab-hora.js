/* Reloj LuiLab de 24 h (R2), extraído de la base LuiLab. Convierte solo los <input type="time">:
   el .value sigue entregando HH:MM. Se puede tocar el reloj o escribir 2330 → 23:30. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  /* "2330" → "23:30" (los dos puntos aparecen solos). */
  function mascaraHora(txt, agregando) {
    var d = String(txt == null ? '' : txt).replace(/\D/g, '').slice(0, 4), r = d.slice(0, 2);
    if (d.length > 2 || (agregando && d.length === 2)) r += ':';
    if (d.length > 2) r += d.slice(2);
    return r;
  }
  function horaDeTexto(txt) {
    var d = String(txt == null ? '' : txt).replace(/\D/g, '');
    if (!d.length) return { ok: false, error: 'vacia', msg: '' };
    if (d.length < 4) return { ok: false, error: 'incompleta', msg: 'Escribe la hora completa: HH:MM (4 números, 24 h).' };
    var h = +d.slice(0, 2), m = +d.slice(2, 4);
    if (h > 23 || m > 59) return { ok: false, error: 'noexiste', msg: 'La hora va de 00:00 a 23:59.' };
    return { ok: true, hora: p2(h) + ':' + p2(m) };
  }

  /* Reloj R2: ángulo/radio → hora o minuto. Anillo de afuera 12,1..11; de adentro 00,13..23. */
  function horaDeAngulo(grados, interior) {
    var i = Math.round(((grados % 360) + 360) % 360 / 30) % 12;
    return interior ? (i === 0 ? 0 : i + 12) : (i === 0 ? 12 : i);
  }
  function minutoDeAngulo(grados) { return Math.round(((grados % 360) + 360) % 360 / 6) % 60; }

  function el(tag, attrs, hijos) {
    var e = doc.createElement(tag), k;
    for (k in (attrs || {})) {
      if (k === 'texto') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (hijos || []).forEach(function (h) { if (h) e.appendChild(typeof h === 'string' ? doc.createTextNode(h) : h); });
    return e;
  }
  function vibrar() { try { if (root.navigator.vibrate) root.navigator.vibrate(12); } catch (e) {} }

  function vibrar() { try { if (root.navigator.vibrate) root.navigator.vibrate(12); } catch (e) {} }
  var st = doc.createElement('style'); st.textContent = ":root{--ll-letra:Roboto,system-ui,-apple-system,'Segoe UI',sans-serif;--ll-texto:var(--llh-texto,#14213D);--ll-texto2:var(--llh-texto2,#5A6378);--ll-sup:var(--llh-sup,#FFFFFF);--ll-borde:var(--llh-borde,#D9D4C7);--ll-suave:var(--llh-suave,#EEEAE0);--ll-velo:rgba(20,33,61,.45);--ll-acento:var(--llh-acento,#14213D);--ll-acento-txt:#fff;--ll-error:#B3261E;--ll-error-fondo:#FBE4E2;--ll-radio:12px;--ll-alto:46px}\ninput.ll-fecha,input.ll-hora{background-repeat:no-repeat;background-position:right 8px center;background-size:18px 18px;padding-right:32px!important;font-variant-numeric:tabular-nums}\ninput.ll-hora{background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235A6378' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='9'/%3E%3Cpath d='M12 7v5l3 2'/%3E%3C/svg%3E\");cursor:pointer;background-size:13px 13px;background-position:right 4px center;padding-right:19px!important}\ninput.ll-hora:read-only{caret-color:transparent}\n.ll-capa{position:fixed;inset:0;z-index:1000;background:var(--ll-velo);display:flex;align-items:flex-end;justify-content:center;font-family:var(--ll-letra);color:var(--ll-texto)}\n.ll-capa.ll-dialogo{align-items:center;padding:12px}\n.ll-caja{background:var(--ll-sup);color:var(--ll-texto);width:100%;max-width:520px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -6px 30px rgba(0,0,0,.25);animation:ll-sube .2s ease-out}\n.ll-dialogo .ll-caja{border-radius:18px;max-width:380px;padding:16px}\n@keyframes ll-sube{from{transform:translateY(30px);opacity:.4}to{transform:none;opacity:1}}\n@media (prefers-reduced-motion:reduce){.ll-caja{animation:none}}\n.ll-caja h2{font-size:20px;margin:0}.ll-caja h3{font-size:16px;margin:0 0 6px}.ll-caja p{margin:6px 0;font-size:14px;line-height:1.4}\n.ll-bot{font:inherit;font-size:15px;font-weight:600;min-height:var(--ll-alto);padding:0 14px;border-radius:var(--ll-radio);cursor:pointer;flex:1;border:2px solid transparent}\n.ll-pri{background:var(--ll-acento);color:var(--ll-acento-txt);border-color:var(--ll-acento)}\n.ll-sec{background:var(--ll-sup);color:var(--ll-texto);border-color:var(--ll-texto)}\n.ll-chico{flex:0 0 auto;font-size:13px;padding:0 10px}\n.ll-bot:disabled{background:var(--ll-suave);color:var(--ll-texto2);border-color:var(--ll-suave)}\n.ll-bot-ic{font:inherit;font-size:20px;min-width:44px;min-height:44px;border-radius:var(--ll-radio);border:1px solid var(--ll-borde);background:var(--ll-sup);color:var(--ll-texto);cursor:pointer}\n.ll-fila-bot{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}\n.ll-bot:focus-visible,.ll-bot-ic:focus-visible,.ll-cal-grilla button:focus-visible{outline:3px solid var(--ll-acento);outline-offset:2px}\n.ll-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));z-index:1100;max-width:min(92vw,480px);display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--ll-radio);font:14px/1.35 var(--ll-letra);box-shadow:0 4px 18px rgba(0,0,0,.2);border-left:5px solid}\n.ll-toast.ll-ok{background:var(--ll-ok-fondo);color:var(--ll-ok);border-color:var(--ll-ok)}\n.ll-toast.ll-aviso{background:var(--ll-aviso-fondo);color:var(--ll-aviso-texto);border-color:var(--ll-aviso)}\n.ll-toast.ll-error{background:var(--ll-error-fondo);color:var(--ll-error);border-color:var(--ll-error)}\n.ll-toast button{font:inherit;font-weight:700;background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer;min-height:36px}\n.ll-rel-cab{display:flex;justify-content:center;align-items:center;gap:2px;font-size:44px;font-weight:300}\n.ll-rel-n{font:inherit;font-size:44px;font-variant-numeric:tabular-nums;border:0;border-radius:12px;padding:0 8px;background:transparent;color:var(--ll-texto2);cursor:pointer}\n.ll-rel-n.ll-act{background:var(--ll-suave);color:var(--ll-texto);font-weight:600}\n.ll-rel-paso{text-align:center;font-size:13px;color:var(--ll-texto2);margin:2px 0 6px}\n.ll-rel-dial{display:block;width:min(78vw,280px);height:auto;margin:0 auto;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}\n.ll-rel-fondo{fill:var(--ll-suave)}\n.ll-rel-aguja{stroke:var(--ll-acento);stroke-width:2}.ll-rel-centro,.ll-rel-sel{fill:var(--ll-acento)}\n.ll-rel-t{font:500 16px var(--ll-letra);fill:var(--ll-texto)}.ll-rel-t2{font:500 13px var(--ll-letra);fill:var(--ll-texto2)}\n.ll-rel-t.ll-on,.ll-rel-t2.ll-on{fill:var(--ll-acento-txt);font-weight:700}\n.ll-rel-pto{fill:var(--ll-texto2)}\n.ll-sec-i{border-top:1px solid var(--ll-borde);padding:12px 0}\n.ll-sec-i .clm{margin:0;padding:0;border:0}.ll-sec-i .clm h3{display:none}";
  doc.head.appendChild(st);
  /* ---------- Capas (hoja, diálogo, aviso) ---------- */
  var capaAbierta = [];
  function capa(contenido, clase, alCerrar) {
    var fondo = el('div', { 'class': 'll-capa ' + (clase || '') }), caja = el('div', { 'class': 'll-caja', role: 'dialog', 'aria-modal': 'true' });
    caja.appendChild(contenido); fondo.appendChild(caja);
    var cerrada = false;
    function cerrar() { if (cerrada) return; cerrada = true; fondo.remove(); capaAbierta = capaAbierta.filter(function (c) { return c !== cerrar; }); if (alCerrar) alCerrar(); }
    fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
    doc.body.appendChild(fondo); capaAbierta.push(cerrar);
    var f = caja.querySelector('[data-foco]') || caja.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
    return cerrar;
  }
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && capaAbierta.length) capaAbierta[capaAbierta.length - 1](); });

  function avisar(e, texto) {
    var v = doc.querySelector('.ll-toast'); if (v) v.remove();
    var a = el('div', { 'class': 'll-toast ll-error', role: 'alert', texto: '✕ ' + texto }); doc.body.appendChild(a);
    setTimeout(function () { a.remove(); }, 3000);
  }
  /* ---------- Campos de fecha y hora ---------- */
  var DESC = Object.getOwnPropertyDescriptor(root.HTMLInputElement.prototype, 'value');
  function crudo(e) { return DESC.get.call(e); }
  function ponerCrudo(e, v) { DESC.set.call(e, v); }
  function disparar(e) {
    var v = e.value;
    if (v === e._llUlt) return;
    e._llUlt = v; e._llPropio = true;
    try { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } finally { e._llPropio = false; }
  }
  /* El "change" propio del navegador se frena: la app solo recibe el nuestro, con la fecha u hora ya completa y válida. */
  root.addEventListener('change', function (e) { var t = e.target; if (t && t._ll && !t._llPropio) e.stopPropagation(); }, true);

  function mejorarHora(e) {
    var h = crudo(e);
    e._ll = 'hora';
    e.type = 'text'; e.setAttribute('inputmode', 'numeric'); e.setAttribute('autocomplete', 'off');
    e.setAttribute('placeholder', 'HH:MM'); e.setAttribute('maxlength', '5'); e.classList.add('ll-hora');
    if (!e.getAttribute('aria-label')) e.setAttribute('aria-label', 'Hora HH:MM, 24 horas');
    e.readOnly = true;
    ponerCrudo(e, /^\d{2}:\d{2}/.test(h) ? h.slice(0, 5) : '');
    Object.defineProperty(e, 'value', {
      configurable: true,
      get: function () { var r = horaDeTexto(crudo(e)); return r.ok ? r.hora : ''; },
      set: function (v) { ponerCrudo(e, /^\d{2}:\d{2}/.test(String(v)) ? String(v).slice(0, 5) : ''); e._llUlt = e.value; }
    });
    e._llUlt = e.value;
    e.addEventListener('click', function () { if (e.readOnly) reloj(e); });
    e.addEventListener('keydown', function (ev) { if (e.readOnly && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); reloj(e); } });
    e.addEventListener('input', function (ev) {
      var t = crudo(e), ag = !(ev.inputType && ev.inputType.indexOf('delete') === 0), m = mascaraHora(t, ag);
      if (m !== t) ponerCrudo(e, m);
      e.classList.remove('ll-mal');
      var r = horaDeTexto(m);
      if (r.ok) disparar(e); else if (r.error === 'noexiste') { e.classList.add('ll-mal'); avisar(e, r.msg, 'error'); }
    });
    e.addEventListener('blur', function () {
      var r = horaDeTexto(crudo(e));
      if (!r.ok && r.error === 'incompleta') { e.classList.add('ll-mal'); avisar(e, r.msg, 'error'); }
      e.readOnly = true;
    });
  }

  function mejorar() {
    var l = doc.querySelectorAll('input[type=time]:not([data-ll-no])');
    for (var i = 0; i < l.length; i++) if (!l[i]._ll) mejorarHora(l[i]);
  }
  /* ---------- Reloj R2 ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) { var e = doc.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function reloj(input) {
    var v = input.value || '', ahora = new Date();
    var H = v ? +v.slice(0, 2) : ahora.getHours(), M = v ? +v.slice(3, 5) : (Math.round(ahora.getMinutes() / 5) * 5) % 60;
    var modo = 'h', cerrar, C = 130, R1 = 104, R2 = 68;
    var bH = el('button', { type: 'button', 'class': 'll-rel-n', 'aria-label': 'Elegir hora' }), bM = el('button', { type: 'button', 'class': 'll-rel-n', 'aria-label': 'Elegir minutos' });
    bH.addEventListener('click', function () { modo = 'h'; dibujar(); });
    bM.addEventListener('click', function () { modo = 'm'; dibujar(); });
    var cab = el('div', { 'class': 'll-rel-cab' }, [bH, el('span', { texto: ':' }), bM]);
    var paso = el('div', { 'class': 'll-rel-paso' });
    var s = svg('svg', { viewBox: '0 0 260 260', 'class': 'll-rel-dial', role: 'img' });
    function pos(frac, r) { var ang = frac * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(ang), C + r * Math.sin(ang)]; }
    function texto(x, y, t, cls) { var e = svg('text', { x: x, y: y + 5, 'text-anchor': 'middle', 'class': cls }); e.textContent = t; return e; }
    function dibujar() {
      bH.textContent = p2(H); bM.textContent = p2(M);
      bH.classList.toggle('ll-act', modo === 'h'); bM.classList.toggle('ll-act', modo === 'm');
      paso.textContent = modo === 'h' ? '1 · Elige la hora (afuera 1–12, adentro 13–00)' : '2 · Elige los minutos';
      while (s.firstChild) s.removeChild(s.firstChild);
      s.appendChild(svg('circle', { cx: C, cy: C, r: 126, 'class': 'll-rel-fondo' }));
      var selFrac, selR, i;
      if (modo === 'h') {
        selFrac = (H % 12) / 12; selR = (H === 0 || H > 12) ? R2 : R1;
      } else { selFrac = M / 60; selR = R1; }
      var p = pos(selFrac, selR);
      s.appendChild(svg('line', { x1: C, y1: C, x2: p[0], y2: p[1], 'class': 'll-rel-aguja' }));
      s.appendChild(svg('circle', { cx: C, cy: C, r: 4, 'class': 'll-rel-centro' }));
      s.appendChild(svg('circle', { cx: p[0], cy: p[1], r: 19, 'class': 'll-rel-sel' }));
      if (modo === 'h') {
        for (i = 0; i < 12; i++) {
          var ho = i === 0 ? 12 : i, hi = i === 0 ? 0 : i + 12, a = pos(i / 12, R1), b = pos(i / 12, R2);
          s.appendChild(texto(a[0], a[1], String(ho), 'll-rel-t' + (ho === H ? ' ll-on' : '')));
          s.appendChild(texto(b[0], b[1], p2(hi), 'll-rel-t2' + (hi === H ? ' ll-on' : '')));
        }
      } else {
        for (i = 0; i < 60; i++) {
          if (i % 5) { var q = pos(i / 60, 120); s.appendChild(svg('circle', { cx: q[0], cy: q[1], r: 1.3, 'class': 'll-rel-pto' })); continue; }
          var c = pos(i / 60, R1); s.appendChild(texto(c[0], c[1], p2(i), 'll-rel-t' + (i === M ? ' ll-on' : '')));
        }
        if (M % 5) { var mm = pos(M / 60, R1); s.appendChild(texto(mm[0], mm[1], p2(M), 'll-rel-t ll-on')); }
      }
    }
    function leer(ev) {
      var r = s.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 260 - C, y = (ev.clientY - r.top) / r.height * 260 - C;
      var grados = Math.atan2(y, x) * 180 / Math.PI + 90, dist = Math.sqrt(x * x + y * y);
      if (modo === 'h') H = horaDeAngulo(grados, dist < (R1 + R2) / 2); else M = minutoDeAngulo(grados);
      dibujar();
    }
    var arrastrando = false;
    s.addEventListener('pointerdown', function (ev) { arrastrando = true; try { s.setPointerCapture(ev.pointerId); } catch (e) {} leer(ev); ev.preventDefault(); });
    s.addEventListener('pointermove', function (ev) { if (arrastrando) leer(ev); });
    s.addEventListener('pointerup', function (ev) { if (!arrastrando) return; arrastrando = false; leer(ev); vibrar(); if (modo === 'h') { modo = 'm'; setTimeout(dibujar, 120); } });
    var cuerpo = el('div', { 'class': 'll-rel' }, [cab, paso, s,
      el('div', { 'class': 'll-fila-bot' }, [
        el('button', { type: 'button', 'class': 'll-bot ll-sec ll-chico', texto: '⌨ Escribir', 'aria-label': 'Escribir la hora con el teclado', onclick: function () {
          cerrar(); input.readOnly = false; ponerCrudo(input, ''); setTimeout(function () { input.focus(); }, 30);
        } }),
        el('button', { type: 'button', 'class': 'll-bot ll-sec', texto: 'Cancelar', onclick: function () { cerrar(); } }),
        el('button', { type: 'button', 'class': 'll-bot ll-pri', texto: 'Aceptar', 'data-foco': '', onclick: function () {
          ponerCrudo(input, p2(H) + ':' + p2(M)); input.classList.remove('ll-mal'); disparar(input); cerrar();
        } })
      ])]);
    dibujar();
    cerrar = capa(cuerpo, 'll-dialogo');
  }

  function iniciar() {
    mejorar();
    new root.MutationObserver(mejorar).observe(doc.body, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(typeof window !== 'undefined' ? window : this);
