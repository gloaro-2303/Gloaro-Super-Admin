import { Component } from 'react';

/**
 * Error boundary around lazily loaded routes. A chunk that fails to download (new deploy,
 * flaky network) or a render error shows a retry panel instead of a blank screen.
 */
export class RouteBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prev) {
    // Navigating to another route clears the error.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = /dynamically imported module|Loading chunk|Failed to fetch/i.test(String(error?.message || error));
    return (
      <div role="alert" className="mx-auto mt-10 max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <div className="font-semibold text-red-700">{chunk ? 'This page could not be loaded' : 'Something went wrong on this page'}</div>
        <p className="mt-2 text-sm text-red-600">
          {chunk ? 'Check your connection. If the app was just updated, reloading fetches the new version.' : 'Try again. If it keeps happening, reload the app.'}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700" onClick={() => this.setState({ error: null })}>Try again</button>
          <button type="button" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
