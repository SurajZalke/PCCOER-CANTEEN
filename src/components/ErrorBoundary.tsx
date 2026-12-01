import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'Something went wrong.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        readable = `Database access error${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, errorMessage: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface-container-low flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg bg-light-surface border border-light-outline-variant p-6 flex flex-col gap-4 text-center">
            <div className="w-12 h-12 rounded-full bg-danger-soft text-on-danger-soft flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                error
              </span>
            </div>
            <h1 className="font-headline text-[20px] font-bold text-light-on-surface">
              Unable to complete request
            </h1>
            <p className="font-body text-[13px] text-light-on-surface-variant break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="w-full py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
            >
              Return to PCCOER Smart Canteen
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
