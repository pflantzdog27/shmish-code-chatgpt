import React, { useEffect, useRef, useState, useCallback } from 'react';
import { IPtyTerminal } from '../../services/terminal/interfaces.js';

interface TerminalProps {
  terminal: IPtyTerminal;
  className?: string;
  style?: React.CSSProperties;
}

export const Terminal: React.FC<TerminalProps> = ({ 
  terminal, 
  className = '',
  style = {}
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [output, setOutput] = useState<string>('');
  const [isActive, setIsActive] = useState(true);

  const handleKeyPress = useCallback((event: KeyboardEvent) => {
    if (!isActive) return;
    
    event.preventDefault();
    
    let input = '';
    
    if (event.key === 'Enter') {
      input = '\r';
    } else if (event.key === 'Backspace') {
      input = '\b';
    } else if (event.key === 'Tab') {
      input = '\t';
    } else if (event.key === 'ArrowUp') {
      input = '\u001b[A';
    } else if (event.key === 'ArrowDown') {
      input = '\u001b[B';
    } else if (event.key === 'ArrowRight') {
      input = '\u001b[C';
    } else if (event.key === 'ArrowLeft') {
      input = '\u001b[D';
    } else if (event.key.length === 1) {
      input = event.key;
    } else if (event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key === 'c') {
        input = '\u0003'; // Ctrl+C
      } else if (key === 'd') {
        input = '\u0004'; // Ctrl+D
      } else if (key === 'z') {
        input = '\u001a'; // Ctrl+Z
      }
    }
    
    if (input) {
      terminal.write(input);
    }
  }, [terminal, isActive]);

  useEffect(() => {
    const handleData = (data: string) => {
      setOutput(prev => prev + data);
    };

    const handleExit = (code: number, signal?: number) => {
      setIsActive(false);
      setOutput(prev => prev + `\n\n[Process exited with code ${code}${signal ? ` (signal: ${signal})` : ''}]\n`);
    };

    terminal.onData(handleData);
    terminal.onExit(handleExit);

    return () => {
      setIsActive(false);
    };
  }, [terminal]);

  useEffect(() => {
    if (terminalRef.current && isActive) {
      terminalRef.current.focus();
      document.addEventListener('keydown', handleKeyPress);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [handleKeyPress, isActive]);

  const handleClick = useCallback(() => {
    if (terminalRef.current && isActive) {
      terminalRef.current.focus();
    }
  }, [isActive]);

  const defaultStyle: React.CSSProperties = {
    backgroundColor: '#1e1e1e',
    color: '#ffffff',
    fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
    fontSize: '14px',
    padding: '16px',
    height: '400px',
    overflowY: 'auto',
    border: '1px solid #333',
    borderRadius: '4px',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
    cursor: 'text',
    outline: 'none',
    ...style
  };

  return (
    <div
      ref={terminalRef}
      className={className}
      style={defaultStyle}
      onClick={handleClick}
      tabIndex={0}
    >
      {output}
      {isActive && <span style={{ backgroundColor: '#ffffff', color: '#1e1e1e' }}>█</span>}
    </div>
  );
};