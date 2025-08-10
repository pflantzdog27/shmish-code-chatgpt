import React, { useState, useEffect } from 'react';
import { 
  IPluginService, 
  LoadedPlugin, 
  PluginExecutionResult, 
  PluginLogEntry,
  PluginStreamingLogs
} from '../../services/plugins/interfaces.js';
import { Button } from './Button.js';

interface PluginManagerProps {
  pluginService: IPluginService;
  streamingLogs: PluginStreamingLogs;
}

export const PluginManager: React.FC<PluginManagerProps> = ({ 
  pluginService, 
  streamingLogs 
}) => {
  const [plugins, setPlugins] = useState<LoadedPlugin[]>([]);
  const [selectedPlugin, setSelectedPlugin] = useState<LoadedPlugin | null>(null);
  const [logs, setLogs] = useState<PluginLogEntry[]>([]);
  const [logSubscription, setLogSubscription] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Map<string, PluginExecutionResult>>(new Map());
  const [loading, setLoading] = useState(false);
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    loadPlugins();
  }, []);

  useEffect(() => {
    if (selectedPlugin) {
      // Subscribe to logs for selected plugin
      if (logSubscription) {
        streamingLogs.unsubscribe(logSubscription);
      }

      const subscription = streamingLogs.subscribe(selectedPlugin.id, (log) => {
        setLogs(prev => [...prev.slice(-999), log]); // Keep last 1000 logs
      });

      setLogSubscription(subscription);

      // Load recent logs
      const recentLogs = streamingLogs.getRecentLogs(selectedPlugin.id, 100);
      setLogs(recentLogs);

      return () => {
        if (subscription) {
          streamingLogs.unsubscribe(subscription);
        }
      };
    }
  }, [selectedPlugin]);

  const loadPlugins = async () => {
    try {
      setLoading(true);
      const loadedPlugins = pluginService.getLoadedPlugins();
      setPlugins(loadedPlugins);
    } catch (error) {
      console.error('Failed to load plugins:', error);
    } finally {
      setLoading(false);
    }
  };

  const discoverPlugins = async () => {
    try {
      setLoading(true);
      const discoveredPlugins = await pluginService.discoverPlugins();
      setPlugins(discoveredPlugins);
    } catch (error) {
      console.error('Failed to discover plugins:', error);
    } finally {
      setLoading(false);
    }
  };

  const togglePlugin = async (plugin: LoadedPlugin) => {
    try {
      if (plugin.active) {
        await pluginService.deactivatePlugin(plugin.id);
      } else {
        await pluginService.activatePlugin(plugin.id);
      }
      await loadPlugins();
    } catch (error) {
      console.error('Failed to toggle plugin:', error);
    }
  };

  const reloadPlugin = async (plugin: LoadedPlugin) => {
    try {
      setLoading(true);
      await pluginService.reloadPlugin(plugin.id);
      await loadPlugins();
      if (selectedPlugin?.id === plugin.id) {
        const reloadedPlugin = pluginService.getPluginById(plugin.id);
        setSelectedPlugin(reloadedPlugin || null);
      }
    } catch (error) {
      console.error('Failed to reload plugin:', error);
    } finally {
      setLoading(false);
    }
  };

  const testPlugin = async (plugin: LoadedPlugin, toolName: string) => {
    try {
      // Create simple test parameters based on schema
      const tool = plugin.manifest.tools.find(t => t.name === toolName);
      if (!tool) return;

      const testParams = createTestParameters(tool.schema);
      
      const result = await pluginService.executePlugin(plugin.id, toolName, testParams);
      
      setTestResults(prev => new Map(prev).set(`${plugin.id}:${toolName}`, result));
    } catch (error) {
      console.error('Plugin test failed:', error);
      setTestResults(prev => new Map(prev).set(`${plugin.id}:${toolName}`, {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        logs: [],
        duration: 0
      }));
    }
  };

  const createTestParameters = (schema: any): any => {
    const params: any = {};
    
    if (schema.properties) {
      for (const [key, prop] of Object.entries(schema.properties)) {
        const propSchema = prop as any;
        
        if (propSchema.default !== undefined) {
          params[key] = propSchema.default;
        } else {
          // Create simple test values based on type
          switch (propSchema.type) {
            case 'string':
              params[key] = propSchema.enum ? propSchema.enum[0] : 'test';
              break;
            case 'number':
              params[key] = 1;
              break;
            case 'boolean':
              params[key] = true;
              break;
            case 'array':
              params[key] = [];
              break;
            case 'object':
              params[key] = {};
              break;
          }
        }
      }
    }

    return params;
  };

  const getStatusColor = (plugin: LoadedPlugin): string => {
    if (!plugin.active) return '#6b7280'; // Gray
    return plugin.sandbox ? '#10b981' : '#f59e0b'; // Green or Orange
  };

  const getLogLevelColor = (level: string): string => {
    switch (level) {
      case 'error': return '#dc2626';
      case 'warn': return '#f59e0b';
      case 'info': return '#3b82f6';
      case 'debug': return '#6b7280';
      default: return '#374151';
    }
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '600px',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      backgroundColor: 'white'
    }}>
      {/* Header */}
      <div style={{
        padding: '16px',
        borderBottom: '1px solid #f3f4f6',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>
          Plugin Manager
        </h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button 
            onClick={loadPlugins}
            disabled={loading}
            variant="secondary"
          >
            Refresh
          </Button>
          <Button 
            onClick={discoverPlugins}
            disabled={loading}
            variant="primary"
          >
            Discover
          </Button>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Plugin List */}
        <div style={{
          width: '300px',
          borderRight: '1px solid #f3f4f6',
          overflow: 'auto',
          padding: '16px'
        }}>
          <h4 style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '12px' }}>
            Loaded Plugins ({plugins.length})
          </h4>
          
          {plugins.map(plugin => (
            <div
              key={plugin.id}
              onClick={() => setSelectedPlugin(plugin)}
              style={{
                padding: '12px',
                border: `2px solid ${selectedPlugin?.id === plugin.id ? '#3b82f6' : '#e5e7eb'}`,
                borderRadius: '6px',
                marginBottom: '8px',
                cursor: 'pointer',
                backgroundColor: selectedPlugin?.id === plugin.id ? '#eff6ff' : 'white'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div 
                  style={{ 
                    width: '8px', 
                    height: '8px', 
                    borderRadius: '50%', 
                    backgroundColor: getStatusColor(plugin) 
                  }} 
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: '14px' }}>
                    {plugin.manifest.name}
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>
                    v{plugin.manifest.version} • {plugin.manifest.tools.length} tools
                  </div>
                </div>
              </div>
              
              <div style={{ 
                marginTop: '8px', 
                fontSize: '12px', 
                color: '#374151' 
              }}>
                {plugin.manifest.description}
              </div>
              
              <div style={{ 
                marginTop: '8px', 
                display: 'flex', 
                gap: '4px' 
              }}>
                <Button
                  onClick={(e) => {
                    e?.stopPropagation();
                    togglePlugin(plugin);
                  }}
                  variant={plugin.active ? 'danger' : 'primary'}
                  style={{ fontSize: '10px', padding: '4px 8px' }}
                >
                  {plugin.active ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  onClick={(e) => {
                    e?.stopPropagation();
                    reloadPlugin(plugin);
                  }}
                  variant="secondary"
                  style={{ fontSize: '10px', padding: '4px 8px' }}
                >
                  Reload
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Plugin Details */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {selectedPlugin ? (
            <>
              {/* Plugin Info */}
              <div style={{ padding: '16px', borderBottom: '1px solid #f3f4f6' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 'bold' }}>
                      {selectedPlugin.manifest.name}
                    </h4>
                    <p style={{ margin: '4px 0', color: '#6b7280', fontSize: '14px' }}>
                      {selectedPlugin.manifest.description}
                    </p>
                    <div style={{ fontSize: '12px', color: '#6b7280' }}>
                      Version: {selectedPlugin.manifest.version} | 
                      Author: {selectedPlugin.manifest.author} | 
                      Status: {selectedPlugin.active ? 'Active' : 'Inactive'}
                    </div>
                  </div>
                  <Button
                    onClick={() => setShowLogs(!showLogs)}
                    variant="secondary"
                    style={{ fontSize: '12px' }}
                  >
                    {showLogs ? 'Hide Logs' : 'Show Logs'}
                  </Button>
                </div>
              </div>

              {/* Tools */}
              <div style={{ 
                flex: showLogs ? 0.6 : 1, 
                overflow: 'auto', 
                padding: '16px' 
              }}>
                <h5 style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '12px' }}>
                  Tools ({selectedPlugin.manifest.tools.length})
                </h5>
                
                {selectedPlugin.manifest.tools.map(tool => {
                  const testKey = `${selectedPlugin.id}:${tool.name}`;
                  const testResult = testResults.get(testKey);
                  
                  return (
                    <div 
                      key={tool.name}
                      style={{
                        border: '1px solid #e5e7eb',
                        borderRadius: '6px',
                        padding: '12px',
                        marginBottom: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 'bold', fontSize: '14px' }}>
                            {tool.name}
                          </div>
                          <div style={{ fontSize: '12px', color: '#6b7280', margin: '4px 0' }}>
                            {tool.description}
                          </div>
                          <div style={{ fontSize: '11px', color: '#374151' }}>
                            Handler: {tool.handler}
                          </div>
                        </div>
                        <Button
                          onClick={() => testPlugin(selectedPlugin, tool.name)}
                          disabled={!selectedPlugin.active}
                          variant="secondary"
                          style={{ fontSize: '10px', padding: '4px 8px' }}
                        >
                          Test
                        </Button>
                      </div>
                      
                      {testResult && (
                        <div style={{
                          marginTop: '8px',
                          padding: '8px',
                          backgroundColor: testResult.success ? '#f0fdf4' : '#fef2f2',
                          borderRadius: '4px',
                          fontSize: '11px'
                        }}>
                          <div style={{ 
                            color: testResult.success ? '#166534' : '#dc2626',
                            fontWeight: 'bold'
                          }}>
                            {testResult.success ? '✅ Success' : '❌ Failed'}
                          </div>
                          {testResult.success ? (
                            <pre style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}>
                              {JSON.stringify(testResult.result, null, 2)}
                            </pre>
                          ) : (
                            <div style={{ color: '#dc2626', margin: '4px 0' }}>
                              {testResult.error}
                            </div>
                          )}
                          <div style={{ color: '#6b7280' }}>
                            Duration: {testResult.duration}ms
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Logs */}
              {showLogs && (
                <div style={{
                  flex: 0.4,
                  borderTop: '1px solid #f3f4f6',
                  padding: '16px',
                  backgroundColor: '#f8fafc'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <h5 style={{ fontSize: '14px', fontWeight: 'bold', margin: 0 }}>
                      Plugin Logs ({logs.length})
                    </h5>
                    <Button
                      onClick={() => {
                        streamingLogs.clearLogs(selectedPlugin.id);
                        setLogs([]);
                      }}
                      variant="secondary"
                      style={{ fontSize: '10px', padding: '4px 8px' }}
                    >
                      Clear
                    </Button>
                  </div>
                  
                  <div style={{
                    height: '150px',
                    overflow: 'auto',
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '4px',
                    padding: '8px',
                    fontFamily: 'monospace',
                    fontSize: '11px'
                  }}>
                    {logs.map((log, index) => (
                      <div 
                        key={index}
                        style={{ 
                          marginBottom: '2px',
                          color: getLogLevelColor(log.level)
                        }}
                      >
                        <span style={{ color: '#6b7280' }}>
                          [{log.timestamp.toISOString()}]
                        </span>{' '}
                        <span style={{ fontWeight: 'bold' }}>
                          [{log.level.toUpperCase()}]
                        </span>{' '}
                        {log.message}
                        {log.data && (
                          <div style={{ 
                            marginLeft: '16px', 
                            color: '#374151',
                            fontSize: '10px'
                          }}>
                            {JSON.stringify(log.data)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#6b7280'
            }}>
              Select a plugin to view details
            </div>
          )}
        </div>
      </div>
    </div>
  );
};