import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import OverlayApp from './OverlayApp'
import './index.css'
import './components-new.css'
import './components-new2.css'
import './components-workspace.css'
import './overlay-hud.css'

const isOverlay = window.location.search.includes('overlay=1') || window.location.pathname.includes('overlay')
const Root = isOverlay ? OverlayApp : App

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isOverlay ? (
      <Root />
    ) : (
      <BrowserRouter>
        <Root />
      </BrowserRouter>
    )}
  </React.StrictMode>
)
