import React from 'react'
import ReactDOM from 'react-dom/client'
import './desktop/runtimeBridge'
import AppShell from './app/AppShell'
import './index.css'
import './components-new.css'
import './components-new2.css'
import './components-workspace.css'
import './overlay-hud.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>
)
