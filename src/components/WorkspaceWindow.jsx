import React, { useRef } from 'react';
import { Rnd } from 'react-rnd';
import { Minus, Square, X, Maximize2 } from 'lucide-react';
import { useOSStore } from '../store';

export default function WorkspaceWindow({ windowProps, children }) {
  const {
    id,
    title,
    x,
    y,
    width,
    height,
    z,
    minimized,
    maximized,
  } = windowProps;

  const {
    focusWindow,
    updateWindow,
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    closeWindow,
    activeWindowId,
  } = useOSStore();

  const isActive = activeWindowId === id;
  const rndRef = useRef(null);

  if (minimized) {
    return null; // The taskbar or shelf handles minimized windows
  }

  // Determine actual position & size
  const actualX = maximized ? 0 : x;
  const actualY = maximized ? 0 : y;
  const actualWidth = maximized ? '100vw' : width;
  const actualHeight = maximized ? 'calc(100vh - 40px)' : height;

  return (
    <Rnd
      ref={rndRef}
      size={{ width: actualWidth, height: actualHeight }}
      position={{ x: actualX, y: actualY }}
      onDragStart={() => focusWindow(id)}
      onDragStop={(e, d) => {
        if (maximized) return;
        updateWindow(id, { x: d.x, y: d.y });
      }}
      onResizeStart={() => focusWindow(id)}
      onResizeStop={(e, direction, ref, delta, position) => {
        if (maximized) return;
        updateWindow(id, {
          width: parseInt(ref.style.width, 10),
          height: parseInt(ref.style.height, 10),
          ...position,
        });
      }}
      disableDragging={maximized}
      enableResizing={!maximized}
      minWidth={320}
      minHeight={240}
      bounds="parent"
      dragHandleClassName="nt-window-handle"
      style={{
        zIndex: z,
        display: 'flex',
        flexDirection: 'column',
        position: 'absolute',
      }}
      className={`nt-window-container ${isActive ? 'active' : ''}`}
    >
      <div 
        className="nt-window-content" 
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          width: '100%',
          background: 'var(--bg-panel-strong)',
          borderRadius: maximized ? 0 : '8px',
          border: maximized ? 'none' : '1px solid var(--border-primary)',
          overflow: 'hidden',
          boxShadow: isActive ? 'var(--shadow-glow)' : 'var(--shadow-color)',
          transition: 'box-shadow 0.2s',
          pointerEvents: 'auto',
          backdropFilter: 'blur(16px)',
        }}
        onClick={() => focusWindow(id)}
      >
        {/* Title Bar */}
        <div 
          className="nt-window-handle" 
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: '32px',
            padding: '0 8px 0 12px',
            background: isActive ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.2)',
            borderBottom: '1px solid var(--border-muted)',
            cursor: maximized ? 'default' : 'move',
            userSelect: 'none',
          }}
          onDoubleClick={() => maximized ? restoreWindow(id) : maximizeWindow(id)}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {title}
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button 
              className="nt-window-btn" 
              onClick={(e) => { e.stopPropagation(); minimizeWindow(id); }}
              title="Minimize"
            >
              <Minus size={14} />
            </button>
            <button 
              className="nt-window-btn" 
              onClick={(e) => { 
                e.stopPropagation(); 
                if (maximized) { restoreWindow(id); } else { maximizeWindow(id); }
              }}
              title={maximized ? "Restore" : "Maximize"}
            >
              {maximized ? <Square size={12} /> : <Maximize2 size={12} />}
            </button>
            <button 
              className="nt-window-btn nt-window-btn-close" 
              onClick={(e) => { e.stopPropagation(); closeWindow(id); }}
              title="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div style={{ flex: 1, overflow: 'auto', position: 'relative' }}>
          {children}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .nt-window-btn {
          background: transparent;
          border: none;
          color: var(--text-muted);
          width: 24px;
          height: 24px;
          border-radius: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .nt-window-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          color: var(--text-primary);
        }
        .nt-window-btn-close:hover {
          background: rgba(239, 68, 68, 0.2);
          color: #ef4444;
        }
      `}} />
    </Rnd>
  );
}
