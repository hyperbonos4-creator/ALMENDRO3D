const dialog = document.querySelector<HTMLDialogElement>('#modal')!;
const form = document.querySelector<HTMLFormElement>('#modal-form')!;
const titleEl = document.querySelector<HTMLElement>('#modal-title')!;
const bodyEl = document.querySelector<HTMLElement>('#modal-body')!;
const fieldEl = document.querySelector<HTMLElement>('#modal-field')!;
const labelEl = document.querySelector<HTMLElement>('#modal-label')!;
const inputEl = document.querySelector<HTMLInputElement>('#modal-input')!;
const errorEl = document.querySelector<HTMLElement>('#modal-error')!;
const cancelEl = document.querySelector<HTMLButtonElement>('#modal-cancel')!;
const okEl = document.querySelector<HTMLButtonElement>('#modal-ok')!;

type Mode =
  | { kind: 'confirm'; resolve: (value: boolean) => void }
  | { kind: 'number'; resolve: (value: number | null) => void };

let mode: Mode | null = null;

function close(result: 'ok' | 'cancel'): void {
  if (!mode) return;
  if (mode.kind === 'confirm') {
    const resolve = mode.resolve;
    mode = null;
    dialog.close();
    resolve(result === 'ok');
    return;
  }
  if (result === 'cancel') {
    const resolve = mode.resolve;
    mode = null;
    dialog.close();
    resolve(null);
    return;
  }
  const value = Number(inputEl.value.replace(',', '.'));
  if (!(value > 0) || !Number.isFinite(value)) {
    errorEl.hidden = false;
    errorEl.textContent = 'Escriba una distancia mayor que cero.';
    inputEl.focus();
    return;
  }
  const resolve = mode.resolve;
  mode = null;
  dialog.close();
  resolve(value);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  close('ok');
});
cancelEl.addEventListener('click', () => close('cancel'));
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  close('cancel');
});

export function confirmDialog(title: string, body: string, ok = 'Continuar'): Promise<boolean> {
  return new Promise((resolve) => {
    mode = { kind: 'confirm', resolve };
    titleEl.textContent = title;
    bodyEl.textContent = body;
    fieldEl.hidden = true;
    errorEl.hidden = true;
    okEl.textContent = ok;
    cancelEl.hidden = false;
    dialog.showModal();
  });
}

export function askDistance(): Promise<number | null> {
  return new Promise((resolve) => {
    mode = { kind: 'number', resolve };
    titleEl.textContent = 'Distancia real';
    bodyEl.textContent = 'Escriba la distancia, en metros, entre los dos puntos que marcó en el plano.';
    labelEl.textContent = 'Distancia (m)';
    fieldEl.hidden = false;
    errorEl.hidden = true;
    inputEl.value = '';
    inputEl.inputMode = 'decimal';
    okEl.textContent = 'Aplicar escala';
    dialog.showModal();
    inputEl.focus();
  });
}
