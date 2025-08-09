import React, { useState } from 'react';
import { MonacoEditorWithActions, VibeCodeMonaco } from '@shmish-code/monaco';

const ExampleApp: React.FC = () => {
  const [code, setCode] = useState(`// Example TypeScript code
interface User {
  id: number;
  name: string;
  email: string;
}

function getUserById(users: User[], id: number): User | undefined {
  for (let i = 0; i < users.length; i++) {
    if (users[i].id === id) {
      return users[i];
    }
  }
  return undefined;
}

const users: User[] = [
  { id: 1, name: "Alice", email: "alice@example.com" },
  { id: 2, name: "Bob", email: "bob@example.com" }
];

const user = getUserById(users, 1);
console.log(user?.name);`);

  const [chatMessages, setChatMessages] = useState<Array<{
    prompt: string;
    context: any;
    timestamp: Date;
  }>>([]);

  const handleSendToChat = (prompt: string, context: any) => {
    console.log('📨 Sending to chat:', prompt);
    
    // Add to chat history
    setChatMessages(prev => [...prev, {
      prompt,
      context,
      timestamp: new Date()
    }]);

    // In a real app, you would send this to your chat service
    // chatService.sendMessage(prompt);
  };

  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    console.log('💾 Code updated:', newCode.length, 'characters');
  };

  const handleSelectionChange = (selections: any[]) => {
    if (selections.length > 1) {
      console.log('🎯 Multi-cursor active:', selections.length, 'cursors');
    }
  };

  return (
    <div style={{ 
      height: '100vh', 
      display: 'flex', 
      flexDirection: 'column',
      fontFamily: 'Arial, sans-serif'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px',
        backgroundColor: '#f5f5f5',
        borderBottom: '1px solid #ddd'
      }}>
        <h1 style={{ margin: 0, fontSize: '20px' }}>
          🎯 VibeCode Monaco Integration Demo
        </h1>
        <p style={{ margin: '4px 0 0', color: '#666', fontSize: '14px' }}>
          Try selecting code and using right-click actions: Explain, Refactor, Test, Docstring, Fix
        </p>
      </div>

      {/* Main content area */}
      <div style={{ 
        flex: 1, 
        display: 'flex',
        overflow: 'hidden'
      }}>
        {/* Monaco Editor */}
        <div style={{ 
          flex: 2,
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{
            padding: '8px 16px',
            backgroundColor: '#fafafa',
            borderBottom: '1px solid #eee',
            fontSize: '12px',
            color: '#666'
          }}>
            📁 example.ts • TypeScript • Monaco with VibeCode Actions
          </div>
          
          <MonacoEditorWithActions
            filePath="example.ts"
            language="typescript"
            value={code}
            onChange={handleCodeChange}
            onSelectionChange={handleSelectionChange}
            onSendToChat={handleSendToChat}
            enableCodeActions={true}
            enableSelectionToPrompt={true}
            enableMultiCursor={true}
            theme="light"
            height="100%"
            config={{
              agentEndpoint: '/api/agent', // Your agent service URL
              enableCodeActions: true,
              enableHover: true,
              supportedLanguages: ['typescript', 'javascript', 'python']
            }}
          />
        </div>

        {/* Chat history sidebar */}
        <div style={{ 
          width: '400px',
          borderLeft: '1px solid #ddd',
          backgroundColor: '#fafafa',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{
            padding: '12px 16px',
            backgroundColor: '#f0f0f0',
            borderBottom: '1px solid #ddd',
            fontWeight: 'bold',
            fontSize: '14px'
          }}>
            💬 Chat Prompts ({chatMessages.length})
          </div>
          
          <div style={{
            flex: 1,
            overflow: 'auto',
            padding: '16px'
          }}>
            {chatMessages.length === 0 ? (
              <div style={{ 
                textAlign: 'center', 
                color: '#888', 
                fontSize: '14px',
                marginTop: '40px'
              }}>
                <p>🤖 No prompts sent yet</p>
                <p style={{ fontSize: '12px' }}>
                  Select code in the editor and choose<br/>
                  "Send to Chat" to see prompts here
                </p>
              </div>
            ) : (
              chatMessages.map((message, index) => (
                <div key={index} style={{
                  marginBottom: '16px',
                  padding: '12px',
                  backgroundColor: 'white',
                  borderRadius: '8px',
                  border: '1px solid #e5e7eb',
                  fontSize: '13px'
                }}>
                  <div style={{
                    fontSize: '11px',
                    color: '#666',
                    marginBottom: '8px',
                    fontWeight: 'bold'
                  }}>
                    {message.timestamp.toLocaleTimeString()} • 
                    {message.context?.fileInfo?.language} • 
                    Lines {message.context?.selection?.startLine}-{message.context?.selection?.endLine}
                  </div>
                  
                  <pre style={{
                    fontSize: '11px',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0,
                    maxHeight: '200px',
                    overflow: 'auto',
                    lineHeight: '1.4'
                  }}>
                    {message.prompt}
                  </pre>
                </div>
              ))
            )}
          </div>
          
          {chatMessages.length > 0 && (
            <div style={{
              padding: '12px 16px',
              borderTop: '1px solid #ddd',
              backgroundColor: '#f9f9f9'
            }}>
              <button
                onClick={() => setChatMessages([])}
                style={{
                  width: '100%',
                  padding: '8px',
                  border: '1px solid #ddd',
                  backgroundColor: 'white',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px'
                }}
              >
                🗑️ Clear History
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Footer with instructions */}
      <div style={{
        padding: '12px 16px',
        backgroundColor: '#f0f0f0',
        borderTop: '1px solid #ddd',
        fontSize: '12px',
        color: '#666'
      }}>
        <strong>💡 How to use:</strong>
        &nbsp;&nbsp;
        1. Select code in the editor
        &nbsp;&nbsp;•&nbsp;&nbsp;
        2. Right-click for actions (Explain, Refactor, Test, etc.)
        &nbsp;&nbsp;•&nbsp;&nbsp;
        3. Use Ctrl/Cmd+Click for multi-cursor
        &nbsp;&nbsp;•&nbsp;&nbsp;
        4. Watch prompts appear in the sidebar
      </div>
    </div>
  );
};

export default ExampleApp;