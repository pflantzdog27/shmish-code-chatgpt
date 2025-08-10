import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ICommandPaletteService,
  CommandCategory,
  CommandSearchResult,
  CommandExecutionContext
} from '../../services/command-palette/interfaces.js';

interface CommandPaletteProps {
  commandService: ICommandPaletteService;
  isOpen: boolean;
  onClose: () => void;
  context?: CommandExecutionContext;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  commandService,
  isOpen,
  onClose,
  context = {}
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [results, setResults] = useState<CommandSearchResult[]>([]);
  const [category, setCategory] = useState<CommandCategory | undefined>();
  const [isExecuting, setIsExecuting] = useState(false);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
      setQuery('');
      setSelectedIndex(0);
      setCategory(undefined);
    }
  }, [isOpen]);

  // Update search results when query changes
  useEffect(() => {
    if (!isOpen) return;

    const searchResults = query.trim() 
      ? commandService.searchCommands(query, category)
      : commandService.getCommandsByCategory(category || CommandCategory.QuickActions)
          .map(cmd => ({ command: cmd, score: 1, matches: [] }));
    
    setResults(searchResults);
    setSelectedIndex(0);
  }, [query, category, commandService, isOpen]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
          
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => (prev + 1) % results.length);
          break;
          
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => prev === 0 ? results.length - 1 : prev - 1);
          break;
          
        case 'Enter':
          e.preventDefault();
          executeSelected();
          break;
          
        case 'Tab':
          if (results.length > 0) {
            e.preventDefault();
            const selectedResult = results[selectedIndex];
            if (selectedResult) {
              toggleCategory(selectedResult.command.category);
            }
          }
          break;
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, results, selectedIndex, onClose]);

  // Scroll selected item into view
  useEffect(() => {
    if (resultsRef.current && results.length > 0) {
      const selectedElement = resultsRef.current.children[selectedIndex] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, results.length]);

  const executeSelected = async () => {
    if (results.length === 0 || isExecuting) return;
    
    const selectedResult = results[selectedIndex];
    if (!selectedResult) return;

    setIsExecuting(true);
    
    try {
      await commandService.executeCommand(selectedResult.command.id, context);
      onClose();
    } catch (error) {
      console.error('Command execution failed:', error);
      // TODO: Show error toast
    } finally {
      setIsExecuting(false);
    }
  };

  const toggleCategory = (targetCategory: CommandCategory) => {
    if (category === targetCategory) {
      setCategory(undefined);
    } else {
      setCategory(targetCategory);
      setQuery('');
    }
  };

  const highlightMatches = (text: string, matches: Array<{ indices: number[][] }>) => {
    if (!matches || matches.length === 0) {
      return <span>{text}</span>;
    }

    const allIndices = matches.flatMap(match => match.indices).flat();
    if (allIndices.length === 0) {
      return <span>{text}</span>;
    }

    const segments: Array<{ text: string; highlight: boolean }> = [];
    let lastIndex = 0;

    // Sort indices
    const sortedIndices = allIndices.sort((a, b) => a - b);
    
    for (let i = 0; i < sortedIndices.length; i += 2) {
      const start = sortedIndices[i];
      const end = sortedIndices[i + 1] + 1;

      if (start > lastIndex) {
        segments.push({ text: text.slice(lastIndex, start), highlight: false });
      }
      
      segments.push({ text: text.slice(start, end), highlight: true });
      lastIndex = end;
    }

    if (lastIndex < text.length) {
      segments.push({ text: text.slice(lastIndex), highlight: false });
    }

    return (
      <span>
        {segments.map((segment, i) => 
          segment.highlight ? (
            <mark key={i} style={{ backgroundColor: '#fbbf24', color: '#000' }}>
              {segment.text}
            </mark>
          ) : (
            <span key={i}>{segment.text}</span>
          )
        )}
      </span>
    );
  };

  const getCategoryIcon = (category: CommandCategory): string => {
    const icons: Record<CommandCategory, string> = {
      [CommandCategory.QuickActions]: '⚡',
      [CommandCategory.ChatPresets]: '💬',
      [CommandCategory.Tools]: '🔧',
      [CommandCategory.Git]: '📦',
      [CommandCategory.Terminal]: '🖥️',
      [CommandCategory.Index]: '🔍',
      [CommandCategory.Theme]: '🎨',
      [CommandCategory.Settings]: '⚙️',
      [CommandCategory.Navigation]: '🧭',
      [CommandCategory.Editor]: '📝'
    };
    return icons[category] || '•';
  };

  const getCategoryName = (category: CommandCategory): string => {
    return category.charAt(0).toUpperCase() + category.slice(1).replace(/([A-Z])/g, ' $1');
  };

  const groupedResults = useMemo(() => {
    const groups: Record<string, CommandSearchResult[]> = {};
    
    for (const result of results) {
      const cat = result.command.category;
      if (!groups[cat]) {
        groups[cat] = [];
      }
      groups[cat].push(result);
    }
    
    return groups;
  }, [results]);

  if (!isOpen) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '20vh'
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div 
        style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          width: '600px',
          maxWidth: '90vw',
          maxHeight: '60vh',
          overflow: 'hidden',
          border: '1px solid #e5e7eb'
        }}
      >
        {/* Header with search input */}
        <div style={{ 
          padding: '20px 24px 16px',
          borderBottom: '1px solid #f3f4f6'
        }}>
          <div style={{ position: 'relative' }}>
            <input
              ref={inputRef}
              type="text"
              placeholder={category ? `Search ${getCategoryName(category)}...` : 'Type a command or search...'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 16px',
                border: '2px solid #e5e7eb',
                borderRadius: '8px',
                fontSize: '16px',
                outline: 'none',
                transition: 'border-color 0.2s',
              }}
              onFocus={(e) => {
                e.target.style.borderColor = '#3b82f6';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = '#e5e7eb';
              }}
            />
            
            {category && (
              <div 
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '14px',
                  color: '#6b7280'
                }}
              >
                <span>{getCategoryIcon(category)} {getCategoryName(category)}</span>
                <button
                  onClick={() => setCategory(undefined)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#9ca3af',
                    cursor: 'pointer',
                    padding: '2px'
                  }}
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Category filters */}
          {!category && query.length === 0 && (
            <div style={{ 
              display: 'flex', 
              gap: '8px', 
              marginTop: '12px',
              flexWrap: 'wrap'
            }}>
              {Object.values(CommandCategory).map(cat => (
                <button
                  key={cat}
                  onClick={() => toggleCategory(cat)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    border: '1px solid #e5e7eb',
                    borderRadius: '20px',
                    backgroundColor: 'white',
                    fontSize: '12px',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.borderColor = '#d1d5db';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'white';
                    e.currentTarget.style.borderColor = '#e5e7eb';
                  }}
                >
                  <span>{getCategoryIcon(cat)}</span>
                  <span>{getCategoryName(cat)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        <div 
          ref={resultsRef}
          style={{
            maxHeight: '400px',
            overflowY: 'auto',
            padding: '8px'
          }}
        >
          {results.length === 0 ? (
            <div style={{ 
              padding: '40px 24px',
              textAlign: 'center',
              color: '#6b7280'
            }}>
              {query ? 'No commands found' : 'Start typing to search commands'}
            </div>
          ) : (
            <div>
              {category ? (
                // Single category results
                results.map((result, index) => (
                  <CommandItem
                    key={result.command.id}
                    result={result}
                    isSelected={index === selectedIndex}
                    onClick={() => {
                      setSelectedIndex(index);
                      executeSelected();
                    }}
                    highlightMatches={highlightMatches}
                  />
                ))
              ) : (
                // Grouped results by category
                Object.entries(groupedResults).map(([cat, categoryResults]) => (
                  <div key={cat} style={{ marginBottom: '16px' }}>
                    <div style={{
                      fontSize: '12px',
                      fontWeight: 'bold',
                      color: '#6b7280',
                      padding: '8px 16px 4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <span>{getCategoryIcon(cat as CommandCategory)}</span>
                      <span>{getCategoryName(cat as CommandCategory)}</span>
                    </div>
                    {categoryResults.map((result) => {
                      const globalIndex = results.indexOf(result);
                      return (
                        <CommandItem
                          key={result.command.id}
                          result={result}
                          isSelected={globalIndex === selectedIndex}
                          onClick={() => {
                            setSelectedIndex(globalIndex);
                            executeSelected();
                          }}
                          highlightMatches={highlightMatches}
                        />
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 24px',
          borderTop: '1px solid #f3f4f6',
          backgroundColor: '#f9fafb',
          fontSize: '12px',
          color: '#6b7280',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', gap: '16px' }}>
            <span><kbd>↑↓</kbd> Navigate</span>
            <span><kbd>Enter</kbd> Execute</span>
            <span><kbd>Tab</kbd> Filter</span>
            <span><kbd>Esc</kbd> Close</span>
          </div>
          {results.length > 0 && (
            <span>{results.length} result{results.length !== 1 ? 's' : ''}</span>
          )}
        </div>
      </div>
    </div>
  );
};

interface CommandItemProps {
  result: CommandSearchResult;
  isSelected: boolean;
  onClick: () => void;
  highlightMatches: (text: string, matches: any[]) => React.ReactNode;
}

const CommandItem: React.FC<CommandItemProps> = ({
  result,
  isSelected,
  onClick,
  highlightMatches
}) => {
  const { command, matches } = result;

  return (
    <div
      onClick={onClick}
      style={{
        padding: '12px 16px',
        margin: '2px 8px',
        borderRadius: '8px',
        cursor: 'pointer',
        backgroundColor: isSelected ? '#eff6ff' : 'transparent',
        border: `2px solid ${isSelected ? '#3b82f6' : 'transparent'}`,
        transition: 'all 0.1s ease'
      }}
      onMouseEnter={(e) => {
        if (!isSelected) {
          e.currentTarget.style.backgroundColor = '#f9fafb';
        }
      }}
      onMouseLeave={(e) => {
        if (!isSelected) {
          e.currentTarget.style.backgroundColor = 'transparent';
        }
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {command.icon && (
          <span style={{ fontSize: '20px' }}>{command.icon}</span>
        )}
        
        <div style={{ flex: 1 }}>
          <div style={{ 
            fontSize: '14px', 
            fontWeight: '500',
            color: '#1f2937',
            marginBottom: '2px'
          }}>
            {highlightMatches(command.title, matches.filter(m => m.field === 'title'))}
          </div>
          
          {command.description && (
            <div style={{ 
              fontSize: '12px', 
              color: '#6b7280',
              lineHeight: '1.4'
            }}>
              {highlightMatches(command.description, matches.filter(m => m.field === 'description'))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {command.shortcut && (
            <kbd style={{
              padding: '2px 6px',
              backgroundColor: '#f3f4f6',
              border: '1px solid #d1d5db',
              borderRadius: '4px',
              fontSize: '10px',
              color: '#6b7280'
            }}>
              {command.shortcut}
            </kbd>
          )}
        </div>
      </div>
    </div>
  );
};