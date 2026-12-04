import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { firebaseConfig } from '../firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string };
    const inner = parsed.error ?? raw;
    if (inner.includes("Free daily read units per project")) {
      return `Daily free Firestore read quota exceeded. Upgrade or inspect database usage at https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
    }
    if (inner.includes('Quota exceeded')) {
      return 'Firestore free-tier daily quota exceeded. Quota resets tomorrow.';
    }
    return parsed.path ? `${inner} (${parsed.path})` : inner;
  } catch {
    return raw;
  }
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatErrorMessage(error.message || 'Unexpected application error'),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Workspace ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[var(--bg-surface)] border border-[#e83e91]/40 rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#e83e91]/15 text-[var(--accent-pink-ink)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[var(--text-primary)]">
                  Workspace Connection Issue
                </h1>
                <p className="text-xs text-[var(--text-muted)]">
                  A cloud persistence operation encountered an error.
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg p-3 break-words">
              {this.state.message}
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-3.5 py-2 rounded-lg bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-xs font-semibold text-[var(--text-secondary)] border border-[var(--border-strong)]"
              >
                Continue Offline
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-[#9be92b] hover:bg-[#a9f042] text-[#0b0c0e] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Workspace</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
