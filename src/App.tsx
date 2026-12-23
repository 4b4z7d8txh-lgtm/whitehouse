import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { input, rig } from './controls/input';
import { loadAssets } from './lib/assets';
import { LITE } from './lib/device';
import { history } from './lib/history';
import { surfaces } from './lib/paint';
import { EYE, START } from './scene/plan';
import { Scene } from './scene/Scene';
import { aim } from './systems/Interaction';
import { restore, saveNow, startAutosave } from './systems/persistence';
import { useAtelier } from './store/useAtelierStore';
import { ObjectInspector } from './ui/ObjectInspector';
import { RoomFinder } from './ui/RoomFinder';
import { Onboarding } from './ui/Onboarding';
import { FocusHint, Gallery, Hud, ResetDialog, TitleScreen, Toast } from './ui/Overlays';
import { SurfacePanel } from './ui/SurfacePanel';
import { ToolDock } from './ui/ToolDock';
import { TopBar } from './ui/TopBar';
import { useShortcuts } from './ui/useShortcuts';

/** One fixed, balanced rendering setting; a little lighter on phones. */
const DPR: [number, number] = LITE ? [1, 1.5] : [1, 1.25];

export default function App() {
  const phase = useAtelier((s) => s.phase);
  const focus = useAtelier((s) => s.focus);
  const ready = useAtelier((s) => s.ready);
  const [restored, setRestored] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);

  useShortcuts();

  // the house is built once its materials and furniture have arrived
  useEffect(() => void loadAssets().then(() => setLoaded(true)), []);

  useEffect(() => {
    history.onChange((canUndo, canRedo) => useAtelier.getState().set({ canUndo, canRedo }));
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    if (new URLSearchParams(location.search).has('debug')) {
      (window as unknown as Record<string, unknown>).__atelier = { store: useAtelier, input, rig, surfaces, aim, history };
    }
    // any dialog frees the cursor so it can be used
    const unsub = useAtelier.subscribe((st, prev) => {
      if ((st.modal && !prev.modal) || (st.selectedId && !prev.selectedId && !st.carryingId) || (st.selectedSurface && st.selectedSurface !== prev.selectedSurface)) {
        if (document.pointerLockElement) document.exitPointerLock();
      }
    });
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch) useAtelier.getState().set({ touch: true, lockUnavailable: true });
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const restoring = useRef(false);
  useEffect(() => {
    if (!ready || restoring.current) return;
    restoring.current = true;
    void restore().then(() => setRestored(true));
  }, [ready]);

  useEffect(() => {
    if (!restored) return;
    return startAutosave();
  }, [restored]);

  return (
    <div className={`app phase-${phase}`}>
      {loaded && <Canvas
        className="scene"
        onCreated={({ gl }) => {
          // if the phone's graphics give out, keep the work and restart lighter
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            const s = useAtelier.getState();
            // reload at most once a minute, so a struggling phone can never get stuck reloading
            const last = Number(sessionStorage.getItem('atelier-reload') || 0);
            if (Date.now() - last < 60000) {
              s.notify('The graphics stopped. Close the app fully and open it again.');
              return;
            }
            sessionStorage.setItem('atelier-reload', String(Date.now()));
            s.notify('Graphics restarted to keep things smooth…');
            void saveNow().finally(() => setTimeout(() => location.reload(), 1200));
          });
        }}
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={DPR}
        frameloop={hidden ? 'never' : 'always'}
        camera={{ fov: 62, near: 0.05, far: 140, position: [START.x, START.y + EYE, START.z] }}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>}

      <div className={`ui ${focus ? 'hidden' : ''} ${phase === 'studio' ? 'live' : ''}`}>
        {phase !== 'title' && (
          <>
            <TopBar />
            <ToolDock />
            <ObjectInspector />
            <SurfacePanel />
            <Hud />
            <RoomFinder />
            <Onboarding />
            <Gallery />
            <ResetDialog />
          </>
        )}
        <Toast />
      </div>
      {/* a solid band under the status bar: iOS 26 blurs the top of the screen unless a fixed, solid bar sits there */}
      <div className="status-veil" aria-hidden />
      <FocusHint />
      <TitleScreen restored={restored} />
    </div>
  );
}
