// Se carga sin defer para aplicar el tema antes de pintar (evita parpadeo). auto | light | dark
(function () {
  let mode = 'auto';
  try { mode = localStorage.getItem('zouba.theme') || 'auto'; } catch { /* almacenamiento no disponible */ }
  if (mode === 'light' || mode === 'dark') document.documentElement.dataset.theme = mode;
})();
