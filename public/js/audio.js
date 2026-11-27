// Audio: archivos pregenerados (CosyVoice) con respaldo en la voz china del sistema,
// y reconocimiento de voz zh-CN del navegador (probado en Chrome Android, docs/analisis §16).
let current = null;
let zhVoice = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const voices = speechSynthesis.getVoices().filter((v) => /^(zh|cmn)/i.test(v.lang));
  zhVoice = voices.find((v) => /CN/i.test(v.lang) && /Hans|CN/i.test(v.lang)) || voices[0] || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speakSystem(text, rate = 1) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (zhVoice) u.voice = zhVoice;
    u.lang = zhVoice?.lang || 'zh-CN';
    u.rate = rate;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
  });
}

export function stopAudio() {
  if (current) {
    current.pause();
    current = null;
  }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

// item: { audio: { normal, slow? }, zh } — reproduce el archivo; si falta o falla, la voz del sistema.
export async function play(item, { slow = false } = {}) {
  stopAudio();
  const src = slow ? item.audio?.slow || item.audio?.normal : item.audio?.normal;
  if (src) {
    try {
      const audio = new Audio(src);
      current = audio;
      await new Promise((resolve, reject) => {
        audio.onended = resolve;
        audio.onerror = reject;
        audio.play().catch(reject);
      });
      return true;
    } catch {
      /* archivo aún no generado o sin conexión: usamos la voz del sistema */
    }
  }
  return speakSystem(item.zh, slow ? 0.7 : 1);
}

export const canListen = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

// Escucha una frase en chino. Devuelve { text, alternatives[] } o null si no se reconoció nada.
export function listen({ timeoutMs = 8000 } = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return Promise.reject(new Error('Este navegador no reconoce voz'));
  stopAudio();
  return new Promise((resolve, reject) => {
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    let settled = false;
    const finish = (value, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { rec.stop(); } catch { /* ya parado */ }
      error ? reject(error) : resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    rec.onresult = (e) => {
      const res = e.results[0];
      const alternatives = Array.from(res).map((a) => a.transcript.trim()).filter(Boolean);
      finish(alternatives.length ? { text: alternatives[0], alternatives } : null);
    };
    rec.onerror = (e) => finish(null, e.error === 'no-speech' || e.error === 'aborted' ? null : new Error(e.error));
    rec.onend = () => finish(null);
    try {
      rec.start();
    } catch (error) {
      finish(null, error);
    }
  });
}
