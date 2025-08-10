import { AnthropicBrowserProvider } from './anthropic-browser'
import { OpenAIProvider } from './openai'
import { MockProvider } from './mock'
import { Provider, ProviderConfig, ProviderType } from './types'

export class ProviderFactory {
  private static instances = new Map<string, Provider>()

  static create(type: ProviderType, config: ProviderConfig): Provider {
    const key = `${type}-${config.apiKey?.slice(0, 8) || 'mock'}`
    
    if (this.instances.has(key)) {
      return this.instances.get(key)!
    }

    let provider: Provider

    switch (type) {
      case 'anthropic':
        provider = new AnthropicBrowserProvider(config)
        break
      case 'openai':
        provider = new OpenAIProvider(config)
        break
      case 'mock':
        provider = new MockProvider(config)
        break
      default:
        throw new Error(`Unknown provider type: ${type}`)
    }

    this.instances.set(key, provider)
    return provider
  }

  static getAvailableModels(type: ProviderType): string[] {
    const tempProvider = this.create(type, { apiKey: 'temp' })
    return tempProvider.models
  }

  static estimateTokens(text: string, type: ProviderType = 'mock'): number {
    const tempProvider = this.create(type, { apiKey: 'temp' })
    return tempProvider.estimateTokens(text)
  }

  static calculateCost(usage: { input: number; output: number; total: number }, model: string, type: ProviderType): { input: number; output: number; total: number } {
    const tempProvider = this.create(type, { apiKey: 'temp' })
    return tempProvider.calculateCost(usage, model)
  }

  static clearInstances(): void {
    this.instances.clear()
  }
}