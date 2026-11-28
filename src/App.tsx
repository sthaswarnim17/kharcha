import { useEffect } from 'react';
import { Nav } from './components/Nav';
import { Toaster } from './components/Toaster';
import { UpdatePrompt } from './components/UpdatePrompt';
import { useRoute } from './lib/route';
import { History } from './screens/History';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';

const TITLES = { today: 'Kharcha', history: 'History · Kharcha', settings: 'Settings · Kharcha' } as const;

export function App() {
  const route = useRoute();

  useEffect(() => {
    document.title = TITLES[route];
    window.scrollTo(0, 0);
  }, [route]);

  return (
    <>
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
        <Nav route={route} />
        <main className="flex-1 px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-8 md:pb-16">
          {route === 'today' && <Today />}
          {route === 'history' && <History />}
          {route === 'settings' && <Settings />}
        </main>
      </div>
      <Toaster />
      <UpdatePrompt />
    </>
  );
}
