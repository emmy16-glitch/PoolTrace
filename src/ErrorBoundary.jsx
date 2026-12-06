import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error("PoolTrace workspace render failure", error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error-boundary" role="alert">
          <span className="app-error-kicker">POOLTRACE / RECOVERY</span>
          <h1>The workspace hit an unexpected error.</h1>
          <p>Your saved watchlist remains in this browser. Reload the workspace to try again.</p>
          <button type="button" onClick={() => window.location.reload()}>Reload workspace</button>
          <a href="/">Return to PoolTrace home</a>
        </main>
      );
    }
    return this.props.children;
  }
}
