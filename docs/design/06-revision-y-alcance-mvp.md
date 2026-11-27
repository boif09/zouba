# 06 · Revisión de Codex y alcance del MVP

> 27/11/2026. Revisión adversarial de la arquitectura hecha por Codex (solo lectura, modelo por defecto). Contrastada con los documentos; los 8 hallazgos se aceptan, con un matiz en el alcance.

## 1. Hallazgos y cómo quedan

| # | Gravedad | Hallazgo | Decisión | Dónde |
|---|---|---|---|---|
| 1 | Alta | El replay FSRS no era determinista con dos dispositivos y relojes desfasados | Orden total `(reviewed_at acotada, id)`, hora original guardada, `/api/sync` devuelve el estado autoritativo de todo lo afectado y el cliente lo sustituye | 02 §2 |
| 2 | Alta | Cursor incompleto (`stamps` sin `rev`) y riesgo de mezclar colas de dos personas en el mismo móvil | `user_rev` monotónico único; IndexedDB particionado por usuario; `owner` en cada lote y `409` si no coincide | 02 §2–3, 03 §6 |
| 3 | Alta | FSRS por (unidad × 5 habilidades) dispara la carga | **Solo `L` y `S` con FSRS**; tarjeta canónica por familia; `S*` con nota máxima `Hard`; la prueba de salto solo inicializa lo evaluado | 01 §2.2 |
| 4 | Alta | Authelia caducada + shell cacheada → bucle o falso “conectado” | `/api` nunca se cachea; reautenticación por URL fuera del SW; 401/403/redirección = “bloqueado hasta login”, no error; pruebas manuales con PWA instalada | 03 §6 |
| 5 | Media | El planificador podía bloquear lo nuevo o no caber en 5–7 min | Cola en familias; plantillas 5/7/10/15 que siempre caben; nunca 0 nuevo (mínimo 1); bienvenida solo en la primera sesión del día | 03 §4 |
| 6 | Media | El corrector sin tonos mezclaba “entendido” con “bien pronunciado” | El ASR decide la intención; tono/aspiración son sugerencias y nunca dan `Again` solos | 03 §2 |
| 7 | Media | El hash de audio no incluía versión de modelo ni normalizador; contenedor ambiguo | Hash con “perfil” de generación; corpus de regresión; formato único `.ogg` Opus; estado de completitud por etapa | 04 §2 |
| 8 | Media | Alcance demasiado grande para mayo | Recorte (abajo) | — |

## 1b. Revisión del contenido en chino (Codex)

**Sin errores** de tonos, polifónicos, tono neutro, alineación de pinyin ni sandhi de 一/不. Confirmados como correctos: 幺二零八, 二楼 = primera planta española, línea 6 del metro al aeropuerto y 昆明南站 para el tren rápido a Dali.

Aplicado:
- **Naturalidad**: 玩儿 → 玩 en boca de 李阿姨 (en Yunnan casi no se usa erhua); 住三天 → **住三晚** (“tres noches” sin ambigüedad; 住三天 queda como respuesta aceptada); la escena de los números pasa del avión (donde el agua es gratis) a una tienda del aeropuerto; 我在到达 eliminado como hueco (no es natural).
- **Notas corregidas**: pagos con QR (vincular tarjeta a Alipay/WeChat antes del viaje), tarjetas extranjeras (aceptación irregular), fianza del hotel (no “casi todos”).
- **Corrector de diálogos**: nuevos conceptos `go-affirmative` (去), `two`, `want-cold` (要), `has-reservation` (有); la tienda exige *dos* botellas; parar acepta “这儿 / 门口”; el desayuno exige “几点”.

No aplicado (decisión): Codex pedía que el destino del DiDi exigiera “去 + hotel”. Lo dejo en “hotel” solo: decir “师傅，这个酒店” enseñando el móvil es natural y suficiente; el ejemplo sigue enseñando la frase completa.

**Para el conocido nativo**: ¿los conductores de DiDi en Kunming dicen 尾号多少 o 手机尾号多少? ¿Siguen pidiendo fianza los hoteles en 2026–27? ¿En recepción preguntan 住几天 o 住几晚?

## 1c. Revisión del código del MVP (Codex, 27/11/2026)

Seis hallazgos, todos corregidos y con test:
1. Un evento inválido en un lote podía hacer descartar eventos válidos → el cliente aísla el inválido enviando uno a uno.
2. Las unidades que solo se leen (carteles como 男/女) nunca contaban como presentadas → **cambio de criterio: `R` también lleva tarjeta FSRS, pero solo para esas unidades**; sin audio, leer cuenta como `L`.
3. Con sesiones de 5 minutos nunca salía el diálogo final → el jefe aparece en cualquier plantilla.
4. El planificador adelantaba frases de la misión siguiente → si la actual tiene jefe, no se pasa a la siguiente hasta superarlo.
5. Los ajustes guardados sin conexión prometían sincronizarse y no lo hacían → mensaje honesto (sin cola para ajustes en el MVP).
6. Un id de evento de misión de otra persona se aceptaba en silencio → `409`, como en respuestas y sesiones.

## 2. Alcance del MVP (objetivo: usarla a partir de ~20 de diciembre)

**Entra**
- Etapas 0 y 1 completas (contenido de `content/src/`), con audio CosyVoice3.
- FSRS `L`/`S` con familias, planificador con plantillas, objetivo semanal, pasaporte básico.
- Ejercicios: `minimal-pair`, `audio-action`, `numbers-street`, `build`, `slot`, `say-it` (reconocimiento de voz del móvil), `scene-reply` y `dialogue` (con voz o tecleando).
- Modo silencioso y “Ahora no”.
- Outbox + sincronización + Authelia según 02/03.
- Guía de viaje mínima (frases aprendidas con audio, pantalla “enseñar a un local”).

**Matiz frente a Codex**: Codex proponía dejar fuera el reconocimiento de voz. Lo mantengo (`say-it`): ya está probado en Android, no cuesta nada y hablar es justo lo que diferencia la app de Duolingo. Lo que sí queda fuera es la grabación propia (`shadow`) y cualquier nota automática de pronunciación.

**Después del MVP** (por orden de prioridad)
1. Voz masculina de CosyVoice3 (mientras tanto, 王师傅 usa la voz principal a velocidad 1,15). Se prueba en paralelo, no bloquea.
2. Imágenes: primero hojas de personaje y las escenas de carteles (`sign-hunt`); el resto de pantallas funcionan con tarjetas tipográficas.
3. `sign-hunt`, `what-changed`, `tone-draw`.
4. Recordatorio push.
5. `shadow` (grabarse y compararse).
6. IA en vivo con Gemini (role‑play libre y respaldo de transcripción).
7. Radar de habilidades, historias del día, banco grande de números.
