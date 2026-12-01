import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { cn } from "../lib/cn";
import { formatTime, timeZoneName } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Logo } from "./Logo";
import { PlusIcon } from "./Icons";

const navItems = [
  { to: "/", label: "Auctions", end: true },
  { to: "/auctions/new", label: "New auction", end: false },
];

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

export function AppShell() {
  const now = useNow();

  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <header className="sticky top-0 z-30 border-b border-line bg-paper/92 backdrop-blur-md">
        <div className="shell flex h-16 items-center justify-between gap-6">
          <div className="flex items-center gap-7">
            <Logo />
            <nav
              className="hidden items-center gap-5 border-l border-line pl-6 sm:flex"
              aria-label="Primary"
            >
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "relative py-1 text-[13px] font-medium transition-colors after:absolute after:-bottom-[21px] after:left-0 after:right-0 after:h-[2px] after:transition-colors",
                      isActive
                        ? "text-ink after:bg-forest"
                        : "text-muted after:bg-transparent hover:text-ink",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 text-[11px] text-muted lg:flex">
              <span className="live-ping text-moss" aria-hidden="true" />
              <span className="font-mono uppercase tracking-[0.12em]">
                {formatTime(new Date(now).toISOString())}
              </span>
              <span className="text-line-strong">/</span>
              <span title={timeZoneName()}>{timeZoneName()}</span>
            </div>
            <NavLink
              to="/auctions/new"
              className="btn btn-primary hidden sm:inline-flex"
            >
              <PlusIcon className="size-3.5" />
              Open auction
            </NavLink>
            <NavLink
              to="/auctions/new"
              className="btn btn-primary px-2 sm:hidden"
              aria-label="Open a new auction"
            >
              <PlusIcon className="size-4" />
            </NavLink>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-line">
        <div className="shell flex flex-col gap-3 py-6 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Logo compact />
            <span className="text-line-strong">·</span>
            <span>Open competition for freight procurement.</span>
          </div>
          <span>
            All times shown in your local zone
            <span className="text-line-strong"> · </span>
            <span className="font-mono">{timeZoneName()}</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
