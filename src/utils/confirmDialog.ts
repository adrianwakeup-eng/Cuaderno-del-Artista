export interface ConfirmDialogOptions {
  title: string;
  message: string;
  itemName?: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
}

export interface ConfirmDialogRequest {
  id: number;
  options: ConfirmDialogOptions;
  resolve: (confirmed: boolean) => void;
}

type ConfirmListener = (request: ConfirmDialogRequest | null) => void;

let nextRequestId = 1;
let activeRequest: ConfirmDialogRequest | null = null;
const pendingQueue: ConfirmDialogRequest[] = [];
const listeners = new Set<ConfirmListener>();

function notifyListeners() {
  listeners.forEach((listener) => listener(activeRequest));
}

function advanceQueue() {
  if (activeRequest || pendingQueue.length === 0) return;
  activeRequest = pendingQueue.shift() ?? null;
  notifyListeners();
}

export function subscribeConfirmDialog(listener: ConfirmListener): () => void {
  listeners.add(listener);
  listener(activeRequest);
  return () => {
    listeners.delete(listener);
  };
}

export function resolveActiveConfirmDialog(confirmed: boolean) {
  if (!activeRequest) return;
  const current = activeRequest;
  activeRequest = null;
  notifyListeners();
  current.resolve(confirmed);
  advanceQueue();
}

/**
 * Opens the app-wide atelier confirmation modal and resolves to `true`
 * only when the user explicitly confirms the destructive action.
 * If a confirmation dialog is already open, ignores re-entrant triggers
 * so accidental double-clicks or repeated Delete keypresses never stack.
 */
export function requestConfirm(options: ConfirmDialogOptions): Promise<boolean> {
  if (activeRequest) {
    return Promise.resolve(false);
  }
  if (listeners.size === 0) {
    const fallbackText = options.itemName
      ? `${options.title}\n\n${options.itemName}\n${options.message}`
      : `${options.title}\n\n${options.message}`;
    return Promise.resolve(window.confirm(fallbackText));
  }

  return new Promise<boolean>((resolve) => {
    pendingQueue.push({
      id: nextRequestId++,
      options,
      resolve,
    });
    advanceQueue();
  });
}
