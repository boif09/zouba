# Prueba de estilo con Nano Banana (6 imágenes)

Objetivo: ver cómo resuelve Nano Banana cada dirección visual **antes** de decidir. Son las mismas dos imágenes en los tres estilos: el dibujo mnemotécnico de **休** (persona + árbol = descansar) y el personaje **李阿姨**.

## Cómo hacerlo

1. En la app de Gemini, elige el modelo de imágenes (Nano Banana) y abre **un chat nuevo por estilo**. Así cada estilo no se contamina con el anterior.
2. Pega el prompt 1 de ese estilo. Cuando salga, pega el prompt 2 en el mismo chat, para que mantenga el estilo.
3. Si alguna sale con letras o caracteres chinos dibujados, pide: *"Same image, but remove all text and letters"*. Los caracteres los pone la app encima, con fuente real; dibujados por la IA suelen salir mal.
4. Descarga las 6 imágenes y pásamelas, con nombres tipo `A-xiu.png`, `A-li.png`, `B-xiu.png`…

Los prompts van en inglés porque los modelos de imagen suelen seguirlos con más precisión.

---

## A · Tinta y acuarela

**A1 · 休**
```
Square illustration, 1:1. Loose ink-brush and watercolor on warm cream paper with visible paper texture. A tired traveler leans with their back against a single tree at the end of a day of walking, eyes closed, relaxed. The composition must stay very simple and readable at small size: the person's body forms two clear strokes like an upside-down "V", the tree is a straight trunk with one horizontal branch and two branches angling down. Muted Yunnan palette: lacquer red accent, terrace green wash, ochre ground, dark brown-black ink lines. Lots of empty space around the subject. No text, no letters, no characters, no signature, no frame.
```

**A2 · 李阿姨**
```
Same style and palette as the previous image. Character sheet of "Auntie Li", a warm and chatty woman in her late 50s from Kunming, short practical haircut, reading glasses pushed up on her head, padded vest, a cloth shopping bag with vegetables. Friendly, slightly cheeky expression, not a caricature, respectful and realistic proportions. Three poses side by side: waving hello, laughing, pointing at something. Plain cream background. No text, no letters, no characters.
```

## B · Gráfica plana con espacio negativo

**B1 · 休**
```
Square illustration, 1:1. Bold flat graphic design, no outlines, no gradients, no texture, only 4 solid colors: deep teal background, warm orange, forest green, off-white. A person leaning against a tree to rest, drawn with extremely simple geometric shapes, so minimal that the person's silhouette reads as two strokes like an upside-down "V" and the tree as a vertical bar with a horizontal bar and two diagonal branches. Clever use of negative space, poster-like, modern. Original style, not imitating any specific illustrator. No text, no letters, no characters.
```

**B2 · 李阿姨**
```
Same flat graphic style and the same 4 colors as the previous image. Portrait of "Auntie Li", a cheerful woman in her late 50s from Kunming: short hair, reading glasses on her head, padded vest, shopping bag with vegetables. Built from simple geometric shapes, friendly and warm, not childish. Three poses side by side: waving, laughing, pointing. No text, no letters, no characters.
```

## C · Cómic / risograph

**C1 · 休**
```
Square illustration, 1:1. Risograph-printed comic panel: thick confident black ink outlines, two or three spot colors (fluorescent pink, cobalt blue, sunflower yellow) with slight misregistration and halftone dot shading, cream paper. A funny exhausted traveler leans against a tree after a long hike, eyes closed in relief, little sweat drops. Simple readable composition: the body forms two strokes like an upside-down "V", the tree a vertical trunk, one horizontal branch and two branches angling down. Humorous adult comic tone, not childish. No text, no letters, no speech bubbles, no characters.
```

**C2 · 李阿姨**
```
Same risograph comic style and colors as the previous image. Character sheet of "Auntie Li", an energetic, talkative woman in her late 50s from Kunming: short hair, reading glasses pushed up on her head, padded vest, shopping bag with leeks sticking out. Expressive, witty, a bit bossy but kind; adult comic style, not a caricature that mocks her. Three poses side by side: waving hello, laughing loudly, pointing firmly. No text, no letters, no speech bubbles.
```

---

## Qué mirar al comparar

- **¿Se lee el mnemónico al instante?** Viendo el dibujo pequeño, en el móvil, ¿piensas "persona + árbol"?
- **¿Mantiene el estilo entre imágenes?** Tendremos que generar ~50 por etapa y todas tienen que parecer de la misma mano.
- **¿Te apetece abrir la app para verlo?** Esto pesa tanto como lo anterior.
