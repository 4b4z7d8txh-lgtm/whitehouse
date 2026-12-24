import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './styles.css';
import App from './App';

// stop iOS Safari's page-zoom gesture from fighting pinch-to-resize
document.addEventListener('gesturestart', (e) => e.preventDefault());

/** If something breaks, say so on screen instead of showing a blank page. */
function showFailure(err: unknown) {
  if (document.getElementById('atelier-failure')) return;
  const msg = err instanceof Error ? err.message : String(err);
  if (/ResizeObserver|AbortError/.test(msg)) return; // harmless browser notices
  const box = document.createElement('div');
  box.id = 'atelier-failure';
  box.setAttribute('role', 'alert');
  box.style.cssText =
    'position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:100;padding:14px 16px;border-radius:12px;' +
    'background:#fff;color:#17191b;font:14px/1.5 "Hanken Grotesk Variable",system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)';
  box.innerHTML =
    '<strong>Atelier ran into a problem.</strong><br>Close the app fully and open it again. If this keeps happening, share this message:<br>' +
    '<code style="display:block;margin-top:6px;font-size:12px;color:#b0261d;word-break:break-word"></code>';
  box.querySelector('code')!.textContent = msg.slice(0, 300);
  document.body.appendChild(box);
}
window.addEventListener('error', (e) => showFailure(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => showFailure(e.reason));

createRoot(document.getElementById('root')!, { onUncaughtError: (e) => showFailure(e) }).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// installable, offline-capable app (production builds only)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
