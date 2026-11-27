# 05 · Guía de estilo y personajes

> Estado: diseño (27/11/2026). Público: dos adultos de 40 años. **Ni infantil ni serio**: un cuaderno de viaje con humor.

## 1. Concepto visual: “cuaderno de viaje por Yunnan”

- Fondo de papel cálido, tinta, sellos de pasaporte, cinta adhesiva, billetes de tren. La app es *vuestro* cuaderno del viaje que todavía no habéis hecho.
- Nada de mascotas sonrientes gigantes, confeti constante ni colores chillones. La celebración es un **sello** que cae en el pasaporte.

### Paleta (sacada de Yunnan)

| Token | Color | Origen | Uso |
|---|---|---|---|
| `--accent` | `#C8452C` terracota | tierra roja de Kunming (红土地) | acciones principales, tono 4 |
| `--indigo` | `#2F4B7C` añil | tinte anudado Bai de Dali (扎染) | navegación, tono 1 |
| `--jade` | `#3E8A6E` jade | jade y té de Yunnan | correcto, tono 2 |
| `--saffron` | `#D9A441` azafrán | banderas de oración de Shangri‑La | sellos, avisos, tono 3 |
| `--paper` | `#F6F1E7` papel | — | fondo claro |
| `--ink` | `#1F1D1A` tinta | — | texto |

Modo oscuro: papel → `#171513`, tinta → `#EEEAE3`, colores algo más claros (mismos tokens). Colores de tono opcionales (para quien quiera ver el tono en color).

### Tipografía
- **Hanzi**: Noto Sans SC (autoalojada, subconjunto de caracteres del curso para que pese poco). Grande: 28–48 px en ejercicios.
- **Pinyin**: una sans con buenos diacríticos (Inter o Atkinson Hyperlegible), 0,6× el tamaño del hanzi.
- **Interfaz**: la misma sans. Títulos de misión con una caligrafía de rotulador solo como decoración.

### Ilustración (prompt base para Nano Banana)
> *Editorial travel‑journal illustration, gouache and ink texture on warm paper, limited palette of terracotta, indigo, jade and saffron, adult and warm tone, subtle humor, expressive but not cartoonish faces, no chibi, no anime, no text, no letters, no signs with writing, 4:3.*

Reglas:
- **Sin texto en las imágenes** (los carteles los pinta la app encima).
- Personajes siempre a partir de su **hoja de personaje** como referencia.
- Lugares reales reconocibles pero no fotográficos: aeropuerto de Kunming, calles de Dali, casco antiguo de Lijiang, Shangri‑La.
- Representación respetuosa de las minorías (Bai, Naxi, tibetanos): ropa y contextos actuales, nada de disfraces folclóricos para hacer gracia.

## 2. Voz y textos de la interfaz (castellano)

- Cercana, con ironía suave, frases cortas. Tuteo.
- El error es información: “Casi. Has dicho *mài* (vender). Para comprar es *mǎi*: baja y sube.” Nunca “¡Incorrecto!”.
- Sin culpa: nada de “¡Has perdido tu racha!”, “Te echamos de menos 😢”. Al volver: “Hola de nuevo. Tres repasos rápidos y seguimos donde lo dejaste.”
- Celebración sobria: “Sello conseguido: **Taxi resuelto**. Ya puedes ir del aeropuerto al hotel sin enseñar el móvil.”
- Pantallas de espera y errores técnicos: las presenta **猫老板** (el jefe gato).

## 3. Personajes

| id | Nombre | Dónde | Papel | Su gracia | Voz |
|---|---|---|---|---|---|
| `wang` | **王师傅** Wáng shīfu | Kunming | Conductor de DiDi | Habla rapidísimo, opina de todo (fútbol, el tráfico, tu peso) y siempre dice “马上到！” cuando faltan 20 minutos | `cv3_hombre`, rápido |
| `zhou` | **小周** Xiǎo Zhōu | Kunming | Recepcionista del hotel | Eficiente y amable, te habla un poco más despacio cuando ve que no entiendes; muy fan de las fotos de Barcelona | `cv3_mujer` |
| `li` | **李阿姨** Lǐ āyí | Kunming | Dueña de un local de 米线 | Cree que estáis demasiado delgados; siempre os pone más; “吃饱了吗？” | `cv3_mujer`, firme |
| `yang` | **小杨** Xiǎo Yáng | Dali | Chico Bai, lleva un 客栈 | Relajado, quiere ser influencer, os pide fotos y reseñas | `cv3_hombre` |
| `he` | **和老师** Hé lǎoshī | Lijiang | Guía naxi jubilado | Paciente, cuenta historias del casco antiguo, corrige con cariño | `cv3_hombre`, lento |
| `zhaxi` | **扎西** Zhāxī | Shangri‑La | Guía tibetano | Tranquilo, se preocupa por la altura: “慢慢走，喝水！” | `cv3_hombre` |
| `boss` | **猫老板** Māo lǎobǎn | Todas | El gato del guesthouse | Aparece en cargas, errores y descansos; no habla, opina con la mirada | — |

Vosotros sois los protagonistas sin cara (vista en primera persona): ni avatar ni nombre chino obligatorio (opcional: elegir uno en la etapa 8).

> Nota: casi todos los personajes son hombres → **la voz masculina de CosyVoice3 es prioritaria** antes de la etapa 1 (王师傅 es el jefe final).

## 4. Componentes clave de la interfaz
- **Tarjeta de frase**: hanzi grande, pinyin, traducción plegable, botón de audio (normal / lento).
- **Mapa**: ruta Kunming → Dali → Lijiang → Shangri‑La dibujada a mano; cada parada con sus misiones y sellos.
- **Pasaporte**: páginas con sellos de misiones y ciudades.
- **Semana**: 7 casillas, objetivo configurable.
- **Modo viaje**: buscador de frases aprendidas, “enseñar a un local” (pantalla completa con hanzi enorme y botón de audio), tarjeta de dirección del hotel.
