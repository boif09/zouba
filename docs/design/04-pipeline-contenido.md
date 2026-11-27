# 04 · Pipeline de contenido

> Estado: diseño (27/11/2026). Objetivo: añadir una misión nueva sin tocar el código de la app, con coste 0 y con control de calidad en cada paso.

## 1. Flujo

```
 ① Redactar           ② Validar            ③ Revisar chino        ④ Audio (PC, WSL)          ⑤ Imágenes (manual)        ⑥ Compilar y publicar
 Claude Code     →    content:check   →    Codex (lectura)   →    CosyVoice3 + Whisper  →    Gemini app + ingest   →    content:build + deploy
 content/src/*.json   errores/avisos       review: ok/dudoso      media/audio/*.opus         media/img/*.webp           public/content + servidor
```

| Paso | Quién / con qué | Entrada → salida | Coste |
|---|---|---|---|
| ① Redactar | Claude Code (Claude Pro) | misión → `content/src/etapa-N.json` | 0 |
| ② Validar | `npm run content:check` (Node, sin dependencias) | errores bloquean; avisos se listan | 0 |
| ③ Revisar | Codex en solo lectura (ChatGPT Plus): naturalidad, uso real en 2026, registro, pinyin | `content/review/etapa-N.md` + campo `review` | 0 |
| ④ Audio | `tools/tts/` en WSL (scripts de la prueba, ya funcionando) | jobs pendientes → WAV → comprobación Whisper → Opus 32 kbps | 0 (≈ 8 s/frase en la 1660 Ti) |
| ⑤ Imágenes | Tú, en la app de Gemini (Nano Banana) con prompts que genero | `tools/img/prompts-etapa-N.md` → dejas los PNG en `media-inbox/` → `content:images` los recorta y pasa a WebP | 0 (manual) |
| ⑥ Publicar | `npm run content:build` + `deploy-zouba.sh` | JSON compilados con hash + medios → `/var/www/zouba/` | 0 |

## 2. Detalles por paso

### ② Validación
Ver reglas en [01-contenido §5](01-contenido.md#5-validación-script-contentcheck). Se ejecuta también en `npm test`, así que el despliegue no pasa con contenido roto.

### ③ Revisión con Codex
- Prompt fijo con el contexto (“viajeros hispanohablantes, Yunnan 2027, mandarín estándar, registro de calle educado”) y salida estructurada por `id`: `ok` / `cambiar: …` / `dudoso: motivo`.
- Máximo 2 rondas de discusión Claude ↔ Codex por frase; si siguen sin acuerdo → `dudoso`.
- Los `dudoso` se juntan en una **lista para el conocido nativo** (10–15 frases por tanda, con audio).

### ④ Audio
- `tools/tts/jobs.mjs` recorre las unidades y genera la lista de trabajos. El nombre del archivo es un hash de `(texto_tts, voz, velocidad, perfil)`, donde **perfil** = versión del modelo CosyVoice + versión del normalizador + hash de `polyphones.json` + parámetros de generación. Cambiar cualquiera de esas piezas regenera lo afectado; el manifiesto guarda qué perfil produjo cada audio.
- **Corpus de regresión**: las 31 frases difíciles de la prueba (`spike/tts/phrases.json`) se regeneran con cada cambio de perfil y se escuchan antes de regenerar el curso entero.
- Voces: `cv3_mujer` (principal, validada 27/31) y `cv3_hombre` (pendiente de probar: clonación desde una frase limpia de la voz SFT masculina). Para personajes concretos se puede variar la velocidad.
- Versión **lenta** (≈ 0,75×) para unidades nuevas de etapas 0–2, generada con la instrucción de velocidad de CosyVoice3.
- Control de calidad: Whisper transcribe; si el CER (tras normalizar números) > 0,15 → se regenera con otra semilla hasta 2 veces; si sigue mal → `audio_review` y se escucha a mano en la página de escucha de la prueba (reutilizada).
- Formato final **único**: Opus mono 32 kbps en contenedor **OGG**, extensión `.ogg`, MIME `audio/ogg` (configurado en Nginx). ≈ 4 KB/s → una etapa ≈ 5–10 MB. Probar reproducción en la PWA instalada, online y offline, antes de generar el curso.
- La descarga de una etapa usa su manifiesto y guarda un **estado de completitud** (cuántos audios hay en caché); si no cabe o falla a medias, la app lo dice y sigue funcionando con la voz del sistema para lo que falte.
- Ejecución: de noche, `gen_course.py --stage 1`. Tiempo estimado: etapa 1 ≈ 150 audios × 2 voces × ~8 s ≈ 40 min.

### ⑤ Imágenes
- `tools/img/prompts.mjs` genera un Markdown con un prompt por imagen = **prompt base de estilo** + descripción + personajes + “sin texto”.
- Primero se generan las **hojas de personaje**; después las escenas adjuntando la hoja como referencia en Gemini (consistencia).
- Nombres: `img.<clave>.png` en `media-inbox/` → `content:images` las redimensiona (escena 1200×900, retrato 600×600, icono 256×256), WebP calidad 80, y actualiza el catálogo.
- Los carteles, menús y letreros **no llevan texto en la imagen**: la app superpone el texto (correcto e interactivo).
- Mientras falte una imagen: icono de OpenMoji o una tarjeta tipográfica. Ninguna imagen es imprescindible para jugar.

### ⑥ Compilar y publicar
- `content:build` añade los derivados (`py_num`, `py_plain`, `tts`, `audio`, `family`, `hsk`) y escribe `public/content/<etapa>.<hash>.json` y `manifest.json`.
- Despliegue de contenido (sin reiniciar PM2): `rsync` de `public/content` y `media/` a `/var/www/zouba/`. Despliegue de código: `deploy-zouba.sh` (patrón repartos: árbol limpio, backup de BD, `git pull --ff-only`, `check` + `test`, `pm2 restart`, health check).

## 3. Ciclo de refresco (cada 1–2 semanas)
1. `GET /api/export` (o botón en ajustes) → `progreso-<usuario>-<fecha>.json`.
2. Sesión con Claude Code: análisis de errores frecuentes (tonos, aspiración, ítems con muchos `Again`), y generación de **variantes, historias del día y ejercicios de refuerzo** para esos puntos.
3. Pasos ② → ⑥ solo para lo nuevo.

## 4. Lo que queda fuera del MVP
- Banco de números pregenerado completo (empezar con 100 precios + voz del sistema para el resto).
- Voz masculina (los personajes masculinos usan `cv3_mujer` hasta tenerla, o se prueba antes de la etapa 1).
- Historias del día generadas automáticamente.
