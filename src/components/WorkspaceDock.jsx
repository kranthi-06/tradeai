import React from 'react';
import { useOSStore } from '../store';
import {
  TrendingUp, Activity, Brain, Newspaper,
  Eye, FlaskConical, Database, Beaker, FileText,
  Terminal, BarChart2, Bell, MessageSquare
} from 'lucide-react';

// A mapping of tool types to icons, fallback to Terminal if not found
const ICON_MAP = {
  market: TrendingUp,
  chart: Eye,
  sentiment: Activity,
  news: Newspaper,
  models: Brain,
  reasoning: Beaker,
  experiments: FlaskConical,
  datasets: Database,
  findings: FileText,
  terminal: Terminal,
  depth: BarChart2,
  alerts: Bell,
  chat: MessageSquare
};

export default function WorkspaceDock() {
  const { windows, activeWindowId, restoreWindow, focusWindow } = useOSStore();

  if (windows.length === 0) return null;

  return (
    <div 
      className="nt-workspace-dock"
      style={{
        position: 'absolute',
        bottom: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
        background: 'var(--bg-panel-strong)',
        border: '1px solid var(--border-primary)',
        borderRadius: '16px',
        boxShadow: 'var(--shadow-color)',
        backdropFilter: 'blur(16px)',
        zIndex: 1000,
        maxWidth: 'calc(100% - 32px)',
        overflowX: 'auto',
        scrollbarWidth: 'none',
      }}
    >
      {windows.map(w => {
        const Icon = ICON_MAP[w.type] || Terminal;
        const isActive = activeWindowId === w.id;
        
        return (
          <button
            key={w.id}
            onClick={() => w.minimized ? restoreWindow(w.id) : focusWindow(w.id)}
            className={`nt-dock-item ${isActive ? 'active' : ''} ${w.minimized ? 'minimized' : ''}`}
            title={w.title}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              background: isActive ? 'var(--accent-soft)' : 'transparent',
              border: isActive ? '1px solid var(--accent-glow)' : '1px solid transparent',
              borderRadius: '8px',
              color: isActive ? 'var(--accent-primary)' : (w.minimized ? 'var(--text-muted)' : 'var(--text-primary)'),
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              opacity: w.minimized ? 0.7 : 1,
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={(e) => {
              if (!isActive) e.currentTarget.style.background = 'var(--bg-soft)';
            }}
            onMouseLeave={(e) => {
              if (!isActive) e.currentTarget.style.background = 'transparent';
            }}
          >
            <Icon size={16} />
            <span style={{ fontSize: '12px', fontWeight: isActive ? 600 : 500 }}>
              {w.title.length > 20 ? w.title.substring(0, 20) + '...' : w.title}
            </span>
            {isActive && !w.minimized && (
              <div style={{
                width: '4px',
                height: '4px',
                borderRadius: '50%',
                background: 'var(--accent-primary)',
                marginLeft: '4px'
              }} />
            )}
          </button>
        )
      })}
    </div>
  );
}
