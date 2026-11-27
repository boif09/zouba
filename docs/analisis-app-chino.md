# App para aprender chino — Análisis inicial

> Estado: **solo análisis**, nada implementado. Fecha: 27/11/2026.
> Usuarios: dos adultos (~40 años), hispanohablantes, objetivo principal: **poder desenvolverse en un viaje a China**.

---

## 0. Resumen en 10 líneas

1. **Currículo por situaciones de viaje** (“misiones”), no por listas de palabras. El HSK 3.0 se usa solo como *termómetro* de frecuencia, no como temario.
2. **Se aprenden frases‑bloque** (*chunks*: 多少钱？/ 不要辣 / 买单), y después se descomponen en palabras y caracteres.
3. **Audio primero y tonos desde el día 1**, entrenados con mini‑juegos rápidos y de forma intercalada durante todo el curso, no en un “módulo de tonos” que se olvida.
4. **Producir antes que reconocer**: el ejercicio por defecto obliga a *sacar* la respuesta (hablar, teclear pinyin, construir) y no a elegirla. Cuando haya opciones, los distractores son “pares mínimos” (mǎi/mài, 大/太), así el descarte no funciona.
5. **Repetición espaciada (FSRS) invisible**: el usuario no ve “tarjetas”, ve juegos; el motor decide qué repasar.
6. **Sesión diaria de 5–10 min** = calentamiento (repaso) + algo nuevo + una misión/juego. Botón “seguir jugando” sin límite.
7. **Sin rachas que se rompen**: objetivo semanal flexible (p. ej. 4 de 7 días), sellos de pasaporte, contador de “cosas que ya sabrías hacer en China”. Saltarse días no castiga y no genera montañas de repasos.
8. **Una IA (Claude) como compañero de rol**: camarero, taxista, recepcionista… limitada a tu vocabulario conocido, y corrigiendo respuestas abiertas (acepta varias respuestas válidas, a diferencia de Duolingo).
9. **Contenido precalculado**: audio TTS e imágenes se generan *una vez* al crear el contenido, no en tiempo real → barato, rápido y revisable.
10. **Modo pareja**: retos cooperativos y role‑play entre vosotros dos (uno es el camarero, el otro el cliente).

---

## 1. El problema con Duolingo (y qué hacemos distinto)

| Problema | Por qué pasa | Qué haremos |
|---|---|---|
| Se responde por descarte | Opciones múltiples con distractores obvios | Producción por defecto; distractores “trampa” (mismo sonido otro tono, carácter parecido); botón **“No lo sé”** sin penalización (mejor que adivinar: alimenta el algoritmo con datos reales) |
| Ejercicios repetitivos | 4–5 plantillas recicladas | ~15 mecánicas distintas, rotadas por el motor; cada sesión mezcla 3–4 tipos |
| Vocabulario inútil (“el oso bebe cerveza”) | Currículo generado para cubrir gramática | Todo sale de una situación real de viaje; cada frase debe poder usarse tal cual |
| Parece un examen | Se puntúa acierto/fallo, vidas, corazones | Sin vidas. El error es información, no castigo. Feedback que explica (“dijiste *mài* = vender; para comprar es *mǎi*”) |
| Ansiedad por la racha | Racha diaria con pérdida | Objetivo semanal, sin pérdida; se premia lo acumulado |
| Respuestas rígidas | Compara con una lista cerrada | IA valida respuestas libres y explica matices |

---

## 2. Modelo pedagógico

### 2.1 Principios (con base en investigación de adquisición de lenguas)
- **Recuperación activa** (*retrieval practice*): recordar cuesta más que reconocer y por eso fija más. Cada ítem se practica en el nivel más difícil que el usuario aguanta.
- **Repetición espaciada** con **FSRS** (el algoritmo moderno que usa Anki; librería `ts-fsrs`, MIT). Se modela cada *habilidad* por separado: entender un audio ≠ decirlo ≠ leer el carácter.
- **Intercalado** (*interleaving*): mezclar tipos de ejercicio y temas en lugar de bloques homogéneos.
- **Input comprensible**: textos y diálogos donde casi todo es conocido (~95 %) y lo nuevo se entiende por contexto. Historias cortas graduadas.
- **Dificultad deseable adaptativa**: objetivo de ~80–85 % de acierto. Si aciertas mucho, el sistema quita ayudas (pinyin, audio lento, opciones); si fallas, las devuelve.

### 2.2 Estructura del idioma: qué y en qué orden

**Fase 0 — “Bootcamp de sonidos” (primera semana, ~7 sesiones), pero ya con frases útiles.**
- Los 4 tonos + tono neutro, iniciales difíciles para hispanohablantes (zh/ch/sh/r, j/q/x, z/c/s, la *ü*, la e de 饿).
- Desde el día 1 se usan con frases reales: 你好, 谢谢, 多少钱, 这个.
- Los tonos **no se acaban nunca**: siguen apareciendo en mini‑juegos de 30 s en todas las sesiones.

**Tonos: entrenamos “pares de tonos”, no tonos sueltos.** En el habla real los tonos se oyen en combinación (20 combinaciones de dos sílabas). Entrenar pares (mā‑má, mǎ‑mà…) da mucho mejor resultado que sílabas aisladas. Incluye el sandhi del tercer tono (你好 → ní hǎo) y los cambios de 一 y 不.

**Caracteres: leer sí, escribir a mano no (al menos al principio).**
- Para viajar, lo que necesitas es **reconocer** carteles, menús y botones: 出口, 入口, 厕所, 男/女, 地铁, 站, 禁止, 推/拉, 热/冷, 辣.
- Pinyin con desvanecimiento progresivo: visible → visible al tocar → oculto, *por palabra*, según lo bien que la conoces.
- Componentes/radicales con mnemotecnias visuales (aquí ayudan las imágenes IA) para que los caracteres dejen de ser “dibujos aleatorios”.
- Escritura: como mucho trazar algunos caracteres con animación (Hanzi Writer) como juego de reconocimiento, opcional. Para escribir en el móvil, en la vida real se escribe en **pinyin** y se elige el carácter → eso sí lo entrenaremos (es exactamente lo que harías con WeChat o el traductor).

**Gramática: mínima y en contexto.** El chino básico tiene poca morfología; lo crítico es:
- Orden: **tiempo + lugar + verbo** (我明天在北京吃饭).
- Clasificadores (个, 杯, 张, 碗, 瓶, 位…).
- 了 / 过 / 在, preguntas con 吗 / 呢 / pronombres interrogativos, 不 vs 没, 要 / 想 / 可以 / 能.
- Se explica en una tarjeta de 2 líneas cuando aparece, nunca como lección de gramática. Referencia: *Chinese Grammar Wiki* (AllSet Learning), organizada por niveles.

### 2.3 Currículo: misiones de viaje

El recorrido es **vuestro viaje real por Yunnan** (mayo 2027), que hace de mapa de progreso (cada parada = una etapa). Ver el calendario en la sección 12.

| Etapa | Parada (mapa) | Misiones | Nivel aprox. |
|---|---|---|---|
| 0 | Vuelo | Bootcamp de sonidos y tonos, saludar, gracias/perdón, “no entiendo”, “más despacio”, números 1–10 | pre‑HSK1 |
| 1 | Llegada a Kunming 昆明 | Aeropuerto, DiDi/taxi (dirección, “aquí”, “pare”), hotel (check‑in, pasaporte, wifi), números y precios | HSK1 |
| 2 | Kunming | Comer: 过桥米线, señalar 这个, picante/no picante (Yunnan pica), hielo, cantidades, pagar 扫码/微信/支付宝, 买单 | HSK1–2 |
| 3 | Tren a Dali 大理 | Estación, 高铁, billete, andén, horarios, asiento, “¿este tren va a…?”; Dali: casco antiguo 古城, alquilar bici/moto, lago 洱海 | HSK2 |
| 4 | Dali | Compras y mercados: regatear, tallas, té 普洱, 鲜花饼; direcciones (izquierda/derecha/recto, cerca/lejos) | HSK2 |
| 5 | Lijiang 丽江 | Guesthouse 客栈 (problemas en la habitación, agua caliente), entradas a zonas turísticas 景区/门票, excursión 虎跳峡 (caminar, autobús, guía) | HSK2–3 |
| 6 | Shangri‑La 香格里拉 | Salud y altura: mal de altura 高原反应, farmacia, “me duele…”, frío/lluvia, emergencias, perder el móvil | HSK2–3 |
| 7 | Vuelta a Kunming | Small talk: de dónde eres (西班牙人), trabajo, familia, fotos, invitaciones, gustos, despedirse | HSK3 |

Notas específicas de Yunnan que irán en el contenido:
- **Acento local**: el mandarín de Yunnan (suroccidental) a menudo no distingue zh/z, ch/c, sh/s, y a veces mezcla n/l. Habrá audios de escucha con ese acento “suavizado” para que no os pille por sorpresa (y aviso: vosotros aprendéis el estándar).
- **Comida**: setas silvestres 野生菌 (temporada desde junio, pero sale en menús; frase clave “¿está bien cocinado?”), 汽锅鸡, 饵块, 乳扇, 米线 en todas sus formas.
- **Minorías** (Bai 白族, Naxi 纳西族, Yi, Tibetanos en Shangri‑La): nombres y saludos culturales como curiosidad, no para memorizar.
- **Altura**: Shangri‑La está a ~3.300 m; las frases de salud no son opcionales.

- Cada misión ≈ 15–30 “unidades útiles” (frases‑bloque + palabras sueltas), incluyendo vocabulario de viaje que **no está en el HSK** (扫码, 退房, 押金, 不要辣, 充电宝, 高铁).
- Cada etapa termina con una **“prueba de viaje”**: un role‑play con la IA en el que tienes que *conseguir algo* (ej.: “pide dos platos sin picante, una cerveza fría y paga con WeChat”). Es el “jefe final” de la etapa.
- Indicadores visibles tipo *can‑do*: “✅ Ya puedes coger un taxi”, “✅ Ya puedes leer un menú básico”.

**HSK 3.0**: la nueva versión (9 niveles) se aplica en exámenes desde el 13/12/2026. Usaremos sus listas como etiqueta de frecuencia/nivel, pero el temario lo marca la utilidad en viaje. Si algún día queréis presentaros al examen, el contenido quedará etiquetado.

---

## 3. Catálogo de ejercicios y juegos

Leyenda: 🛡️ = resistente al descarte · ⏱️ = duración típica · 🔧 = dificultad de implementación (B/M/A)

### Sonido y tonos
1. **Pinta el tono** — Oyes una sílaba o palabra y *dibujas* el contorno con el dedo (→ ↗ ✓ ↘). Rápido, casi arcade. 🛡️ no hay opciones. ⏱️ 30–60 s. 🔧 B
2. **Pares de tonos “sprint”** — Ronda contra reloj (suave) de combinaciones de dos tonos. Ranking personal, sin castigo. 🛡️ 🔧 B
3. **¿Compras o vendes?** — Pares mínimos con consecuencia: 买 mǎi / 卖 mài, 汤 tāng / 糖 táng, 四 sì / 十 shí. Una escena: el vendedor dice una frase y decides qué está pasando. 🛡️ los distractores son el mismo sonido. 🔧 B
4. **Sombra con espejo de tono** — Escuchas, repites, y ves tu curva de entonación superpuesta a la nativa. Feedback visual, no una nota arbitraria. 🔧 M
5. **Dictado relámpago** — Oyes, tecleas en pinyin (con tonos por número o gesto). 🛡️ 🔧 B
6. **Números en la calle** — Precios, teléfonos, horas y números de habitación a velocidad real. Los números en chino se oyen fatal al principio; es la habilidad más útil de un viaje. 🛡️ 🔧 B

### Palabras, caracteres y frases
7. **Construye la frase (con trampas)** — Fichas para ordenar, pero con fichas sobrantes y de tono/carácter parecido. Entrena el orden tiempo‑lugar‑verbo. 🛡️ parcial. 🔧 B
8. **Lego de caracteres** — Componer un carácter a partir de sus componentes (女+子=好), con mnemotecnia ilustrada. 🔧 M
9. **Clasificador exprés** — Aparece un objeto (una cerveza, dos billetes, tres personas) y dices/eliges 瓶/杯/张/位/个. 🔧 B
10. **Teclado del móvil** — Escribes en pinyin y eliges el carácter correcto entre los homófonos que salen, como en un móvil real (shì → 是/事/试/市). 🛡️ muy realista. 🔧 M
11. **Caza el error** — Una frase con un fallo (orden, clasificador, 不/没). Encuéntralo y arréglalo. 🔧 M (se apoya en la IA)

### Mundo real (lo más divertido y lo más “viaje”)
12. **Lee el cartel** — Foto/ilustración de una estación, un baño, una puerta, un ascensor. “¿Por dónde sales?” → tocas en la imagen. 🛡️ tocar en una zona, no elegir opción. 🔧 M
13. **El menú** — Carta realista con precios; misión: “cena para dos por menos de 120 ¥, nada picante”. Lectura + números + decisión. 🔧 M
14. **Regateo** — Mini‑juego con un vendedor IA: pide un precio, regateas con frases y números. Ganas si bajas el precio sin ofenderle. 🔧 M/A
15. **Escucha disimulada** — Anuncios de metro/tren, una conversación entre dos personas en la mesa de al lado. Preguntas abiertas (“¿a qué hora sale el tren?”). 🛡️ respuesta abierta. 🔧 M

### Conversación
16. **Role‑play de misión** — Conversación con un personaje IA con objetivo concreto. Respondes hablando o escribiendo; la IA está restringida a tu vocabulario + 5 % nuevo, con botón de ayuda (“¿qué puedo decir aquí?”). 🛡️ totalmente abierto. 🔧 A (es el corazón “premium” de la app)
17. **Historia del día** — Micro‑relato de 6–10 frases (con audio) con lo que sabes, protagonizado por personajes recurrentes de la app. Lectura relajada, sin preguntas obligatorias. 🔧 M

### Modo pareja
18. **Restaurante a dos** — Uno tiene la carta del camarero, el otro la del cliente; la app da a cada uno su objetivo secreto. Se juega en voz alta con un solo móvil o con los dos. 🔧 M
19. **Duelo semanal / reto cooperativo** — “Esta semana entre los dos: 50 frases nuevas” (cooperativo) mejor que competir, aunque se puede activar un duelo de tonos. 🔧 B

> Regla de diseño: **ningún ejercicio se basa en elegir entre 4 opciones sin trampa**. Si un tipo de ejercicio se vuelve demasiado fácil para un ítem, el motor sube a la versión de producción del mismo ítem.

---

## 4. Diseño de la sesión diaria y motivación

### 4.1 Sesión estándar (~7 min, ajustable 5/10/15)
1. **Calentamiento (1–2 min)**: 1 juego de tonos o números (arcade, rápido, levanta el ánimo).
2. **Repaso (2–3 min)**: lo que FSRS marca como “a punto de olvidarse”, disfrazado en 2–3 mecánicas distintas.
3. **Lo nuevo (2–3 min)**: 3–6 unidades nuevas *dentro de una escena* (no lista): escuchas la escena, ves la frase, la practicas.
4. **Cierre (1–2 min)**: mini‑misión, historia del día o un turno de role‑play con lo aprendido.
5. **Pantalla final**: qué has aprendido hoy *en términos de viaje* (“ya sabes pedir la cuenta”) + “¿otra ronda?”.

### 4.2 Motivación sin castigo
- **Objetivo semanal** (ej. 4 de 7 días) en lugar de racha diaria. Si fallas un día, no pasa nada; la semana sigue viva.
- **Pasaporte**: sellos por misiones superadas, ciudades desbloqueadas en el mapa.
- **Contador de utilidad**: “Frases que ya podrías usar en China: 143”. Medida acumulativa que nunca baja.
- **Notificación amable** a la hora que elijáis, con contenido útil (“¿Sabes cómo se dice ‘sin hielo’?”) y no culpabilizadora.
- **Vuelta después de días sin jugar**: el motor **no** acumula 200 repasos. Limita los repasos diarios, prioriza lo importante y lo más olvidado, y la primera sesión al volver es más corta y fácil (“sesión de bienvenida”).
- **Sin vidas, sin corazones, sin pagar para seguir.**
- **Nada infantil**: estética tipo revista de viajes / ilustración editorial, humor adulto e ironía ligera en los personajes (el taxista que siempre habla demasiado rápido, la dueña del restaurante que insiste en que comas más).

### 4.3 Progresión y nivel
- Nivel global = posición en el mapa del viaje.
- Internamente, **dominio por habilidad**: escuchar, hablar, leer (caracteres), tonos, números. La app muestra un radar simple para ver qué flojea.
- Avance a la siguiente etapa cuando se supera la prueba de viaje, no por completar X lecciones.
- Modo libre: cualquier misión desbloqueada se puede repetir con variaciones (la IA genera variantes nuevas del mismo escenario).

---

## 5. Base de conocimiento de chino

### 5.1 Fuentes abiertas (base técnica)
| Recurso | Qué aporta | Licencia (a verificar antes de usar) |
|---|---|---|
| **CC‑CEDICT** | Diccionario chino‑inglés (~120 k entradas) con pinyin | CC BY‑SA 4.0 |
| **Listas HSK 3.0** (p. ej. repos `drkameleon/complete-hsk-vocabulary`, `ivankra/hsk30`) | Nivel/frecuencia de cada palabra | MIT (código); datos con sus términos |
| **Make Me a Hanzi** | Descomposición de caracteres en componentes, etimología breve | Arphic PL / LGPL |
| **Hanzi Writer** | Animación de trazos y práctica de trazado | MIT (datos: Arphic) |
| **Tatoeba** | Frases de ejemplo con traducción (incluido español) | CC BY 2.0 FR (calidad irregular, filtrar) |
| **SUBTLEX‑CH** | Frecuencia de palabras en lenguaje hablado real | académica |
| **Tone Perfect** (Michigan State) | Grabaciones reales de todas las sílabas en los 4 tonos por nativos | creo que CC BY‑NC‑ND → OK uso personal, verificar |
| **Chinese Grammar Wiki** | Referencia gramatical por niveles | consulta (no copiar) |

### 5.2 Contenido propio (lo que hace buena la app)
El núcleo **no** saldrá de ninguna base de datos: serán **“paquetes de misión”** escritos a medida (yo puedo generarlos), con un esquema tipo:

```
unidad: { id, hanzi, pinyin, tonos, traducción_es, notas_uso, registro,
          escenario, nivel_hsk, componentes, audio[voces], imagen, ejemplos[] }
misión: { id, ciudad, objetivo, unidades[], diálogo_base, variantes, prueba_final }
```

- Yo tengo buen conocimiento de chino estándar y puedo redactar diálogos, notas culturales y explicaciones. El riesgo no es la gramática, sino **naturalidad y uso real actual** (cómo se dice *de verdad* en un DiDi en 2026).
- **Recomendación**: una revisión por un nativo de cada paquete (ej. 1–2 h de un profesor de italki/Preply por etapa) vale más que cualquier libro.

### 5.3 ¿Libros? Útiles, pero como referencia, no para volcarlos
No hace falta que me paséis libros para empezar. Si queréis invertir en algo, lo que más aportaría:
- **Una guía de conversación de viaje** (tipo Lonely Planet *Mandarin Phrasebook*): para cruzar que no se nos escapa ninguna situación.
- **Integrated Chinese** o **HSK Standard Course 1–3**: progresión probada, para comparar.
- **Graded readers** (Mandarin Companion) para vosotros, como lectura extra.
- Nota: los libros con copyright los usaríamos para *inspirar y verificar*, no para copiar textos dentro de la app.

---

## 6. Voces, pronunciación e imágenes

### 6.1 Voces (TTS) — generadas una vez y guardadas como archivos
| Opción | Pros | Contras |
|---|---|---|
| **Azure Neural TTS** (zh‑CN: Xiaoxiao, Yunxi, Xiaochen…) | Muchas voces nativas; **SSML con pinyin forzado** para corregir caracteres polifónicos (行, 了, 长…); control de velocidad; capa gratuita generosa | Menos expresivo que Gemini |
| **Gemini TTS** (cmn‑CN, preview) | Muy natural, expresivo, diálogos con **varios hablantes** en una llamada | En preview; menos control fonético; facturación por API aparte |
| **Grabaciones reales** (Tone Perfect) | Sílabas aisladas perfectas para tonos | Solo sílabas |

**Propuesta**: Azure para palabras y frases (precisión), Gemini TTS para diálogos/escenas (naturalidad), Tone Perfect para juegos de tonos de sílaba aislada. Coste estimado: céntimos o pocos euros para todo el contenido inicial. Verificación de cada audio de palabra con un ASR automático (si el reconocedor no transcribe lo que debería, se marca para revisar).

### 6.2 Feedback de pronunciación (por capas)
1. **Curva de tono en el navegador** (gratis, sin servidor): detección de tono (pitch) del micrófono y superposición con la curva nativa. Muy bueno para tonos; no da “nota”, da *imagen*, que está demostrado que ayuda.
2. **“¿Te ha entendido un chino?”** — reconocimiento de voz (Azure STT / Gemini / Whisper) en chino: si transcribe lo que querías decir, aprobado. Es una medida práctica de inteligibilidad, ideal para el objetivo viaje.
3. **Azure Pronunciation Assessment (zh‑CN)**: puntuación por fonema y palabra. Útil, pero **no he podido confirmar que puntúe tonos explícitamente**; habría que probarlo antes de depender de él.

### 6.3 Imágenes
- **Nano Banana** (Gemini Image) es muy buena para ilustraciones de escenas, personajes recurrentes y mnemotecnias.
- **Ojo con el texto chino dentro de imágenes**: los modelos de imagen todavía se equivocan con caracteres. Para carteles y menús → **generar la escena sin texto y superponer el texto desde la app** (así además el texto es interactivo y siempre correcto).
- **Estilo fijo**: definir una “guía de estilo” (paleta, trazo, tipo de ilustración) y unos personajes recurrentes, y usar siempre el mismo prompt base para que parezca una sola app.
- **Sobre vuestra suscripción**: la suscripción Gemini/Google AI de consumidor sirve para generar imágenes **a mano en la app de Gemini** (gratis pero manual). La **API** se factura aparte (los créditos de desarrollador parecen ir solo con AI Pro/Ultra; hay que comprobar qué incluye exactamente vuestro plan). Precio orientativo API: ~0,04 $ por imagen con Nano Banana → 500 imágenes ≈ 20 $. Opción mixta: personajes y estilo a mano en la app, el resto en lote por API.
- Alternativa barata para vocabulario concreto: iconos/emojis abiertos (OpenMoji) mientras no hay ilustración.

---

## 7. IA dentro de la app

> ⚠️ Revisado en la sección 13: con la condición de **no pagar nada extra**, la IA en vivo pasa a ser opcional (capa gratuita) y la base son diálogos ramificados escritos de antemano.

- **Usos**: role‑play de misión, corrección de respuestas abiertas, explicación de errores, generación de variantes de ejercicios e historias.
- **Restricción clave**: la IA recibe tu lista de vocabulario dominado y debe hablar con él (+ un pequeño % nuevo). Sin esto, el role‑play se vuelve inutilizable para un principiante.
- **Contenido “curado” vs generado en vivo**: el temario base es precalculado y revisado; lo generado en vivo se limita a conversación y variantes (y siempre con audio TTS al vuelo, cacheado).
- **Coste**: para dos usuarios, unos pocos euros al mes como mucho con un modelo rápido (Claude Haiku/Sonnet o Gemini Flash). Las claves de API deben vivir en un backend, no en el móvil.

---

## 8. Arquitectura (solo orientación, sin decidir)

- **PWA** (web instalable en el móvil): funciona en iOS y Android, micrófono OK, offline para repasos, un solo código. Lo más razonable para uso interno.
- **Backend ligero** (p. ej. Supabase o similar) para: sincronizar progreso entre móvil/PC, los dos perfiles, guardar claves de API y hacer de proxy a TTS/IA.
- **Contenido como datos** (JSON/BD) separado del código, generado y revisado con scripts → añadir una misión no requiere tocar la app.
- Esto lo concretaremos con la skill de desarrollo cuando pasemos a construir.

---

## 9. Riesgos principales

1. **Crear contenido es el 70 % del trabajo**, no el código. Hay que planificar un pipeline (generar → revisar → audio → imagen → publicar) desde el principio.
2. **Errores de naturalidad** en el chino generado por IA → revisión nativa por etapa.
3. **Tonos mal evaluados**: un feedback de pronunciación injusto desmotiva más que no tenerlo. Empezar con la curva visual + “¿te ha entendido?”, que nunca mienten.
4. **Alcance**: 19 tipos de ejercicio es demasiado para empezar. MVP con 6–7.
5. **Novedad que se agota**: los juegos aburren si siempre son iguales → variantes generadas y rotación del motor.

## 9b. Contraste con Codex (segunda opinión independiente)

Le pedí a Codex que hiciera su propio análisis sin ver el mío. **Coincidimos en lo esencial**: misiones de viaje en vez de listas HSK, frases‑bloque, caracteres desde el día 1 pero solo para reconocer (escribir a mano es opcional), FSRS invisible, nada de rachas, la IA como entrenador y no como juez, y que el riesgo real es el **alcance del contenido**, no la tecnología.

**Lo que añade Codex y yo incorporo:**
- **Lenguaje de reparación** como misión propia: “más despacio”, “¿me lo escribes?”, “no X, sino Y”. En un viaje real es lo que más se usa. Juegos nuevos: **Reparación rápida** (la app te entiende mal a propósito y tienes que corregirla) y **Taxi que se equivoca**.
- **“¿Qué ha cambiado?”**: oyes un diálogo dos veces y cambia un solo detalle (hora, número, 不/没). Barato y muy buen entrenamiento de escucha fina.
- **Mutación de un hueco**: “我要这个” → “我要两瓶水” → “…不要冰的”. La gramática sale de variar un hueco.
- **Información incompleta** (modo pareja): cada uno tiene la mitad de un mapa o una ruta y hay que preguntar. Encaja perfecto con vuestro modo de dos.
- Para hispanohablantes, insistir en la **aspiración** (b/p, d/t, g/k en chino no es sorda/sonora como en español), además de las retroflejas, j/q/x, ü y tonos.
- El tercer tono enseñado como es *de verdad* (bajo, casi nunca la “V” completa).
- En FSRS, agrupar **familias de frases** (我要一杯茶 y 一杯 se solapan) para no acumular casi‑duplicados.
- Las etapas se superan por **puertas de capacidad** (entender 2 variantes, pedir con artículo/número variable, reconocer los caracteres clave, resolver un malentendido), no por XP. Se aceptan aciertos parciales: en la calle te entienden con tonos imperfectos.

**Donde Codex es más prudente que yo, y le doy la razón:**
- **MVP más pequeño**: una sola “rebanada vertical” completa (cafetería/comida) en vez de 3 etapas. Si ese bucle engancha y a la semana aún sabéis hacerlo, se amplía.
- **Menos tipos de juego, pero más profundos**: 6–8 mecánicas que varíen mucho valen más que 19 novedades.
- **No puntuar todo**: más entrenamiento y reintento, menos nota. La nota constante devuelve la sensación de examen.
- El tipo test **no es malo en sí**; es malo con distractores absurdos. Lo dejamos para contrastes cercanos de sonido o significado.

**Donde mantengo mi postura:** el role‑play con IA debe estar en el MVP aunque sea en versión simple (Codex lo deja para después). Es justo lo que os diferencia de Duolingo y lo que hace que apetezca volver; una versión con guion ramificado y la IA solo para evaluar la respuesta abierta es asumible.

## 10. Propuesta de MVP (revisada tras el contraste)
- **Una rebanada vertical completa**: bootcamp de sonidos + **restaurante/cafetería** (pedir, señalar, cantidades, picante/hielo, pagar, pedir la cuenta) + lenguaje de reparación básico.
- 25–40 frases/palabras de alto valor, 10–20 caracteres para reconocer.
- 7 ejercicios: Pinta el tono / radar de pares mínimos, ¿Compras o vendes?, Números en la calle (precios), Construye la frase, Mutación de un hueco, El menú, ¿Qué ha cambiado?
- Final de etapa: role‑play “pide la cena” (ramificado + IA que evalúa).
- FSRS + sesión diaria + objetivo semanal + vuelta amable tras días sin jugar.
- TTS precalculado, ilustraciones con estilo fijo, curva de tono visual (sin nota).
- Dos perfiles.
- **Prueba de éxito**: volvéis sin que nadie os obligue, completáis el final sin opciones y a la semana aún sabéis hacerlo. Solo entonces pasamos al transporte.

---

## 11. Respuestas recibidas (27/11/2026)

| Tema | Respuesta | Consecuencia |
|---|---|---|
| Nivel | Xavi: cero. Pareja: 1 año de Duolingo, sin curso | Todo empieza desde cero, pero cada etapa tiene una **prueba de salto** opcional |
| Viaje | **Mayo 2027, Yunnan** | Mapa = ruta Kunming → Dali → Lijiang → Shangri‑La; calendario con fecha límite (sección 12) |
| Idioma interfaz | Castellano | — |
| Caracteres | Carteles, menús, transporte; textos y escritura más adelante | Reconocer ~150–250 caracteres útiles; sin escritura a mano en esta fase |
| Dispositivo | Android los dos, en el móvil; hablar sí, pero poder saltarlo | PWA en Chrome Android + **modo silencioso** |
| Coste | Nada más allá de Claude Pro, ChatGPT Plus y Gemini (Google AI) Plus | Todo precalculado en el PC con esas suscripciones; sin APIs de pago (sección 13) |
| Pareja | Cada uno a su ritmo | Perfiles independientes; como mucho un tablero compartido opcional |
| Stack | Node 24 + Express + SQLite nativo, JS sin frameworks, PWA con SW y cola offline, PM2 + Nginx + Authelia + HTTPS | Encaja muy bien (sección 13.4) |
| Revisión nativa | Sin revisión fija; comprobación puntual con un conocido | Revisión cruzada Claude ↔ Codex + lista de dudas para esa persona |
| Estética | Personajes y humor, sí | Reparto de personajes recurrentes (sección 14) |

## 12. Calendario hacia mayo

Quedan **~23 semanas**. A 7–10 min/día (más algún día largo) son unas **20–25 horas** de práctica cada uno. Expectativa honesta para esa dedicación:
- ✅ Saludar, pedir, pagar, coger taxi/tren, comprar y pedir ayuda con frases hechas y variaciones.
- ✅ Entender números, precios y horas casi siempre; respuestas cortas y previsibles.
- ✅ Reconocer ~150–250 caracteres de carteles, menús y estaciones.
- ⚠️ Entender respuestas libres a velocidad real seguirá costando → por eso el **lenguaje de reparación** (“más despacio”, “escríbemelo”) y el **modo viaje**.
- ❌ Conversación fluida: no en 5 meses a este ritmo, y no es el objetivo.

| Mes | Construcción (vosotros + yo) | Aprendizaje |
|---|---|---|
| Diciembre | Núcleo de la app (motor FSRS, sesión, 5–7 juegos, modo silencioso) + etapa 0 | Empezar bootcamp de sonidos hacia mediados/finales de diciembre |
| Enero | Etapas 1–2 (Kunming: llegada, comer) + diálogos ramificados | Kunming |
| Febrero | Etapas 3–4 (tren, Dali, mercados) | Dali |
| Marzo | Etapas 5–6 (Lijiang, Shangri‑La, salud) | Lijiang y Shangri‑La |
| Abril | Etapa 7 + **modo viaje** + simulacro final | Repaso general, simulacros |
| Mayo | — | **El viaje**: la app como acompañante sin conexión |

Regla: el contenido va siempre **2–3 semanas por delante** de donde estéis aprendiendo; si la construcción se retrasa, se recorta el número de juegos, nunca el contenido de las etapas.

**Modo viaje (nuevo, muy útil para mayo)**: todo lo aprendido convertido en una guía de conversación personal sin conexión: frases con botón de audio para *reproducirlas* a un local, tarjetas “enseñar al conductor” con la dirección del hotel en caracteres grandes (metéis vuestro itinerario), menú de supervivencia, frases de salud/altura a un toque.

## 13. Arquitectura con coste cero

### 13.1 Idea central: lo caro se hace en el PC, una vez, con vuestras suscripciones
| Tarea | Con qué | Coste extra |
|---|---|---|
| Escribir paquetes de misión, diálogos, historias, explicaciones | Claude Code (Claude Pro) | 0 |
| Revisar naturalidad del chino (segunda opinión) | Codex (ChatGPT Plus) | 0 |
| Ilustraciones y personajes | A mano en la app de Gemini (Nano Banana) y/o ChatGPT, con una lista de prompts que preparo yo; un script las importa, recorta y convierte a WebP | 0 (pero manual: ~200–300 imágenes en 5 meses, en tandas) |
| Audio | Ver 13.2 | 0 |
| Refrescar contenido según vuestros fallos | Cada 1–2 semanas exportáis el progreso, yo genero historias y variantes nuevas centradas en lo que flojea, se importan | 0 |

> Aclaración importante: las suscripciones de consumidor (Claude Pro, ChatGPT Plus, Google AI Plus) **no incluyen acceso por API** que la app pueda llamar desde el servidor. Por eso la app en sí no puede “llamar a Claude” en tiempo real sin pagar aparte.

### 13.2 Voces sin pagar (por orden de preferencia)
1. **TTS de código abierto en tu PC** (gratis y legal): **CosyVoice 3** (Alibaba; muy buena calidad en mandarín; necesita GPU con ≥6 GB de VRAM) o, sin GPU, **Kokoro** / **MeloTTS** (funcionan en CPU, calidad menor). Generas todos los audios una vez y se suben al servidor.
2. **Capas gratuitas de la nube** (Azure Speech F0: ~500.000 caracteres/mes gratis con voces neuronales zh‑CN y SSML con pinyin; Google Cloud TTS también tiene cuota gratuita mensual). No se paga nada, **pero piden crear cuenta con tarjeta para verificar**. Todo el curso son unos ~50.000 caracteres, muy por debajo del límite.
3. **edge‑tts** (las voces de Edge, gratis): suenan igual que Azure, pero usa un endpoint no oficial → zona gris, no lo usaría como base.
4. **Voz del propio Android** (`speechSynthesis` zh‑CN) solo como plan B para textos que no estén pregenerados. Hay que probar la calidad en vuestros móviles.
5. Gemini TTS gratuito: la cuota gratuita parece muy pequeña (informes de ~10 peticiones/día), no sirve para generar en lote.

### 13.3 “IA” en la app sin API de pago
- **Base (sin conexión y gratis)**: diálogos **ramificados** escritos de antemano por mí, con muchas variantes por turno, y un **corrector local**: conjuntos de respuestas aceptadas, normalización de pinyin/caracteres/puntuación, y detección de conceptos clave (“¿ha dicho 两 + 瓶/杯 + 水?”). Cubre el 80 % de lo que necesita un role‑play de viaje.
- **Opcional – capa gratuita de la API de Gemini** (clave de AI Studio, sin facturación): para role‑play libre y corrección de respuestas abiertas. Para dos personas la cuota de los modelos Flash suele bastar. Inconvenientes: los límites cambian sin aviso y en la capa gratuita Google puede usar los datos para mejorar sus productos. Si falla, la app vuelve al modo ramificado.
- **“Practica con voz de verdad”**: botón que genera el briefing de la misión + un prompt ya preparado para pegar en **ChatGPT (modo voz avanzado)** o **Gemini Live**, incluidos en vuestras suscripciones. Es el mejor compañero de conversación disponible y no cuesta nada; al volver, la app os pregunta cómo fue (autoevaluación).
- **Reconocimiento de voz**: Web Speech API de Chrome Android con `zh-CN`. La compatibilidad en Android es parcial según las fuentes → **hay que probarlo en vuestros móviles antes de diseñar alrededor**. Alternativa: whisper.cpp en el servidor (depende de su potencia; los modelos pequeños son flojos en chino). La curva de tono siempre funciona en local.

### 13.4 Encaje con vuestro stack
- **Node 24 + Express + `node:sqlite`**: perfecto. Tablas orientativas: `users`, `items`, `item_skills` (estado FSRS por usuario × ítem × habilidad), `review_log`, `missions_progress`, `settings`.
- **FSRS en el cliente** con `ts-fsrs` (módulo ES, sin framework): la sesión funciona sin conexión; el **registro de repasos** (eventos con id único, idempotentes) va a vuestra cola offline y el servidor es la fuente de verdad. Encaja con el patrón de cola que ya usáis.
- **Contenido como JSON estático + audio (Opus/MP3) + imágenes WebP** servidos por Nginx. El service worker precachea **por etapa**, no todo (estimación total: ~50–80 MB al final).
- **Authelia**: el usuario sale de la cabecera `Remote-User` → dos perfiles sin sistema de login propio. Cuidado: cuando la sesión de Authelia caduca, un `fetch` desde la PWA instalada recibe una redirección a la página de login (HTML) en vez de JSON; el service worker debe detectarlo, **no** dar el envío por bueno y mantener la cola. Conviene una sesión larga (“recordarme”).
- **Micrófono** requiere HTTPS ✅. **Notificaciones push** en Android con Web Push (VAPID, paquete `web-push`) para el recordatorio amable ✅.
- **Juegos** con SVG/Canvas + Pointer Events (gestos de tono, arrastrar fichas) en JS puro ✅. **Hanzi Writer** y un detector de tono (YIN o la librería `pitchy`) funcionan sin framework ✅.

### 13.5 Modo silencioso y saltos
- Al empezar la sesión: **“Puedo hablar” / “No puedo hablar” / “No puedo escuchar”** (sin auriculares). La app cambia los ejercicios por equivalentes (hablar → construir o teclear pinyin; escuchar → caracteres + pinyin).
- Botón **“Ahora no”** en cada ejercicio de voz: se salta sin penalización y la habilidad de hablar de ese ítem queda “pendiente”; la próxima sesión en casa la recupera.

### 13.6 Ritmos distintos (tú y tu pareja)
- Perfiles totalmente independientes.
- **Prueba de salto** por etapa (~5 min): si la superas, los ítems de la etapa se marcan como conocidos con una estabilidad inicial en FSRS y el repaso decide si de verdad lo estaban. Para alguien que viene de Duolingo, la prueba insiste en lo que Duolingo entrena poco: **escuchar a velocidad real, hablar, tonos y números**.

### 13.7 Calidad del chino sin revisor fijo
- Frases estándar y bien documentadas por encima de expresiones “creativas”.
- **Doble revisión automática**: yo escribo, Codex revisa naturalidad y uso real (y al revés en los puntos dudosos).
- Los ítems con dudas se marcan `revisar` y se genera una **lista corta para tu conocido** (10–15 frases cada vez, poco esfuerzo para esa persona).
- Después del viaje: vuestro feedback real (“esto nadie lo dice así”) corrige el contenido.

## 14. Personajes recurrentes (propuesta inicial)
Humor adulto, con cariño y sin caricaturas étnicas (sobre todo con las minorías de Yunnan):
- **王师傅 (Wáng shīfu)**, conductor de DiDi en Kunming: habla rapidísimo, opina de todo y siempre dice “马上到” (llego enseguida) cuando faltan 20 minutos.
- **李阿姨 (Lǐ āyí)**, dueña de un local de 米线: cree que estáis demasiado delgados y siempre os pide más comida.
- **小杨 (Xiǎo Yáng)**, chico Bai que lleva un 客栈 en Dali: relajado, quiere ser influencer y os pide fotos para su cuenta.
- **扎西 (Zhāxī)**, guía tibetano en Shangri‑La: tranquilo, se preocupa por si os afecta la altura.
- **猫老板 (“el jefe gato”)**, el gato del guesthouse, que aparece en las pantallas de error y descanso.

## 15. Decisiones técnicas (27/11/2026)

**Voces → TTS local en el PC (GTX 1660 Ti, 6 GB).**
- CosyVoice (modelo de 0,5 B) cabe en 6 GB para inferencia. La 1660 Ti no tiene tensor cores, así que irá más lenta, pero es generación por lotes y sin prisa: unos ~3.000 clips deberían salir en una o pocas horas.
- Oficialmente está pensado para Linux → en Windows, con **WSL2 + CUDA**.
- Plan B en la misma máquina: **Kokoro** o **MeloTTS** (más ligeros, calidad algo menor).
- **Control de calidad automático**: después de generar, `faster-whisper` en la misma GPU transcribe cada clip; si no coincide con el texto esperado (caracteres polifónicos, tonos mal), se marca para regenerar o revisar.
- **Azure/Google gratis: no hace falta de entrada.** Solo si CosyVoice no arranca en la 1660 Ti o se equivoca demasiado con los polifónicos (行, 长, 了, 还…). Para eso hay que hacer una prueba rápida antes de decidir.

**IA en vivo → capa gratuita de la API de Gemini, aceptada.** Usos:
- Role‑play libre y corrección de respuestas abiertas.
- **Comprobación “¿te ha entendido?”**: Gemini acepta audio, así que puede transcribir lo que dices en chino. Es la alternativa si el reconocimiento de voz de Chrome Android no funciona bien.
- Siempre con salida de emergencia a los diálogos ramificados si la cuota se agota o la API falla.
- Las llamadas se hacen **desde el servidor** (la clave no va al móvil), con un límite diario propio para no tocar el techo de la cuota.

**Servidor (revisado por SSH, solo lectura).**
- Ubuntu 26.04, **2 vCPU** (Xeon Skylake), **3,7 GB de RAM** (~2,2 GB libres, **sin swap**), 25 GB de disco libre, carga muy baja. Ya ejecuta varias apps con PM2 (una Next.js es la que más memoria usa, ~370 MB).
- Para la app (Express + SQLite + archivos estáticos) **va sobrado**. Contenido (~50–80 MB) sin problema.
- **No** pondría whisper.cpp ahí: los modelos con calidad aceptable en chino necesitan ~1 GB de RAM y varios segundos de CPU por clip, y sin swap podrían dejar sin memoria a las otras apps. Para eso usamos Gemini.
- Recomendación menor (independiente de este proyecto): añadir 1–2 GB de swap al servidor como colchón ante picos de memoria.

**Pendiente**: prueba de CosyVoice en tu PC con 30 frases difíciles; resultados del segundo móvil.

## 15b. Resultados de la prueba de voces CosyVoice (27/11/2026)

Código en `spike/tts/` (`setup_wsl.sh`, `download_models.py`, `gen.py`, `check.py`, página de escucha `index.html`). WSL2 + Ubuntu, PyTorch 2.3.1 cu121, GTX 1660 Ti.

31 frases difíciles × 3 voces. Valoración de Xavi comparando cada audio con la voz china de Google en Chrome (“igual / diferente / suena mal”) + transcripción automática con Whisper large‑v3‑turbo:

| Voz | Igual que Google | Diferente | Suena mal | Whisper exacto* | VRAM | Tiempo/frase |
|---|---|---|---|---|---|---|
| **CosyVoice3 0.5B (clonación con la voz de ejemplo)** | **27/31** | p06, p07, p13, p17 | 0 | 22/35 | 3,4 GB | ~8 s |
| CosyVoice‑300M‑SFT mujer | 25/31 | p03, p06, p12, p14, p17, p27 | 0 | 18/31 | 1,9 GB | ~6 s |
| CosyVoice‑300M‑SFT hombre | 20/31 | 8 | 3 | 10/31 | 1,9 GB | ~6 s |

\* Whisper penaliza diferencias de formato (128 vs 一百二十八, 他/它), así que el número real de errores es menor.

**Pinyin forzado: funciona.** Las 4 variantes con pinyin entre corchetes (`银[h][áng]`, `[x][íng]`, `[h][uán]`, `[d][ěi]`) salieron “igual”, incluidas **p06 y p13, que sin forzar estaban mal**. → En el pipeline de contenido, cada ítem ya lleva su pinyin; se insertará el forzado automáticamente en los caracteres polifónicos.

**Decisiones**
- **Voz principal: CosyVoice3.** Coste 0, calidad suficiente, ~5–7 h para generar todo el curso (de noche).
- **Descartada** la voz SFT masculina.
- Dudas para revisar con tu pareja o un nativo: **p07** (都 dōu) y **p17** (precio “一百二十八块五”; salió “diferente” en las 3 voces, así que puede que la rara sea la de Google).
- Falta una **segunda voz (masculina)** para variedad en diálogos. Idea a probar: clonar con CosyVoice3 a partir de una frase limpia de la voz SFT masculina (licencia Apache, sin problemas) o con `inference_instruct2` (pedir voz/estilo).
- CosyVoice3 permite pedir **habla lenta** por instrucción → versión lenta de cada frase para principiantes.
- Arreglos de instalación anotados en `setup_wsl.sh` (setuptools<81, quitar deepspeed, normalizador ttsfrd desde HuggingFace, `soundfile` en lugar de `torchaudio.save`, Whisper en CPU).

## 16. Resultados de la prueba en Android (27/11/2026, móvil de Xavi, Chrome 158, Android 10)

Página: `https://zouba.jusboif.es/prueba/` (código en `spike/android/`).

| Prueba | Resultado | Decisión |
|---|---|---|
| Voces del sistema | 9 voces chinas **sin conexión** (zh‑CN incluida); calidad valorada “buena”; leyó bien 银行 / 行不行; arranca en ~0,4 s | La voz del móvil es un **plan B válido y offline** para texto dinámico (role‑play, variantes). Los audios del curso siguen siendo pregenerados (mejor calidad y control). |
| Reconocimiento de voz `zh-CN` | **Funciona** (no se da el fallo histórico de Android). 你好 y 多少钱 reconocidos; resultado final ~0,2 s después de dejar de hablar | Pasa a ser el método **principal** de “¿te ha entendido?”: gratis y rápido. Gemini queda para role‑play libre y como respaldo. |
| …y además detecta errores reales | “我要两瓶水” se reconoció como **“我要量冰水”**: *liǎng píng* → *liàng bīng*. Es justo el error típico de hispanohablante: tono y **aspiración p→b** | Comparar lo reconocido con lo esperado **a nivel de pinyin** (no solo de caracteres) permite feedback concreto: “has dicho *bīng*, era *píng*: suelta aire en la p”. La confianza que devuelve (0,83–0,91) no sirve como nota. |
| Curva de tono (v1) | Funciona pero con pocos puntos (8–29 por intento, voz grave ~90 Hz); valoración “a veces” | Versión 2 publicada: análisis cada 10 ms fijo, umbral de energía más bajo, corrección de saltos de octava y control automático de ganancia. Repetir la prueba. |
| Curva de tono (v2) | Sigue sin servir: 15–48 puntos útiles de ~250, saltos de octava (un tono 2 con rango de 19,5 semitonos, imposible), mediana de 70 Hz en el tono 4 (= límite inferior: voz grave y “ronca” en tonos bajos). Valoración: “no” | **Se descarta como pieza central.** El feedback de tonos se apoya en (1) juegos de **percepción** de tonos, (2) comparación del reconocimiento de voz a nivel de pinyin, que sí detecta errores reales, y (3) *shadowing* con grabación y reproducción de tu voz junto a la nativa. La curva queda como experimento posterior: análisis de la grabación completa (no en tiempo real) con ventanas más largas y un algoritmo más robusto (pYIN/MPM). |
| Grabación | `audio/webm;codecs=opus` OK | La API de Gemini no lista WebM como formato de audio → o se convierte a OGG en el servidor sin recodificar (`ffmpeg -c copy`) o se graba WAV 16 kHz desde el navegador. Decidir al construir. Bitrate limitado a 32 kbps (~12 KB por 3 s). |

---

## Anexo — Preguntas iniciales (ya respondidas)
1. **Nivel actual** de cada uno: ¿cero absoluto? ¿Algún contacto previo con chino o con otra lengua tonal?
2. **¿Hay un viaje en el horizonte?** Fecha aproximada y zonas. Cambia el ritmo y el orden de las misiones. ¿China continental (simplificado) o también Taiwán (tradicional)?
3. **Idioma de la interfaz**: ¿castellano, catalán o los dos?
4. **Caracteres**: ¿os basta con leer carteles y menús, o queréis llegar a leer textos y escribir a mano?
5. **Dónde la usaréis**: ¿móvil sobre todo? ¿iPhone o Android? ¿Podéis hablar en voz alta (casa) o a menudo será en silencio (transporte)? Eso decide cuántos ejercicios de voz y cuántos “modo silencioso”.
6. **Presupuesto mensual** para APIs (voces, IA conversacional, imágenes): ¿0 €, menos de 5 €, menos de 20 €?
7. **Pareja**: ¿preferís cooperar, competir un poco, o cada uno a su ritmo con un tablero compartido?
8. **Tecnología**: ¿qué stack usasteis en vuestras otras apps (cocina, viajes, gastos…)? Reutilizarlo ahorra mucho.
9. **Revisión nativa**: ¿conocéis a algún nativo o estaríais dispuestos a pagar 1–2 h de un profesor online por etapa?
10. **Estética y humor**: ¿alguna app o estilo visual que os guste? ¿Personajes recurrentes con algo de humor, sí o no?
11. **Plan Gemini**: ¿qué plan exacto tenéis (AI Plus, AI Pro…)? Determina si hay créditos de API o solo uso desde la app.
