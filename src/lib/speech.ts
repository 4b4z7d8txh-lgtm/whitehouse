// Optional read-aloud using the browser's built-in Web Speech API (works offline
// with the device's own voices; nothing is sent anywhere by this app).
let enabled = false;

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function setSpeechEnabled(on: boolean) {
  enabled = on;
  if (!on && speechSupported()) window.speechSynthesis.cancel();
}

export function speak(text: string) {
  if (!enabled || !speechSupported() || !text) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.pitch = 1.1;
    synth.speak(u);
  } catch {
    /* speaking is a nice-to-have */
  }
}
