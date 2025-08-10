import { injectable } from 'inversify';
import * as vm from 'vm';
import * as fs from 'fs/promises';
import * as path from 'path';
import { 
  PluginSandbox, 
  PluginExecutionResult, 
  PluginContext, 
  PluginLogger, 
  PluginUtils,
  LoadedPlugin,
  PluginLogEntry,
  ValidationResult,
  HttpRequestOptions,
  HttpResponse,
  ExecResult,
  ToolSchema,
  IPluginSandboxFactory
} from './interfaces.js';
import { spawn } from 'child_process';

@injectable()
export class PluginSandboxFactory implements IPluginSandboxFactory {
  async createSandbox(plugin: LoadedPlugin): Promise<PluginSandbox> {
    return new NodeVMPluginSandbox(plugin);
  }
}

export class NodeVMPluginSandbox implements PluginSandbox {
  private plugin: LoadedPlugin;
  private context: vm.Context | null = null;
  private logs: PluginLogEntry[] = [];
  private disposed = false;

  constructor(plugin: LoadedPlugin) {
    this.plugin = plugin;
  }

  async execute(toolName: string, parameters: any, timeout?: number): Promise<PluginExecutionResult> {
    if (this.disposed) {
      throw new Error('Sandbox has been disposed');
    }

    const startTime = Date.now();
    const effectiveTimeout = timeout || this.plugin.manifest.timeout || 30000;

    try {
      // Find the tool in the plugin manifest
      const tool = this.plugin.manifest.tools.find(t => t.name === toolName);
      if (!tool) {
        throw new Error(`Tool '${toolName}' not found in plugin '${this.plugin.manifest.name}'`);
      }

      // Validate parameters against schema
      const validation = this.validateSchema(parameters, tool.schema);
      if (!validation.valid) {
        throw new Error(`Parameter validation failed: ${validation.errors.join(', ')}`);
      }

      // Create sandbox context if not exists
      if (!this.context) {
        await this.createContext();
      }

      // Execute with timeout
      const result = await Promise.race([
        this.executeInContext(tool.handler, parameters),
        this.createTimeoutPromise(effectiveTimeout)
      ]);

      const duration = Date.now() - startTime;

      return {
        success: true,
        result,
        logs: [...this.logs],
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      this.log('error', `Tool execution failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        logs: [...this.logs],
        duration
      };
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.context = null;
    this.logs = [];
  }

  private async createContext(): Promise<void> {
    // Read the plugin script
    const scriptPath = path.resolve(this.plugin.path, this.plugin.manifest.entry);
    const scriptContent = await fs.readFile(scriptPath, 'utf-8');

    // Create plugin context
    const pluginContext: PluginContext = {
      pluginId: this.plugin.id,
      pluginPath: this.plugin.path,
      permissions: this.plugin.manifest.permissions || {},
      logger: this.createLogger(),
      utils: this.createUtils()
    };

    // Create sandbox environment
    const sandbox = {
      console: {
        log: (msg: any) => this.log('info', String(msg)),
        error: (msg: any) => this.log('error', String(msg)),
        warn: (msg: any) => this.log('warn', String(msg)),
        debug: (msg: any) => this.log('debug', String(msg))
      },
      context: pluginContext,
      require: this.createRequire(),
      process: {
        env: this.plugin.manifest.environment || {},
        argv: [],
        cwd: () => this.plugin.path
      },
      Buffer,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      global: {},
      __dirname: this.plugin.path,
      __filename: scriptPath
    };

    // Create VM context
    this.context = vm.createContext(sandbox);

    // Execute the plugin script
    const script = new vm.Script(scriptContent, { filename: scriptPath });
    script.runInContext(this.context, { timeout: 5000 });
  }

  private async executeInContext(handlerName: string, parameters: any): Promise<any> {
    if (!this.context) {
      throw new Error('Context not initialized');
    }

    // Get the handler function
    const handler = this.context[handlerName];
    if (typeof handler !== 'function') {
      throw new Error(`Handler '${handlerName}' is not a function`);
    }

    // Execute the handler
    const code = `(async () => { return await ${handlerName}(${JSON.stringify(parameters)}); })()`;
    const script = new vm.Script(code);
    const result = script.runInContext(this.context);
    
    // Handle promises
    if (result && typeof result.then === 'function') {
      return await result;
    }
    
    return result;
  }

  private createTimeoutPromise(timeout: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Plugin execution timed out after ${timeout}ms`));
      }, timeout);
    });
  }

  private createLogger(): PluginLogger {
    return {
      info: (message: string, data?: any) => this.log('info', message, data),
      warn: (message: string, data?: any) => this.log('warn', message, data),
      error: (message: string, data?: any) => this.log('error', message, data),
      debug: (message: string, data?: any) => this.log('debug', message, data)
    };
  }

  private createUtils(): PluginUtils {
    return {
      validateSchema: (data: any, schema: ToolSchema) => this.validateSchema(data, schema),
      readFile: (filePath: string) => this.readFile(filePath),
      writeFile: (filePath: string, content: string) => this.writeFile(filePath, content),
      httpRequest: (options: HttpRequestOptions) => this.httpRequest(options),
      execCommand: (command: string, args?: string[]) => this.execCommand(command, args)
    };
  }

  private createRequire(): any {
    // Restricted require function that only allows specific modules
    const allowedModules = ['path', 'crypto', 'util', 'url', 'querystring'];
    
    return (moduleName: string) => {
      if (allowedModules.includes(moduleName)) {
        return require(moduleName);
      }
      throw new Error(`Module '${moduleName}' is not allowed in plugin sandbox`);
    };
  }

  private log(level: 'info' | 'warn' | 'error' | 'debug', message: string, data?: any): void {
    const logEntry: PluginLogEntry = {
      timestamp: new Date(),
      level,
      message,
      data
    };
    this.logs.push(logEntry);

    // Keep only last 1000 log entries
    if (this.logs.length > 1000) {
      this.logs = this.logs.slice(-1000);
    }
  }

  private validateSchema(data: any, schema: ToolSchema): ValidationResult {
    const errors: string[] = [];

    if (schema.type !== 'object' || typeof data !== 'object' || data === null) {
      errors.push('Data must be an object');
      return { valid: false, errors };
    }

    // Check required properties
    if (schema.required) {
      for (const required of schema.required) {
        if (!(required in data)) {
          errors.push(`Missing required property: ${required}`);
        }
      }
    }

    // Validate properties
    for (const [key, propSchema] of Object.entries(schema.properties || {})) {
      if (key in data) {
        const propErrors = this.validateProperty(data[key], propSchema, key);
        errors.push(...propErrors);
      }
    }

    return { valid: errors.length === 0, errors };
  }

  private validateProperty(value: any, schema: any, path: string): string[] {
    const errors: string[] = [];

    if (schema.enum && !schema.enum.includes(value)) {
      errors.push(`${path} must be one of: ${schema.enum.join(', ')}`);
      return errors;
    }

    switch (schema.type) {
      case 'string':
        if (typeof value !== 'string') {
          errors.push(`${path} must be a string`);
        }
        break;
      case 'number':
        if (typeof value !== 'number') {
          errors.push(`${path} must be a number`);
        }
        break;
      case 'boolean':
        if (typeof value !== 'boolean') {
          errors.push(`${path} must be a boolean`);
        }
        break;
      case 'array':
        if (!Array.isArray(value)) {
          errors.push(`${path} must be an array`);
        } else if (schema.items) {
          value.forEach((item, index) => {
            const itemErrors = this.validateProperty(item, schema.items, `${path}[${index}]`);
            errors.push(...itemErrors);
          });
        }
        break;
      case 'object':
        if (typeof value !== 'object' || value === null) {
          errors.push(`${path} must be an object`);
        }
        break;
    }

    return errors;
  }

  private async readFile(filePath: string): Promise<string> {
    // Check permissions
    const permissions = this.plugin.manifest.permissions?.filesystem?.read || [];
    const resolvedPath = path.resolve(this.plugin.path, filePath);
    
    if (!this.checkFilePermission(resolvedPath, permissions)) {
      throw new Error(`File access denied: ${filePath}`);
    }

    return await fs.readFile(resolvedPath, 'utf-8');
  }

  private async writeFile(filePath: string, content: string): Promise<void> {
    // Check permissions
    const permissions = this.plugin.manifest.permissions?.filesystem?.write || [];
    const resolvedPath = path.resolve(this.plugin.path, filePath);
    
    if (!this.checkFilePermission(resolvedPath, permissions)) {
      throw new Error(`File write access denied: ${filePath}`);
    }

    await fs.writeFile(resolvedPath, content, 'utf-8');
  }

  private checkFilePermission(filePath: string, patterns: string[]): boolean {
    if (patterns.length === 0) return false;
    
    for (const pattern of patterns) {
      const resolvedPattern = path.resolve(this.plugin.path, pattern);
      if (filePath.startsWith(resolvedPattern)) {
        return true;
      }
      // Simple glob pattern matching
      if (pattern.includes('*') && this.matchesGlob(filePath, resolvedPattern)) {
        return true;
      }
    }
    return false;
  }

  private matchesGlob(filePath: string, pattern: string): boolean {
    const regex = pattern
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(regex).test(filePath);
  }

  private async httpRequest(options: HttpRequestOptions): Promise<HttpResponse> {
    // Check network permissions
    const url = new URL(options.url);
    const permissions = this.plugin.manifest.permissions?.network;
    
    if (permissions?.allowedHosts && !permissions.allowedHosts.includes(url.hostname)) {
      throw new Error(`HTTP request to ${url.hostname} not allowed`);
    }

    if (permissions?.allowedPorts && !permissions.allowedPorts.includes(parseInt(url.port) || (url.protocol === 'https:' ? 443 : 80))) {
      throw new Error(`HTTP request to port ${url.port} not allowed`);
    }

    const fetch = (await import('node-fetch')).default;
    const response = await fetch(options.url, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined,
      timeout: options.timeout || 10000
    });

    const data = await response.text();
    let parsedData: any = data;

    try {
      parsedData = JSON.parse(data);
    } catch {
      // Keep as text if not JSON
    }

    // Validate response schema if provided
    if (options.responseSchema) {
      const validation = this.validateSchema(parsedData, options.responseSchema);
      if (!validation.valid) {
        throw new Error(`Response validation failed: ${validation.errors.join(', ')}`);
      }
    }

    return {
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(response.headers.entries()),
      data: parsedData
    };
  }

  private async execCommand(command: string, args: string[] = []): Promise<ExecResult> {
    // Check command permissions
    const permissions = this.plugin.manifest.permissions?.commands || [];
    if (!permissions.includes(command)) {
      throw new Error(`Command '${command}' not allowed`);
    }

    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: this.plugin.path,
        env: this.plugin.manifest.environment
      });

      let stdout = '';
      let stderr = '';

      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        resolve({
          stdout,
          stderr,
          exitCode: code || 0,
          duration: Date.now() - startTime
        });
      });

      child.on('error', (error) => {
        reject(error);
      });

      // Set timeout
      setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Command execution timed out'));
      }, 30000);
    });
  }
}