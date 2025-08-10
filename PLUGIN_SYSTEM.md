# Plugin System

A comprehensive plugin system inspired by MCP (Model Context Protocol) with sandboxed execution, streaming logs, and schema validation.

## 🏗️ Architecture

The plugin system consists of several core components:

- **Plugin Service** - Discovers, loads, and manages plugins
- **Plugin Registry** - Maintains a registry of loaded plugins and their tools
- **Plugin Sandbox** - Provides sandboxed execution environment using Node.js VM
- **Streaming Logs** - Real-time log streaming with subscription support
- **Plugin Tools Integration** - Bridges plugins with the existing tool system

## 📋 Plugin Manifest

Each plugin must include a `manifest.json` file defining its metadata, tools, and permissions:

```json
{
  "name": "example-plugin",
  "version": "1.0.0", 
  "description": "An example plugin",
  "author": "Plugin Author",
  "entry": "index.js",
  "timeout": 30000,
  "tools": [
    {
      "name": "example_tool",
      "description": "Does something useful",
      "handler": "exampleHandler",
      "schema": {
        "type": "object",
        "properties": {
          "input": {
            "type": "string",
            "description": "Input parameter"
          }
        },
        "required": ["input"]
      }
    }
  ],
  "permissions": {
    "filesystem": {
      "read": ["data/**/*"],
      "write": ["output/**/*"]
    },
    "network": {
      "allowedHosts": ["api.example.com"],
      "allowedPorts": [443, 80]
    },
    "commands": ["git", "npm"]
  },
  "environment": {
    "NODE_ENV": "production"
  }
}
```

## 🔧 Plugin Implementation

Plugin entry point (`index.js`):

```javascript
// Plugin functions are called with parameters and have access to context
async function exampleHandler(params) {
  const { input } = params;
  
  // Access plugin context
  context.logger.info('Processing input', { input });
  
  // Use utilities
  const data = await context.utils.readFile('data/example.txt');
  
  return {
    result: `Processed: ${input}`,
    timestamp: new Date().toISOString()
  };
}
```

## 🛡️ Security Features

### Sandboxed Execution
- Runs in isolated Node.js VM context
- Restricted access to Node.js APIs
- Limited module requires (only safe modules allowed)
- Memory and CPU limits

### Permission System
- **Filesystem permissions**: Control file read/write access with glob patterns
- **Network permissions**: Restrict HTTP requests to specific hosts/ports  
- **Command permissions**: Limit shell command execution
- **Environment access**: Control environment variable access

### Schema Validation
- Input parameter validation using JSON Schema
- Output response validation (optional)
- Type safety and error prevention

## 📊 Streaming Logs

Real-time log streaming with multiple levels:

```javascript
context.logger.info('Information message');
context.logger.warn('Warning message');  
context.logger.error('Error message');
context.logger.debug('Debug message');
```

## 🔍 Example Plugins

### OpenDocs Plugin
Search and retrieve documentation from local folders:

```javascript
// Search documentation
const results = await pluginService.executePlugin('opendocs@1.0.0', 'search_docs', {
  query: 'configuration',
  maxResults: 5
});

// Get document content
const content = await pluginService.executePlugin('opendocs@1.0.0', 'get_doc_content', {
  filePath: 'docs/api-reference.md'
});
```

### HTTPFetch Plugin  
HTTP client with validation and retry logic:

```javascript
// Fetch JSON data
const response = await pluginService.executePlugin('httpfetch@1.0.0', 'fetch_json', {
  url: 'https://api.example.com/data',
  schema: {
    type: 'object',
    properties: {
      id: { type: 'number' },
      name: { type: 'string' }
    }
  }
});

// Batch requests
const results = await pluginService.executePlugin('httpfetch@1.0.0', 'batch_fetch', {
  urls: ['https://api.example.com/user/1', 'https://api.example.com/user/2'],
  concurrency: 3
});
```

## 🚀 Usage

### Plugin Discovery
```typescript
const pluginService = container.get<IPluginService>(TYPES.PluginService);

// Initialize and discover plugins
await pluginService.initialize();
const plugins = pluginService.getLoadedPlugins();
```

### Plugin Execution
```typescript
// Execute a plugin tool
const result = await pluginService.executePlugin(
  'plugin-id@1.0.0',
  'tool-name', 
  { param1: 'value1' }
);

if (result.success) {
  console.log('Result:', result.result);
} else {
  console.error('Error:', result.error);
}
```

### Log Monitoring
```typescript
const streamingLogs = container.get<PluginStreamingLogs>(TYPES.PluginStreamingLogs);

// Subscribe to plugin logs
const subscription = streamingLogs.subscribe('plugin-id', (log) => {
  console.log(`[${log.level}] ${log.message}`);
});

// Unsubscribe when done
streamingLogs.unsubscribe(subscription);
```

## 💻 Plugin Management UI

The system includes a comprehensive management interface:

- **Plugin listing** with status indicators
- **Real-time log streaming** with filtering
- **Tool testing** with automatic parameter generation
- **Plugin activation/deactivation**
- **Hot reloading** for development

## 📁 Directory Structure

```
plugins/
├── opendocs/
│   ├── manifest.json
│   ├── index.js
│   └── docs/
│       ├── getting-started.md
│       ├── api-reference.md
│       └── troubleshooting.md
└── httpfetch/
    ├── manifest.json
    └── index.js
```

## 🧪 Testing

Run the plugin demo:

```bash
npm run build
node dist/demo/plugin-demo.js
```

## 🔧 Development

### Creating a New Plugin

1. **Create plugin directory**: `plugins/my-plugin/`
2. **Add manifest.json** with plugin metadata
3. **Implement index.js** with tool handlers
4. **Test using plugin manager UI**
5. **Deploy to plugins folder**

### Plugin Context API

Plugins have access to a rich context object:

```javascript
// Available in all plugin functions
context = {
  pluginId: 'my-plugin@1.0.0',
  pluginPath: '/path/to/plugin',
  permissions: { /* permission object */ },
  logger: {
    info(msg, data) { },
    warn(msg, data) { },
    error(msg, data) { },
    debug(msg, data) { }
  },
  utils: {
    validateSchema(data, schema) { },
    readFile(path) { },
    writeFile(path, content) { },
    httpRequest(options) { },
    execCommand(cmd, args) { }
  }
};
```

## 🚨 Error Handling

The system provides comprehensive error handling:

- **Schema validation errors** for invalid parameters
- **Permission denied errors** for unauthorized operations
- **Timeout errors** for long-running operations
- **Sandbox errors** for runtime failures
- **Plugin loading errors** for invalid manifests

## 📈 Performance

- **Lazy loading**: Plugins loaded on-demand
- **Caching**: Response caching for GET requests (HTTPFetch)
- **Connection pooling**: Reused connections for HTTP requests
- **Memory management**: Automatic cleanup and garbage collection
- **Timeout controls**: Configurable timeouts prevent hanging

## 🔄 Integration

The plugin system integrates seamlessly with:

- **Existing tool system** via `PluginToolsService`
- **Dependency injection** container
- **Chat service** for contextual tool calls
- **Settings service** for configuration
- **Streaming logs** for debugging

This plugin system provides a secure, flexible, and powerful way to extend the AI assistant's capabilities while maintaining isolation and safety.