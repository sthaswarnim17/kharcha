import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { showToast } from '../lib/toast';

/** Registers the service worker and offers a reload when a new version has downloaded. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!offlineReady) return;
    showToast('Kharcha is ready to work offline.');
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    if (!needRefresh) return;
    showToast('A new version of Kharcha is ready.', { label: 'Update', run: () => void updateServiceWorker(true) }, 60_000);
  }, [needRefresh, updateServiceWorker]);

  return null;
}
