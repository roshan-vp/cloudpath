import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Cloudpath render error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen bg-[#07090d] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-white/15 bg-white/[0.04] p-6 space-y-4">
          <p className="mono-label text-xs text-[#d6ff4d]">Cloudpath Recovery</p>
          <h1 className="text-xl font-semibold">Something hit an unexpected UI error</h1>
          <p className="text-xs text-white/70 font-mono break-words bg-black/40 p-3 rounded-xl border border-white/10">
            {this.state.error.message || 'Unknown error'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full bg-[#d6ff4d] text-[#07090d] mono-label text-xs font-semibold"
            >
              Reload App
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  window.localStorage.removeItem('cloudpath:focus-timer-v1');
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              className="px-4 py-2 rounded-full border border-white/25 text-white mono-label text-xs"
            >
              Reset Timer & Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
