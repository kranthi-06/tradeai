import React, { Suspense } from 'react'
import { useOSStore } from '../store'
import ToolShelf from '../components/ToolShelf'
import WorkspaceWindow from '../components/WorkspaceWindow'
import WorkspaceDock from '../components/WorkspaceDock'

// Tool Components
import MarketExplorer from './MarketExplorer'
import ChartIntelligence from './ChartIntelligence'
import NewsIntelligence from './NewsIntelligence'
import ModelInsights from './ModelInsights'
import AIReasoning from './AIReasoning'
import Experiments from './Experiments'
import Datasets from './Datasets'
import Findings from './Findings'
import SentimentPanel from '../components/SentimentPanel'

export default function ResearchLab() {
  const { windows } = useOSStore();

  const renderTool = (windowProps) => {
    switch (windowProps.type) {
      case 'market':
        return <MarketExplorer />;
      case 'chart':
        return <ChartIntelligence />;
      case 'sentiment':
        return (
          <div style={{ padding: 'var(--space-4)', height: '100%', overflow: 'auto' }}>
            <SentimentPanel />
          </div>
        );
      case 'news':
        return <NewsIntelligence />;
      case 'models':
        return <ModelInsights />;
      case 'reasoning':
        return <AIReasoning />;
      case 'experiments':
        return <Experiments />;
      case 'datasets':
        return <Datasets />;
      case 'findings':
        return <Findings />;
      default:
        return (
          <div className="nt-empty-state" style={{ height: '100%', justifyContent: 'center' }}>
            <span className="nt-empty-state-title">Tool Not Found</span>
            <span className="nt-empty-state-text">The requested tool '{windowProps.type}' is not available.</span>
          </div>
        );
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <ToolShelf />
      
      <div 
        style={{ 
          flex: 1, 
          position: 'relative', 
          overflow: 'hidden',
          background: 'var(--bg-primary)',
          backgroundImage: 'radial-gradient(circle at 50% 50%, var(--bg-soft) 0%, transparent 100%)'
        }}
      >
        {windows.length === 0 && (
          <div className="nt-empty-state" style={{ height: '100%', justifyContent: 'center' }}>
            <FlaskConical size={48} className="nt-empty-state-icon" style={{ opacity: 0.2 }} />
            <h2 className="nt-page-title" style={{ marginTop: 'var(--space-4)' }}>Research Laboratory</h2>
            <p className="nt-page-subtitle" style={{ maxWidth: '400px', textAlign: 'center' }}>
              Select a tool from the shelf above to open a research window. You can drag, resize, and arrange multiple tools to create your ideal workspace.
            </p>
          </div>
        )}

        {windows.map((w) => (
          <WorkspaceWindow key={w.id} windowProps={w}>
            <Suspense fallback={
              <div style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
                <div className="nt-loading-spinner" style={{ margin: '0 auto 12px' }} />
                <span className="mono text-xs text-tertiary">Loading tool...</span>
              </div>
            }>
              {renderTool(w)}
            </Suspense>
          </WorkspaceWindow>
        ))}

        <WorkspaceDock />
      </div>
    </div>
  )
}
