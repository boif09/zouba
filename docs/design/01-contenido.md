# 01 · Esquema de contenido

> Estado: diseño (27/11/2026). Base: [análisis](../analisis-app-chino.md). El contenido es **datos**, separado del código: se escribe en `content/src/`, se valida y se compila a `public/content/` con scripts.

## 1. Principios

1. **Una sola fuente de verdad por frase**: hanzi + pinyin alineado carácter a carácter. Todo lo demás (pinyin de presentación, texto para TTS con pinyin forzado, distractores, pinyin sin tonos para teclear) se **deriva** en la compilación.
2. **Nada de cifras árabes en el chino**: los números se escriben en hanzi según el contexto (precio 一百二十八块五, teléfono 幺三八…, habitación 幺二零八). Así el TTS no tiene que adivinar.
3. **IDs estables y legibles**: nunca se reutilizan; si una frase cambia de significado, nuevo id. El progreso del usuario cuelga de ellos.
4. **Todo ítem pertenece a una misión** (aunque se repase en otras) y tiene una **utilidad de viaje** explícita.
5. **Lo dudoso se marca, no se esconde**: `review: "dudoso"` hasta que lo valide una persona.

## 2. Entidades

```
content/src/
  characters.json        reparto (personajes, voz, estilo)
  sounds.json            sílabas, pares mínimos y pares de tonos (etapa 0)
  etapa-0.json           unidades + misiones de la etapa 0
  etapa-1.json           …
  polyphones.json        caracteres polifónicos (para forzar pinyin en TTS)
```

### 2.1 `unit` — lo que se aprende

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `id` | string | ✅ | `w.` palabra, `c.` frase‑bloque (chunk), `s.` frase de diálogo, `p.` patrón con hueco, `h.` carácter suelto (lectura). Ej.: `c.duoshao-qian` |
| `type` | enum | ✅ | `word` · `chunk` · `sentence` · `pattern` · `char` |
| `zh` | string | ✅ | Hanzi simplificado, con puntuación china |
| `py` | string | ✅ | Pinyin **alineado**: una sílaba por carácter (sin contar puntuación), tonos de diccionario; el 儿 de erhua se escribe `r`. Ej.: 银行在哪儿 → `yín háng zài nǎ r` |
| `pyd` | string | — | Pinyin de presentación (agrupado por palabras, mayúsculas, 一/不 con el tono cambiado como en los libros). Si falta, se genera a partir de `py`. El validador comprueba que coincide con `py` letra a letra |
| `es` | string | ✅ | Traducción principal, natural (no literal) |
| `es_alt` | string[] | — | Otras traducciones aceptables (para corregir respuestas en español) |
| `lit` | string | — | Traducción literal cuando ayuda (“¿cuánto dinero?”) |
| `note` | string | — | Nota de uso en 1–2 líneas (registro, cuándo se dice, trampa típica) |
| `mission` | string | ✅ | Misión donde se presenta |
| `tags` | string[] | — | `comida`, `numeros`, `reparacion`, `cartel`, `transporte`… |
| `hsk` | int\|null | — | Nivel HSK 3.0 (1–9) si la palabra está en las listas; lo rellena la compilación |
| `parts` | string[] | — | Para chunks/frases: ids de las unidades que contiene (no se repasan por duplicado: misma **familia**) |
| `slots` | object | — | Solo `pattern`: `{ "X": ["w.shui","w.pijiu",…] }` para el ejercicio “mutación de un hueco” |
| `skills` | string[] | — | Habilidades que se entrenan. Por defecto según `type` (ver 2.2) |
| `accept` | object | — | Respuestas válidas extra al producir: `{ "zh": ["…"], "py": ["…"] }` |
| `confusables` | string[] | — | Ids o sílabas con las que se confunde (pares mínimos, caracteres parecidos) → distractores con trampa |
| `img` | string | — | Clave de imagen (se resuelve con el catálogo de imágenes) |
| `sign` | bool | — | Aparece en carteles: entra en los juegos de lectura de carteles |
| `review` | enum | — | `ok` · `dudoso` · `pendiente` (por defecto `pendiente` hasta pasar la revisión de Codex) |

Derivados en compilación (no se escriben a mano): `py_num` (`yin2 hang2`), `py_plain` (`yinhang`), `tts` (texto con pinyin forzado), `audio` (`{voz: ruta}`), `family`.

### 2.2 Habilidades (`skills`) y lo que significa “saber” algo

Cada par **(unidad, habilidad)** tiene su propio estado FSRS por usuario.

| Código | Habilidad | Pregunta que responde | Tipos por defecto |
|---|---|---|---|
| `L` | Escuchar | Oigo el audio → ¿entiendo qué significa? | todos |
| `S` | Decir | Sé qué quiero decir → ¿lo digo en chino? | chunk, sentence, pattern, word |
| `R` | Leer | Veo los hanzi → ¿sé qué significa? | word, chunk, char con `sign` o HSK ≤ 2 |
| `T` | Tono | Oigo/digo la palabra → ¿los tonos son correctos? | word (y pares de tonos) |
| `P` | Pinyin | Oigo → ¿lo escribo en pinyin? | word, chunk |

**Regla del MVP (tras la revisión de Codex): solo `L` y `S` llevan FSRS.** `R`, `P` y `T` se practican en ejercicios (lectura de carteles, dictado, tonos) y se registran en `review_log`, pero **no generan tarjetas** hasta que haya datos para saber si compensa. Así una unidad son como mucho 2 tarjetas, no 5.

- **Familia y tarjeta canónica**: cada familia (`c.liang-ping-shui` con sus partes `w.liang`, `w.ping`, `w.shui`) tiene **una** tarjeta canónica por habilidad, la de la unidad más completa. Las partes no tienen tarjeta propia mientras pertenezcan a una familia ya presentada; se practican dentro de ella. Si una parte se presenta sola antes (como 两 en la etapa 0), conserva su tarjeta.
- **`S*` (modo silencioso)**: actualiza FSRS de `S` con la nota **limitada a `Hard`** (sigue progresando, pero más despacio) y pone `pending_voice = 1`; la siguiente sesión con voz recupera esas unidades primero.
- **Prueba de salto**: solo inicializa las habilidades que la prueba ha evaluado de verdad (`L` por escucha, `S` por respuesta hablada o tecleada), con estabilidad de partida de 3 días si aciertas sin pista y sin tarjeta si fallas.

### 2.3 `mission` — una situación de viaje

```json
{
  "id": "m1.taxi",
  "stage": 1,
  "title": "El DiDi de 王师傅",
  "cando": "Pedir un DiDi, confirmar la matrícula y decir dónde parar",
  "intro_scene": "scene.m1.taxi.intro",
  "units": ["c.shifu", "c.wo-qu-x", "w.chepai-hao", "..."],
  "exercises": ["audio-action", "build", "slot", "scene-reply", "numbers-street"],
  "boss": "dlg.m1.taxi",
  "gate": { "boss_min_score": 0.7, "units_min_stability_days": 3 }
}
```

- `units` en orden de presentación (3–6 por sesión).
- `gate`: la misión se supera al completar el diálogo final con ≥ 70 % de objetivos y con las unidades clave mínimamente asentadas. No por XP.

### 2.4 `scene` — escena de presentación (input comprensible)

Mini‑diálogo de 3–6 líneas que se **escucha** antes de practicar. Cada línea: `speaker` (id de personaje), `zh`, `py`, `es`, y opcionalmente `focus` (ids de unidades nuevas que aparecen). Sin preguntas: se escucha, se toca para ver traducción, se repite si quieres.

### 2.5 `dialogue` — diálogo ramificado (jefe final y role‑play)

Grafo de nodos. El personaje habla; el usuario tiene un **objetivo** (no una respuesta exacta) y el motor comprueba **conceptos**.

```json
{
  "id": "dlg.m1.taxi",
  "cast": ["wang"],
  "goal_es": "Llega a tu hotel: confirma el coche, di la dirección y pide parar en la puerta.",
  "start": "n1",
  "nodes": {
    "n1": {
      "say": { "speaker": "wang", "zh": "你好！尾号多少？", "py": "nǐ hǎo ! wěi hào duō shǎo ?", "es": "¡Hola! ¿Últimos números (de tu móvil)?" },
      "intents": [
        {
          "id": "give-phone-tail",
          "hint_es": "Di los 4 últimos números de tu teléfono",
          "need": [{ "concept": "digits", "count": 4 }],
          "examples": [{ "zh": "五六七八。", "py": "wǔ liù qī bā ." }],
          "next": "n2"
        }
      ],
      "fallback": { "zh": "啊？尾号，手机号后四位。", "py": "a ? wěi hào , shǒu jī hào hòu sì wèi .", "es": "¿Eh? Los últimos números: las 4 últimas cifras del móvil.", "retry": true }
    }
  }
}
```

- **Conceptos** (`need`): conjuntos de unidades o clases (`digits`, `place`, `polite`) con sinónimos. El corrector local trabaja sobre el **pinyin sin tonos** de lo que se dijo o tecleó (el reconocimiento de voz devuelve hanzi → se pasa a pinyin con el léxico del curso). Así acepta variantes y detecta errores de tono aparte.
- Sintaxis de `need`: lista de condiciones que deben cumplirse **todas**; cada una es `{ "concept": "x", "count": n? }` o `{ "any_of": ["x", "y"] }` (basta una).
- Reglas del corrector: (1) los intents de un nodo se evalúan **en orden** y gana el primero que encaja (por eso “no lo quiero” va antes que “sí”); (2) cada término se busca por coincidencia **más larga** primero; (3) un término positivo precedido de 不/没 no cuenta (“不要冰的” no satisface `want-cold`, “不好” no satisface `yes`).
- `fallback`: lo que dice el personaje si no entiende (lenguaje de reparación realista: 啊？, 什么？, repite más lento). Es parte del aprendizaje.
- `retry`: permite reintentar sin penalización; tras 2 fallos aparece el botón “¿qué puedo decir?” con los `examples`.
- Con la capa gratuita de Gemini disponible, un intent puede marcarse `ai_eval: true` para evaluar respuestas abiertas; si la IA no responde, se usa el corrector local.

### 2.6 `character` — reparto

`id`, `name_zh`, `name_py`, `role_es`, `bio_es` (2–3 líneas con su gracia), `voice` (`cv3_mujer`, `cv3_hombre`…), `speed` (algunos hablan rápido a propósito), `img` (hoja de personaje). Ver [05-estilo-y-personajes](05-estilo-y-personajes.md).

### 2.7 `sounds.json` — etapa 0

- `tones`: los 4 tonos + neutro con sílaba modelo (`mā má mǎ mà ma`).
- `tone_pairs`: las 20 combinaciones con una **palabra útil** cada una (飞机, 银行, 米线, 谢谢…).
- `minimal_pairs`: parejas que solo cambian en tono o en aspiración, con consecuencia cómica o útil (买/卖, 水饺/睡觉, 四/十, 大/他).
- `initials`: grupos difíciles para hispanohablantes (b/p, d/t, g/k, j/q/x, zh/ch/sh/r, z/c/s, ü) con palabra ejemplo.

## 3. Pinyin forzado para el TTS

- `polyphones.json` asocia cada carácter polifónico que usamos (行, 长, 还, 都, 得, 觉, 重, 乐, 便, 只, 地, 了…) con su **lectura más frecuente**.
- En compilación, si el `py` de una unidad lee ese carácter **de otra forma** (行 *háng*, 还 *huán*, 得 *děi*), se sustituye por `[inicial][final]` en el texto para TTS (sintaxis de CosyVoice3, probada: arregló 还 *huán* y 得 *děi*). Si coincide con la lectura por defecto, no se toca.
- **No** se fuerzan 一 ni 不: sus cambios de tono son de sandhi, y forzar el tono de diccionario los estropearía.
- Las cifras ya vienen en hanzi (principio 2), así que el normalizador del TTS no interviene.

## 4. Números y contenido generado

Los ejercicios de números (precios, teléfonos, horas, habitaciones, matrículas) necesitan **muchos valores distintos**. Dos fuentes:
1. **Banco pregenerado** (~300 precios, 100 teléfonos, 100 horas, 60 habitaciones) con audio CosyVoice, generado una vez.
2. **Voz del sistema** (offline, validada en la prueba Android) para valores fuera del banco.

La conversión número → hanzi es una función con contexto (`price`, `phone`, `room`, `time`, `count`) que aplica 两/二, 幺, 零 y 块/毛.

## 5. Validación (script `content:check`)

Falla la compilación si:
- `py` no tiene exactamente una sílaba por carácter (ignorando puntuación; 儿 → `r`).
- `pyd` no coincide letra a letra con `py` (salvo los cambios de tono de 一/不).
- Hay cifras árabes en `zh`.
- Un `id` se repite o una referencia (`parts`, `units`, `next`, `speaker`, `confusables`) no existe.
- Una misión no tiene `boss` o un diálogo tiene nodos inalcanzables o sin salida.

Avisa (no falla) si: un carácter polifónico no está en `polyphones.json`; una unidad no tiene `note` ni `img`; `review` sigue en `pendiente`.
