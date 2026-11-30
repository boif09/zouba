# Ilustrar caracteres con Nano Banana (prueba: 人, 木, 休)

La idea, como en el método Chineasy: **el dibujo es el propio carácter**. Los trazos de 木 son el tronco, las ramas y las raíces; los de 人, las piernas de alguien que camina. Nano Banana no puede inventarse los trazos (los dibuja mal), así que le damos el carácter real y le pedimos que lo convierta en dibujo **sin moverlo**.

## Cómo hacerlo

1. Abre un **chat nuevo** en Gemini con Nano Banana.
2. **Sube la plantilla** del carácter (carpeta `content/img/plantillas/`, la versión sin `-trazos`: `ren.png`, `mu.png`, `xiu.png`) y pega su prompt en el mismo mensaje.
3. Haz los tres **en el mismo chat y en orden** (人 → 木 → 休). Así mantiene el estilo y el viajero de la mochila roja, que será tu personaje en toda la app.
4. Si sale mal, pide la corrección en el mismo chat (ver «Arreglos rápidos»).
5. Pásame las tres imágenes con su nombre: `ren.png`, `mu.png` y `xiu.png`.

Las plantillas `-trazos.png` no se suben: son para la app, que pondrá el carácter exacto encima del dibujo e irá desvaneciendo el dibujo con los días.

---

### 1 · 人 (persona): sube `ren.png`

```
Turn this Chinese character into an illustration, keeping it fully visible. The dark strokes in the image ARE the drawing: do not move, redraw, resize or remove any stroke; keep each stroke in exactly the same place, with the same shape and thickness. Only change their texture into loose dark ink brush strokes.

The character means "person". Make it a traveler walking, seen from the side: the left stroke is the traveler's back and back leg, the right stroke is the front leg stepping forward. Add only a small head just above where the two strokes meet, a hint of arms, and a small red backpack. The figure must still read clearly as the character.

Style: loose ink brush and watercolor on warm cream paper with visible paper texture, muted Yunnan palette (lacquer red accent, soft terrace green, ochre ground wash), lots of empty space, minimal. Square 1:1, same framing as the input. No text, no letters, no extra characters, no signature, no frame.
```

### 2 · 木 (árbol): sube `mu.png`

```
Same style and same rules as before. This new character means "tree". Keep every stroke exactly in place, with the same shape and thickness; only give them an ink brush texture.

The vertical stroke is the trunk, the horizontal stroke is the main branches, and the two diagonal strokes that start where the lines cross and sweep down to each side are big roots spreading out over the ground. Add a soft green watercolor wash of leaves around the top of the trunk and the branches (behind the strokes, never covering them), and a thin ochre ground wash at the height where the roots end. The tree must still read clearly as the character.

Square 1:1, same framing as the input. No text, no letters, no extra characters.
```

### 3 · 休 (descansar): sube `xiu.png`

```
Same style and same rules as before. This character means "to rest". It is made of two parts: on the left, the narrow form of "person"; on the right, "tree". Keep every stroke exactly in place, with the same shape and thickness; only give them an ink brush texture.

Left part: the same traveler with the red backpack, standing and leaning back against the tree, tired and relaxed, eyes closed. The short slanted stroke at the top left is the traveler's head and shoulders tilted back; the long vertical stroke is the body. Right part: the same tree as before (trunk, branches, roots) with its green leaf wash. The traveler's body touches the tree. Both parts must still read clearly as the character.

Square 1:1, same framing as the input. No text, no letters, no extra characters.
```

---

## Arreglos rápidos (pegar en el mismo chat)

- Si **ha movido o cambiado trazos**: `The strokes changed. Start again from the uploaded image: keep the black strokes pixel-exact in position and shape, and only add the illustration around them.`
- Si **el carácter ya no se reconoce**: `The character is no longer readable. Make the strokes darker and more dominant, and the added details lighter and smaller.`
- Si **ha añadido texto o caracteres**: `Same image, but remove all text, letters and extra characters.`
- Si **ha recargado demasiado la escena**: `Simpler: remove the background details, keep only the character-drawing, the leaf wash and the ground line.`

## Qué mirar

1. **Tapando el dibujo con la mano, ¿sigue siendo exactamente el carácter?** Es lo más importante.
2. **Viéndolo pequeño en el móvil, ¿se ve la persona o el árbol al instante?**
3. **¿El viajero y el estilo se repiten en las tres?**
