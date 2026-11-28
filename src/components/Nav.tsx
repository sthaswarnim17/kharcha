import { routeHref, type Route } from '../lib/route';

const LINKS: { route: Route; label: string }[] = [
  { route: 'today', label: 'Today' },
  { route: 'insights', label: 'Insights' },
  { route: 'history', label: 'History' },
  { route: 'settings', label: 'Settings' },
];

/** Bottom tab bar on phones, a top bar from tablet width. */
export function Nav({ route }: { route: Route }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:static md:border-b md:border-t-0 md:pb-0"
    >
      <ul className="mx-auto flex max-w-xl">
        {LINKS.map((link) => (
          <li key={link.route} className="flex-1">
            <a
              href={routeHref(link.route)}
              aria-current={route === link.route ? 'page' : undefined}
              className="group flex h-14 items-center justify-center text-[0.9375rem] font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground"
            >
              <span className="border-b-2 border-transparent py-1 group-aria-[current=page]:border-primary">
                {link.label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
