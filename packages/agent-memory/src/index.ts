// Agent Memory System
// A three-layer memory management system: Day -> Night -> Mind

import type { MindServiceConfig } from './services/mind-service'
import type { NightServiceConfig } from './services/night-service'
import type { SubAgentConfig } from './subagent'

import { DayService } from './services/day-service'
import { MindService } from './services/mind-service'
import { NightService } from './services/night-service'

export * from './composables'
export * from './presets'
export * from './services/day-service'
export * from './services/mind-service'
export * from './services/night-service'
export * from './stores'
export * from './stores/types'
export * from './subagent'

// Response preference JSON structure
export interface ResponsePreferenceJSON {
  emotional_trajectory: string
  historical_context: string
  internal_state: string
  response_style: string
}

export interface AgentMemorySystemConfig {
  subAgent: SubAgentConfig
}

// Pre-compiled regex for nickname matching
const NICKNAME_REGEX = /nickname[:\s]+(.+)/i
const WHITESPACE_SPLIT_REGEX = /\s+/

// Memory system entry point
export class AgentMemorySystem {
  private dayService: DayService
  private nightService: NightService
  private mindService: MindService

  constructor(basePath: string, agentName: string, config?: AgentMemorySystemConfig) {
    const nightConfig: NightServiceConfig | undefined = config ? { subAgent: config.subAgent } : undefined
    const mindConfig: MindServiceConfig | undefined = config ? { subAgent: config.subAgent } : undefined

    this.dayService = new DayService(basePath, agentName)
    this.nightService = new NightService(basePath, agentName, nightConfig)
    this.mindService = new MindService(basePath, agentName, mindConfig)
  }

  /**
   * Update configuration at runtime (e.g., after LLM config changes)
   */
  updateConfig(config: AgentMemorySystemConfig): void {
    this.nightService.updateConfig({ subAgent: config.subAgent })
    this.mindService.updateConfig({ subAgent: config.subAgent })
  }

  // Day layer operations
  async saveConversation(
    userRole: string,
    content: string,
    metadata?: Record<string, string>,
  ): Promise<string> {
    return this.dayService.saveContent(userRole, content, metadata)
  }

  async getDayContents(userRole?: string): Promise<string[]> {
    return this.dayService.getContents(userRole)
  }

  // Night layer operations
  async processDayDream(userRole?: string): Promise<string> {
    return this.nightService.processDream(userRole)
  }

  async getDreamLogs(): Promise<string[]> {
    return this.nightService.getDreamLogs()
  }

  // Mind layer operations
  async updateMind(): Promise<void> {
    await this.mindService.updateFromNight()
  }

  async getCharacter(): Promise<string | null> {
    return this.mindService.getCharacter()
  }

  async getNature(): Promise<string | null> {
    return this.mindService.getNature()
  }

  async getMemory(query?: string): Promise<string[]> {
    return this.mindService.queryMemory(query)
  }

  async initializeNature(presetId: string): Promise<void> {
    await this.mindService.initializeNature(presetId)
  }

  /**
   * Extract emotion tags from text
   */
  extractEmotionTags(text: string): string[] {
    const emotionKeywords = [
      'joy',
      'sadness',
      'anger',
      'fear',
      'surprise',
      'disgust',
      'neutral',
      'excitement',
      'nostalgia',
      'warmth',
      'concern',
      'professional',
      '悲伤',
      '喜悦',
      '愤怒',
      '害怕',
      '惊讶',
      '厌恶',
      '中性',
      '兴奋',
      '怀旧',
      '温暖',
      '关切',
      '专业',
    ]

    const foundTags: string[] = []
    const lowerText = text.toLowerCase()

    for (const emotion of emotionKeywords) {
      if (lowerText.includes(emotion.toLowerCase())) {
        foundTags.push(emotion)
      }
    }

    return [...new Set(foundTags)] // Remove duplicates
  }

  /**
   * Track emotional window and detect abrupt changes
   */
  trackEmotionalWindow(recentEmotions: string[]): {
    trajectory: string
    isAbruptChange: boolean
    smoothedEmotion: string
  } {
    if (recentEmotions.length < 2) {
      return {
        trajectory: 'Initial state',
        isAbruptChange: false,
        smoothedEmotion: recentEmotions[0] || 'neutral',
      }
    }

    const lastEmotion = recentEmotions.at(-1)
    const trajectory = recentEmotions.join(' -> ')

    // Define emotion transition rules (prevent abrupt changes)
    const smoothTransitions: { [key: string]: string[] } = {
      sad: ['concern', 'nostalgia', 'professional', 'neutral'],
      serious: ['professional', 'concern', 'neutral', 'warmth'],
      joy: ['warmth', 'excitement', 'nostalgia', 'neutral'],
      neutral: ['professional', 'concern', 'warmth', 'sad', 'joy'],
      angry: ['sad', 'concern', 'professional', 'fear'],
      excited: ['joy', 'warmth', 'nostalgia', 'neutral'],
    }

    const allowedTransitions = smoothTransitions[lastEmotion.toLowerCase()] || ['neutral']
    const secondLastEmotion = recentEmotions[recentEmotions.length - 2]
    const isAbrupt = !allowedTransitions.includes(secondLastEmotion.toLowerCase())

    return {
      trajectory,
      isAbruptChange: isAbrupt,
      smoothedEmotion: isAbrupt ? lastEmotion : lastEmotion,
    }
  }

  /**
   * Compute resonance based on nature and character
   */
  computeResonance(
    nature: string | null,
    character: string | null,
    memory: string,
  ): {
    intensity: number
    description: string
  } {
    // Simplified resonance calculation
    // In production, this would use more sophisticated analysis

    let intensity = 0.5 // Default medium intensity
    let description = 'Moderate resonance with current context'

    // Check for nature alignment
    if (nature) {
      const natureLower = nature.toLowerCase()
      if (natureLower.includes('warm') || natureLower.includes('温暖')) {
        intensity += 0.1
      }
      if (natureLower.includes('professional') || natureLower.includes('专业')) {
        intensity += 0.1
      }
    }

    // Check for character alignment
    if (character) {
      const charLower = character.toLowerCase()
      if (charLower.includes(memory.toLowerCase().substring(0, 50))) {
        intensity += 0.2
        description = 'Strong resonance - memory aligns with character development'
      }
    }

    // Clamp intensity between 0 and 1
    intensity = Math.max(0, Math.min(1, intensity))

    return { intensity, description }
  }

  /**
   * Query mental state for conversation and return structured JSON
   */
  async queryMentalState(
    userMessage: string,
    conversationHistory: string[],
  ): Promise<ResponsePreferenceJSON> {
    // Get context
    const nature = await this.getNature()
    const character = await this.getCharacter()
    const memories = await this.getMemory()

    // Extract emotion tags from current message (used for tracking)
    this.extractEmotionTags(userMessage)

    // Build emotional trajectory from history
    const recentEmotions = conversationHistory.slice(-5).map((h) => {
      const tags = this.extractEmotionTags(h)
      return tags[0] || 'neutral'
    })

    const { trajectory, isAbruptChange } = this.trackEmotionalWindow(recentEmotions)

    // Find relevant memory through associative fetch
    const relevantMemories = this.associativeFetch(userMessage, memories)

    // Compute resonance
    const { intensity, description } = this.computeResonance(nature, character, userMessage)

    // Build historical context
    const historical_context = relevantMemories.length > 0
      ? relevantMemories.slice(0, 3).map(m => m.substring(0, 100)).join('; ')
      : ''

    // Build emotional trajectory description
    const emotional_trajectory = isAbruptChange
      ? `Transitioning carefully from ${recentEmotions.slice(-2).join(' to ')} (abrupt change detected)`
      : `Emotional trajectory: ${trajectory}`

    // Build internal state
    const internal_state = `${description} (resonance intensity: ${(intensity * 100).toFixed(0)}%)`

    // Build response style from character
    let response_style = 'Professional and helpful'
    if (character) {
      const charLower = character.toLowerCase()
      if (charLower.includes('warm') || charLower.includes('温暖')) {
        response_style = 'Warm and empathetic'
      }
      if (charLower.includes('nickname')) {
        const nicknameMatch = character.match(NICKNAME_REGEX)
        if (nicknameMatch) {
          response_style += `, using nickname "${nicknameMatch[1]}"`
        }
      }
    }

    return {
      emotional_trajectory,
      historical_context,
      internal_state,
      response_style,
    }
  }

  /**
   * Associative fetch - find relevant memories based on query
   */
  associativeFetch(query: string, memories: string[]): string[] {
    const queryTags = this.extractEmotionTags(query)
    const queryLower = query.toLowerCase()

    // Score each memory by relevance
    const scored = memories.map((memory) => {
      let score = 0

      // Check emotion tag matches
      const memoryTags = this.extractEmotionTags(memory)
      for (const tag of queryTags) {
        if (memoryTags.includes(tag)) {
          score += 2
        }
      }

      // Check keyword matches
      const memoryLower = memory.toLowerCase()
      const keywords = queryLower.split(WHITESPACE_SPLIT_REGEX).filter(w => w.length > 3)
      for (const keyword of keywords) {
        if (memoryLower.includes(keyword)) {
          score += 1
        }
      }

      return { memory, score }
    })

    // Sort by score and return top matches
    return scored
      .filter(s => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(s => s.memory)
  }

  async getMindState(): Promise<{
    nature: string | null
    character: string | null
    memoryCount: number
  }> {
    return this.mindService.getMindOverview()
  }
}
