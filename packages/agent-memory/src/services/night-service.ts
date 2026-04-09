// Night Service - Day Dream Processing Layer
// Uses subAgent (dreamer) to summarize day contents into night/dream_{YYYY-MM-DD}.md

import type { SubAgentConfig } from '../subagent'

import crypto from 'node:crypto'
import path from 'node:path'

import { promises as fs } from 'node:fs'

import { SubAgent } from '../subagent'
import { DayService } from './day-service'

// Importance trigger words for scanning
const EMOTION_WORDS = [
  '悲伤',
  'sad',
  'happy',
  'joy',
  '愤怒',
  'anger',
  'fear',
  '害怕',
  '兴奋',
  'excited',
  '焦虑',
  'anxious',
  '压力',
  'stress',
  '爱',
  'love',
  '恨',
  'hate',
  '失望',
  'disappointed',
  '希望',
  'hope',
  '绝望',
  'desperate',
]

const FUTURE_IMPACT_WORDS = [
  '计划',
  'plan',
  '承诺',
  'promise',
  '约定',
  'appointment',
  '将',
  'will',
  '要',
  'going to',
  '期待',
  'expect',
  '目标',
  'goal',
  'deadline',
]

const IDENTITY_WORDS = [
  '我',
  'I',
  '我的',
  'my',
  '身世',
  'background',
  '成长',
  'growth',
  '价值观',
  'values',
  '信念',
  'belief',
  '原则',
  'principle',
  '人生',
  'life',
]

export interface DreamLogEntry {
  date: string
  agent: string
  sourceFiles: string[]
  importanceClassification: {
    [key: string]: 'important' | 'unimportant'
  }
  events: DreamEvent[]
}

export interface DreamEvent {
  id: string
  importance: 'important' | 'unimportant'
  summary: string
  emotion?: string
  reason?: string
}

export interface NightServiceConfig {
  subAgent: SubAgentConfig
}

export class NightService {
  private basePath: string
  private agentName: string
  private dayService: DayService
  private subAgent: SubAgent | null = null
  private subAgentConfig: SubAgentConfig | null = null

  constructor(basePath: string, agentName: string, config?: NightServiceConfig) {
    this.basePath = basePath
    this.agentName = agentName
    this.dayService = new DayService(basePath, agentName)
    if (config?.subAgent) {
      this.subAgentConfig = config.subAgent
      this.subAgent = new SubAgent(config.subAgent)
    }
  }

  /**
   * Update subAgent configuration at runtime
   */
  updateConfig(config: NightServiceConfig): void {
    if (config.subAgent) {
      this.subAgentConfig = config.subAgent
      this.subAgent = new SubAgent(config.subAgent)
    }
  }

  get isConfigured(): boolean {
    return this.subAgent !== null && this.subAgentConfig !== null
  }

  // New directory structure: characters/{agentName}/memory/night/
  private getNewNightDir(): string {
    return path.join(this.basePath, 'characters', this.agentName, 'memory', 'night')
  }

  // Legacy directory structure
  private getLegacyNightDir(): string {
    return path.join(this.basePath, this.agentName, 'night')
  }

  private async getNightDir(): Promise<string> {
    const newDir = this.getNewNightDir()
    try {
      await fs.access(newDir)
      return newDir
    }
    catch {
      return this.getLegacyNightDir()
    }
  }

  private getDatePrefix(): string {
    const now = new Date()
    return now.toISOString().split('T')[0] // YYYY-MM-DD
  }

  private formatTimestamp(): string {
    return new Date().toISOString()
  }

  /**
   * Compute content fingerprint for deduplication
   */
  private computeContentFingerprint(content: string): string {
    const length = content.length
    const first200 = content.substring(0, 200)
    const hash = crypto.createHash('sha256').update(first200).digest('hex').substring(0, 16)
    return `${length}-${hash}`
  }

  /**
   * Classify content importance based on trigger words
   */
  classifyImportance(content: string): 'important' | 'unimportant' {
    const lowerContent = content.toLowerCase()

    // Check for strong emotions
    const hasEmotion = EMOTION_WORDS.some(word => lowerContent.includes(word.toLowerCase()))
    // Check for future impact
    const hasFutureImpact = FUTURE_IMPACT_WORDS.some(word => lowerContent.includes(word.toLowerCase()))
    // Check for identity-related content
    const hasIdentity = IDENTITY_WORDS.some(word => lowerContent.includes(word.toLowerCase()))

    if (hasEmotion || hasFutureImpact || hasIdentity) {
      return 'important'
    }

    return 'unimportant'
  }

  /**
   * Process dream for a given day
   */
  async processDream(userRole?: string): Promise<string> {
    const datePrefix = this.getDatePrefix()
    const nightDir = await this.getNightDir()
    await fs.mkdir(nightDir, { recursive: true })

    const dreamFilePath = path.join(nightDir, `dream_${datePrefix}.md`)

    // Get unprocessed day contents
    const unprocessedFiles = await this.dayService.getUnprocessedFiles(userRole)

    if (unprocessedFiles.length === 0) {
      return 'No new content to process'
    }

    // Read unprocessed contents
    const newContents: string[] = []
    const sourceFileMap: { [key: string]: string } = {}

    for (const filePath of unprocessedFiles) {
      const content = await fs.readFile(filePath, 'utf-8')
      newContents.push(content)
      sourceFileMap[this.computeContentFingerprint(content)] = filePath
    }

    const timestamp = this.formatTimestamp()

    // Classify importance for each content
    const importanceMap: { [key: string]: 'important' | 'unimportant' } = {}
    const importantContents: string[] = []
    const unimportantContents: string[] = []

    for (const content of newContents) {
      const fingerprint = this.computeContentFingerprint(content)
      const importance = this.classifyImportance(content)
      importanceMap[fingerprint] = importance

      if (importance === 'important') {
        importantContents.push(content)
      }
      else {
        unimportantContents.push(content)
      }
    }

    // Generate dream content
    let dreamContent: string
    let dreamEvents: DreamEvent[] = []

    if (this.subAgent) {
      try {
        const result = await this.subAgent.run('dreamer', {
          importantContents,
          unimportantContents,
          date: datePrefix,
        })

        // Parse dreamer output and create events
        dreamEvents = this.parseDreamerOutput(result.text, importanceMap, sourceFileMap)
        dreamContent = this.formatDreamOutput(datePrefix, timestamp, unprocessedFiles.length, dreamEvents, result.text)
      }
      catch (error) {
        console.error('Dreamer subAgent failed, using template:', error)
        dreamEvents = this.createTemplateEvents(unprocessedFiles.length, importanceMap, sourceFileMap)
        dreamContent = this.createTemplateDream(datePrefix, timestamp, unprocessedFiles.length, dreamEvents)
      }
    }
    else {
      dreamEvents = this.createTemplateEvents(unprocessedFiles.length, importanceMap, sourceFileMap)
      dreamContent = this.createTemplateDream(datePrefix, timestamp, unprocessedFiles.length, dreamEvents)
    }

    // Write dream file
    await fs.writeFile(dreamFilePath, dreamContent, 'utf-8')

    // Generate and write dream log (JSON format for Dreamer to filter processed days)
    const dreamLog: DreamLogEntry = {
      date: datePrefix,
      agent: this.agentName,
      sourceFiles: unprocessedFiles,
      importanceClassification: importanceMap,
      events: dreamEvents,
    }

    const dreamLogPath = path.join(nightDir, `dream_${datePrefix}.log`)
    await fs.writeFile(dreamLogPath, JSON.stringify(dreamLog, null, 2), 'utf-8')

    // Mark day files as processed
    await this.dayService.markAsProcessed(unprocessedFiles)

    // Log fingerprints for deduplication
    for (const content of newContents) {
      const fingerprint = this.computeContentFingerprint(content)
      await this.dayService.logProcessedFingerprint(fingerprint)
    }

    return dreamFilePath
  }

  /**
   * Parse dreamer output to extract events
   */
  private parseDreamerOutput(
    output: string,
    importanceMap: { [key: string]: 'important' | 'unimportant' },
    _sourceFileMap: { [key: string]: string },
  ): DreamEvent[] {
    const events: DreamEvent[] = []

    // Simple parsing - in production, this would use more sophisticated parsing
    const lines = output.split('\n')
    let currentEvent: Partial<DreamEvent> | null = null

    for (const line of lines) {
      if (line.startsWith('## ')) {
        if (currentEvent && currentEvent.summary) {
          events.push(currentEvent as DreamEvent)
        }
        const id = `event_${events.length + 1}`
        currentEvent = {
          id,
          summary: line.replace('## ', ''),
          importance: 'unimportant',
        }
      }
      else if (currentEvent && line.trim()) {
        currentEvent.summary += `\n${line.trim()}`
      }
    }

    if (currentEvent && currentEvent.summary) {
      events.push(currentEvent as DreamEvent)
    }

    // Assign importance based on classification
    for (const event of events) {
      const content = event.summary || ''
      const fingerprint = this.computeContentFingerprint(content)
      event.importance = importanceMap[fingerprint] || 'unimportant'
    }

    return events
  }

  /**
   * Create template events when no LLM is available
   */
  private createTemplateEvents(
    count: number,
    importanceMap: { [key: string]: 'important' | 'unimportant' },
    _sourceFileMap: { [key: string]: string },
  ): DreamEvent[] {
    const events: DreamEvent[] = []

    for (let i = 0; i < count; i++) {
      const id = `event_${i + 1}`
      const fingerprints = Object.keys(importanceMap)
      const fingerprint = fingerprints[i] || fingerprints[0] || ''
      const importance = importanceMap[fingerprint] || 'unimportant'

      events.push({
        id,
        importance,
        summary: `Memory event ${i + 1}`,
        reason: importance === 'important' ? 'Contains significant emotional or identity-related content' : 'Routine conversation',
      })
    }

    return events
  }

  private formatDreamOutput(
    datePrefix: string,
    timestamp: string,
    sourceCount: number,
    events: DreamEvent[],
    dreamerOutput: string,
  ): string {
    const importantEvents = events.filter(e => e.importance === 'important')
    const unimportantEvents = events.filter(e => e.importance === 'unimportant')

    return [
      '---',
      `agent: ${this.agentName}`,
      `dream_date: ${datePrefix}`,
      `timestamp: ${timestamp}`,
      `source_files: ${sourceCount}`,
      `generated_by: dreamer_subagent`,
      '---',
      '',
      '# Dream Summary',
      '',
      `*This dream was generated from ${sourceCount} conversation sessions by the dreamer subAgent*`,
      '',
      '## Important Events (深度反思)',
      '',
      ...importantEvents.map(e => `- **${e.id}**: ${e.summary}${e.reason ? ` (Reason: ${e.reason})` : ''}`),
      '',
      '## Unimportant Events (精简摘要)',
      '',
      ...unimportantEvents.map(e => `- **${e.id}**: ${e.summary}`),
      '',
      '## Dreamer Insights',
      '',
      dreamerOutput,
    ].join('\n')
  }

  private createTemplateDream(datePrefix: string, timestamp: string, sourceCount: number, events: DreamEvent[]): string {
    const importantEvents = events.filter(e => e.importance === 'important')
    const unimportantEvents = events.filter(e => e.importance === 'unimportant')

    return [
      '---',
      `agent: ${this.agentName}`,
      `dream_date: ${datePrefix}`,
      `timestamp: ${timestamp}`,
      `source_files: ${sourceCount}`,
      '---',
      '',
      '# Dream Summary',
      '',
      `*This dream was generated from ${sourceCount} conversation sessions*`,
      '',
      '## Important Events (深度反思)',
      '',
      ...importantEvents.map(e => `- **${e.id}**: ${e.summary}`),
      '',
      '## Unimportant Events (精简摘要)',
      '',
      ...unimportantEvents.map(e => `- **${e.id}**: ${e.summary}`),
      '',
      '## Summary',
      '',
      '<!-- TODO: Summarize the day -->',
      '',
      '## User Information',
      '',
      '<!-- TODO: Extract user profile -->',
      '',
      '## Tasks Completed',
      '',
      '<!-- TODO: List completed tasks -->',
      '',
      '## Emotional Notes',
      '',
      '<!-- TODO: Note emotional patterns -->',
    ].join('\n')
  }

  async getDreamLogs(): Promise<string[]> {
    const nightDir = await this.getNightDir()

    try {
      const files = await fs.readdir(nightDir)
      const logFiles = files.filter(f => f.startsWith('dream_') && f.endsWith('.log'))

      const logs: string[] = []
      for (const file of logFiles) {
        const filepath = path.join(nightDir, file)
        const content = await fs.readFile(filepath, 'utf-8')
        logs.push(content)
      }

      return logs
    }
    catch {
      return []
    }
  }

  async getDreamContents(): Promise<string[]> {
    const nightDir = await this.getNightDir()

    try {
      const files = await fs.readdir(nightDir)
      const dreams = files
        .filter(f => f.startsWith('dream_') && f.endsWith('.md'))
        .sort()

      const contents: string[] = []
      for (const file of dreams) {
        const filepath = path.join(nightDir, file)
        const content = await fs.readFile(filepath, 'utf-8')
        contents.push(content)
      }

      return contents
    }
    catch {
      return []
    }
  }

  async getLatestDream(): Promise<string | null> {
    const nightDir = await this.getNightDir()

    try {
      const files = await fs.readdir(nightDir)
      const dreams = files
        .filter(f => f.startsWith('dream_') && f.endsWith('.md'))
        .sort()
        .reverse()

      if (dreams.length === 0)
        return null

      return fs.readFile(path.join(nightDir, dreams[0]), 'utf-8')
    }
    catch {
      return null
    }
  }

  /**
   * Get dream log entry for a specific date
   */
  async getDreamLog(date: string): Promise<DreamLogEntry | null> {
    const nightDir = await this.getNightDir()
    const logPath = path.join(nightDir, `dream_${date}.log`)

    try {
      const content = await fs.readFile(logPath, 'utf-8')
      return JSON.parse(content)
    }
    catch {
      return null
    }
  }
}
