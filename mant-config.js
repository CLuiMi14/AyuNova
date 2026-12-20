/* Configuración de mantenimiento de esta app: solo lo que coincide aquí se puede borrar. */
(function (r) {
  var C = {
    "label": "AyuNova",
    "cache": "ayunova-",
    "prefixes": [
      "ayunova:"
    ],
    "keys": [],
    "keep": [
      "ayunova:premios"
    ],
    "idb": [
      "ayunova-db"
    ],
    "aviso": "Tu sonido personalizado no va en el respaldo y se borrará.",
    "shared": true
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  else { r.CL_MANT = C; if (r.CLMant) r.CLMant.auto(C); }
})(typeof window !== 'undefined' ? window : globalThis);
