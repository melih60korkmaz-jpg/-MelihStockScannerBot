import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { createId } from '../../utils/format';
import { useLibrary } from '../library/LibraryProvider';
import { SessionTracker } from '../statistics/sessionTracker';

/** Okuyucu açıkken oturum ölçer; arka planda durur. Dönen işlev her etkileşimde çağrılır. */
export function useReadingSession(bookId: string, initialPage: number) {
  const { addSession } = useLibrary();
  const tracker = useRef<SessionTracker | null>(null);
  const page = useRef(initialPage);
  const save = useRef(addSession);
  save.current = addSession;

  useEffect(() => {
    const start = () => {
      tracker.current ??= new SessionTracker(page.current, Date.now());
    };
    const stop = () => {
      const session = tracker.current?.finish(Date.now());
      tracker.current = null;
      if (session) save.current({ id: createId(), bookId, ...session }).catch(() => {});
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => (state === 'active' ? start() : stop()));
    return () => {
      subscription.remove();
      stop();
    };
  }, [bookId]);

  return useCallback((nextPage?: number) => {
    if (nextPage !== undefined) page.current = nextPage;
    tracker.current?.activity(Date.now(), page.current);
  }, []);
}
