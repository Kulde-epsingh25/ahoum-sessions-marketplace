import React from "react";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error." };
  }

  componentDidCatch(error: Error) {
    console.error("UI ErrorBoundary caught:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-20 max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-soft">
          <h2 className="font-serif text-2xl text-charcoal">Something went quietly wrong</h2>
          <p className="mt-2 text-sm text-stone-600">{this.state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 rounded-full bg-sage-600 px-5 py-2.5 text-sm font-medium text-white transition-smooth hover:bg-sage-700"
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
