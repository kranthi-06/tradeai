import React from 'react';
import { useOSStore } from '../store';
import {
  TrendingUp, Activity, Brain, BarChart3, Newspaper,
  Eye, FlaskConical, Database, Beaker, FileText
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
  const { spawnWindow } = useOSStore();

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

      <style dangerouslySetInnerHTML={{__html: `
        .nt-tool-shelf::-webkit-scrollbar {
          display: none;
        }
      `}} />
    </div>
  );
}
