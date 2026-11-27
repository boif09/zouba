// Números a hanzi según contexto (Node y navegador).
const D = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

// Entero < 10000. leading: es el comienzo del número (permite "十五" y "两百").
function below10k(n, leading) {
  let out = '', zero = false;
  for (const [p, unit] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']]) {
    const d = Math.floor(n / p) % 10;
    if (d === 0) { if (out) zero = true; continue; }
    if (zero) { out += '零'; zero = false; }
    if (p === 10 && d === 1 && !out && leading) out += '十';
    else if (d === 2 && !out && leading && p >= 100) out += '两' + unit;
    else out += D[d] + unit;
  }
  return out;
}

// Coeficiente delante de 万/亿: 2 -> 两
const head = (n) => (n === 2 ? '两' : cn(n, true));

function cn(n, leading = true) {
  if (n === 0) return '零';
  if (n >= 1e8) {
    const rem = n % 1e8;
    return head(Math.floor(n / 1e8)) + '亿' + (rem === 0 ? '' : (rem < 1e7 ? '零' : '') + cn(rem, false));
  }
  if (n >= 1e4) {
    const rem = n % 1e4;
    return head(Math.floor(n / 1e4)) + '万' + (rem === 0 ? '' : (rem < 1000 ? '零' : '') + below10k(rem, false));
  }
  return below10k(n, leading);
}

const count = (n) => (n === 2 ? '两' : cn(n));

function byDigit(v, oneAsYao) {
  return String(v).replace(/\D/g, '').split('').map((c) => (c === '1' && oneAsYao ? '幺' : D[Number(c)])).join('');
}

function price(v) {
  const jiao = Math.round(Number(v) * 10);
  const yuan = Math.floor(jiao / 10), j = jiao % 10;
  if (yuan === 0) return j === 0 ? '零块' : D[j] + '毛';
  return count(yuan) + '块' + (j ? D[j] : '');
}

function time(v) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v).trim());
  if (!m) throw new Error('Hora no válida: ' + v);
  const h = Number(m[1]), min = Number(m[2]);
  const prefix = h < 6 ? '凌晨' : h < 12 ? '早上' : h === 12 ? '中午' : h < 19 ? '下午' : '晚上';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  let out = prefix + count(h12) + '点';
  if (min === 30) out += '半';
  else if (min > 0) out += (min < 10 ? '零' : '') + cn(min);
  return out;
}

/** Convierte un valor a hanzi. context: number | count | price | phone | room | time | year. */
export function toHanzi(value, context = 'number') {
  switch (context) {
    case 'number': return cn(Number(value));
    case 'count': return count(Number(value));
    case 'price': return price(value);
    case 'phone':
    case 'room': return byDigit(value, true);
    case 'time': return time(value);
    case 'year': return byDigit(value, false) + '年';
    default: throw new Error('Contexto desconocido: ' + context);
  }
}
