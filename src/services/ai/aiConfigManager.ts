import { AppSettings, DEFAULT_SETTINGS, ProviderConfig, AIProvider, PROVIDER_LABELS, IS_LOCAL_PROVIDER } from '@/types/settings';
import { isTauri } from '@/services/tauri';

export interface ResolvedAIConfig {
  provider: AIProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

const STORAGE_KEY = 'noteforge_ai_settings';

// In-memory runtime cache updated synchronously by SettingsContext
let runtimeSettingsCache: AppSettings | null = null;

/**
 * Update the in-memory runtime cache of AI settings.
 * Called whenever SettingsContext loads, updates, or saves settings.
 */
export function setRuntimeSettings(settings: AppSettings): void {
  runtimeSettingsCache = autoHealTaskMapping(settings);
}

/**
 * Retrieve the active AI settings, checking in-memory cache first,
 * falling back to localStorage, and finally DEFAULT_SETTINGS.
 */
export function getRuntimeSettings(): AppSettings {
  if (runtimeSettingsCache) {
    return runtimeSettingsCache;
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppSettings;
        const healed = autoHealTaskMapping(parsed);
        runtimeSettingsCache = healed;
        return healed;
      }
    }
  } catch (err) {
    console.warn('[aiConfigManager] Failed to load settings from storage:', err);
  }

  runtimeSettingsCache = DEFAULT_SETTINGS;
  return DEFAULT_SETTINGS;
}

/**
 * Normalizes legacy or aliased model identifiers to their canonical equivalents.
 */
export function sanitizeModelName(model: string, provider: AIProvider): string {
  if (provider === 'gemini') {
    if (model === 'gemini-flash-latest' || model === 'gemini-2.5-flash' || model === 'gemini-1.5-flash') {
      return 'gemini-flash-lite-latest';
    }
    return model || 'gemini-flash-lite-latest';
  }
  if (provider === 'ollama') {
    return model || 'llama3.2:1b';
  }
  if (provider === 'grok') {
    return model || 'grok-beta';
  }
  return model || 'local-model';
}

/**
 * Auto-heals legacy settings where taskMapping is assigned to a disabled provider
 * (e.g. legacy 'ollama' assignment while Ollama is disabled and Gemini is enabled).
 */
export function autoHealTaskMapping(settings: AppSettings): AppSettings {
  if (!settings || !Array.isArray(settings.providers)) {
    return DEFAULT_SETTINGS;
  }

  const enabledProviders = settings.providers.filter((p) => p.enabled);
  const isProviderEnabled = (prov: string) => enabledProviders.some((p) => p.provider === prov);

  const rawMapping = settings.taskMapping || { notes: 'auto', indexing: 'auto', features: 'auto' };

  const healTask = (assigned: string | undefined): AIProvider | 'auto' => {
    if (!assigned || assigned === 'auto') return 'auto';
    // If explicitly assigned provider is currently disabled, heal to 'auto'
    if (!isProviderEnabled(assigned)) {
      return 'auto';
    }
    return assigned as AIProvider;
  };

  return {
    ...settings,
    taskMapping: {
      notes: healTask(rawMapping.notes),
      indexing: healTask(rawMapping.indexing),
      features: healTask(rawMapping.features),
    },
  };
}

/**
 * Resolves whether a provider has sufficient credentials/configuration to be invoked.
 * In Tauri desktop mode, Cloud API providers may have their keys stored in the OS Keychain,
 * so an enabled cloud provider is preserved even if the localStorage representation omits the key.
 */
function isValidProvider(p: ProviderConfig): boolean {
  if (!p.enabled) return false;
  if (p.provider === 'ollama' || p.provider === 'lmstudio') return true;
  // Cloud providers: check for key in memory, or allow in Tauri desktop where Keychain is used
  if (p.apiKey && p.apiKey.trim().length > 0) return true;
  return isTauri();
}

/**
 * Resolves a ProviderConfig into an actionable ResolvedAIConfig.
 */
function toResolved(p: ProviderConfig, task: 'notes' | 'indexing' | 'features'): ResolvedAIConfig {
  let model = (task === 'indexing' && p.indexingModel)
    ? p.indexingModel
    : (p.model || sanitizeModelName('', p.provider));

  model = sanitizeModelName(model, p.provider);

  return {
    provider: p.provider,
    model,
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
  };
}

/**
 * Builds the ordered fallback chain of AI configurations for a given task.
 * Respects:
 * 1. Dedicated taskMapping override if specified and enabled.
 * 2. Provider priority ordering (Priority 1 first, Priority 2 second, etc.).
 */
export function getFallbackChainForTask(
  task: 'notes' | 'indexing' | 'features',
  overrideSettings?: AppSettings
): ResolvedAIConfig[] {
  const settings = overrideSettings ? autoHealTaskMapping(overrideSettings) : getRuntimeSettings();
  const assigned = settings.taskMapping?.[task];
  const usableProviders: ResolvedAIConfig[] = [];

  const enabledList = (settings.providers || []).filter((p) => p.enabled);
  const validProviders = enabledList.filter(isValidProvider);

  // 1. Dedicated task assignment (if not 'auto')
  if (assigned && assigned !== 'auto') {
    const assignedMatch = validProviders.find((p) => p.provider === assigned);
    if (assignedMatch) {
      usableProviders.push(toResolved(assignedMatch, task));
    }
  }

  // 2. Remaining valid providers sorted by user-configured priority
  const remaining = validProviders
    .filter((p) => !usableProviders.some((u) => u.provider === p.provider))
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));

  remaining.forEach((p) => usableProviders.push(toResolved(p, task)));

  if (usableProviders.length > 0) {
    return usableProviders;
  }

  // Fallback defaults if no providers are enabled
  const fallback = settings.providers?.[0] || DEFAULT_SETTINGS.providers[0];
  return [toResolved(fallback, task)];
}

/**
 * Resolves the single highest-priority AI configuration for a given task.
 */
export function resolveAIConfigForTask(
  task: 'notes' | 'indexing' | 'features',
  overrideSettings?: AppSettings
): ResolvedAIConfig {
  const chain = getFallbackChainForTask(task, overrideSettings);
  return chain[0];
}

/**
 * Returns a high-level summary of the primary active provider for UI presentation.
 */
export function getPrimaryActiveProvider(overrideSettings?: AppSettings): {
  provider: AIProvider;
  model: string;
  label: string;
  isCloud: boolean;
  isConfigured: boolean;
} {
  const config = resolveAIConfigForTask('notes', overrideSettings);
  return {
    provider: config.provider,
    model: config.model,
    label: PROVIDER_LABELS[config.provider] || config.provider,
    isCloud: !IS_LOCAL_PROVIDER[config.provider],
    isConfigured: true,
  };
}
