import React from 'react'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Renderer boundary caught an error', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="app-fallback" role="alert">
        <strong>NeuroTrade recovered the workspace shell.</strong>
        <span>Reload the window if this panel does not restore automatically.</span>
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}
