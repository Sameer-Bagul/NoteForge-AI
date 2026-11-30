import { describe, it, expect, beforeEach } from 'vitest';
import {
  setRuntimeSettings,
  resolveAIConfigForTask,
  getFallbackChainForTask,
  getPrimaryActiveProvider,
  autoHealTaskMapping,
  sanitizeModelName,
} from '../aiConfigManager';
import { AppSettings, DEFAULT_SETTINGS } from '@/types/settings';

describe('aiConfigManager', () => {
  const sampleSettings: AppSettings = {
    providers: [
      {
        provider: 'gemini',
        enabled: true,
        apiKey: 'test-gemini-key',
        model: 'gemini-flash-lite-latest',
        priority: 1,
      },
      {
        provider: 'ollama',
        enabled: false,
        model: 'qwen3.5:2b',
        baseUrl: 'http://localhost:11434',
        priority: 2,
      },
      {
        provider: 'grok',
        enabled: false,
        apiKey: '',
        model: 'grok-beta',
        priority: 3,
      },
      {
        provider: 'lmstudio',
        enabled: false,
        model: 'local-model',
        baseUrl: 'http://localhost:1234',
        priority: 4,
      },
    ],
    taskMapping: {
      notes: 'auto',
      indexing: 'auto',
      features: 'auto',
    },
    pdfTheme: 'modern',
  };

  beforeEach(() => {
    setRuntimeSettings(sampleSettings);
  });

  it('resolves Google Gemini when Gemini is enabled and Ollama is disabled', () => {
    const resolved = resolveAIConfigForTask('notes');
    expect(resolved.provider).toBe('gemini');
    expect(resolved.model).toBe('gemini-flash-lite-latest');
    expect(resolved.apiKey).toBe('test-gemini-key');
  });

  it('provides a high-level summary matching the primary active provider', () => {
    const summary = getPrimaryActiveProvider();
    expect(summary.provider).toBe('gemini');
    expect(summary.label).toBe('Google Gemini');
    expect(summary.isCloud).toBe(true);
    expect(summary.model).toBe('gemini-flash-lite-latest');
  });

  it('auto-heals legacy taskMapping when assigned provider is disabled', () => {
    const legacySettings: AppSettings = {
      ...sampleSettings,
      taskMapping: {
        notes: 'ollama', // legacy: ollama was explicitly mapped, but is now disabled!
        indexing: 'ollama',
        features: 'auto',
      },
    };

    const healed = autoHealTaskMapping(legacySettings);
    expect(healed.taskMapping.notes).toBe('auto');
    expect(healed.taskMapping.indexing).toBe('auto');

    // Should resolve to the only active enabled provider (Gemini) instead of disabled Ollama
    const resolved = resolveAIConfigForTask('notes', legacySettings);
    expect(resolved.provider).toBe('gemini');
  });

  it('respects explicit task mapping when the assigned provider is enabled', () => {
    const multiEnabledSettings: AppSettings = {
      ...sampleSettings,
      providers: [
        { ...sampleSettings.providers[0], priority: 2 }, // Gemini priority 2
        { ...sampleSettings.providers[1], enabled: true, priority: 1 }, // Ollama priority 1
      ],
      taskMapping: {
        notes: 'gemini', // explicitly route notes to Gemini despite Ollama having priority 1
        indexing: 'auto',
        features: 'auto',
      },
    };

    const notesConfig = resolveAIConfigForTask('notes', multiEnabledSettings);
    expect(notesConfig.provider).toBe('gemini');

    const indexingConfig = resolveAIConfigForTask('indexing', multiEnabledSettings);
    expect(indexingConfig.provider).toBe('ollama'); // Auto routes to Priority 1
  });

  it('builds a prioritized fallback chain with all enabled providers', () => {
    const multiEnabledSettings: AppSettings = {
      ...sampleSettings,
      providers: [
        { ...sampleSettings.providers[0], priority: 1 }, // Gemini
        { ...sampleSettings.providers[1], enabled: true, priority: 2 }, // Ollama
      ],
      taskMapping: {
        notes: 'auto',
        indexing: 'auto',
        features: 'auto',
      },
    };

    const chain = getFallbackChainForTask('notes', multiEnabledSettings);
    expect(chain.length).toBe(2);
    expect(chain[0].provider).toBe('gemini');
    expect(chain[1].provider).toBe('ollama');
  });

  it('sanitizes legacy model names properly', () => {
    expect(sanitizeModelName('gemini-flash-latest', 'gemini')).toBe('gemini-flash-lite-latest');
    expect(sanitizeModelName('gemini-1.5-flash', 'gemini')).toBe('gemini-flash-lite-latest');
    expect(sanitizeModelName('custom-ollama-model', 'ollama')).toBe('custom-ollama-model');
  });
});
