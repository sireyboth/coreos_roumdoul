// Web: make React draw an update at once (the theme reveal needs the new page drawn
// before the browser takes its picture). The phone build uses flush-sync.native.ts.
export { flushSync } from 'react-dom';
