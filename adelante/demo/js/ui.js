export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(text, ms = 3200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// Browser speech recognition. Chrome sends audio to Google for this; production installs use the
// self-hosted Whisper endpoint instead (see docs/SECURITY.md).
export function listen(lang, onText, onState) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { onState('unsupported'); return null; }
  const r = new SR();
  r.lang = lang === 'es' ? 'es-ES' : 'en-GB';
  r.interimResults = true;
  r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript).join(' '));
  r.onend = () => onState('idle');
  r.onerror = () => onState('error');
  r.start();
  onState('listening');
  return r;
}

// Applies widths after render, because the content security policy blocks inline style attributes.
export function applyBars(root) {
  root.querySelectorAll('[data-w]').forEach((el) => { el.style.width = Math.max(0, Math.min(100, Number(el.dataset.w))) + '%'; });
}
