// Memory Store - Pinia Store for Agent Memory System Integration
// Integrates with chat hooks for real-time conversation storage and mental state queries

import type { ChatStreamEventContext, StreamingAssistantMessage } from '@proj-airi/stage-ui/types/chat'
import type { ToolMessage } from '@xsai/shared-chat'

import type { AgentMemorySystemConfig, ResponsePreferenceJSON } from '../index'

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { AgentMemorySystem, PRESETS } from '../index'

export const useAgentMemoryStore = defineStore('agent-memory', () => {
  // State
  const memorySystem = ref<AgentMemorySystem | null>(null)
  const isInitialized = ref(false)
  const isProcessingDream = ref(false)
  const lastError = ref<string | null>(null)
  const currentUserRole = ref('default')
  const agentName = ref('airi')
  const memoryBasePath = ref('')

  // Mental state tracking - sliding window of 5 emotions
  const recentEmotionalStates = ref<string[]>([])
  const lastMentalQueryResult = ref<ResponsePreferenceJSON | null>(null)

  // Computed
  const presets = computed(() => PRESETS)
  const isConfigured = computed(() => memorySystem.value !== null)

  // Initialize the memory system
  function initialize(
    basePath: string,
    agent: string,
    config?: AgentMemorySystemConfig,
  ) {
    memoryBasePath.value = basePath
    agentName.value = agent
    memorySystem.value = new AgentMemorySystem(basePath, agent, config)
    isInitialized.value = true
    lastError.value = null
  }

  // Update LLM config at runtime
  function updateLLMConfig(config: AgentMemorySystemConfig) {
    if (memorySystem.value) {
      memorySystem.value.updateConfig(config)
    }
  }

  // Set current user role for memory organization
  function setUserRole(role: string) {
    currentUserRole.value = role
  }

  // Save a conversation turn to day layer
  async function saveTurn(
    userMessage: string,
    assistantMessage: string,
    metadata?: Record<string, string>,
  ) {
    if (!memorySystem.value) {
      console.warn('Memory system not initialized')
      return
    }

    try {
      lastError.value = null
      const timestamp = new Date().toISOString()
      const content = formatConversationContent(userMessage, assistantMessage, timestamp)

      await memorySystem.value.saveConversation(currentUserRole.value, content, {
        timestamp,
        ...metadata,
      })
    }
    catch (error) {
      lastError.value = String(error)
      console.error('Failed to save conversation turn:', error)
    }
  }

  // Format conversation for storage
  function formatConversationContent(
    userMessage: string,
    assistantMessage: string,
    timestamp: string,
  ): string {
    return [
      '---',
      `timestamp: ${timestamp}`,
      `user_role: ${currentUserRole.value}`,
      '---',
      '',
      '## User',
      userMessage,
      '',
      '## Assistant',
      assistantMessage,
    ].join('\n')
  }

  // Process day dreams via dreamer subAgent
  async function processDream(userRole?: string) {
    if (!memorySystem.value) {
      console.warn('Memory system not initialized')
      return
    }

    try {
      isProcessingDream.value = true
      lastError.value = null
      const targetRole = userRole ?? currentUserRole.value
      const result = await memorySystem.value.processDayDream(targetRole)
      return result
    }
    catch (error) {
      lastError.value = String(error)
      console.error('Failed to process dream:', error)
      throw error
    }
    finally {
      isProcessingDream.value = false
    }
  }

  // Update mind from processed dreams
  async function updateMind() {
    if (!memorySystem.value) {
      console.warn('Memory system not initialized')
      return
    }

    try {
      lastError.value = null
      await memorySystem.value.updateMind()
    }
    catch (error) {
      lastError.value = String(error)
      console.error('Failed to update mind:', error)
      throw error
    }
  }

  // Initialize nature from preset
  async function initializeNature(presetId: string) {
    if (!memorySystem.value) {
      console.warn('Memory system not initialized')
      return
    }

    try {
      lastError.value = null
      await memorySystem.value.initializeNature(presetId)
    }
    catch (error) {
      lastError.value = String(error)
      console.error('Failed to initialize nature:', error)
      throw error
    }
  }

  /**
   * Extract emotion tags from text
   */
  function extractEmotionTags(text: string): string[] {
    return memorySystem.value?.extractEmotionTags(text) || []
  }

  /**
   * Track emotional window and detect abrupt changes
   */
  function trackEmotionalWindow(recentEmotions: string[]): {
    trajectory: string
    isAbruptChange: boolean
    smoothedEmotion: string
  } {
    return memorySystem.value?.trackEmotionalWindow(recentEmotions) || {
      trajectory: 'unknown',
      isAbruptChange: false,
      smoothedEmotion: 'neutral',
    }
  }

  /**
   * Query mental state for response guidance - returns structured JSON
   */
  async function queryMentalState(
    userMessage: string,
    conversationHistory: Array<{ role: string, content: string }>,
  ): Promise<ResponsePreferenceJSON> {
    if (!memorySystem.value) {
      return {
        emotional_trajectory: 'Memory system not initialized',
        historical_context: '',
        internal_state: 'No mental state available',
        response_style: 'Professional and helpful',
      }
    }

    try {
      lastError.value = null
      const historyStrings = conversationHistory.map(
        m => `[${m.role}] ${m.content}`,
      )

      const result = await memorySystem.value.queryMentalState(
        userMessage,
        historyStrings,
      )

      // Track emotional state for continuity - keep only last 5
      const emotionTags = memorySystem.value.extractEmotionTags(userMessage)
      if (emotionTags.length > 0) {
        recentEmotionalStates.value.push(...emotionTags)
        if (recentEmotionalStates.value.length > 5) {
          recentEmotionalStates.value = recentEmotionalStates.value.slice(-5)
        }
      }

      lastMentalQueryResult.value = result
      return result
    }
    catch (error) {
      lastError.value = String(error)
      console.error('Failed to query mental state:', error)
      return {
        emotional_trajectory: 'Error querying mental state',
        historical_context: '',
        internal_state: 'Unable to determine internal state',
        response_style: 'Professional and helpful',
      }
    }
  }

  /**
   * Associative fetch - find relevant memories based on query
   */
  function associativeFetch(query: string, memories: string[]): string[] {
    return memorySystem.value?.associativeFetch(query, memories) || []
  }

  /**
   * Compute resonance based on nature and character
   */
  function computeResonance(
    nature: string | null,
    character: string | null,
    memory: string,
  ): { intensity: number, description: string } {
    return memorySystem.value?.computeResonance(nature, character, memory) || {
      intensity: 0.5,
      description: 'Moderate resonance',
    }
  }

  // Get current mind state
  async function getMindState() {
    if (!memorySystem.value) {
      return {
        nature: null,
        character: null,
        memoryCount: 0,
        isInitialized: false,
      }
    }

    try {
      lastError.value = null
      return await memorySystem.value.getMindState()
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

  // Get emotional continuity context
  function getEmotionalContinuity(): string {
    if (recentEmotionalStates.value.length === 0) {
      return 'No recent emotional context available'
    }

    const lastStates = recentEmotionalStates.value.slice(-3)
    return [
      '## Recent Emotional Context (Sliding Window - last 5)',
      ...lastStates.map((state, i) => `[${i + 1}] ${state}`),
    ].join('\n')
  }

  // Chat hooks integration
  // These are called by the chat system to trigger memory operations

  async function onChatTurnCompleteHook(
    chat: { output: StreamingAssistantMessage, outputText: string, toolCalls: ToolMessage[] },
    context: ChatStreamEventContext,
  ) {
    // Extract user message from context if available
    const userMessage = context.inputText ?? 'User message not available'
    const assistantMessage = chat.outputText

    await saveTurn(userMessage, assistantMessage, {
      sessionId: context.sessionId ?? 'unknown',
      characterId: context.characterId ?? 'unknown',
    })
  }

  async function onSessionEndHook(_sessionId: string) {
    // Process dream when session ends
    if (memorySystem.value) {
      await processDream()
    }
  }

  return {
    // State
    isInitialized,
    isProcessingDream,
    isConfigured,
    lastError,
    currentUserRole,
    agentName,
    memoryBasePath,
    recentEmotionalStates,
    lastMentalQueryResult,
    presets,

    // Initialization
    initialize,
    updateLLMConfig,
    setUserRole,

    // Memory operations
    saveTurn,
    processDream,
    updateMind,
    initializeNature,
    queryMentalState,
    getMindState,

    // Mentality operations
    extractEmotionTags,
    trackEmotionalWindow,
    associativeFetch,
    computeResonance,

    // Utility
    getEmotionalContinuity,

    // Hooks (for integration with chat system)
    onChatTurnCompleteHook,
    onSessionEndHook,
  }
})
