import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import SimpleApp from './simple/SimpleApp';
import { loadSimpleThemeDark } from './simple/storage';

interface BoundaryState {
  error: Error | null;
}

class StartupErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('StudyLock startup boundary caught error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-[#020614] via-[#061844] to-[#0A2F7A] p-5 text-white">
        <div className="w-full max-w-md rounded-[30px] border border-cyan-300/35 bg-white/10 p-6 shadow-2xl backdrop-blur-xl">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            StudyLock · Startup
          </p>
          <h1 className="mt-1.5 text-lg font-bold text-white">
            Something interrupted startup
          </h1>
          <p className="mt-2.5 max-h-20 overflow-auto rounded-xl bg-black/30 px-3 py-2 font-mono text-[10.5px] text-rose-200">
            {this.state.error.message || 'Unknown startup error'}
          </p>
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] flex-1 rounded-full bg-cyan-400 px-4 text-xs font-bold text-[#04143B] shadow-lg"
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}

try {
  const initialDark = loadSimpleThemeDark();
  document.documentElement.classList.toggle('dark', initialDark);
  document.documentElement.style.colorScheme = initialDark ? 'dark' : 'light';
} catch {
  document.documentElement.classList.add('dark');
  document.documentElement.style.colorScheme = 'dark';
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StartupErrorBoundary>
      <SimpleApp />
    </StartupErrorBoundary>,
  );
}
