"use client";

let contexto: AudioContext | null = null;

/**
 * Pitido corto + vibración al escanear: agudo si se agregó, grave si no se
 * reconoció. Así se sabe sin mirar la pantalla.
 */
export function avisoEscaneo(ok: boolean) {
  try {
    // Chrome solo deja vibrar después del primer toque en la página.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ok ? 40 : [60, 60, 60]);
  } catch {}
  try {
    contexto ??= new AudioContext();
    const osc = contexto.createOscillator();
    const vol = contexto.createGain();
    osc.frequency.value = ok ? 1250 : 320;
    vol.gain.value = 0.08;
    osc.connect(vol).connect(contexto.destination);
    const t = contexto.currentTime;
    osc.start(t);
    osc.stop(t + (ok ? 0.08 : 0.25));
  } catch {}
}
