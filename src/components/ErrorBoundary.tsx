import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Telluris CLM Boundary Error:', error);
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          parsedMsg = `Cloud storage error (${parsed.operationType} on ${parsed.path ?? 'collection'}): ${parsed.error}`;
        }
      } catch {
        // Use raw message
      }

      return (
        <div className="min-h-screen bg-[#e8e3dc] dark:bg-[#0f0f0f] text-[#18181b] dark:text-[#f3f1ec] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
            <h1 className="font-editorial text-xl font-bold text-[#9f1d35] dark:text-[#f87171]">
              Workbench Recovery Notice
            </h1>
            <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed font-mono">
              {parsedMsg}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded transition-colors"
            >
              Restore Workbench
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
