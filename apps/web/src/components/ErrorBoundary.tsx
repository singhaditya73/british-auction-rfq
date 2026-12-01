import { Component, type ErrorInfo, type ReactNode } from "react";
import { Logo } from "./Logo";
import { AlertIcon, RefreshIcon } from "./Icons";

interface State {
  hasError: boolean;
}

/**
 * Last-resort boundary. Query and form failures are handled inline; this only
 * catches unexpected render errors so the console never becomes a blank page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled render error", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-dvh flex-col bg-paper">
        <header className="border-b border-line">
          <div className="shell flex h-16 items-center">
            <Logo />
          </div>
        </header>
        <main className="shell flex flex-1 items-start py-16">
          <div className="w-full max-w-[560px] border border-line bg-surface p-6">
            <span className="flex size-9 items-center justify-center rounded-[4px] border border-[#e8cbc4] bg-rust-soft text-rust">
              <AlertIcon className="size-4" />
            </span>
            <h1 className="mt-4 font-serif text-[34px] leading-none text-ink">
              The floor hit a snag
            </h1>
            <p className="mt-2 max-w-[44ch] text-[13px] leading-[1.6] text-muted">
              Something unexpected happened while rendering this page. Reload
              to return to the auctions; your data is safe on the server.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn btn-primary mt-5"
            >
              <RefreshIcon className="size-3.5" />
              Reload the app
            </button>
          </div>
        </main>
        <footer className="border-t border-line py-5">
          <div className="shell text-[11px] text-muted">
            Gavel · British auction RFQs
          </div>
        </footer>
      </div>
    );
  }
}
