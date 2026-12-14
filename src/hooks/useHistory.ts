import { useCallback, useRef, useState } from 'react';

interface Stacks<E> {
  past: E[];
  future: E[];
}

/**
 * Undo / redo stacks, kept separately for each key (one per room).
 * Entries are opaque here; the caller decides how to apply them.
 */
export function useHistory<E>(limit = 40) {
  const stacks = useRef(new Map<string, Stacks<E>>());
  const [key, setKeyState] = useState('default');
  const keyRef = useRef(key);
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const current = useCallback((): Stacks<E> => {
    let s = stacks.current.get(keyRef.current);
    if (!s) {
      s = { past: [], future: [] };
      stacks.current.set(keyRef.current, s);
    }
    return s;
  }, []);

  const push = useCallback(
    (entry: E) => {
      const s = current();
      s.past.push(entry);
      if (s.past.length > limit) s.past.shift();
      s.future = [];
      bump();
    },
    [current, limit],
  );

  const undo = useCallback((): E | undefined => {
    const s = current();
    const e = s.past.pop();
    if (e) s.future.push(e);
    bump();
    return e;
  }, [current]);

  const redo = useCallback((): E | undefined => {
    const s = current();
    const e = s.future.pop();
    if (e) s.past.push(e);
    bump();
    return e;
  }, [current]);

  const setKey = useCallback((k: string) => {
    keyRef.current = k;
    setKeyState(k);
  }, []);

  const resetAll = useCallback(() => {
    stacks.current.clear();
    bump();
  }, []);

  const s = stacks.current.get(key);
  return {
    push,
    undo,
    redo,
    setKey,
    resetAll,
    canUndo: !!s && s.past.length > 0,
    canRedo: !!s && s.future.length > 0,
  };
}
