/* Holds the student's state, saves every change, and keeps one step of undo for removals.
   `disk` is the only part that knows where things are kept: this browser for now, an account later. */
import { useSyncExternalStore } from 'react';
import { blank, revive } from '../core/model.js';
const KEY = 'acedit.v2';
export const browserDisk = {
  read: () => localStorage.getItem(KEY),
  write: s => localStorage.setItem(KEY, JSON.stringify(s)),
  watch: f => addEventListener('storage', e => { if (e.key === KEY) f(e.newValue); }),
};
export function createStore(disk) {
  let state = blank(), problem = null, undo = null; const subs = new Set();
  try { state = revive(disk.read()); } catch (e) { problem = { kind: 'read', message: e.message }; }
  let snap = { state, problem, undo };
  const tell = () => { snap = { state, problem, undo }; subs.forEach(f => f()); };
  const save = () => {
    // never write over something we could not read
    if (problem?.kind === 'read') return;
    try { disk.write(state); problem = null; } catch (e) { problem = { kind: 'write', message: e.message }; }
  };
  disk.watch?.(raw => { try { state = revive(raw); undo = null; tell(); } catch { /* the other tab is mid-write or newer; keep ours */ } });
  return {
    get: () => state,
    snapshot: () => snap,
    subscribe: f => { subs.add(f); return () => subs.delete(f); },
    set(next, { undoLabel } = {}) {
      const n = typeof next === 'function' ? next(state) : next; if (n === state) return;
      undo = undoLabel ? { label: undoLabel, state } : null; state = n; save(); tell();
    },
    undo() { if (undo) { state = undo.state; undo = null; save(); tell(); } },
    forgetUndo() { if (undo) { undo = null; tell(); } },
    startOver() { problem = null; undo = null; state = blank(); save(); tell(); },
  };
}
export const useStore = store => useSyncExternalStore(store.subscribe, store.snapshot);
