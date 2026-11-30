# Centralized AI Provider State & Model Routing Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** Establish a single, secure, centralized AI Configuration Manager for NoteForge AI that eliminates fragmented settings lookups, guarantees 100% accurate provider and model resolution across every parent and child component, respects OS Keychain credentials in Tauri, and fixes the hardcoded Qwen/Ollama display and routing bugs.

**Architecture:** Create `src/services/ai/aiConfigManager.ts` as the sole authoritative resolution engine for AI providers, models, and fallback chains. Wire this manager directly into `SettingsContext`, `nativePipeline`, `api.ts`, `embeddings.ts`, and all UI cards/views (`LiveStreamingNotebook`, `SessionTelemetryCard`, `EngineSpecsCard`). Migrate default and legacy task mappings from hardcoded `'ollama'` to `'auto'`, ensuring that when a user activates Google Gemini (or any cloud provider), the entire application immediately and consistently uses and displays Gemini.

**Tech Stack:** React 18, TypeScript, Tauri 2 (Rust FFI Keychain), Vitest, Tailwind CSS, Lucide Icons.

---

## Root Cause Analysis & Code Audit

1. **The Display Bug in `LiveStreamingNotebook.tsx` (Line 153–156)**:
   - Prior code:
     ```tsx
     const activeModel =
       settings.providers.find((p) => p.provider === 'ollama')?.model ||
       settings.providers.find((p) => p.enabled)?.model ||
       'llama3.2:1b';
     ```
   - `settings.providers.find(p => p.provider === 'ollama')` unconditionally matched Ollama from the array, regardless of whether Ollama was toggled `enabled: false`. Since local Ollama had `qwen3.5:2b` detected, it returned `"qwen3.5:2b"` and short-circuited the `||` check. It never checked Gemini!

2. **State Fragmentation Across Non-React Services**:
   - `nativePipeline.ts`, `api.ts`, and `embeddings.ts` all independently read `localStorage.getItem('noteforge_ai_settings')`.
   - In Tauri, API keys are securely persisted into the OS Keychain (`tauriApi.saveApiKey`).
   - `nativePipeline.ts:243` filtered valid providers with `Boolean(p.apiKey && p.apiKey.trim().length > 0)`. If `localStorage` had an empty string (because the key was securely kept in the Keychain), Gemini was dropped from `validProviders`, and the pipeline fell back to Ollama.

3. **Default Task Routing Trapping Users in `'ollama'`**:
   - In `src/types/settings.ts`, `DEFAULT_SETTINGS.taskMapping` was set to:
     ```ts
     taskMapping: {
       notes: 'ollama',
       indexing: 'ollama',
       features: 'ollama',
     }
     ```
   - When a user enabled Gemini in the first tab ("AI Providers"), they remained trapped on Ollama unless they knew to open the second tab ("Task Routing") and manually reassign every dropdown.

---

## Component & State Flow Architecture

```mermaid
flowchart TD
    subgraph Storage & Security
        KC[OS Keychain Vault<br/>Rust: KeychainVault]
        LS[(localStorage<br/>noteforge_ai_settings)]
        DEF[DEFAULT_SETTINGS<br/>taskMapping: auto]
    end

    subgraph Central AI Manager
        ACM["aiConfigManager.ts<br/>(Single Source of Truth)"]
        KC --> ACM
        LS --> ACM
        DEF --> ACM
    end

    subgraph State Context
        SC[SettingsContext.tsx<br/>React Provider State]
        ACM <--> SC
    end

    subgraph Consumers
        LSN[LiveStreamingNotebook.tsx<br/>Active Model & Provider Badge]
        STC[SessionTelemetryCard.tsx<br/>Engine Telemetry]
        ESC[EngineSpecsCard.tsx<br/>Runtime Specs]
        NP[nativePipeline.ts<br/>Note & Index Synthesis Loop]
        API[api.ts / ragAgent.ts<br/>Copilot & Features]
    end

    SC --> LSN
    SC --> STC
    SC --> ESC
    ACM --> NP
    ACM --> API
```

---

## Implementation Tasks

### Task 1: Create Centralized `aiConfigManager.ts`
Create a dedicated module in `src/services/ai/aiConfigManager.ts` that serves as the single source of truth for resolving providers, models, credentials, and fallback chains.

**Files:**
- Create: `src/services/ai/aiConfigManager.ts`
- Test: `src/services/ai/__tests__/aiConfigManager.test.ts`

**Key Behaviors to Implement:**
1. `resolveAIConfigForTask(task: 'notes' | 'indexing' | 'features', settings?: AppSettings): ResolvedAIConfig`
2. `getFallbackChain(task: 'notes' | 'indexing' | 'features', settings?: AppSettings): ResolvedAIConfig[]`
3. `getPrimaryActiveProvider(settings?: AppSettings): { provider: AIProvider; model: string; label: string; isCloud: boolean }`
4. Automatic migration helper: If `taskMapping` has `'ollama'` but Ollama is disabled while Gemini is enabled, gracefully fall back to the active enabled provider.
5. In Tauri environment, recognize cloud providers whose keys are stored in the OS Keychain without dropping them if `localStorage` key is blank.

---

### Task 2: Refactor `SettingsContext.tsx` & `src/types/settings.ts`
Standardize default settings and ensure atomic sync between Keychain, React state, and `aiConfigManager`.

**Files:**
- Modify: `src/types/settings.ts`
- Modify: `src/context/SettingsContext.tsx`

**Key Changes:**
1. Set `DEFAULT_SETTINGS.taskMapping` to `{ notes: 'auto', indexing: 'auto', features: 'auto' }`.
2. In `loadFromStorage()`: If legacy settings have `taskMapping` set to disabled providers, auto-heal to `'auto'`.
3. In `SettingsContext.tsx`: When Keychain keys load asynchronously on startup, update both React state AND broadcast to `aiConfigManager`.
4. When `saveSettings()` runs, guarantee that `aiConfigManager` cache is updated synchronously before any background processing starts.

---

### Task 3: Unify Backend Pipelines (`nativePipeline.ts` & `api.ts`)
Replace fragmented `localStorage` reading logic with `aiConfigManager`.

**Files:**
- Modify: `src/services/nativePipeline.ts`
- Modify: `src/services/api.ts`
- Modify: `src/services/rag/embeddings.ts`
- Modify: `src/services/rag/ragAgent.ts`

**Key Changes:**
1. In `nativePipeline.ts`: Delegate `getAIConfigFallbackChain` and `getAIConfigForTask` directly to `aiConfigManager`.
2. In `executeGenerationLoop`: Log the exact provider name and model being invoked before calling `tauriApi.streamLLM`.
3. In `api.ts`: Delegate `getAIForTask` to `aiConfigManager`.
4. In `embeddings.ts`: Use `aiConfigManager` to detect whether Ollama or a cloud embedding provider should be used.

---

### Task 4: Standardize UI Presentation Across All Parent & Child Components
Ensure every component displays the real active model and provider accurately.

**Files:**
- Modify: `src/components/notebook/LiveStreamingNotebook.tsx`
- Modify: `src/components/SessionTelemetryCard.tsx`
- Modify: `src/components/EngineSpecsCard.tsx`
- Modify: `src/components/SettingsPanel.tsx`

**Key Changes:**
1. `LiveStreamingNotebook.tsx`:
   - Replace any lingering fallback lookups with `resolveAIConfigForTask('notes')`.
   - Update header badge to display provider badge + model name (e.g., `⚡ gemini-flash-lite-latest` with tooltip `Provider: Google Gemini (Cloud API)`).
2. `SessionTelemetryCard.tsx` & `EngineSpecsCard.tsx`:
   - Use `resolveAIConfigForTask('notes')`.
3. `SettingsPanel.tsx`:
   - Add a helpful visual indicator on the "Auto" option in the Task Routing dropdown showing which provider is currently prioritized (e.g. `Auto → Google Gemini (Priority 1)`).

---

### Task 5: Comprehensive Unit & Integration Testing
Verify provider resolution, fallback priority, Keychain integration, and edge cases.

**Files:**
- Test: `src/services/ai/__tests__/aiConfigManager.test.ts`
- Test: `src/services/__tests__/streamingNotebook.test.ts`
- Test: `src/services/rag/__tests__/rag.test.ts`

**Test Cases:**
1. **Gemini Only Active**: Ollama disabled, Gemini enabled with API key -> Resolves Gemini for all tasks.
2. **Auto Priority Resolution**: Multiple providers enabled -> Resolves strictly by priority index (Priority 1).
3. **Explicit Task Override**: Auto mode for indexing, but Gemini explicitly mapped for notes -> Notes routes to Gemini.
4. **Keychain Fallback in Tauri**: `apiKey` empty in settings object, but present in Keychain -> Cloud provider is kept valid and not dropped.
5. **UI Header Consistency**: Verify `LiveStreamingNotebook` displays `gemini-flash-lite-latest` when Gemini is selected.

---

### Task 6: Version Bump, Verification & Release
1. Run `npm run lint` (0 errors).
2. Run `npx tsc --noEmit` (0 errors).
3. Run `npm test -- --run` (all tests passing).
4. Run `npm run build` (production build verification).
5. Bump version to `1.2.4`, commit, tag, and publish OTA update.
