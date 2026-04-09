// Memory Integration Composable - Hooks into chat system
// Provides seamless integration with stage-ui chat hooks

import type { ChatStreamEventContext, StreamingAssistantMessage } from '@proj-airi/stage-ui/types/chat'
import type { ToolMessage } from '@xsai/shared-chat'

import type { AgentMemorySystemConfig } from '../index'

import { computed, onMounted, watch } from 'vue'

import { useAgentMemoryStore } from '../stores/memory-store'

export interface UseMemoryIntegrationOptions {
  basePath: string
  agentName: string
  config: AgentMemorySystemConfig
  autoProcessDreamOnSessionEnd?: boolean
  autoUpdateMindOnDream?: boolean
}

export function useMemoryIntegration(options: UseMemoryIntegrationOptions) {
  const memoryStore = useAgentMemoryStore()

  // Initialize on mount
  onMounted(() => {
    memoryStore.initialize(options.basePath, options.agentName, options.config)
  })

  // Watch for config changes
  watch(
    () => options.config,
    (newConfig) => {
      memoryStore.updateLLMConfig(newConfig)
    },
    { deep: true },
  )

  // Computed state
  const isInitialized = computed(() => memoryStore.isInitialized)
  const isProcessingDream = computed(() => memoryStore.isProcessingDream)
  const lastError = computed(() => memoryStore.lastError)

  /**
   * Save a conversation turn to day layer
   * Call this after each user-assistant exchange
   */
  async function saveConversationTurn(
    userMessage: string,
    assistantMessage: string,
    metadata?: Record<string, string>,
  ) {
    await memoryStore.saveTurn(userMessage, assistantMessage, metadata)
  }

  /**
   * Process dreams and update mind
   * Call this when a conversation session ends
   */
  async function processSessionEnd() {
    const dreamResult = await memoryStore.processDream()
    if (options.autoUpdateMindOnDream !== false) {
      await memoryStore.updateMind()
    }
    return dreamResult
  }

  /**
   * Query mental state for response guidance
   * Call this before generating a response to calibrate it
   */
  async function getResponseGuidance(
    userMessage: string,
    conversationHistory: Array<{ role: string, content: string }>,
  ) {
    return memoryStore.queryMentalState(userMessage, conversationHistory)
  }

  /**
   * Get emotional continuity context
   * Returns recent emotional states for context injection
   */
  function getEmotionalContext(): string {
    return memoryStore.getEmotionalContinuity()
  }

  /**
   * Initialize agent nature with a preset
   * Call this during first-time setup
   */
  async function setupAgentNature(presetId: string) {
    await memoryStore.initializeNature(presetId)
  }

  /**
   * Set the current user role for memory organization
   */
  function setUserRole(role: string) {
    memoryStore.setUserRole(role)
  }

  /**
   * Get current mind state (nature, character, memory count)
   */
  async function getMindState() {
    return memoryStore.getMindState()
  }

  // ============================================
  // Chat System Hook Handlers
  // These can be registered with the chat hook system
  // ============================================

  /**
   * Handler for onChatTurnComplete hook
   * Saves the conversation turn to day layer
   */
  async function handleChatTurnComplete(
    chat: { output: StreamingAssistantMessage, outputText: string, toolCalls: ToolMessage[] },
    context: ChatStreamEventContext,
  ) {
    const userMessage = context.inputText ?? ''
    const assistantMessage = chat.outputText

    await saveConversationTurn(userMessage, assistantMessage, {
      sessionId: context.sessionId ?? 'unknown',
      characterId: context.characterId ?? 'unknown',
    })
  }

  /**
   * Handler for session end
   * Processes dreams and updates mind
   */
  async function handleSessionEnd(sessionId: string) {
    if (options.autoProcessDreamOnSessionEnd !== false) {
      await processSessionEnd()
    }
  }

  return {
    // State
    isInitialized,
    isProcessingDream,
    lastError,

    // Operations
    saveConversationTurn,
    processSessionEnd,
    getResponseGuidance,
    getEmotionalContext,
    setupAgentNature,
    setUserRole,
    getMindState,

    // Hook handlers
    handleChatTurnComplete,
    handleSessionEnd,

    // Direct store access
    memoryStore,
  }
}
