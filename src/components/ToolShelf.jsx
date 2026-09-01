import React from 'react';
import { useOSStore } from '../store';
import {
  TrendingUp, Activity, Brain, BarChart3, Newspaper,
  Eye, FlaskConical, Database, Beaker, FileText,
  Save, LayoutDashboard, RotateCcw
} from 'lucide-react';

const TOOLS = [
  { id: 'market', label: 'Market', icon: TrendingUp, type: 'market', width: 800, height: 600 },
  { id: 'chart-intelligence', label: 'Chart AI', icon: Eye, type: 'chart', width: 900, height: 700 },
  { id: 'sentiment', label: 'Sentiment', icon: Activity, type: 'sentiment', width: 450, height: 500 },
  { id: 'news', label: 'News', icon: Newspaper, type: 'news', width: 800, height: 600 },
  { id: 'models', label: 'Models', icon: Brain, type: 'models', width: 900, height: 700 },
  { id: 'reasoning', label: 'Reasoning', icon: Beaker, type: 'reasoning', width: 800, height: 600 },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical, type: 'experiments', width: 900, height: 700 },
  { id: 'datasets', label: 'Datasets', icon: Database, type: 'datasets', width: 900, height: 700 },
  { id: 'findings', label: 'Findings', icon: FileText, type: 'findings', width: 800, height: 600 },
];

export default function ToolShelf() {
  const { 
    spawnWindow, 
    workspacePresets, 
    activeWorkspaceId,
    saveWorkspace,
    loadWorkspace,
    resetWorkspace 
  } = useOSStore();
  
  const [showWorkspaceMenu, setShowWorkspaceMenu] = React.useState(false);

  const handleLaunch = (tool) => {
    spawnWindow(tool.type, {
      title: tool.label,
      width: tool.width,
      height: tool.height,
    });
  };

  return (
    <div 
      className="nt-tool-shelf"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        padding: 'var(--space-2) var(--space-4)',
        background: 'var(--bg-panel)',
        borderBottom: '1px solid var(--border-primary)',
        backdropFilter: 'blur(12px)',
        overflowX: 'auto',
        whiteSpace: 'nowrap',
        scrollbarWidth: 'none', // hide scrollbar for firefox
      }}
    >
      <div style={{ marginRight: 'var(--space-4)', fontWeight: 700, color: 'var(--accent-primary)', fontSize: 'var(--text-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <FlaskConical size={16} /> NEUROTRADE LAB
      </div>
      
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          className="nt-btn nt-btn-ghost nt-btn-sm"
          onClick={() => handleLaunch(tool)}
          style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
        >
          <tool.icon size={14} />
          {tool.label}
        </button>
      ))}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 'var(--space-2)', position: 'relative' }}>
        <button 
          className="nt-btn nt-btn-ghost nt-btn-sm" 
          title="Reset Workspace"
          onClick={() => resetWorkspace()}
        >
          <RotateCcw size={14} />
        </button>
        <div style={{ position: 'relative' }}>
          <button 
            className="nt-btn nt-btn-secondary nt-btn-sm"
            onClick={() => setShowWorkspaceMenu(!showWorkspaceMenu)}
            style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
          >
            <LayoutDashboard size={14} />
            {workspacePresets[activeWorkspaceId]?.name || 'Workspace'}
          </button>
          
          {showWorkspaceMenu && (
            <div 
              style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: '8px',
                background: 'var(--bg-panel-strong)',
                border: '1px solid var(--border-primary)',
                borderRadius: '8px',
                boxShadow: 'var(--shadow-lg)',
                padding: '8px',
                zIndex: 100,
                minWidth: '200px'
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', padding: '0 8px' }}>
                WORKSPACES
              </div>
              {Object.values(workspacePresets).map(preset => (
                <button
                  key={preset.id}
                  className="nt-btn nt-btn-ghost nt-btn-sm"
                  style={{ width: '100%', justifyContent: 'flex-start', marginBottom: '4px' }}
                  onClick={() => {
                    loadWorkspace(preset.id);
                    setShowWorkspaceMenu(false);
                  }}
                >
                  <span style={{ color: preset.id === activeWorkspaceId ? 'var(--accent-primary)' : 'inherit' }}>
                    {preset.name}
                  </span>
                </button>
              ))}
              <div style={{ height: '1px', background: 'var(--border-muted)', margin: '8px 0' }} />
              <button
                className="nt-btn nt-btn-ghost nt-btn-sm"
                style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--accent-primary)' }}
                onClick={() => {
                  const name = prompt('Enter workspace name:');
                  if (name) {
                    const id = name.toLowerCase().replace(/\s+/g, '-');
                    saveWorkspace(id, name);
                  }
                  setShowWorkspaceMenu(false);
                }}
              >
                <Save size={14} style={{ marginRight: '8px' }} />
                Save Current Layout
              </button>
            </div>
          )}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .nt-tool-shelf::-webkit-scrollbar {
          display: none;
        }
      `}} />
    </div>
  );
}
