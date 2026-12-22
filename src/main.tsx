import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  ensureBakedBackupSeeded,
  loadCalmBackdrop,
  loadGlassTransparency,
  loadThemeDark,
} from './utils/storage';
import {
  applyA07PerfClass,
  applyGlassTransparencyVars,
  detectAndApplyAndroidWebViewClass,
} from './utils/transparency';

interface BoundaryState {
  error: Error | null;
}

class StartupErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('This Week startup boundary caught error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleRepairAndReload = () => {
    try {
      const suspectKeys = [
        'thisweek_studio_v320',
        'thisweek_glass_transparency_v1',
        'thisweek_calm_backdrop_v1',
        'thisweek_unified_sessions_v503',
        'thisweek_legacy_rev_cleaned_v501',
      ];
      for (const k of suspectKeys) {
        window.localStorage.removeItem(k);
      }
      // Remove any "null" string entries that could corrupt JSON loaders
      const toDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('thisweek_')) {
          const val = window.localStorage.getItem(key);
          if (!val || val === 'null' || val === 'undefined') {
            toDelete.push(key);
          }
        }
      }
      toDelete.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage access errors
    }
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
            This Week · Startup Recovery
          </p>
          <h1 className="mt-1.5 text-lg font-bold text-white">
            Something interrupted startup
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-sky-100/80">
            Your timetable and saved sessions are protected. Tap Retry Load first, or Repair Cache if an old stored setting conflicted with this update.
          </p>
          <p className="mt-2.5 max-h-20 overflow-auto rounded-xl bg-black/30 px-3 py-2 font-mono text-[10.5px] text-rose-200">
            {this.state.error.message || 'Unknown startup error'}
          </p>
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] flex-1 rounded-full bg-cyan-400 px-4 text-xs font-bold text-[#04143B] shadow-lg"
            >
              Retry Load
            </button>
            <button
              type="button"
              onClick={this.handleRepairAndReload}
              className="min-h-[44px] flex-1 rounded-full border border-white/30 bg-white/10 px-4 text-xs font-semibold text-white"
            >
              Repair &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

// Seed baked schedule snapshot once and apply theme/transparency before Frame 0
try {
  ensureBakedBackupSeeded();
  const initialDark = loadThemeDark();
  document.documentElement.classList.toggle('dark', initialDark);
  document.documentElement.style.colorScheme = initialDark ? 'dark' : 'light';
  applyGlassTransparencyVars(loadGlassTransparency());
  applyA07PerfClass(loadCalmBackdrop());
  detectAndApplyAndroidWebViewClass();
} catch {
  document.documentElement.classList.add('dark');
  document.documentElement.style.colorScheme = 'dark';
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StartupErrorBoundary>
      <App />
    </StartupErrorBoundary>,
  );
}

