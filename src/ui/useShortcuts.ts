import { useEffect } from 'react';
import { isTyping } from '../controls/input';
import { audio } from '../lib/audio';
import { cancelCarry, removeObject, rotateObject } from '../systems/PlacementSystem';
import { getState, PAINT_TOOLS, setMode } from '../store/useAtelierStore';
import { doRedo, doUndo, selectTool, toggleDock, TOOLS } from './ToolDock';

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = getState();
      if (s.phase !== 'studio') return;
      if (isTyping()) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
        return;
      }
      if (mod && e.code === 'KeyY') {
        e.preventDefault();
        doRedo();
        return;
      }
      if (mod) return;
      if (e.code === 'Escape') {
        if (s.carryingId) cancelCarry();
        else if (s.modal) s.set({ modal: null });
        else if (s.selectedSurface) s.set({ selectedSurface: null });
        else if (s.focus) s.set({ focus: false });
        else if (s.dockOpen) s.set({ dockOpen: false });
        else if (s.selectedId) s.set({ selectedId: null });
        return;
      }
      if (s.modal) return;
      if (e.code === 'Tab') {
        e.preventDefault();
        if (s.focus) s.set({ focus: false });
        toggleDock();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setMode(s.mode === 'walk' ? 'paint' : 'walk');
        audio.tick('soft');
        return;
      }
      if (e.code === 'KeyE') {
        setMode(s.mode === 'furnish' ? 'walk' : 'furnish');
        audio.tick('soft');
        return;
      }
      if (e.code === 'KeyF') {
        s.set({ focus: !s.focus, dockOpen: false });
        audio.tick('soft');
        return;
      }
      if (e.code === 'KeyM') {
        audio.setMuted(!s.muted);
        s.set({ muted: !s.muted });
        return;
      }
      const digit = /^Digit([0-9])$/.exec(e.code);
      if (digit) {
        const n = parseInt(digit[1], 10);
        const t = TOOLS[n - 1];
        if (t) selectTool(t.id);
        else if (n === 0) selectTool('move');
        return;
      }
      if (e.code === 'KeyR' || e.code === 'KeyQ') {
        const dir = e.code === 'KeyR' ? 1 : -1;
        if (s.tool === 'place' || s.carryingId) {
          s.set({ placeRotation: (s.placeRotation + dir * 15 + 360) % 360 });
          audio.tick('soft');
        } else if (s.selectedId && s.mode === 'furnish') rotateObject(s.selectedId, dir as 1 | -1);
        return;
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && s.selectedId && s.mode === 'furnish') {
        removeObject(s.selectedId);
        audio.tick('soft');
        return;
      }
      if ((e.code === 'BracketLeft' || e.code === 'BracketRight') && PAINT_TOOLS.includes(s.tool)) {
        const k = e.code === 'BracketRight' ? 1.12 : 1 / 1.12;
        s.set({ brushSize: Math.min(0.6, Math.max(0.03, s.brushSize * k)) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
