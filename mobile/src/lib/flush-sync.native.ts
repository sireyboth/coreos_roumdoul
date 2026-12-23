// Phones have no react-dom; the reveal there waits for frames itself, so just run the update.
export function flushSync(update: () => void) {
  update();
}
