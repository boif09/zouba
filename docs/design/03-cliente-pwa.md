# 03 · Cliente PWA (JS sin frameworks)

> Estado: diseño (27/11/2026). Patrones de repartos-app: wrapper `api()` con `redirect:'manual'`, outbox en IndexedDB con UUID, `SessionExpiredError` → recarga una vez para que Authelia pida login, service worker que nunca cachea redirecciones.

## 1. Módulos

```
public/
  index.html  styles.css  theme.js  manifest.webmanifest  sw.js
  js/
    app.js            arranque, router por hash, pantalla activa
    api.js            fetch con redirect:'manual', timeouts, OfflineError / SessionExpiredError
    store/idb.js      IndexedDB: content, state, outbox, media-index
    store/sync.js     vaciado del outbox, backoff, recarga de estado por cursor
    srs/scheduler.js  (de /shared) qué toca hoy
    session/planner.js  construye la sesión del día
    session/runner.js   ejecuta ejercicio a ejercicio, registra respuestas
    exercises/*.js    un archivo por tipo de ejercicio (contrato abajo)
    audio/player.js   audio pregenerado → fallback voz del sistema (speechSynthesis zh-CN)
    audio/asr.js      reconocimiento de voz zh-CN (Web Speech) + comparación en pinyin
    audio/recorder.js grabar/reproducir (sombra) y envío a /api/ai/transcribe
    ui/               componentes: tarjeta, botón grande, mapa, pasaporte, personaje
    screens/          inicio, sesión, mapa, misión, guía de viaje, ajustes
```

Rutas: `#/` (inicio), `#/sesion`, `#/mapa`, `#/mision/:id`, `#/guia` (modo viaje), `#/repaso-libre`, `#/ajustes`.

## 2. Contrato de un ejercicio

```js
export default {
  id: 'minimal-pair',            // coincide con review_log.exercise
  skills: ['L', 'T'],            // qué habilidades puede evaluar
  needs: { audioOut: true, mic: false },   // para el modo silencioso
  canUse(unit, ctx) { … },       // ¿tiene datos suficientes esta unidad?
  async run(root, item, ctx) {   // pinta y espera la respuesta
    return { rating: 1..4, correct, responseMs, detail }   // detail → review_log.detail_json
  }
}
```

`ctx` incluye: modo (`voz` / `silencio` / `sin-audio`), contenido, utilidades (`play`, `listen`, `pinyin`), y `skip()` (botón “Ahora no”, sin penalización).

**Rating FSRS a partir del resultado** (igual para todos):
- Correcto, rápido y sin ayuda → `Good` (o `Easy` si era producción y < 3 s).
- Correcto con pista, tras reintento o lento → `Hard`.
- Incorrecto o “No lo sé” → `Again`. La interfaz nunca lo pinta como castigo: muestra la respuesta, la explica y sigue.
- “Ahora no” (saltar) → no se registra.

**Reconocimiento de voz: intención ≠ pronunciación.** El resultado del ASR decide solo si se **entendió la intención** (conceptos o variantes aceptadas). El análisis por sílabas (tono, aspiración) se muestra como **sugerencia** (“puede que *píng* haya sonado como *bīng*”), con botón de reintento, y **nunca produce `Again` por sí solo**. Si el ASR no reconoce nada útil, se ofrece reintentar, teclear o autoevaluarse (“Lo he dicho bien / Me ha costado”). La evidencia del ASR se guarda en `detail_json` para mejorar las reglas.

## 3. Catálogo inicial de ejercicios (MVP)

| id | Habilidad | Silencio | Descripción |
|---|---|---|---|
| `tone-draw` | T | sí (sin micro) | Oyes una sílaba o palabra y dibujas el contorno con el dedo |
| `minimal-pair` | L, T | sí | “¿Compras o vendes?”: dos opciones que solo cambian en tono o aspiración |
| `audio-action` | L | sí | Oyes una frase y actúas en la escena (tocar el objeto, la salida, el plato) |
| `numbers-street` | L, P | sí | Precio / teléfono / hora / matrícula a velocidad real; tecleas la cifra |
| `build` | S*, R | sí | Ordenar fichas (con fichas trampa) tras oír o leer la intención en español |
| `slot` | S | sí (teclear) | Mutación de un hueco: 我要这个 → 我要两瓶水 |
| `say-it` | S, T | **no** | Dices la frase; reconocimiento zh-CN → comparación en pinyin → feedback de tono/aspiración |
| `shadow` | S | **no** | Escuchas, te grabas y oyes las dos seguidas |
| `sign-hunt` | R | sí | Ilustración de estación/hotel con carteles superpuestos: toca el correcto |
| `what-changed` | L | sí | Diálogo dos veces; cambia un detalle (hora, número, 不/没) |
| `scene-reply` | S | voz o teclear | Un turno de diálogo con objetivo (corrector por conceptos) |
| `dialogue` | todas | voz o teclear | Diálogo ramificado completo (jefe final de misión) |

En modo **silencio**, `say-it` y `shadow` se cambian por `build` o `slot` y la unidad queda con `pending_voice` para recuperarla en la siguiente sesión con voz.

## 4. Planificador de la sesión diaria

Entrada: minutos objetivo (5 / 7 / 10 / 15), modo, estado FSRS, misión actual, días desde la última sesión.

La cola se mide en **familias vencidas** (no en tarjetas). Plantillas fijas que **siempre caben**; el cierre es lo primero que se cae si falta tiempo:

| Plantilla | Calentamiento | Repaso | Nuevo | Cierre |
|---|---|---|---|---|
| 5 min | 30 s | ≤ 8 familias | 2 unidades | opcional |
| 7 min (por defecto) | 45 s | ≤ 10 familias | 3 unidades | 1 turno de diálogo |
| 10 min | 1 min | ≤ 14 familias | 4 unidades | diálogo o historia |
| 15 min | 1 min | ≤ 20 familias | 5–6 unidades | jefe final si está listo |

Reglas:
1. **Bienvenida**: si la **primera sesión del día** llega tras ≥ 3 días sin practicar → solo repaso (≤ 8 familias, las de más valor de viaje), sin nuevo, mensaje amable. Solo una vez ese día; las siguientes sesiones del día ya son normales.
2. **Puesta al día gradual**: si hay > 30 familias vencidas, el nuevo baja a **1 unidad** por sesión (nunca a 0) y sube de nuevo cuando la cola baja de 30. Así nunca te quedas días sin nada nuevo.
3. **Repaso**: ordenado por *retrievability* más baja × importancia de misión; siempre al menos una `L` y una `S`/`S*`; primero las `pending_voice` si hay voz.
4. **Nuevo**: unidades de la misión actual presentadas con su **escena** (escuchar primero) y practicadas en 2 ejercicios distintos.
5. **Pantalla final**: lo aprendido en términos de viaje + “¿otra ronda?” (sesión extra con el mismo planificador).

Costes de referencia: repaso 10–20 s, nuevo 30–45 s, turno de diálogo 30–60 s. El planificador los ajusta con el tiempo medio real del usuario (`response_ms`).

## 5. Motivación (sin castigo)

- **Objetivo semanal** configurable (por defecto 4 de 7 días). Se muestra como 7 casillas de la semana, nunca como racha.
- **Pasaporte**: sello por misión superada y por ciudad completada.
- **Contador de utilidad**: “Frases que ya podrías usar en China: N” = unidades con `S` o `L` con estabilidad ≥ 7 días. Nunca baja visualmente (si algo se olvida, se repasa sin anunciarlo).
- **Radar de habilidades**: escuchar, decir, leer, tonos, números.
- **Recordatorio push** a la hora elegida con algo útil (“¿Sabes decir ‘sin hielo’?”). Si ya has practicado hoy, no se envía.

## 6. Offline, sincronización y Authelia

- **Contenido y audio por etapa**: al entrar en una etapa se descarga su JSON y sus audios (≈ 5–10 MB) a la caché; el **modo viaje** descarga todo lo aprendido.
- **Service worker** (`CACHE='zouba-vN'`): shell precacheado; `/content` y `/media` cache‑first (nombres con hash); **`/api` nunca se cachea** (ni como fallback: el estado offline vive en IndexedDB, no en respuestas HTTP guardadas); nunca intercepta escrituras; `cacheable()` excluye respuestas redirigidas (login de Authelia).
- **Datos locales particionados por usuario**: todas las stores de IndexedDB (estado FSRS, outbox, sesiones) llevan `owner = username`. Nunca se envía un lote cuyo `owner` no coincida con `GET /api/session` (el servidor además responde `409`). Si en el móvil entra otra persona, la cola anterior **se conserva** con su dueño y se sincroniza cuando esa persona vuelva a entrar; no se borra sin confirmación.
- **Outbox** (IndexedDB `zouba/outbox`): cada respuesta, sesión y evento de misión con `id = crypto.randomUUID()` y `deviceId`. Vaciado FIFO al recuperar conexión, al volver a la app y cada 30 s. Clasificación de fallos:
  - red / timeout / 5xx → reintento con backoff;
  - 401 / 403 / `opaqueredirect` → **bloqueado hasta volver a iniciar sesión** (no es error del evento);
  - 409 (dueño distinto) → se aparta para su dueño;
  - otros 4xx → evento marcado como inválido, no bloquea al resto.
- **Sesión de Authelia caducada**: la sesión de estudio **continúa offline** (todo queda en el outbox) y aparece un aviso discreto “Vuelve a iniciar sesión para guardar”. Al tocarlo se hace una navegación completa a una URL **excluida del service worker** (`/login?…` o `/?reauth=<ts>`, `network-only`) para que la shell cacheada no tape el login de Authelia. Conviene “recordarme” largo para este dominio.
- **Pruebas manuales obligatorias** con la PWA instalada: caducidad de sesión, sin red, login posterior y cambio de usuario en el mismo móvil.

## 7. Accesibilidad y móvil
- Botones ≥ 44 px, todo usable con una mano, sin gestos obligatorios (dibujar tono tiene alternativa de 4 botones).
- Hanzi grandes (≥ 28 px en ejercicios), pinyin con marcas de tono y color por tono opcional.
- Modo oscuro por variables CSS (`:root`, `prefers-color-scheme`, `data-theme`), como el resto de apps.
- Sin sonidos automáticos al abrir; el audio siempre tras un gesto.
