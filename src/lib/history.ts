/** A tiny command-pattern undo / redo stack shared by painting and placement. */
export interface Command {
  label: string;
  undo: () => void;
  redo: () => void;
}

const LIMIT = 40;
const past: Command[] = [];
const future: Command[] = [];
let listener: ((canUndo: boolean, canRedo: boolean) => void) | null = null;

function emit() {
  listener?.(past.length > 0, future.length > 0);
}

export const history = {
  onChange(fn: (canUndo: boolean, canRedo: boolean) => void) {
    listener = fn;
    emit();
  },
  push(cmd: Command) {
    past.push(cmd);
    if (past.length > LIMIT) past.shift();
    future.length = 0;
    emit();
  },
  undo(): string | null {
    const c = past.pop();
    if (!c) return null;
    c.undo();
    future.push(c);
    emit();
    return c.label;
  },
  redo(): string | null {
    const c = future.pop();
    if (!c) return null;
    c.redo();
    past.push(c);
    emit();
    return c.label;
  },
  clear() {
    past.length = 0;
    future.length = 0;
    emit();
  },
};
