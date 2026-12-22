import { Component, type ReactNode } from "react";

/**
 * Keeps a fault in one screen from blanking the whole app: the frame, the
 * menu and the other modules carry on. `quiet` shows nothing instead, for
 * something running behind another screen.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; quiet?: boolean }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown) {
    console.error("A screen could not be shown", error);
  }

  override render() {
    if (!this.state.error) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <section className="panel" role="alert">
        <h2>This screen could not be shown</h2>
        <p className="muted">Your data is safe on this device. Reload to try again, or open another module.</p>
        <p className="mono small">{this.state.error.message}</p>
        <button className="primary" onClick={() => location.reload()}>Reload</button>
      </section>
    );
  }
}
