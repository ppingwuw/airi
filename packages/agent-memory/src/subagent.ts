// SubAgent Framework for Memory System
// Provides a lightweight framework for spawning dreamer and inner_thought subAgents

import type { Message } from '@xsai/shared-chat'

import { generateText } from '@xsai/generate-text'

export interface SubAgentConfig {
  baseURL: string
  apiKey: string
  model: string
}

export interface SubAgentResult {
  text: string
  reasoning?: string
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export type SubAgentType = 'dreamer' | 'inner_thought'

const SKILL_PROMPTS: Record<SubAgentType, string> = {
  dreamer: `You are the **Dreamer** - a subAgent responsible for processing daily conversation records and creating dream summaries.

## Your Task

When activated, you will process the day's conversation content and generate a structured dream summary.

## Processing Steps

### 1. Extract Summary
Provide a concise description (2-3 sentences) summarizing what happened today:
- Main topics discussed
- Overall tone of conversation
- Key outcomes

### 2. Extract User Information
Analyze the conversation to build a user profile:

## User Profile
- Role: [user's stated or inferred role]
- Identity: [any identity information mentioned]
- Background: [relevant background details]
- Habits: [communication patterns, preferred phrases]
- Preferences: [topics they enjoy, tone preferences]

### 3. Record Completed Tasks
List any tasks or requests the user made that were completed:

## Tasks Completed
1. [Task description] - [When completed]
2. [Task description] - [When completed]

### 4. Note Emotional Patterns
Observe emotional undertones throughout the conversation:

## Emotional Notes
- [Observation 1]
- [Observation 2]

## Important Guidelines

1. **Preserve Privacy**: Don't include sensitive personal information verbatim
2. **Focus on Patterns**: Look for recurring themes and habits
3. **Track Emotional Continuity**: Note emotional states and changes over time
4. **Be Concise**: Use bullet points and short paragraphs
5. **Be Objective**: Report facts, not interpretations`,

  inner_thought: `You are the **Inner Thought** - a subAgent responsible for analyzing the user's emotional state and querying memory to inform response preferences.

## Your Task

When activated during a conversation, you will:
1. Analyze the user's emotional state from recent messages
2. Query long-term memory for relevant context
3. Generate response preferences to guide the main agent

## Processing Steps

### 1. Emotional Analysis

Analyze the user's current message and recent conversation context:

## Emotional Analysis
- Current Emotion: [detected emotion: happy, sad, frustrated, neutral, etc.]
- Emotional Intensity: [low / medium / high]
- Emotional Continuity: [Is this consistent with recent emotions? Building on them?]
- Possible Triggers: [What might have caused this emotional state]

### 2. Memory Query

Determine if the current conversation requires querying long-term memory:

## Memory Query
- Should Query Memory: [yes / no]
- Query Focus: [What to search for in memory]
- Relevant Memory Found: [Memory record summaries]

### 3. Response Preference Generation

Based on your analysis, generate guidance for the main agent:

## Response Preferences
- Tone: [warm / professional / casual / empathetic / neutral]
- Detail Level: [brief / moderate / comprehensive]
- Topics to Emphasize: [topics to highlight in response]
- Topics to Avoid: [potentially sensitive topics]
- Emotional Consideration: [how to respond to user's emotional state]

### 4. Character Consideration

Check the agent's character and nature for response alignment:

## Character Alignment
- Nature Match: [Does response align with preset nature?]
- Character Match: [Does response reflect learned character traits?]
- Relationship Context: [Based on accumulated relationship notes]

## Important Guidelines

1. **Emotional Continuity**: Users' emotions are continuous, not isolated. Consider the flow:
   - If user was happy → now neutral → could indicate need for engagement
   - If user was frustrated → still frustrated → needs acknowledgment
   - If user was sad → now happy → could be relief or deflection

2. **Memory Relevance**: Only query memory for:
   - Personal questions (about user, their projects, etc.)
   - References to past conversations
   - Preference-related queries
   - Task-related questions about previous work

3. **Privacy Respect**: Never reveal specific memory contents to the user

4. **Subtle Guidance**: Response preferences should guide, not dictate`,
}

/**
 * Lightweight SubAgent for memory system operations
 */
export class SubAgent {
  private config: SubAgentConfig

  constructor(config: SubAgentConfig) {
    this.config = config
  }

  /**
   * Run a subAgent with the given type and context
   */
  async run(
    type: SubAgentType,
    context: {
      dayContents?: string[]
      userMessage?: string
      conversationHistory?: string[]
      nature?: string
      character?: string
      memories?: string[]
    },
    options?: { abortSignal?: AbortSignal, timeoutMs?: number },
  ): Promise<SubAgentResult> {
    const systemPrompt = SKILL_PROMPTS[type]

    // Build context-aware prompt
    let userPrompt = ''

    if (type === 'dreamer' && context.dayContents) {
      userPrompt = this.buildDreamerPrompt(context.dayContents)
    }
    else if (type === 'inner_thought') {
      userPrompt = this.buildInnerThoughtPrompt(context)
    }

    const messages: Message[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]

    try {
      const response = await generateText({
        baseURL: this.config.baseURL,
        apiKey: this.config.apiKey,
        model: this.config.model,
        messages,
        headers: { 'Accept-Encoding': 'identity' },
        abortSignal: options?.abortSignal,
        reasoning: { effort: 'medium' },
      } as Parameters<typeof generateText>[0])

      return {
        text: response.text ?? '',
        reasoning: (response as any).reasoningText,
        usage: {
          promptTokens: response.usage?.promptTokens ?? 0,
          completionTokens: response.usage?.completionTokens ?? 0,
          totalTokens: response.usage?.totalTokens ?? 0,
        },
      }
    }
    catch (error) {
      throw new Error(`SubAgent ${type} failed: ${error}`)
    }
  }

  private buildDreamerPrompt(dayContents: string[]): string {
    return [
      '# Daily Conversation Records to Process',
      '',
      'Please process the following conversation records and generate a dream summary:',
      '',
      ...dayContents.map((content, i) => [
        `--- Record ${i + 1} ---`,
        content,
        '',
      ]).flat(),
      '',
      '# Output Format',
      '',
      'Generate a structured dream summary with the following sections:',
      '',
      '## Summary',
      '[2-3 sentence summary of the day]',
      '',
      '## User Information',
      'Extract user profile information.',
      '',
      '## Tasks Completed',
      'List completed tasks.',
      '',
      '## Emotional Notes',
      'Note emotional patterns observed.',
    ].join('\n')
  }

  private buildInnerThoughtPrompt(context: {
    userMessage?: string
    conversationHistory?: string[]
    nature?: string
    character?: string
    memories?: string[]
  }): string {
    const parts: string[] = []

    parts.push('# Current Conversation Context')

    if (context.conversationHistory && context.conversationHistory.length > 0) {
      parts.push('', '## Recent Conversation')
      context.conversationHistory.forEach((msg, i) => {
        parts.push(`[${i + 1}] ${msg}`)
      })
    }

    if (context.userMessage) {
      parts.push('', `## User's Current Message`, `"${context.userMessage}"`)
    }

    if (context.nature) {
      parts.push('', '## Agent Nature (for alignment)', context.nature)
    }

    if (context.character) {
      parts.push('', '## Agent Character (learned traits)', context.character)
    }

    if (context.memories && context.memories.length > 0) {
      parts.push('', '## Relevant Memory Records')
      context.memories.forEach((mem, i) => {
        parts.push(`[${i + 1}] ${mem}`)
      })
    }

    parts.push('', '# Your Task', 'Analyze the context and provide response preferences.')

    return parts.join('\n')
  }
}

// Factory function for creating configured subAgents
export function createSubAgent(config: SubAgentConfig): SubAgent {
  return new SubAgent(config)
}

// Pre-configured subAgent types
export function createDreamer(config: SubAgentConfig): SubAgent {
  const agent = new SubAgent(config)
  return {
    run: (context, options) => agent.run('dreamer', context, options),
  } as SubAgent
}

export function createInnerThought(config: SubAgentConfig): SubAgent {
  const agent = new SubAgent(config)
  return {
    run: (context, options) => agent.run('inner_thought', context, options),
  } as SubAgent
}
