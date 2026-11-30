// Se carga sin defer para aplicar el tema antes de pintar (evita parpadeo).
// Siempre claro salvo que se elija «Oscuro» en Ajustes (el modo del sistema no se sigue: la app es de colores).
(function () {
  let mode = 'light';
  try { mode = localStorage.getItem('zouba.theme') === 'dark' ? 'dark' : 'light'; } catch { /* almacenamiento no disponible */ }
  if (mode === 'dark') document.documentElement.dataset.theme = 'dark';
})();
