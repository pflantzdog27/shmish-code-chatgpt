import React, { useState, useMemo } from 'react';
import { ContextResult, ContextSource, ContextSourceType, TokenBudget } from '../../services/context/interfaces.js';
import { Button } from './Button.js';

interface ContextPanelProps {
  contextResult: ContextResult;
  onSourceToggle: (sourceId: string, included: boolean) => void;
  onRefresh: () => void;
  isCollapsed?: boolean;
  onToggleCollapse: () => void;
}

export const ContextPanel: React.FC<ContextPanelProps> = ({
  contextResult,
  onSourceToggle,
  onRefresh,
  isCollapsed = true,
  onToggleCollapse
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'sources' | 'tokens'>('summary');
  
  const sourcesByType = useMemo(() => {
    const grouped: Record<ContextSourceType, ContextSource[]> = {
      selection: [],
      openFile: [],
      chatTurn: [],
      ragSnippet: [],
      diagnostic: []
    };
    
    contextResult.sources.forEach(source => {
      grouped[source.type].push(source);
    });
    
    return grouped;
  }, [contextResult.sources]);

  const totalSources = contextResult.sources.length;
  const includedSources = contextResult.sources.filter(s => s.included).length;
  const tokenUsagePercent = Math.round((contextResult.tokenBudget.used / contextResult.tokenBudget.total) * 100);

  const panelStyle: React.CSSProperties = {
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    backgroundColor: '#f9fafb',
    marginBottom: '16px'
  };

  const headerStyle: React.CSSProperties = {
    padding: '12px 16px',
    borderBottom: isCollapsed ? 'none' : '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    cursor: 'pointer',
    backgroundColor: '#f3f4f6'
  };

  const contentStyle: React.CSSProperties = {
    padding: '16px',
    display: isCollapsed ? 'none' : 'block'
  };

  const tabsStyle: React.CSSProperties = {
    display: 'flex',
    borderBottom: '1px solid #e5e7eb',
    marginBottom: '16px'
  };

  const tabStyle = (isActive: boolean): React.CSSProperties => ({
    padding: '8px 16px',
    backgroundColor: isActive ? 'white' : 'transparent',
    border: 'none',
    borderBottom: isActive ? '2px solid #3b82f6' : 'none',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: isActive ? 'bold' : 'normal',
    color: isActive ? '#3b82f6' : '#6b7280'
  });

  return (
    <div style={panelStyle}>
      <div style={headerStyle} onClick={onToggleCollapse}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px', fontWeight: 'bold' }}>
            📋 Context ({includedSources}/{totalSources})
          </span>
          <span style={{ 
            fontSize: '12px', 
            color: '#6b7280',
            backgroundColor: tokenUsagePercent > 90 ? '#fef2f2' : '#f0fdf4',
            padding: '2px 8px',
            borderRadius: '12px',
            border: `1px solid ${tokenUsagePercent > 90 ? '#fecaca' : '#bbf7d0'}`
          }}>
            {tokenUsagePercent}% tokens
          </span>
          {contextResult.truncated && (
            <span style={{
              fontSize: '11px',
              backgroundColor: '#fef3c7',
              color: '#d97706',
              padding: '2px 6px',
              borderRadius: '8px',
              border: '1px solid #fed7aa'
            }}>
              TRUNCATED
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Button onClick={(e) => { e?.stopPropagation(); onRefresh(); }} size="small">
            🔄
          </Button>
          <span style={{ fontSize: '12px', color: '#6b7280' }}>
            {isCollapsed ? '▶' : '▼'}
          </span>
        </div>
      </div>

      {!isCollapsed && (
        <div style={contentStyle}>
          <div style={tabsStyle}>
            <button 
              style={tabStyle(activeTab === 'summary')} 
              onClick={() => setActiveTab('summary')}
            >
              Summary
            </button>
            <button 
              style={tabStyle(activeTab === 'sources')} 
              onClick={() => setActiveTab('sources')}
            >
              Sources
            </button>
            <button 
              style={tabStyle(activeTab === 'tokens')} 
              onClick={() => setActiveTab('tokens')}
            >
              Token Budget
            </button>
          </div>

          {activeTab === 'summary' && (
            <SummaryTab contextResult={contextResult} />
          )}

          {activeTab === 'sources' && (
            <SourcesTab 
              sourcesByType={sourcesByType}
              onSourceToggle={onSourceToggle}
            />
          )}

          {activeTab === 'tokens' && (
            <TokensTab tokenBudget={contextResult.tokenBudget} />
          )}
        </div>
      )}
    </div>
  );
};

const SummaryTab: React.FC<{ contextResult: ContextResult }> = ({ contextResult }) => {
  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
          Context Summary
        </h4>
        <p style={{ margin: 0, fontSize: '13px', color: '#6b7280' }}>
          {contextResult.report.summary}
        </p>
      </div>

      <div style={{ marginBottom: '16px' }}>
        <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
          Salience Factors
        </h4>
        <div style={{ display: 'grid', gap: '4px', fontSize: '12px' }}>
          {contextResult.report.salienceScores.factors.map(factor => (
            <div key={factor.name} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#374151' }}>
                {factor.name}: {factor.description}
              </span>
              <span style={{ color: '#6b7280', fontWeight: 'bold' }}>
                {factor.weight.toFixed(1)}x
              </span>
            </div>
          ))}
        </div>
      </div>

      {contextResult.truncated && (
        <div style={{
          padding: '12px',
          backgroundColor: '#fef3c7',
          borderRadius: '6px',
          border: '1px solid #fed7aa'
        }}>
          <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#d97706', marginBottom: '4px' }}>
            ⚠️ Context Truncated
          </div>
          <div style={{ fontSize: '12px', color: '#92400e' }}>
            Some sources were excluded due to token budget limits. 
            Lower-salience items were trimmed first.
          </div>
        </div>
      )}
    </div>
  );
};

const SourcesTab: React.FC<{
  sourcesByType: Record<ContextSourceType, ContextSource[]>;
  onSourceToggle: (sourceId: string, included: boolean) => void;
}> = ({ sourcesByType, onSourceToggle }) => {
  const sourceTypeLabels = {
    selection: 'Selection',
    openFile: 'Open Files',
    chatTurn: 'Chat History',
    ragSnippet: 'RAG Snippets',
    diagnostic: 'Diagnostics'
  };

  const sourceTypeIcons = {
    selection: '🔍',
    openFile: '📄',
    chatTurn: '💬',
    ragSnippet: '🔗',
    diagnostic: '⚠️'
  };

  return (
    <div>
      {(Object.entries(sourcesByType) as [ContextSourceType, ContextSource[]][]).map(([type, sources]) => {
        if (sources.length === 0) return null;

        const includedCount = sources.filter(s => s.included).length;
        const totalTokens = sources.reduce((sum, s) => sum + s.tokens, 0);

        return (
          <div key={type} style={{ marginBottom: '20px' }}>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              marginBottom: '8px' 
            }}>
              <h4 style={{ 
                margin: 0, 
                fontSize: '14px', 
                fontWeight: 'bold',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <span>{sourceTypeIcons[type]}</span>
                {sourceTypeLabels[type]}
                <span style={{ 
                  fontSize: '12px', 
                  color: '#6b7280', 
                  fontWeight: 'normal' 
                }}>
                  ({includedCount}/{sources.length})
                </span>
              </h4>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>
                {totalTokens} tokens
              </span>
            </div>
            
            <div style={{ 
              maxHeight: '200px', 
              overflowY: 'auto',
              border: '1px solid #e5e7eb',
              borderRadius: '4px'
            }}>
              {sources.map(source => (
                <SourceItem
                  key={source.id}
                  source={source}
                  onToggle={(included) => onSourceToggle(source.id, included)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const SourceItem: React.FC<{
  source: ContextSource;
  onToggle: (included: boolean) => void;
}> = ({ source, onToggle }) => {
  const [showContent, setShowContent] = useState(false);

  const itemStyle: React.CSSProperties = {
    padding: '8px 12px',
    borderBottom: '1px solid #f3f4f6',
    backgroundColor: source.included ? 'white' : '#f9fafb',
    opacity: source.included ? 1 : 0.7
  };

  const truncateText = (text: string, maxLength: number) => {
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  };

  return (
    <div style={itemStyle}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        <input
          type="checkbox"
          checked={source.included}
          onChange={(e) => onToggle(e.target.checked)}
          style={{ marginTop: '2px' }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'flex-start',
            marginBottom: '4px'
          }}>
            <div style={{ 
              fontSize: '12px', 
              fontWeight: 'bold', 
              color: '#374151',
              wordBreak: 'break-word'
            }}>
              {source.metadata.title}
            </div>
            <div style={{ 
              fontSize: '10px', 
              color: '#6b7280',
              display: 'flex',
              gap: '8px',
              flexShrink: 0,
              marginLeft: '8px'
            }}>
              <span>{source.tokens}t</span>
              <span>{source.salience.toFixed(1)}s</span>
            </div>
          </div>
          
          {source.metadata.file && (
            <div style={{ fontSize: '10px', color: '#6b7280', marginBottom: '4px' }}>
              {source.metadata.file}
              {source.metadata.line && `:${source.metadata.line}`}
            </div>
          )}
          
          <div style={{ fontSize: '11px', color: '#4b5563' }}>
            {truncateText(source.content.replace(/```[\w]*\n?|\n```/g, ''), 100)}
          </div>
          
          {source.content.length > 100 && (
            <button
              onClick={() => setShowContent(!showContent)}
              style={{
                background: 'none',
                border: 'none',
                color: '#3b82f6',
                fontSize: '10px',
                cursor: 'pointer',
                marginTop: '4px',
                padding: 0
              }}
            >
              {showContent ? 'Show less' : 'Show more'}
            </button>
          )}
          
          {showContent && (
            <div style={{
              marginTop: '8px',
              padding: '8px',
              backgroundColor: '#f8fafc',
              borderRadius: '4px',
              fontSize: '10px',
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              maxHeight: '200px',
              overflowY: 'auto'
            }}>
              {source.content}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TokensTab: React.FC<{ tokenBudget: TokenBudget }> = ({ tokenBudget }) => {
  const usagePercent = (tokenBudget.used / tokenBudget.total) * 100;
  
  const getBarColor = (percent: number) => {
    if (percent > 90) return '#dc2626';
    if (percent > 75) return '#f59e0b';
    return '#10b981';
  };

  return (
    <div>
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
          <span style={{ fontSize: '14px', fontWeight: 'bold' }}>Token Usage</span>
          <span style={{ fontSize: '12px', color: '#6b7280' }}>
            {tokenBudget.used.toLocaleString()} / {tokenBudget.total.toLocaleString()} tokens
          </span>
        </div>
        
        <div style={{
          width: '100%',
          height: '12px',
          backgroundColor: '#e5e7eb',
          borderRadius: '6px',
          overflow: 'hidden'
        }}>
          <div
            style={{
              width: `${usagePercent}%`,
              height: '100%',
              backgroundColor: getBarColor(usagePercent),
              transition: 'width 0.3s ease'
            }}
          />
        </div>
        
        <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
          {usagePercent.toFixed(1)}% used, {tokenBudget.available.toLocaleString()} available
        </div>
      </div>

      <div>
        <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 'bold' }}>
          Breakdown
        </h4>
        
        {Object.entries(tokenBudget.breakdown).map(([category, tokens]) => {
          if (tokens === 0) return null;
          
          const percent = (tokens / tokenBudget.total) * 100;
          const categoryLabels: Record<string, string> = {
            selection: '🔍 Selection',
            openFiles: '📄 Open Files',
            chatHistory: '💬 Chat History',
            rag: '🔗 RAG Snippets',
            diagnostics: '⚠️ Diagnostics',
            system: '⚙️ System'
          };
          
          return (
            <div key={category} style={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              fontSize: '12px'
            }}>
              <span style={{ color: '#374151' }}>
                {categoryLabels[category] || category}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '60px',
                  height: '4px',
                  backgroundColor: '#e5e7eb',
                  borderRadius: '2px',
                  overflow: 'hidden'
                }}>
                  <div
                    style={{
                      width: `${percent}%`,
                      height: '100%',
                      backgroundColor: '#6b7280'
                    }}
                  />
                </div>
                <span style={{ color: '#6b7280', minWidth: '60px', textAlign: 'right' }}>
                  {tokens.toLocaleString()} ({percent.toFixed(1)}%)
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};