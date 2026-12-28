import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    // Keep console error for browser diagnostics without leaking sensitive data to UI
    console.error('Unhandled UI error:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f3f7f5] dark:bg-[#060f0c]">
        <div className="w-full max-w-md card-surface p-7 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-terracotta-100 dark:bg-red-950/60 text-terracotta-600 dark:text-red-300 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-[#0d1e17] dark:text-white">Something went wrong</h1>
            <p className="text-xs sm:text-sm text-[#4e665c] dark:text-[#9cb7ab] leading-relaxed">
              Your data is safe on the server. Reload the page to continue working.
            </p>
          </div>
          <Button onClick={this.handleReload} className="w-full" icon={<RefreshCw className="w-4 h-4" />}>
            Reload Inventory App
          </Button>
        </div>
      </div>
    );
  }
}
