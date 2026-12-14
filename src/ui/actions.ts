import { audio } from '../lib/audio';
import { captureView } from '../scene/Scene';
import { getState } from '../store/useAtelierStore';

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Save a high-resolution PNG of the current first-person view. */
export async function exportImage() {
  const s = getState();
  if (s.exporting) return;
  const w = Math.min(3840, Math.max(1920, Math.round(window.innerWidth * 2)));
  s.notify('Developing your image…');
  const blob = await captureView(w, 'image/png');
  if (!blob) {
    s.notify('The image could not be saved');
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `atelier-${stamp()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  audio.tick('select');
  s.notify('Image saved to your downloads');
}

export function captureThumb() {
  return captureView(560, 'image/jpeg');
}
