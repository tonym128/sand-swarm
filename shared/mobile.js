// Shared phone / tablet helpers for the four Sand Swarm entries.
//
// - Marks <html> with `touch-ui` once the device is a touch device (coarse
//   pointer) or the first touch lands, so each game's CSS can show touch-only
//   help text.
// - Adds a big hold-to-Surge button that is only shown while a match is
//   being played on a touch device. One finger steers on the arena; the
//   other thumb holds SURGE.
// - Shows a short "turn sideways" hint when a match starts in portrait.
//
// Desktop play is unchanged: nothing here shows without a touch.

export function isTouchDevice() {
  return (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0
  );
}

/**
 * @param {object} opts
 * @param {() => boolean} opts.isPlaying  true while a match is live (not menu / paused / ended)
 * @param {(held: boolean) => void} opts.onSurge  called when the Surge button is pressed / released
 * @param {string} [opts.accent]  button colour, to match each game's palette
 * @param {string} [opts.label]
 */
export function setupMobile({ isPlaying, onSurge, accent = '#f8c23e', label = 'SURGE' }) {
  const root = document.documentElement;
  const markTouch = () => root.classList.add('touch-ui');
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) markTouch();
  window.addEventListener('touchstart', markTouch, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') markTouch();
  }, { passive: true });

  // ---- Hold-to-Surge button ----
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mobile-surge-btn';
  btn.textContent = label;
  btn.setAttribute('aria-label', 'Hold to Surge');
  btn.style.setProperty('--surge-accent', accent);
  document.body.appendChild(btn);

  let held = false;
  const activePointers = new Set();
  const setHeld = (v) => {
    if (held === v) return;
    held = v;
    btn.classList.toggle('held', v);
    try { onSurge(v); } catch (err) { console.error(err); }
  };

  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    activePointers.add(e.pointerId);
    try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    setHeld(true);
  });
  const release = (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) setHeld(false);
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // Stop the compatibility click from reaching anything else.
  btn.addEventListener('click', (e) => e.preventDefault());

  // ---- Portrait hint ----
  const hint = document.createElement('div');
  hint.className = 'mobile-rotate-hint';
  hint.textContent = 'Turn your phone sideways for a bigger arena';
  document.body.appendChild(hint);
  let hintTimer = 0;

  // ---- Follow the game's state ----
  let wasPlaying = false;
  const tick = () => {
    let playing = false;
    try { playing = Boolean(isPlaying()); } catch (_) { playing = false; }
    btn.classList.toggle('visible', playing);
    if (!playing) {
      if (held) {
        activePointers.clear();
        setHeld(false);
      }
      hint.classList.remove('show');
    } else if (!wasPlaying) {
      hint.classList.add('show');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => hint.classList.remove('show'), 4500);
    }
    wasPlaying = playing;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  return {
    get held() { return held; },
    button: btn,
  };
}
