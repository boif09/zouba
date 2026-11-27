# Zǒu ba · Diseño detallado

> Fase: diseño (27/11/2026). Nada implementado todavía salvo las pruebas técnicas de `spike/`. Base: [análisis](../analisis-app-chino.md).

| Documento | Contenido |
|---|---|
| [01 · Contenido](01-contenido.md) | Esquema de unidades, habilidades, misiones, escenas, diálogos ramificados, conceptos, pinyin forzado para TTS, validación |
| [02 · Datos y API](02-datos-y-api.md) | Estructura del proyecto, tablas SQLite, `review_log` como fuente de verdad, endpoints |
| [03 · Cliente PWA](03-cliente-pwa.md) | Módulos, contrato de ejercicio, catálogo MVP, planificador de sesión, motivación, offline y Authelia |
| [04 · Pipeline de contenido](04-pipeline-contenido.md) | Redactar → validar → revisar (Codex) → audio (CosyVoice) → imágenes (Gemini) → publicar; ciclo de refresco |
| [05 · Estilo y personajes](05-estilo-y-personajes.md) | Cuaderno de viaje, paleta de Yunnan, tipografía, prompt base de ilustración, tono de los textos, reparto |
| [06 · Revisión y alcance del MVP](06-revision-y-alcance-mvp.md) | Hallazgos de la revisión de Codex, decisiones tomadas y qué entra en la primera versión |

## Contenido escrito

| Archivo | Qué hay |
|---|---|
| [content/src/etapa-0.json](../../content/src/etapa-0.json) | **El vuelo**: sonidos, cortesía, reparación, números. 40 unidades, 4 misiones, 3 escenas, diálogo final con 李阿姨 |
| [content/src/etapa-1.json](../../content/src/etapa-1.json) | **Llegada a Kunming**: aeropuerto y tienda, DiDi con 王师傅, check‑in con 小周. 63 unidades, 3 misiones, 3 escenas, 3 diálogos |
| [content/src/sounds.json](../../content/src/sounds.json) | Tonos, 20 pares de tonos con palabras útiles, 11 pares mínimos, grupos de iniciales difíciles |
| [content/src/concepts.json](../../content/src/concepts.json) | Conceptos para corregir respuestas abiertas en los diálogos |
| [content/src/characters.json](../../content/src/characters.json) | Reparto |
| [content/src/polyphones.json](../../content/src/polyphones.json) | Lecturas por defecto de caracteres polifónicos (para forzar pinyin en el TTS) |

## Decisiones clave

1. **El contenido es datos** (JSON en el repo), no tablas: se versiona, se revisa en git y se publica como estático.
2. **`review_log` es la fuente de verdad** del aprendizaje; el estado FSRS es una caché que el servidor puede reconstruir.
3. **Coste 0**: audio pregenerado con CosyVoice3 en el PC; IA en vivo solo opcional (Gemini gratis) con respaldo local.
4. **Corrección por conceptos sobre pinyin sin tonos**, con el error de tono informado aparte (sin castigar).
5. **Convenciones de repartos-app** para todo lo técnico (Authelia, outbox, migraciones, despliegue).

## Pendiente antes de implementar
- ~~Integrar la revisión de Codex~~ → hecho, ver [06](06-revision-y-alcance-mvp.md).
- 3 dudas de uso real para el conocido nativo (en [06 §1b](06-revision-y-alcance-mvp.md#1b-revisión-del-contenido-en-chino-codex)).
- Probar la **voz masculina** con CosyVoice3 (no bloquea el MVP).
- Prueba Android de tu pareja.
- Hojas de personaje y primeras imágenes (prompts en el pipeline).
