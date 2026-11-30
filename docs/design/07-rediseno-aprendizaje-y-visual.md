# 07 · Rediseño tras la primera prueba en el móvil

> Estado: propuesta, pendiente de que Xavi y Judit elijan en §7. Sustituye partes de 03 (sesión y ejercicios) y 05 (estilo).

## 1. Qué falló y por qué (diagnóstico)

Lo que dijo Xavi tras usarla: *“me enseñas una palabra y justo después me preguntas por ella; respondo de memoria inmediata y a los 5 minutos no me acuerdo de nada”*, y *“visualmente es una web típica de IA, sin personalidad”*.

Tiene razón, y el código lo confirma:

1. **Preguntamos justo después de enseñar.** `session.js` expande cada palabra nueva en `intro` → `audioMeaning` seguidos. Ese test es memoria de trabajo, no recuerdo: no cuesta nada y por eso no fija nada.
2. **Ese test falso cuenta como primer repaso FSRS.** Responder “bien” segundos después de verlo programa el siguiente repaso a varios días, como si ya se supiera. Las palabras quedan mal calibradas desde el día 1.
3. **Al principio no hay repasos.** Con el mazo vacío, la sesión entera son palabras nuevas, así que toda la sesión es “ver y elegir al momento”.
4. **Casi todo es reconocer (elegir entre opciones), poco es recordar (producir).** Elegir es fácil cuando lo acabas de ver; recordar sin pistas es lo que consolida.
5. **Nada que ver, nada que recordar.** Sin imágenes ni historias, el carácter no tiene ningún gancho en la memoria. Es justo lo que resuelve el método del libro Chineasy.

## 2. El nuevo ciclo: aprender hoy, recordar mañana

Principios (bien establecidos en psicología del aprendizaje): **práctica de recuperación** (sacarlo de la cabeza, no reconocerlo), **espaciado** (dejar olvidar un poco antes de preguntar), **codificación dual** (imagen + palabra + sonido) y **desvanecimiento de pistas** (la ayuda se retira poco a poco).

### Vida de una palabra o carácter

| Momento | Qué ves | Qué haces | ¿Cuenta para FSRS? |
|---|---|---|---|
| **Encuentro** (día 0) | Dibujo mnemotécnico + carácter + pinyin con tonos + audio + mini-historia | Mirar, escuchar, repetir en voz alta (opcional) | No |
| **Eco** (día 0, ≥4 ejercicios después) | Solo el carácter, con el dibujo **atenuado** | Intentar recordar el significado → tocar para ver → “lo sabía / dudé / no” | No (es un paso de aprendizaje) |
| **Primer recuerdo** (día 1) | El carácter **sin dibujo** | Recordar significado y sonido. Si no sale, “pista” muestra el dibujo (cuenta como “dudé”) | **Sí**, primer repaso real |
| **Repasos** (días 3, 7, 15…) | Formatos que van rotando (ver §4) y cada vez más exigentes: de reconocer a producir y de aislado a en contexto | Recordar, construir, decir, entender en una escena | Sí |

Reglas que cambian en el planificador:

- **Nunca se pregunta por algo en el mismo minuto en que se enseñó.** Entre el encuentro y el eco hay al menos 4 ejercicios de otra cosa.
- **Las sesiones empiezan por “¿Te acuerdas de ayer?”**: 3–5 recuerdos de lo aprendido el día anterior, antes de cualquier novedad. Ese momento es el que hace que al día siguiente “tengas que recordar”.
- **Lo nuevo depende de lo de ayer.** Si ayer recordaste menos del 70 %, hoy entra una sola novedad (o ninguna). Si fue fácil, entran 3–4.
- **Las tarjetas FSRS nacen en el día 1**, no en el encuentro. El eco solo decide si mañana vuelve “sí o sí” o con un poco más de margen.
- **Elegir entre opciones solo para el oído** (tonos, pares mínimos), y nunca con algo visto hace menos de un día. Para significado y forma se usa recuerdo con autoevaluación, construcción o producción.

## 3. Hanzi por bloques (método inspirado en Chineasy)

### La idea del libro, aplicada a la app

El libro enseña unos pocos **bloques** (caracteres simples con un dibujo que los hace obvios: 火 = una hoguera, 木 = un árbol, 人 = alguien caminando). Con ellos se forman **compuestos** (木+木 = 林 bosque, 人+木 = 休 descansar: una persona apoyada en un árbol) y **frases** (火 + 山 = 火山 volcán). Con ~30 bloques se leen cientos de caracteres.

**Importante (derechos):** el *método* se puede usar libremente, pero los dibujos, textos y mnemotecnias del libro son de Chineasy Ltd. La app **no copia ninguna ilustración ni texto del libro**. Hacemos nuestros propios dibujos (Nano Banana) y nuestras historias, elegidas para Yunnan. El libro queda como lectura recomendada para vosotros.

### Selección de bloques pensada para el viaje (borrador, a revisar con nativo)

- **Etapa 1 · Llegar:** 人 口 大 小 中 门 出 入 上 下 → 出口, 入口, 大门, 中国, 人口. Están en todos los carteles de aeropuerto y metro.
- **Etapa 2 · Moverse:** 车 火 山 水 日 月 → 火车 (tren), 山水, 明 (日+月), 火山; 东 南 西 北 → 云南, 南门, 北京.
- **Etapa 3 · Comer y aseo:** 米 田 力 女 子 心 → 男 (田+力: el que trabaja el campo) / 女 en las puertas del baño, 好 (女+子), 米饭, 小心 (¡cuidado!).
- **Yunnan:** 云 (nube, la de 云南 “al sur de las nubes”), 石 (石林, el bosque de piedra), 古 (古城, las ciudades antiguas de Dali y Lijiang).

Cada carácter se guarda con sus piezas, así que la app sabe que 休 = 人 + 木 y puede generar ejercicios de construcción y de “¿qué tienen en común?”.

### Nueva sección: «El cajón de los hanzi»

Es el vocabulario visual que pedía Xavi, fuera de la sesión diaria:

- Rejilla de **tarjetas** de todo lo que ya conoces, agrupadas por bloque (“familia 木: 木 林 森 休 本”).
- **Modo repaso libre:** te sale el carácter solo → piensas → das la vuelta: significado, pinyin con tonos, audio, **y entonces el dibujo**. No altera la programación FSRS salvo que tú lo pidas.
- **Modo descubrir:** tocas un bloque y ves todos los compuestos y frases que lo usan, y cuáles te faltan (dan ganas de completar la colección).
- Cada tarjeta muestra **pinyin con tonos coloreados** y una pista de pronunciación en castellano cuando el sonido engaña (“x ≈ una *s* suave con la lengua abajo”, “zh ≈ *ch* con la lengua hacia atrás”).

## 4. Catálogo nuevo de ejercicios

Criterio: cada ejercicio obliga a **sacar algo de la cabeza** o a **usarlo en una situación**, nunca a copiar lo que acabas de ver.

| Ejercicio | Qué es | Habilidad |
|---|---|---|
| **¿Te acuerdas?** | Carácter o palabra sola → recuerdas → das la vuelta → te evalúas. La pista (dibujo) cuesta “dudé”. | Lectura / significado |
| **Monta el carácter** | “Descansar” → eliges y colocas las piezas (人, 木, 口, 日…) para formar 休. Con piezas trampa que se parecen. | Forma |
| **Detective de bloques** | Tres caracteres (林 休 本) → ¿qué pieza comparten y qué significa? | Forma + significado |
| **¿Qué dice el cartel?** | Escena ilustrada de estación, baño o menú con 4–6 carteles: “toca la salida”, “¿cuál es el de mujeres?” | Lectura en contexto |
| **Dilo tú** | Castellano → lo dices en chino (o lo piensas si estás en silencio) → oyes el modelo → te evalúas o te corrige el ASR. | Habla / producción |
| **Oído fino** | Dos sonidos o tonos parecidos, tocas el que oyes. Rápido, en rachas de 5. | Oído |
| **Escena con personaje** | El diálogo de siempre, pero en viñetas de cómic con 李阿姨, 王师傅…; tú respondes hablando o tecleando. | Todo junto |
| **Historieta** | Cómic de 4 viñetas con solo palabras que ya conoces; al final, 2 preguntas de comprensión. Es la recompensa al cerrar una misión. | Lectura / escucha |
| **Contrarreloj** | Parejas sonido↔carácter de cosas ya consolidadas (≥ día 7), 30 s. Para el final de la sesión, un subidón corto. | Fluidez |

Una sesión de 7 minutos quedaría así: **¿Te acuerdas de ayer?** (4) → **repasos variados** (6, mezclando formatos) → **1–3 encuentros nuevos con su eco intercalado** → **cierre corto**: contrarreloj o escena.

## 5. Identidad visual: de «web» a «cuaderno de viaje ilustrado»

Los fallos actuales: tarjetas y botones genéricos, sin ilustración, sin personajes en pantalla y sin sensación de avanzar por un viaje.

Qué cambia:

- **Ilustración en todas partes, no decoración.** Cada bloque y compuesto tiene su dibujo mnemotécnico. Los personajes aparecen en las escenas y para dar ánimos. El mapa de Yunnan es un dibujo que se va coloreando según avanzáis.
- **El carácter es el protagonista**: grande, con buena tipografía china (no la del sistema) y con un fondo de papel con textura.
- **Tonos con color fijo** (p. ej. 1 = rojo, 2 = naranja, 3 = verde, 4 = azul, neutro = gris), siempre igual en pinyin, audio y ejercicios. El color ayuda a memorizar el tono.
- **Animación con sentido**: las piezas que encajan al montar un carácter, el sello que se estampa al aprobar una misión, la tarjeta que se da la vuelta.
- **Sellos y pasaporte** como colección visible, en lugar de números.

### Ilustraciones con Nano Banana (coste cero, manual)

Se generan en la app de Gemini (vuestro plan Plus) con un **paquete de prompts** que preparo yo: un prompt de estilo fijo más uno por carácter o escena. Las imágenes se guardan en `content/img/`, el build las convierte a WebP con nombre con hash y la app las precarga para usarlas sin conexión. Calculo unas 40–60 imágenes por etapa; con tandas de 10 serían 1–2 tardes por etapa.

Antes de generar en serio hay que **elegir la dirección visual** (§7). Propongo enseñar una maqueta clicable con 3 direcciones aplicadas a la misma pantalla (tarjeta de 休 y sesión):

- **A · Tinta y acuarela:** pinceladas sueltas, papel crema, colores de Yunnan (rojo laca, verde terraza, azul cielo). Cálida, de cuaderno de viaje.
- **B · Gráfica plana con espacio negativo:** formas planas muy simples donde el dibujo *es* el carácter. Moderna y muy legible. Hay que cuidar no imitar el estilo concreto del ilustrador del libro.
- **C · Cómic/risograph:** trazo grueso, 2–3 tintas con trama, personajes expresivos y humor. La más divertida y con más personalidad.

## 6. Qué implica en código (por fases)

1. **Ciclo de aprendizaje** (lo más urgente, sin imágenes todavía):
   - el planificador gestiona pasos de aprendizaje (encuentro → eco → día 1);
   - “¿Te acuerdas de ayer?”;
   - las tarjetas FSRS nacen en el día 1;
   - se quitan las preguntas inmediatas.

   **Hecho** (rama `feat/ciclo-aprendizaje`), sin migración. El encuentro y el eco se guardan en `review_log` como `exercise = 'encounter' | 'echo'`. `replay`/`applyReview` los ignoran para FSRS, así que la tarjeta nace con `reps = 0` y vence al día local siguiente. El orden de la sesión está en `shared/sequence.js`. *Decirlo* (S) entra cuando la estabilidad de L llega a 3 días.
2. **Modelo de hanzi**: `content/src/hanzi.json` con bloques, compuestos y piezas, más su validación en el build, la sección «Cajón» y los ejercicios *Monta el carácter* y *Detective*.
3. **Rediseño visual** con la dirección elegida: tipografía, tonos de color, componentes nuevos, animaciones y el pipeline de imágenes (`content/img` → WebP con hash → precarga offline).
4. **Ejercicios de contexto**: carteles, historietas, contrarreloj y escenas en viñetas.
5. Reescribir el contenido de las etapas 0–1 en torno a los bloques (los diálogos y audios actuales se aprovechan).

Las fases 1 y 2 no dependen de las imágenes, así que se pueden hacer mientras generáis las primeras ilustraciones.

## 7. Decisiones

1. **Dirección visual: A, tinta y acuarela** (decidido el 30-11-2026 tras probar Nano Banana).
   - **El dibujo se construye sobre el carácter real.** `tools/img/plantilla.py` genera la plantilla (`content/img/plantillas/<id>.png`), Nano Banana la ilustra sin mover los trazos (`docs/design/prompts-nano-banana-hanzi.md`) y el resultado va a `content/img/hanzi/<id>.webp`.
   - **La app desvanece el dibujo** superponiendo `<id>-trazos.png`, con la misma geometría: dibujo entero el día 0, carácter con sombra del dibujo en el eco, solo el carácter el día 1.
   - **Personaje recurrente:** el viajero de la mochila roja.
   - **Prueba con 人, 木 y 休:** los trazos coinciden con la plantilla; en 人 hay una desviación mínima.
   - **Etapa 1 completa (19 caracteres) e integrada en la app.** Pipeline de cada imagen:
     1. El original de Nano Banana va a `content/img/hanzi/originales/<id>.webp`.
     2. `python tools/img/alinear.py <id>` lo encaja con la plantilla y deja `content/img/hanzi/<id>.webp`. Si las proporciones no cuadran, hay que retocarlo a mano: 男 se estiró un 24 % en horizontal.
     3. `python tools/img/exportar.py <id>` genera las versiones de 640 px que usa la app en `content/img/app/`.
     4. `npm run content:build` las copia con hash a `public/content/img/`.
   - **En el contenido,** una unidad con `"img": "<id>"` usa la ilustración:
     - Los caracteres sueltos son unidades `b.*` (`type: char`, solo lectura R) y van en la lista de su misión, justo antes de la primera palabra que los usa.
     - El build añade `blocks` a cada palabra con las unidades ilustradas que contiene (出口 → 出 + 口). También se pueden declarar a mano: 休 = 人 + 木.
   - **En la app:**
     - **Encuentro:** dibujo entero y el botón «Ver el carácter dentro».
     - **Eco:** el carácter con el dibujo como sombra.
     - **Día 1 y repasos:** solo el carácter; la pista devuelve el dibujo.
     - **Palabras:** muestran «Se forma con» y sus piezas.
     - **Cajón:** la pestaña «Cajón» reúne los caracteres conocidos, cada uno con su ficha y las palabras donde aparece, y tiene un repaso libre que no toca FSRS.
2. **Hanzi frente a voz: 50/50** (decidido el 30-11-2026). Dentro de la parte de voz, **al principio pesa más escuchar que decir**, pero sin descuidar la pronunciación:
   - En las etapas 0–1, los ejercicios de oído (Oído fino, escuchar y entender, tonos) son ~2/3 de la parte de voz. *Dilo tú* entra más tarde y con menos frecuencia.
   - Para pronunciar bien desde el principio:
     - **Eco (shadowing):** oyes la frase, la repites en voz alta y vuelves a oír el modelo. Es opcional y no puntúa.
     - **Tonos en color y gesto de la curva del tono** en cada encuentro.
     - **Pistas de pronunciación en castellano** para los sonidos que engañan (x, q, zh, c, ü, -ng).
     - **ASR** solo como ayuda, nunca como castigo.
3. **Ilustraciones: las genera Xavi con Nano Banana** en la app de Gemini (sin coste extra) a partir de los prompts que preparo, y me pasa los resultados para integrarlos.
