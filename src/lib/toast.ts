import { useSyncExternalStore } from 'react';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  action?: ToastAction;
}

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let lifetime = 0;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** One toast at a time; a new one replaces the old. Toasts with an action stay longer. */
export function showToast(message: string, action?: ToastAction, ms = action ? 8000 : 4000) {
  clearTimeout(timer);
  current = { id: ++seq, message, action };
  lifetime = ms;
  timer = setTimeout(dismissToast, ms);
  emit();
}

export function dismissToast() {
  clearTimeout(timer);
  current = null;
  emit();
}

/** Pauses the countdown while the toast is hovered or focused, so Undo can't slip away. */
export function holdToast() {
  clearTimeout(timer);
}

export function releaseToast() {
  clearTimeout(timer);
  if (current) timer = setTimeout(dismissToast, Math.min(lifetime, 3000));
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
    () => null,
  );
}
