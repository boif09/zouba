// Orden de los ejercicios de una sesión (docs/design/07 §2). Puro: sin DOM.
// primeros recuerdos → resto (calentamiento y repasos) con los encuentros nuevos repartidos →
// cada eco al menos `gap` ejercicios después de su encuentro → cola (diálogo final).
export const ECHO_GAP = 4;

/**
 * @param {object} p
 * @param {Array} p.firsts      ejercicios de «¿te acuerdas de ayer?»
 * @param {Array} p.rest        calentamiento y repasos, ya en orden
 * @param {Array} p.encounters  unidades nuevas
 * @param {Array} p.fillers     ejercicios de relleno (oído) si no hay con qué separar
 * @param {Array} p.tail        lo que va al final (diálogo)
 * @param {(unit) => Array} p.encounter  ejercicio de encuentro para una unidad
 * @param {(unit) => Array} p.echo       ejercicio de eco para una unidad
 */
export function interleave({ firsts = [], rest = [], encounters = [], fillers = [], tail = [], encounter, echo, gap = ECHO_GAP }) {
  const out = [...firsts];
  const pending = []; // { unit, at }
  const push = (item) => {
    out.push(item);
    while (pending.length && out.length - pending[0].at - 1 >= gap) out.push(echo(pending.shift().unit));
  };
  // Encuentros pronto y repartidos, dejando al final hueco suficiente para el último eco.
  const every = encounters.length ? Math.max(1, Math.floor((rest.length - gap + 1) / encounters.length)) : 0;
  let r = 0;
  for (const unit of encounters) {
    for (let k = 0; k < every && r < rest.length; k++) push(rest[r++]);
    push(encounter(unit));
    pending.push({ unit, at: out.length - 1 });
  }
  while (r < rest.length) push(rest[r++]);
  const spare = [...fillers];
  // Sin relleno suficiente, el eco se omite: preguntar justo después de enseñar no sirve (el día 1 sigue).
  while (pending.length) {
    if (out.length - pending[0].at - 1 >= gap) out.push(echo(pending.shift().unit));
    else if (spare.length) push(spare.pop());
    else pending.shift();
  }
  out.push(...tail);
  return out;
}
