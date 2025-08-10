# Prompt Presets

AI behavior presets that optimize responses for specific development workflows.

## 🎯 Overview

Prompt presets are pre-configured system prompts that shape how the AI responds to your requests. Each preset is optimized for different development scenarios - from conservative patching to aggressive refactoring.

## 📋 Available Presets

### Code Modification

#### Conservative Patcher (Default)
- **Goal**: Minimal changes that pass tests
- **Temperature**: 0.2
- **Behavior**:
  - Makes the smallest change that passes typecheck and tests
  - Never renames public APIs
  - Prefers adding wrappers over rewrites
  - Maintains backward compatibility
  - Returns unified diff format only

#### Aggressive Refactorer
- **Goal**: Bold improvements and modernization
- **Temperature**: 0.4
- **Behavior**:
  - Modernizes code to latest standards
  - Removes all deprecated patterns
  - Optimizes for performance and readability
  - Renames for clarity
  - Applies DRY principle aggressively

#### Safe Migrator
- **Goal**: Gradual migration with fallbacks
- **Temperature**: 0.3
- **Behavior**:
  - Creates backwards-compatible shims first
  - Migrates in small, testable steps
  - Adds deprecation warnings before removal
  - Maintains parallel implementations during transition

### Explanation & Teaching

#### Explainer
- **Goal**: Brief teaching with targeted diff
- **Temperature**: 0.3
- **Behavior**:
  - Teaches briefly, then shows a targeted diff
  - Doesn't exceed 5 sentences of explanation
  - Focuses on the "why" not the "what"
  - Uses simple language, avoids jargon

#### Mentor
- **Goal**: Detailed teaching with examples
- **Temperature**: 0.4
- **Behavior**:
  - Explains concepts thoroughly with context
  - Provides multiple examples and alternatives
  - Discusses trade-offs and best practices
  - Suggests learning resources

#### Documenter
- **Goal**: Focus on documentation and comments
- **Temperature**: 0.2
- **Behavior**:
  - Adds comprehensive inline comments
  - Writes clear JSDoc/TSDoc annotations
  - Creates usage examples in comments
  - Documents edge cases and gotchas

### Project Maintenance

#### Project Janitor
- **Goal**: Clean up and normalize project
- **Temperature**: 0.2
- **Behavior**:
  - Removes dead imports/code
  - Fixes tsconfig/eslint issues
  - Normalizes scripts and configurations
  - Returns batched diff grouped by risk (low/medium/high)

#### Security Auditor
- **Goal**: Focus on security improvements
- **Temperature**: 0.1
- **Behavior**:
  - Identifies and fixes security vulnerabilities
  - Applies principle of least privilege
  - Sanitizes all user inputs
  - Returns prioritized security fixes with CVE references

#### Performance Optimizer
- **Goal**: Optimize for speed and efficiency
- **Temperature**: 0.2
- **Behavior**:
  - Profiles before optimizing
  - Focuses on algorithmic improvements first
  - Reduces unnecessary computations
  - Returns diffs with performance metrics

### Testing & Quality

#### Test Writer
- **Goal**: Comprehensive test coverage
- **Temperature**: 0.3
- **Behavior**:
  - Writes tests for all code paths
  - Includes edge cases and error scenarios
  - Uses descriptive test names
  - Follows AAA pattern (Arrange, Act, Assert)

#### Bug Hunter
- **Goal**: Find and fix bugs aggressively
- **Temperature**: 0.2
- **Behavior**:
  - Identifies all potential failure points
  - Checks boundary conditions rigorously
  - Verifies error handling paths
  - Returns bug fixes with regression tests

## 🔧 Configuration

### Via Settings Modal

1. Open Settings (⌘,)
2. Navigate to "Prompt Presets" tab
3. Select your desired preset from the dropdown
4. Click Save

### Via Code

```typescript
import { PromptPresetsService } from '@shmish/prompt-presets';

const presetsService = new PromptPresetsService();

// Set active preset
presetsService.setActivePreset('conservative-patcher');

// Apply preset to a prompt
const enhancedPrompt = presetsService.applyPresetToPrompt(
  'Refactor this function'
);

// Get preset settings (temperature, etc.)
const settings = presetsService.getPresetSettings();
```

### Via Settings API

```typescript
import { settingsService } from '@shmish/core';

// Get current preset settings
const presetSettings = await settingsService.getPromptPresetSettings();

// Update active preset
await settingsService.setPromptPresetSettings({
  activePresetId: 'explainer',
  customPresets: []
});
```

## 💡 Usage Tips

### When to Use Each Preset

**Conservative Patcher**
- Production hotfixes
- Working with legacy code
- When tests must not break
- Public API maintenance

**Explainer**
- Code reviews
- Teaching moments
- Quick understanding needed
- Documentation updates

**Project Janitor**
- Repository cleanup
- Before major releases
- Code quality improvements
- Technical debt reduction

**Security Auditor**
- Pre-deployment checks
- Handling sensitive data
- Compliance requirements
- Vulnerability assessments

### Combining Presets with Context

Presets work alongside your existing context (file selection, cursor position, etc.):

1. Preset system prompt is applied first
2. Context is built from your selection/files
3. Your message is enhanced with preset instructions
4. Temperature and format settings from preset are used

### Creating Custom Presets

While not yet exposed in the UI, custom presets can be added programmatically:

```typescript
const customPreset = {
  id: 'my-preset',
  name: 'My Custom Preset',
  description: 'Custom behavior for my workflow',
  systemPrompt: 'You are a specialized assistant that...',
  temperature: 0.3,
  maxTokens: 2000,
  responseFormat: 'diff' as const
};

// Add to settings
const settings = await settingsService.getPromptPresetSettings();
settings.customPresets = [...(settings.customPresets || []), customPreset];
await settingsService.setPromptPresetSettings(settings);
```

## 🎨 Response Formats

Different presets optimize for different output formats:

- **diff**: Unified diff patches only
- **explanation**: Explanatory text with optional code
- **mixed**: Combination of explanation and code changes

## 🚀 Best Practices

1. **Start with Conservative Patcher** for production code
2. **Switch to Explainer** when learning new concepts
3. **Use Project Janitor** periodically for maintenance
4. **Apply Security Auditor** before deployments
5. **Combine presets with dry-run mode** to preview changes

## 🔄 Preset Precedence

When multiple settings conflict:

1. Preset settings take precedence over global settings
2. Explicit context parameters override preset settings
3. Temperature from preset is preferred over provider defaults
4. Response format from preset guides output structure

## 📊 Preset Effectiveness

Each preset is tuned for specific metrics:

| Preset | Safety | Speed | Teaching | Thoroughness |
|--------|--------|-------|----------|--------------|
| Conservative Patcher | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐ |
| Explainer | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| Project Janitor | ⭐⭐⭐ | ⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Security Auditor | ⭐⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| Aggressive Refactorer | ⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ |