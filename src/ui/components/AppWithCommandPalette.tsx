import React, { useState, useEffect } from 'react';
import { container } from '../../core/container.js';
import { TYPES } from '../../core/types.js';
import { CommandPalette } from './CommandPalette.js';
import { UsagePanel } from './UsagePanel.js';
import { CommandPaletteController } from '../../services/command-palette/command-palette-controller.js';
import { IUsageService } from '../../services/usage/interfaces.js';
import { 
  ICommandPaletteService,
  CommandPaletteState
} from '../../services/command-palette/interfaces.js';

interface AppWithCommandPaletteProps {
  children?: React.ReactNode;
}

export const AppWithCommandPalette: React.FC<AppWithCommandPaletteProps> = ({ children }) => {
  const [commandPaletteState, setCommandPaletteState] = useState<CommandPaletteState>({
    isOpen: false,
    query: '',
    selectedIndex: 0,
    results: [],
    context: {}
  });
  const [usagePanelOpen, setUsagePanelOpen] = useState(false);

  // Get services from container
  const commandController = container.get<CommandPaletteController>(TYPES.CommandPaletteController);
  const commandService = container.get<ICommandPaletteService>(TYPES.CommandPaletteService);
  const usageService = container.get<IUsageService>(TYPES.UsageService);

  useEffect(() => {
    // Subscribe to command palette state changes
    const unsubscribe = commandController.onStateChange((state) => {
      setCommandPaletteState(state);
    });

    // Initialize with current state
    setCommandPaletteState(commandController.getState());

    return unsubscribe;
  }, [commandController]);

  const handleCloseCommandPalette = () => {
    commandController.close();
  };

  const handleToggleUsagePanel = () => {
    setUsagePanelOpen(!usagePanelOpen);
  };

  return (
    <div style={{ position: 'relative', height: '100vh', overflow: 'hidden' }}>
      {/* Main App Content */}
      <div style={{ height: '100%', overflow: 'auto' }}>
        {children || <DefaultAppContent onOpenUsagePanel={() => setUsagePanelOpen(true)} />}
      </div>

      {/* Command Palette Overlay */}
      <CommandPalette
        commandService={commandService}
        isOpen={commandPaletteState.isOpen}
        onClose={handleCloseCommandPalette}
        context={commandPaletteState.context}
      />

      {/* Usage Panel */}
      <UsagePanel
        usageService={usageService}
        isOpen={usagePanelOpen}
        onClose={() => setUsagePanelOpen(false)}
      />

      {/* Help Text & Usage Panel Button */}
      {!commandPaletteState.isOpen && !usagePanelOpen && (
        <>
          <div style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            background: 'rgba(0, 0, 0, 0.8)',
            color: 'white',
            padding: '8px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            opacity: 0.7,
            transition: 'opacity 0.2s'
          }}>
            Press <kbd style={{ 
              background: 'rgba(255, 255, 255, 0.2)', 
              padding: '2px 6px', 
              borderRadius: '3px' 
            }}>⌘K</kbd> to open command palette
          </div>
          <button
            onClick={handleToggleUsagePanel}
            style={{
              position: 'fixed',
              top: '20px',
              right: '20px',
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              padding: '12px 16px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.3)';
            }}
          >
            📊 Usage Analytics
          </button>
        </>
      )}
    </div>
  );
};

const DefaultAppContent: React.FC<{ onOpenUsagePanel: () => void }> = ({ onOpenUsagePanel }) => {
  const [selectedText, setSelectedText] = useState('');
  const commandController = container.get<CommandPaletteController>(TYPES.CommandPaletteController);

  useEffect(() => {
    const handleSelection = () => {
      const selection = window.getSelection();
      setSelectedText(selection?.toString() || '');
    };

    document.addEventListener('selectionchange', handleSelection);
    return () => document.removeEventListener('selectionchange', handleSelection);
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      backgroundColor: '#f8fafc'
    }}>
      {/* Header */}
      <header style={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        color: 'white',
        padding: '20px',
        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.1)'
      }}>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 'bold' }}>
          AI Assistant with Command Palette
        </h1>
        <p style={{ margin: '8px 0 0', opacity: 0.9, fontSize: '14px' }}>
          Press <kbd style={{ 
            background: 'rgba(255, 255, 255, 0.2)', 
            padding: '2px 8px', 
            borderRadius: '4px',
            fontFamily: 'monospace'
          }}>⌘K</kbd> to access commands, presets, and tools
        </p>
      </header>

      {/* Main Content */}
      <main style={{
        flex: 1,
        padding: '40px',
        display: 'flex',
        flexDirection: 'column',
        gap: '30px',
        maxWidth: '1200px',
        margin: '0 auto',
        width: '100%'
      }}>
        {/* Quick Actions Demo */}
        <section style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          boxShadow: '0 4px 6px rgba(0, 0, 0, 0.07)'
        }}>
          <h2 style={{ margin: '0 0 16px', color: '#1f2937' }}>🚀 Quick Actions</h2>
          <p style={{ color: '#6b7280', marginBottom: '20px' }}>
            Select any code below and try the quick actions with keyboard shortcuts:
          </p>
          
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
            fontFamily: 'Monaco, Consolas, monospace',
            fontSize: '14px',
            userSelect: 'text'
          }}>
            <pre style={{ margin: 0 }}>{`function calculateFibonacci(n) {
  if (n <= 1) return n;
  return calculateFibonacci(n - 1) + calculateFibonacci(n - 2);
}

class UserManager extends Component {
  constructor(props) {
    super(props);
    this.state = { users: [] };
  }
  
  componentDidMount() {
    this.loadUsers();
  }
  
  loadUsers = async () => {
    const response = await fetch('/api/users');
    const users = await response.json();
    this.setState({ users });
  }
}`}</pre>
          </div>

          {selectedText && (
            <div style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '6px',
              padding: '12px',
              marginBottom: '16px'
            }}>
              <div style={{ fontSize: '12px', color: '#1e40af', marginBottom: '8px' }}>
                📋 Selected: {selectedText.length} characters
              </div>
              <div style={{ 
                fontFamily: 'monospace', 
                fontSize: '12px', 
                maxHeight: '100px',
                overflow: 'auto',
                background: 'white',
                padding: '8px',
                borderRadius: '4px'
              }}>
                {selectedText}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <button
              onClick={() => commandController.open()}
              style={{
                padding: '10px 16px',
                background: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >
              ⌘K Open Command Palette
            </button>
            <div style={{ fontSize: '12px', color: '#6b7280', padding: '8px' }}>
              <div><kbd>⌘⇧E</kbd> Explain Selection</div>
              <div><kbd>⌘⇧T</kbd> Write Unit Test</div>
              <div><kbd>⌘⇧P</kbd> Chat Presets</div>
            </div>
          </div>
        </section>

        {/* Available Commands */}
        <section style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          boxShadow: '0 4px 6px rgba(0, 0, 0, 0.07)'
        }}>
          <h2 style={{ margin: '0 0 16px', color: '#1f2937' }}>📋 Available Command Categories</h2>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {[
              { icon: '⚡', name: 'Quick Actions', desc: 'AI-powered code analysis and transformations', shortcut: '⌘K' },
              { icon: '💬', name: 'Chat Presets', desc: 'Pre-configured prompts for code review and analysis', shortcut: '⌘⇧P' },
              { icon: '🔧', name: 'Tools', desc: 'Available development tools and utilities', shortcut: '' },
              { icon: '📦', name: 'Git', desc: 'Git commands and repository management', shortcut: '⌘⇧G' },
              { icon: '🖥️', name: 'Terminal', desc: 'Terminal commands and process management', shortcut: '⌘`' },
              { icon: '🔍', name: 'Index', desc: 'Code indexing and search operations', shortcut: '' },
              { icon: '📊', name: 'Usage', desc: 'Usage analytics, limits, and cost tracking', shortcut: '' },
              { icon: '🎨', name: 'Theme', desc: 'UI theme and appearance settings', shortcut: '' },
              { icon: '⚙️', name: 'Settings', desc: 'Application configuration and preferences', shortcut: '⌘,' }
            ].map((category) => (
              <div 
                key={category.name}
                style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  padding: '16px',
                  transition: 'all 0.2s',
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#3b82f6';
                  e.currentTarget.style.backgroundColor = '#f8fafc';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '#e5e7eb';
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
                onClick={() => {
                  if (category.name === 'Usage') {
                    onOpenUsagePanel();
                  } else {
                    commandController.open();
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '20px' }}>{category.icon}</span>
                  <div>
                    <div style={{ fontWeight: '600', color: '#1f2937' }}>{category.name}</div>
                    {category.shortcut && (
                      <div style={{ fontSize: '12px', color: '#6b7280' }}>
                        <kbd style={{ 
                          background: '#f3f4f6', 
                          padding: '2px 6px', 
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>
                          {category.shortcut}
                        </kbd>
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280', lineHeight: '1.4' }}>
                  {category.desc}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer style={{
          textAlign: 'center',
          color: '#9ca3af',
          fontSize: '14px',
          padding: '20px 0'
        }}>
          <p>✨ Command Palette with fuzzy search, Quick Actions, and comprehensive integrations</p>
          <p style={{ fontSize: '12px' }}>
            Try selecting code above and using Quick Action shortcuts, or press <kbd>⌘K</kbd> to explore all commands
          </p>
        </footer>
      </main>
    </div>
  );
};