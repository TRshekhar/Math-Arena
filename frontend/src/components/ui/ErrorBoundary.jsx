import { Component } from 'react';
import { ErrorBlock } from './StateBlock.jsx';

/*
  Catches a page that crashes while drawing, so the person sees an error with the header still on screen
  instead of a blank page. `resetKey` clears the error when it changes (for example, when the route changes).
*/
export default class ErrorBoundary extends Component {
  state = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error) {
    // Keep the details for whoever opens the browser console.
    console.error('[brainblitz] a page crashed while drawing:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-[720px] px-4 py-10">
        <ErrorBlock
          message={this.props.message || 'This page could not be shown. The server may have sent data in a form the app did not expect.'}
          onRetry={() => this.setState({ error: null })}
        />
      </div>
    );
  }
}
