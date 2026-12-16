# AyuNova en Google Play — guía de publicación

Checklist para subir AyuNova como app de Android (TWA: la web empaquetada).

## 1. Política de privacidad
- URL: `https://cluimi14.github.io/ayunova/privacidad.html`
- Pegarla en Play Console → Contenido de la app → Política de privacidad.
- Agregar un correo de contacto en la ficha de Play (la política remite a él).

## 2. Seguridad de los datos (Play Console)
Google solo cuenta como "recopilado" lo que sale del teléfono. AyuNova no envía datos.
- ¿Recopila o comparte datos? **No.**
- ¿Cifrado en tránsito? No aplica (no envía datos).
- ¿El usuario puede pedir borrar sus datos? Sí: Datos → Borrar todos mis datos.

## 3. Declaración de apps de salud (Play Console)
Contenido de la app → Apps de salud ([ayuda](https://support.google.com/googleplay/android-developer/answer/14738291)).
- Marcar funciones de salud y bienestar (ayuno, peso, medidas).
- No es dispositivo médico, no usa Health Connect, no da diagnósticos.
- Público objetivo: 18+ (la app limita a 12 h si la edad es menor).

## 4. Empaquetar (TWA)
1. Ir a pwabuilder.com o usar Bubblewrap; URL: `https://cluimi14.github.io/ayunova/`.
2. Nombre de paquete sugerido: `io.github.cluimi14.ayunova` (no se puede cambiar después).
3. Target API: 36 o más (exigido desde el 31-ago-2026).
4. Guardar la clave de firma y su contraseña en 2 lugares seguros. Si se pierde, no se puede actualizar la app (usar "Firma de apps de Play").

## 5. Digital Asset Links (quita la barra del navegador)
El archivo debe estar en la raíz del dominio: `https://DOMINIO/.well-known/assetlinks.json`.
En GitHub Pages de proyecto (`/ayunova/`) **no sirve**: hace falta el repo `cluimi14.github.io` o un dominio propio. Pendiente de decidir.
Plantilla (la huella SHA-256 sale de Play Console → Integridad de la app):
```json
[{"relation":["delegate_permission/common.handle_all_urls"],
  "target":{"namespace":"android_app","package_name":"io.github.cluimi14.ayunova",
  "sha256_cert_fingerprints":["AA:BB:..."]}}]
```

## 6. Ficha de la tienda
- Capturas: `screenshots/` (1080x1920).
- Ícono 512x512: `icon-512.png`. Gráfico destacado 1024x500: pendiente.
- Clasificación de contenido: cuestionario IARC.
- Cuenta personal: prueba cerrada con 12 testers durante 14 días antes de producción.
