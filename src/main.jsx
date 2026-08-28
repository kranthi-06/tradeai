import React from 'react'
import ReactDOM from 'react-dom/client'
import './desktop/runtimeBridge'
import AppShell from './app/AppShell'
import './styles/design-tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/layouts.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>
)
