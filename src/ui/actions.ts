import { audio } from '../lib/audio';
import { IS_TOUCH } from '../lib/device';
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
  // phones: ~3× the screen, which keeps the GPU within budget
  const w = IS_TOUCH ? Math.min(2160, Math.round(window.innerWidth * 3)) : Math.min(3840, Math.max(1920, Math.round(window.innerWidth * 2)));
  s.notify('Developing your image…');
  const blob = await captureView(w, 'image/png');
  if (!blob) {
    s.notify('The image could not be saved');
    return;
  }
  const name = `atelier-${stamp()}.png`;
  // on phones, offer the share sheet (save to Photos, send, …) when available
  if (IS_TOUCH && typeof navigator.canShare === 'function') {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Atelier' });
        audio.tick('select');
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        // fall through to a normal download
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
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
