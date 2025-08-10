import React, { useState, useEffect } from 'react';
import { ISettingsService, ProviderSettings, EmbeddingSettings, IndexingSettings, ShortcutSettings, TelemetrySettings, PromptPresetSettings } from '../../services/storage/interfaces.js';
import { Button } from './Button.js';
import { PromptPresetsService } from '../../services/prompt-presets/prompt-presets.js';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settingsService: ISettingsService;
}

type TabName = 'providers' | 'embeddings' | 'indexing' | 'shortcuts' | 'telemetry' | 'prompts';

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, settingsService }) => {
  const promptPresetsService = new PromptPresetsService();
  const [activeTab, setActiveTab] = useState<TabName>('providers');
  const [providerSettings, setProviderSettings] = useState<ProviderSettings>({});
  const [embeddingSettings, setEmbeddingSettings] = useState<EmbeddingSettings>({ provider: 'openai' });
  const [indexingSettings, setIndexingSettings] = useState<IndexingSettings>({
    enabled: true,
    excludePatterns: [],
    includePatterns: [],
    maxFileSize: 1048576,
    autoIndex: true,
    indexOnSave: true
  });
  const [shortcutSettings, setShortcutSettings] = useState<ShortcutSettings>({
    toggleChat: 'Ctrl+Shift+C',
    newChat: 'Ctrl+N',
    clearChat: 'Ctrl+L',
    toggleSettings: 'Ctrl+,',
    toggleTerminal: 'Ctrl+`',
    toggleGitSidebar: 'Ctrl+G',
    quickCommand: 'Ctrl+Shift+P',
    searchFiles: 'Ctrl+P'
  });
  const [telemetrySettings, setTelemetrySettings] = useState<TelemetrySettings>({
    enabled: false,
    shareUsageData: false,
    shareErrorReports: false,
    sharePerformanceMetrics: false
  });
  const [promptPresetSettings, setPromptPresetSettings] = useState<PromptPresetSettings>({
    activePresetId: 'conservative-patcher',
    customPresets: []
  });
  const [dryRunMode, setDryRunMode] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadSettings();
    }
  }, [isOpen]);

  const loadSettings = async () => {
    try {
      const [provider, embedding, indexing, shortcut, telemetry, promptPreset, dryRun] = await Promise.all([
        settingsService.getProviderSettings(),
        settingsService.getEmbeddingSettings(),
        settingsService.getIndexingSettings(),
        settingsService.getShortcutSettings(),
        settingsService.getTelemetrySettings(),
        settingsService.getPromptPresetSettings(),
        settingsService.isDryRunMode()
      ]);
      
      setProviderSettings(provider);
      setEmbeddingSettings(embedding);
      setIndexingSettings(indexing);
      setShortcutSettings(shortcut);
      setTelemetrySettings(telemetry);
      setPromptPresetSettings(promptPreset);
      setDryRunMode(dryRun);
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await Promise.all([
        settingsService.setProviderSettings(providerSettings),
        settingsService.setEmbeddingSettings(embeddingSettings),
        settingsService.setIndexingSettings(indexingSettings),
        settingsService.setShortcutSettings(shortcutSettings),
        settingsService.setTelemetrySettings(telemetrySettings),
        settingsService.setPromptPresetSettings(promptPresetSettings),
        settingsService.setDryRunMode(dryRunMode)
      ]);
      promptPresetsService.setActivePreset(promptPresetSettings.activePresetId);
      onClose();
    } catch (error) {
      console.error('Failed to save settings:', error);
      setValidationMessage('Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const validateProvider = async (provider: 'anthropic' | 'openai') => {
    setIsValidating(true);
    setValidationMessage(null);
    
    try {
      const settings = provider === 'anthropic' ? providerSettings.anthropic : providerSettings.openai;
      if (!settings?.apiKey) {
        setValidationMessage('API key is required');
        return;
      }
      
      const result = await settingsService.validateProviderConnection(
        provider,
        settings.apiKey,
        settings.model || ''
      );
      
      if (result.success) {
        setValidationMessage(`✓ ${result.message} (${result.latency}ms)`);
      } else {
        setValidationMessage(`✗ ${result.message}: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      setValidationMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsValidating(false);
    }
  };

  if (!isOpen) return null;

  const modalStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000
  };

  const contentStyle: React.CSSProperties = {
    backgroundColor: 'white',
    borderRadius: '8px',
    width: '800px',
    maxWidth: '90vw',
    height: '600px',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  };

  const headerStyle: React.CSSProperties = {
    padding: '20px',
    borderBottom: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  };

  const tabsStyle: React.CSSProperties = {
    display: 'flex',
    borderBottom: '1px solid #e5e7eb',
    backgroundColor: '#f9fafb'
  };

  const tabStyle = (isActive: boolean): React.CSSProperties => ({
    padding: '12px 24px',
    backgroundColor: isActive ? 'white' : 'transparent',
    borderBottom: isActive ? '2px solid #3b82f6' : 'none',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: isActive ? 'bold' : 'normal',
    color: isActive ? '#3b82f6' : '#6b7280'
  });

  const contentAreaStyle: React.CSSProperties = {
    flex: 1,
    padding: '20px',
    overflowY: 'auto'
  };

  const footerStyle: React.CSSProperties = {
    padding: '20px',
    borderTop: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  };

  return (
    <div style={modalStyle} onClick={onClose}>
      <div style={contentStyle} onClick={(e) => e.stopPropagation()}>
        <div style={headerStyle}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold' }}>Settings</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#6b7280'
            }}
          >
            ×
          </button>
        </div>

        <div style={tabsStyle}>
          <div style={tabStyle(activeTab === 'providers')} onClick={() => setActiveTab('providers')}>
            Providers
          </div>
          <div style={tabStyle(activeTab === 'embeddings')} onClick={() => setActiveTab('embeddings')}>
            Embeddings
          </div>
          <div style={tabStyle(activeTab === 'indexing')} onClick={() => setActiveTab('indexing')}>
            Indexing
          </div>
          <div style={tabStyle(activeTab === 'shortcuts')} onClick={() => setActiveTab('shortcuts')}>
            Shortcuts
          </div>
          <div style={tabStyle(activeTab === 'telemetry')} onClick={() => setActiveTab('telemetry')}>
            Telemetry
          </div>
          <div style={tabStyle(activeTab === 'prompts')} onClick={() => setActiveTab('prompts')}>
            Prompt Presets
          </div>
        </div>

        <div style={contentAreaStyle}>
          {activeTab === 'providers' && (
            <ProvidersTab
              settings={providerSettings}
              onChange={setProviderSettings}
              onValidate={validateProvider}
              isValidating={isValidating}
              validationMessage={validationMessage}
            />
          )}
          {activeTab === 'embeddings' && (
            <EmbeddingsTab settings={embeddingSettings} onChange={setEmbeddingSettings} />
          )}
          {activeTab === 'indexing' && (
            <IndexingTab settings={indexingSettings} onChange={setIndexingSettings} />
          )}
          {activeTab === 'shortcuts' && (
            <ShortcutsTab settings={shortcutSettings} onChange={setShortcutSettings} />
          )}
          {activeTab === 'telemetry' && (
            <TelemetryTab settings={telemetrySettings} onChange={setTelemetrySettings} />
          )}
          {activeTab === 'prompts' && (
            <PromptsTab 
              settings={promptPresetSettings} 
              onChange={setPromptPresetSettings}
              promptPresetsService={promptPresetsService}
            />
          )}
        </div>

        <div style={footerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              id="dryRun"
              checked={dryRunMode}
              onChange={(e) => setDryRunMode(e.target.checked)}
            />
            <label htmlFor="dryRun" style={{ fontSize: '14px' }}>
              Dry-run mode (show prompts without calling APIs)
            </label>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Provider Settings Tab
const ProvidersTab: React.FC<{
  settings: ProviderSettings;
  onChange: (settings: ProviderSettings) => void;
  onValidate: (provider: 'anthropic' | 'openai') => void;
  isValidating: boolean;
  validationMessage: string | null;
}> = ({ settings, onChange, onValidate, isValidating, validationMessage }) => {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    fontSize: '14px'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '4px',
    fontSize: '14px',
    fontWeight: 'bold'
  };

  const fieldStyle: React.CSSProperties = {
    marginBottom: '16px'
  };

  return (
    <div>
      <h3 style={{ marginTop: 0 }}>Anthropic Claude</h3>
      <div style={fieldStyle}>
        <label style={labelStyle}>API Key</label>
        <input
          type="password"
          style={inputStyle}
          value={settings.anthropic?.apiKey || ''}
          onChange={(e) => onChange({
            ...settings,
            anthropic: { ...settings.anthropic, apiKey: e.target.value }
          })}
          placeholder="sk-ant-..."
        />
      </div>
      <div style={fieldStyle}>
        <label style={labelStyle}>Model</label>
        <select
          style={inputStyle}
          value={settings.anthropic?.model || 'claude-3-opus-20240229'}
          onChange={(e) => onChange({
            ...settings,
            anthropic: { ...settings.anthropic, model: e.target.value }
          })}
        >
          <option value="claude-3-opus-20240229">Claude 3 Opus</option>
          <option value="claude-3-sonnet-20240229">Claude 3 Sonnet</option>
          <option value="claude-3-haiku-20240307">Claude 3 Haiku</option>
        </select>
      </div>
      <Button
        onClick={() => onValidate('anthropic')}
        disabled={isValidating || !settings.anthropic?.apiKey}
        style={{ marginBottom: '24px' }}
      >
        {isValidating ? 'Validating...' : 'Test Connection'}
      </Button>

      <h3>OpenAI</h3>
      <div style={fieldStyle}>
        <label style={labelStyle}>API Key</label>
        <input
          type="password"
          style={inputStyle}
          value={settings.openai?.apiKey || ''}
          onChange={(e) => onChange({
            ...settings,
            openai: { ...settings.openai, apiKey: e.target.value }
          })}
          placeholder="sk-..."
        />
      </div>
      <div style={fieldStyle}>
        <label style={labelStyle}>Model</label>
        <select
          style={inputStyle}
          value={settings.openai?.model || 'gpt-4'}
          onChange={(e) => onChange({
            ...settings,
            openai: { ...settings.openai, model: e.target.value }
          })}
        >
          <option value="gpt-4">GPT-4</option>
          <option value="gpt-4-turbo">GPT-4 Turbo</option>
          <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
        </select>
      </div>
      <Button
        onClick={() => onValidate('openai')}
        disabled={isValidating || !settings.openai?.apiKey}
        style={{ marginBottom: '16px' }}
      >
        {isValidating ? 'Validating...' : 'Test Connection'}
      </Button>

      {validationMessage && (
        <div style={{
          padding: '12px',
          borderRadius: '4px',
          backgroundColor: validationMessage.startsWith('✓') ? '#d4edda' : '#f8d7da',
          color: validationMessage.startsWith('✓') ? '#155724' : '#721c24',
          marginTop: '16px'
        }}>
          {validationMessage}
        </div>
      )}
    </div>
  );
};

// Embeddings Tab
const EmbeddingsTab: React.FC<{
  settings: EmbeddingSettings;
  onChange: (settings: EmbeddingSettings) => void;
}> = ({ settings, onChange }) => {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    fontSize: '14px'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '4px',
    fontSize: '14px',
    fontWeight: 'bold'
  };

  const fieldStyle: React.CSSProperties = {
    marginBottom: '16px'
  };

  return (
    <div>
      <div style={fieldStyle}>
        <label style={labelStyle}>Embedding Provider</label>
        <select
          style={inputStyle}
          value={settings.provider}
          onChange={(e) => onChange({ ...settings, provider: e.target.value as 'openai' | 'local' })}
        >
          <option value="openai">OpenAI</option>
          <option value="local">Local (Sentence Transformers)</option>
        </select>
      </div>
      
      {settings.provider === 'openai' && (
        <>
          <div style={fieldStyle}>
            <label style={labelStyle}>Model</label>
            <select
              style={inputStyle}
              value={settings.model || 'text-embedding-ada-002'}
              onChange={(e) => onChange({ ...settings, model: e.target.value })}
            >
              <option value="text-embedding-ada-002">text-embedding-ada-002</option>
              <option value="text-embedding-3-small">text-embedding-3-small</option>
              <option value="text-embedding-3-large">text-embedding-3-large</option>
            </select>
          </div>
          <div style={fieldStyle}>
            <label style={labelStyle}>Dimensions</label>
            <input
              type="number"
              style={inputStyle}
              value={settings.dimensions || 1536}
              onChange={(e) => onChange({ ...settings, dimensions: parseInt(e.target.value) })}
            />
          </div>
        </>
      )}
      
      <div style={fieldStyle}>
        <label style={labelStyle}>Batch Size</label>
        <input
          type="number"
          style={inputStyle}
          value={settings.batchSize || 100}
          onChange={(e) => onChange({ ...settings, batchSize: parseInt(e.target.value) })}
        />
      </div>
    </div>
  );
};

// Indexing Tab
const IndexingTab: React.FC<{
  settings: IndexingSettings;
  onChange: (settings: IndexingSettings) => void;
}> = ({ settings, onChange }) => {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    fontSize: '14px'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '4px',
    fontSize: '14px',
    fontWeight: 'bold'
  };

  const fieldStyle: React.CSSProperties = {
    marginBottom: '16px'
  };

  return (
    <div>
      <div style={fieldStyle}>
        <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => onChange({ ...settings, enabled: e.target.checked })}
          />
          Enable Code Indexing
        </label>
      </div>

      <div style={fieldStyle}>
        <label style={labelStyle}>Include Patterns (one per line)</label>
        <textarea
          style={{ ...inputStyle, minHeight: '80px' }}
          value={settings.includePatterns.join('\n')}
          onChange={(e) => onChange({ ...settings, includePatterns: e.target.value.split('\n').filter(p => p) })}
          placeholder="**/*.ts&#10;**/*.tsx&#10;**/*.js"
        />
      </div>

      <div style={fieldStyle}>
        <label style={labelStyle}>Exclude Patterns (one per line)</label>
        <textarea
          style={{ ...inputStyle, minHeight: '80px' }}
          value={settings.excludePatterns.join('\n')}
          onChange={(e) => onChange({ ...settings, excludePatterns: e.target.value.split('\n').filter(p => p) })}
          placeholder="node_modules/**&#10;.git/**&#10;dist/**"
        />
      </div>

      <div style={fieldStyle}>
        <label style={labelStyle}>Max File Size (bytes)</label>
        <input
          type="number"
          style={inputStyle}
          value={settings.maxFileSize}
          onChange={(e) => onChange({ ...settings, maxFileSize: parseInt(e.target.value) })}
        />
      </div>

      <div style={fieldStyle}>
        <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={settings.autoIndex}
            onChange={(e) => onChange({ ...settings, autoIndex: e.target.checked })}
          />
          Auto-index on startup
        </label>
      </div>

      <div style={fieldStyle}>
        <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={settings.indexOnSave}
            onChange={(e) => onChange({ ...settings, indexOnSave: e.target.checked })}
          />
          Re-index on file save
        </label>
      </div>
    </div>
  );
};

// Shortcuts Tab
const ShortcutsTab: React.FC<{
  settings: ShortcutSettings;
  onChange: (settings: ShortcutSettings) => void;
}> = ({ settings, onChange }) => {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    fontSize: '14px'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '4px',
    fontSize: '14px',
    fontWeight: 'bold'
  };

  const fieldStyle: React.CSSProperties = {
    marginBottom: '16px'
  };

  return (
    <div>
      {Object.entries(settings).map(([key, value]) => (
        <div key={key} style={fieldStyle}>
          <label style={labelStyle}>
            {key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
          </label>
          <input
            type="text"
            style={inputStyle}
            value={value}
            onChange={(e) => onChange({ ...settings, [key]: e.target.value })}
            placeholder="e.g., Ctrl+Shift+P"
          />
        </div>
      ))}
    </div>
  );
};

// Telemetry Tab
const TelemetryTab: React.FC<{
  settings: TelemetrySettings;
  onChange: (settings: TelemetrySettings) => void;
}> = ({ settings, onChange }) => {
  const labelStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '12px',
    fontSize: '14px'
  };

  return (
    <div>
      <div style={labelStyle}>
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => onChange({ ...settings, enabled: e.target.checked })}
        />
        <span style={{ fontWeight: 'bold' }}>Enable Telemetry</span>
      </div>

      <div style={{ marginLeft: '24px', opacity: settings.enabled ? 1 : 0.5 }}>
        <div style={labelStyle}>
          <input
            type="checkbox"
            checked={settings.shareUsageData}
            onChange={(e) => onChange({ ...settings, shareUsageData: e.target.checked })}
            disabled={!settings.enabled}
          />
          Share usage data (helps improve the product)
        </div>

        <div style={labelStyle}>
          <input
            type="checkbox"
            checked={settings.shareErrorReports}
            onChange={(e) => onChange({ ...settings, shareErrorReports: e.target.checked })}
            disabled={!settings.enabled}
          />
          Share error reports (helps fix bugs)
        </div>

        <div style={labelStyle}>
          <input
            type="checkbox"
            checked={settings.sharePerformanceMetrics}
            onChange={(e) => onChange({ ...settings, sharePerformanceMetrics: e.target.checked })}
            disabled={!settings.enabled}
          />
          Share performance metrics (helps optimize performance)
        </div>
      </div>

      {settings.anonymousId && (
        <div style={{ marginTop: '24px', padding: '12px', backgroundColor: '#f3f4f6', borderRadius: '4px' }}>
          <strong>Anonymous ID:</strong> {settings.anonymousId}
          <br />
          <small style={{ color: '#6b7280' }}>This ID is used to anonymously track telemetry data</small>
        </div>
      )}
    </div>
  );
};

// Prompt Presets Tab
const PromptsTab: React.FC<{
  settings: PromptPresetSettings;
  onChange: (settings: PromptPresetSettings) => void;
  promptPresetsService: PromptPresetsService;
}> = ({ settings, onChange, promptPresetsService }) => {
  const categories = promptPresetsService.getPresets();
  
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    fontSize: '14px'
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '4px',
    fontSize: '14px',
    fontWeight: 'bold',
    color: '#374151'
  };

  const sectionStyle: React.CSSProperties = {
    marginBottom: '24px'
  };

  const presetCardStyle: React.CSSProperties = {
    padding: '12px',
    border: '1px solid #e5e7eb',
    borderRadius: '6px',
    marginBottom: '12px',
    backgroundColor: '#f9fafb'
  };

  const selectedPresetCardStyle: React.CSSProperties = {
    ...presetCardStyle,
    border: '2px solid #3b82f6',
    backgroundColor: '#eff6ff'
  };

  return (
    <div>
      <div style={sectionStyle}>
        <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '16px' }}>
          Active Prompt Preset
        </h3>
        
        <select
          style={inputStyle}
          value={settings.activePresetId}
          onChange={(e) => onChange({ ...settings, activePresetId: e.target.value })}
        >
          {categories.map(category => (
            <optgroup key={category.id} label={category.name}>
              {category.presets.map(preset => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} - {preset.description}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#f3f4f6', borderRadius: '4px' }}>
          <strong>Current Preset:</strong> {promptPresetsService.getPresetById(settings.activePresetId)?.name || 'None'}
          <br />
          <small style={{ color: '#6b7280', display: 'block', marginTop: '4px' }}>
            {promptPresetsService.getPresetById(settings.activePresetId)?.description}
          </small>
        </div>
      </div>

      <div style={sectionStyle}>
        <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '16px' }}>
          Available Presets by Category
        </h3>
        
        {categories.map(category => (
          <div key={category.id} style={{ marginBottom: '24px' }}>
            <h4 style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '12px', color: '#6b7280' }}>
              {category.name}
            </h4>
            
            {category.presets.map(preset => (
              <div 
                key={preset.id} 
                style={preset.id === settings.activePresetId ? selectedPresetCardStyle : presetCardStyle}
                onClick={() => onChange({ ...settings, activePresetId: preset.id })}
                role="button"
                tabIndex={0}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <strong style={{ fontSize: '14px' }}>{preset.name}</strong>
                    {preset.isDefault && (
                      <span style={{ 
                        marginLeft: '8px', 
                        padding: '2px 6px', 
                        backgroundColor: '#10b981', 
                        color: 'white', 
                        borderRadius: '4px', 
                        fontSize: '11px' 
                      }}>
                        DEFAULT
                      </span>
                    )}
                    <p style={{ fontSize: '13px', color: '#6b7280', margin: '4px 0 8px' }}>
                      {preset.description}
                    </p>
                  </div>
                  {preset.id === settings.activePresetId && (
                    <span style={{ color: '#3b82f6', fontSize: '18px' }}>✓</span>
                  )}
                </div>
                
                <details style={{ marginTop: '8px' }}>
                  <summary style={{ cursor: 'pointer', fontSize: '12px', color: '#6b7280' }}>
                    View System Prompt
                  </summary>
                  <pre style={{ 
                    marginTop: '8px', 
                    padding: '8px', 
                    backgroundColor: 'white', 
                    borderRadius: '4px',
                    fontSize: '11px',
                    whiteSpace: 'pre-wrap',
                    lineHeight: '1.4'
                  }}>
                    {preset.systemPrompt}
                  </pre>
                  {preset.temperature !== undefined && (
                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#6b7280' }}>
                      <strong>Temperature:</strong> {preset.temperature}
                    </div>
                  )}
                </details>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div style={sectionStyle}>
        <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '16px' }}>
          Preset Behavior
        </h3>
        
        <div style={{ padding: '12px', backgroundColor: '#fef3c7', borderRadius: '4px', marginBottom: '12px' }}>
          <strong style={{ color: '#92400e' }}>How Presets Work:</strong>
          <ul style={{ marginTop: '8px', marginBottom: 0, paddingLeft: '20px', fontSize: '13px', color: '#78350f' }}>
            <li>The selected preset's system prompt is automatically prepended to your messages</li>
            <li>Temperature and response format settings are applied from the preset</li>
            <li>Conservative Patcher (default) makes minimal changes to pass tests</li>
            <li>Different presets optimize for different goals (teaching, maintenance, etc.)</li>
          </ul>
        </div>
      </div>
    </div>
  );
};