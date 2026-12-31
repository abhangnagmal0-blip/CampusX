import { useEffect } from 'react';

export function useKeyboardShortcut(
  key: string,
  handler: (e: KeyboardEvent) => void,
  options: { metaOrCtrl?: boolean } = {},
) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (options.metaOrCtrl && !(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() !== key.toLowerCase()) return;
      handler(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [key, handler, options.metaOrCtrl]);
}
