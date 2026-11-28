import { useSyncExternalStore } from 'react';

export type Route = 'today' | 'history' | 'settings';

function read(): Route {
  const path = window.location.hash.replace(/^#\/?/, '');
  if (path.startsWith('history')) return 'history';
  if (path.startsWith('settings')) return 'settings';
  return 'today';
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export const useRoute = () => useSyncExternalStore(subscribe, read, (): Route => 'today');

export const routeHref = (route: Route) => (route === 'today' ? '#/' : `#/${route}`);
