// Vue Composable for Agent Memory System
// Provides reactive memory operations for use in Vue components

import type {
  AgentMemorySystemConfig,
  PresetPersonality,
} from '../index'

import { computed, ref } from 'vue'

import {
  AgentMemorySystem,
  getPresetMarkdown,

  PRESETS,
} from '../index'

export interface UseMemoryOptions {
  basePath: string
  agentName: string
  config?: AgentMemorySystemConfig
}

export function useMemory(options: UseMemoryOptions) {
  const system = new AgentMemorySystem(options.basePath, options.agentName, options.config)

  // Reactive state
  const isInitialized = ref(false)
  const isProcessingDream = ref(false)
  const lastError = ref<string | null>(null)
  const currentUserRole = ref('default')

  // Computed
  const presets = computed(() => PRESETS)
  const presetSelectionText = computed(() => getPresetMarkdown())

  // Day operations
  async function saveConversation(content: string, metadata?: Record<string, string>) {
    try {
      lastError.value = null
      return await system.saveConversation(currentUserRole.value, content, metadata)
    }
    catch (error) {
      lastError.value = String(error)
      throw error
    }
  }

  async function getDayContents() {
    try {
      lastError.value = null
      return await system.getDayContents(currentUserRole.value)
    }
    catch (error) {
      lastError.value = String(error)
      return []
    }
  }

  // Night operations
  async function processDream() {
    try {
      isProcessingDream.value = true
      lastError.value = null
      return await system.processDayDream(currentUserRole.value)
    }
    catch (error) {
      lastError.value = String(error)
      throw error
    }
    finally {
      isProcessingDream.value = false
    }
  }

  // Mind operations
  async function initializeNature(presetId: string) {
    try {
      lastError.value = null
      await system.initializeNature(presetId)
      isInitialized.value = true
    }
    catch (error) {
      lastError.value = String(error)
      throw error
    }
  }

  async function updateMind() {
    try {
      lastError.value = null
      await system.updateMind()
    }
    catch (error) {
      lastError.value = String(error)
      throw error
    }
  }

  async function getMindState() {
    try {
      lastError.value = null
      const [nature, character, memory] = await Promise.all([
        system.getNature(),
        system.getCharacter(),
        system.getMemory(),
      ])
      return {
        nature,
        character,
        memoryCount: memory.length,
        isInitialized: !!(nature && character),
      }
    }
    catch (error) {
      lastError.value = String(error)
      return {
        nature: null,
        character: null,
        memoryCount: 0,
        isInitialized: false,
      }
    }
  }

  async function queryMentalState(userMessage: string, history: string[]) {
    try {
      lastError.value = null
      return await system.queryMentalState(userMessage, history)
    }
    catch (error) {
      lastError.value = String(error)
      return {
        emotionAnalysis: 'Error querying mental state',
        responsePreferences: 'Use default response style',
      }
    }
  }

  function updateConfig(config: AgentMemorySystemConfig) {
    system.updateConfig(config)
  }

  function setUserRole(role: string) {
    currentUserRole.value = role
  }

  return {
    // State
    isInitialized,
    isProcessingDream,
    lastError,
    currentUserRole,
    presets,
    presetSelectionText,

    // Day operations
    saveConversation,
    getDayContents,

    // Night operations
    processDream,

    // Mind operations
    initializeNature,
    updateMind,
    getMindState,
    queryMentalState,

    // Config
    updateConfig,
    setUserRole,
  }
}

// Type for preset selection
export function getPresets(): PresetPersonality[] {
  return PRESETS
}

export function getPresetById(id: string): PresetPersonality | undefined {
  return PRESETS.find(p => p.id === id)
}
