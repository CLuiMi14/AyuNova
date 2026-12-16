# AyuNova 🌙

App de ayuno intermitente (PWA instalable). Tus datos (ayunos, peso, premios) se guardan **solo en tu teléfono**. Lo único que se descarga de internet es la lista de premios (`premios.json`).

> Aviso de salud: el ayuno no es para todas las personas. Consulta a tu médico antes de ayunar, sobre todo si tomas medicamentos, tienes alguna condición de salud, estás embarazada o en lactancia.

## Instalar
1. Abre la dirección de la app en el navegador del teléfono (Chrome en Android, Safari en iPhone).
2. Android: menú ⋮ → «Instalar app». iPhone: botón Compartir → «Agregar a pantalla de inicio».

## Avisos con la app cerrada
Los avisos (mensaje y/o sonido) funcionan con la app abierta. Con la app cerrada se intenta usar avisos del sistema, pero es "mejor esfuerzo": en **iPhone puede no funcionar**, así que conviene dejar la app abierta. Activa o desactiva mensaje y sonido en **Datos**.

## Horas (estadísticas) y ayuno progresivo
- **Horas** 📊: barras de horas reales por semana del mes, últimos 6 y últimos 12 meses (verde = cumplió la meta, naranja = no). Las semanas se asignan al mes de su jueves. La meta de cada semana se guarda para que cambiar el plan no altere el historial.
- **Plan → Ayuno progresivo**: 1 o 2 días suben (por defecto 1 h) cada semana si cumpliste esos ayunos; si no, se repite. Tope editable (24 h por defecto, según lo desbloqueado).

## Respaldo
En **Datos → Exportar respaldo** se descarga un archivo `.json` (envíalo a tu correo o nube). Para recuperar: **Datos → Restaurar**. La app avisa si pasan 6 días sin respaldo. El sonido propio no va en el respaldo.
Opcional: marca «Proteger el respaldo con contraseña» para cifrarlo (si la olvidas, no se puede abrir). Al restaurar se guarda una copia previa y aparece «Deshacer la última restauración». Si los datos guardados se dañan, la app guarda una copia aparte y avisa.
Las actualizaciones de la app y de los premios **no borran** tus datos (viven en el teléfono; el formato lleva número de versión y migraciones).

## PIN (opcional)
En **Datos → Bloqueo con PIN** puedes activar un PIN de 4 a 6 números. Se pide al abrir la app y al volver tras 1 minuto. Oculta la app a otras personas, pero no cifra los datos dentro del teléfono. Si lo olvidas, solo se pueden borrar los datos y restaurar un respaldo.

## Cómo agregar premios cada mes
Edita `premios.json` en GitHub (lápiz ✏) y agrega objetos **al final** de la lista `premios`:
```json
{ "id": "claude-004", "categoria": "claude", "fecha": "2027-01-05", "titulo": "Título", "texto": "Texto con pasos.\nUsa \\n para saltos de línea." }
```
- `id`: único y **nunca cambia** (así los premios nuevos se suman a los ya canjeados, no los reemplazan).
- `categoria`: `claude`, `ia`, `ejercicio` o `comida` (o crea una nueva en `categorias`).
- `"ejemplo": true` marca contenido sin verificar (se muestra una etiqueta).
- Actualiza `actualizado` y, si quieres, agrega `frases` y `datos` (mini textos educativos).
- Al abrir la app descarga la lista nueva; sin internet usa la última copia guardada.
Si cambias archivos de la app (no `premios.json`), sube también el número `VERSION` en `sw.js` para que los teléfonos se actualicen. El `sw.js` solo borra cachés que empiezan con `ayunova-`, para no afectar otras apps publicadas en cluimi14.github.io.

## Archivos
`index.html`, `styles.css`, `app.js` (pantallas), `engine.js` (lógica), `sw.js` (funciona sin internet), `manifest.webmanifest`, íconos, `premios.json`, `medidas.js`. Pruebas: `node tests/engine.test.js` y `node tests/medidas.test.js`.

## Medidas compartidas
`medidas.js` (misma copia en Mi rutina, AyuNova y Calorías) guarda peso, cintura, cadera y altura en `localStorage` clave `cl_medidas_v1`, común a las 3 apps del mismo sitio. Gana el valor editado más recién por campo; los borrados se propagan. Copia de seguridad previa en `cl_medidas_v1_antes_ayunova`.

## Fuentes de las etapas del ayuno (aproximadas)
Healthline, «What Are the Different Stages of Fasting?» (https://www.healthline.com/nutrition/stages-of-fasting) y Mindbodygreen, «Stages of fasting». Los tiempos varían según la persona.

## Edad y ayunos largos (v1.4.0)
- Con edad menor de 18 años (Datos), los ayunos quedan en máximo 12 h (`MINOR_MAX` en engine.js).
- 36 h y 48 h exigen edad 18+ anotada, además del ayuno completado previo.
- Al elegir 24 h o más aparece un aviso de salud que hay que aceptar.

## Publicar en Google Play
Ver `PLAY.md`. Política de privacidad: `privacidad.html`.
