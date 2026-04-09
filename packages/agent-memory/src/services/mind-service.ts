// Mind Service - Long-term Memory Layer
// Updates character.md, manages nature.md, and implements three-tier recursive index structure

import type { SubAgentConfig } from '../subagent'

import path from 'node:path'

import { promises as fs } from 'node:fs'

import { PRESET_PERSONALITIES } from '../stores/types'
import { SubAgent } from '../subagent'
import { NightService } from './night-service'

// Pre-compiled regex patterns
const DATE_DASH_REGEX = /-/g
const FACTS_REGEX = /## Facts[\s\S]*?(?=## Reflection|$)/
const REFLECTION_REGEX = /## Reflection[\s\S]*?(?=## Facts|$)/
const CATEGORY_INDEX_REGEX = /_(\d+)\.md$/
const EVENT_LINK_REGEX = /\[\[.*?\/events\/(.*?)\.md\]\]/

// Index anchor types
export type AnchorType
  = | 'user_emotions'
    | 'agent_emotions'
    | 'scenes'
    | 'entities'
    | 'topics'
    | 'relationships'
    | 'values_and_beliefs'
    | 'milestones'
    | 'temporal_cycles'

export interface AnchorConfig {
  name: AnchorType
  label: string
  indexFile: string
  folderStructure: boolean
}

export const ANCHOR_CONFIGS: AnchorConfig[] = [
  { name: 'user_emotions', label: '用户情感', indexFile: 'user_emotions_index.md', folderStructure: true },
  { name: 'agent_emotions', label: '智能体情感', indexFile: 'agent_emotions_index.md', folderStructure: true },
  { name: 'scenes', label: '场景', indexFile: 'scenes_index.md', folderStructure: true },
  { name: 'entities', label: '实体', indexFile: 'entities_index.md', folderStructure: true },
  { name: 'topics', label: '主题', indexFile: 'topics_index.md', folderStructure: true },
  { name: 'relationships', label: '关系', indexFile: 'relationships_index.md', folderStructure: true },
  { name: 'values_and_beliefs', label: '价值观', indexFile: 'values_and_beliefs_index.md', folderStructure: true },
  { name: 'milestones', label: '里程碑', indexFile: 'milestones_index.md', folderStructure: true },
  { name: 'temporal_cycles', label: '时序周期', indexFile: 'temporal_cycles_index.md', folderStructure: true },
]

export interface MindServiceConfig {
  subAgent: SubAgentConfig
}

export interface MemoryEvent {
  id: string
  date: string
  content: string
  anchors: AnchorType[]
  tags: string[]
  factual: string
  reflection: string
}

export class MindService {
  private basePath: string
  private agentName: string
  private nightService: NightService
  private subAgent: SubAgent | null = null
  private subAgentConfig: SubAgentConfig | null = null

  constructor(basePath: string, agentName: string, config?: MindServiceConfig) {
    this.basePath = basePath
    this.agentName = agentName
    this.nightService = new NightService(basePath, agentName)
    if (config?.subAgent) {
      this.subAgentConfig = config.subAgent
      this.subAgent = new SubAgent(config.subAgent)
    }
  }

  updateConfig(config: MindServiceConfig): void {
    if (config.subAgent) {
      this.subAgentConfig = config.subAgent
      this.subAgent = new SubAgent(config.subAgent)
    }
  }

  get isConfigured(): boolean {
    return this.subAgent !== null && this.subAgentConfig !== null
  }

  // New directory structure: characters/{agentName}/memory/mind/
  private getNewMindDir(): string {
    return path.join(this.basePath, 'characters', this.agentName, 'memory', 'mind')
  }

  private getNewMemoryDir(): string {
    return path.join(this.getNewMindDir(), 'memory')
  }

  // Legacy directory structure
  private getLegacyMindDir(): string {
    return path.join(this.basePath, this.agentName, 'mind')
  }

  private getLegacyMemoryDir(): string {
    return path.join(this.getLegacyMindDir(), 'memory')
  }

  private async getMindDir(): Promise<string> {
    const newDir = this.getNewMindDir()
    try {
      await fs.access(newDir)
      return newDir
    }
    catch {
      return this.getLegacyMindDir()
    }
  }

  private async getMemoryDir(): Promise<string> {
    const newDir = this.getNewMemoryDir()
    try {
      await fs.access(newDir)
      return newDir
    }
    catch {
      return this.getLegacyMemoryDir()
    }
  }

  private getCharacterPath(): string {
    return path.join(this.getNewMindDir(), 'character.md')
  }

  private getNaturePath(): string {
    return path.join(this.getNewMindDir(), 'nature.md')
  }

  private formatTimestamp(): string {
    return new Date().toISOString()
  }

  /**
   * Ensure three-tier directory structure exists
   * Tier 1: {Anchor}_index.md (routing table)
   * Tier 2: {Category}/{Category}_{i}.md (category index files)
   * Tier 3: events/ (memory entity library)
   */
  async ensureDirectoryStructure(): Promise<void> {
    const memoryDir = await this.getMemoryDir()
    const mindDir = await this.getMindDir()

    // Ensure mind base files
    await fs.mkdir(mindDir, { recursive: true })
    await fs.mkdir(memoryDir, { recursive: true })

    // Create anchor directories with index files
    for (const anchor of ANCHOR_CONFIGS) {
      const anchorDir = path.join(memoryDir, anchor.name)

      if (anchor.folderStructure) {
        // Create anchor folder with index file
        await fs.mkdir(anchorDir, { recursive: true })

        // Create default index file if not exists
        const indexPath = path.join(anchorDir, anchor.indexFile)
        try {
          await fs.access(indexPath)
        }
        catch {
          await this.initializeAnchorIndex(anchor)
        }
      }
    }

    // Create events directory
    const eventsDir = path.join(memoryDir, 'events')
    await fs.mkdir(eventsDir, { recursive: true })
  }

  /**
   * Initialize anchor index file with template
   */
  private async initializeAnchorIndex(anchor: AnchorConfig): Promise<void> {
    const anchorDir = path.join(await this.getMemoryDir(), anchor.name)
    const indexPath = path.join(anchorDir, anchor.indexFile)

    const indexContent = [
      `# ${anchor.label}路由总表`,
      '---',
      '| 分类 | 子文件夹路径 | 当前活跃索引文件 | 事件计数 |',
      '| :--- | :--- | :--- | :--- |',
      '---',
      `*注：当活跃文件超过 5000 tokens 时，需递增 {i} 并在此处更新。*`,
    ].join('\n')

    await fs.writeFile(indexPath, indexContent, 'utf-8')
  }

  async initializeNature(presetId: string): Promise<void> {
    const preset = PRESET_PERSONALITIES.find(p => p.id === presetId)
    if (!preset) {
      throw new Error(`Unknown preset personality: ${presetId}`)
    }

    await this.ensureDirectoryStructure()

    const timestamp = this.formatTimestamp()

    const natureContent = [
      '---',
      `agent: ${this.agentName}`,
      `preset: ${preset.id}`,
      `initialized: ${timestamp}`,
      '---',
      '',
      `# Nature: ${preset.name}`,
      '',
      preset.description,
      '',
      '## Base Personality Traits',
      '',
      preset.baseTraits.map(t => `- ${t}`).join('\n'),
      '',
      '## Core Characteristics',
      '',
      '<!-- This section defines the agent\'s innate personality, not influenced by user interactions -->',
    ].join('\n')

    await fs.writeFile(this.getNaturePath(), natureContent, 'utf-8')

    // Initialize character.md
    const characterContent = [
      '---',
      `agent: ${this.agentName}`,
      `initialized: ${timestamp}`,
      '---',
      '',
      `# Character: ${this.agentName}`,
      '',
      '<!-- Character is developed through interactions with the user -->',
      '',
      '## Acquired Personality',
      '',
      '<!-- Traits developed through conversations -->',
      '',
      '## User Habits',
      '',
      '<!-- User communication style and preferences -->',
      '',
      '## Relationship Notes',
      '',
      '<!-- Notes about the user-agent relationship -->',
      '',
      '## Emotional Patterns',
      '',
      '<!-- Patterns of emotional responses observed -->',
    ].join('\n')

    await fs.writeFile(this.getCharacterPath(), characterContent, 'utf-8')
  }

  /**
   * Create event and sync to all related indexes
   */
  async createEvent(event: MemoryEvent): Promise<string> {
    const memoryDir = await this.getMemoryDir()
    const eventsDir = path.join(memoryDir, 'events')

    await fs.mkdir(eventsDir, { recursive: true })

    // Generate event file path
    const dateStr = event.date.replace(DATE_DASH_REGEX, '')
    const eventId = event.id || `memory_${dateStr}_${Date.now()}`
    const eventPath = path.join(eventsDir, `${eventId}.md`)

    // Create event content with factual vs reflection separation
    const eventContent = [
      '---',
      `agent: ${this.agentName}`,
      `id: ${eventId}`,
      `date: ${event.date}`,
      `anchors: ${event.anchors.join(', ')}`,
      `tags: ${event.tags.join(', ')}`,
      `created: ${this.formatTimestamp()}`,
      '---',
      '',
      `# Event: ${eventId}`,
      '',
      '## Facts (事实记录)',
      '',
      event.factual,
      '',
      '## Reflection (助手主观反思)',
      '',
      event.reflection,
    ].join('\n')

    await fs.writeFile(eventPath, eventContent, 'utf-8')

    // Sync to indexes
    await this.syncIndex(event)

    return eventPath
  }

  /**
   * Update event and maintain index links
   */
  async updateEvent(eventId: string, updates: Partial<MemoryEvent>): Promise<void> {
    const memoryDir = await this.getMemoryDir()
    const eventPath = path.join(memoryDir, 'events', `${eventId}.md`)

    try {
      const existing = await fs.readFile(eventPath, 'utf-8')

      let updated = existing

      if (updates.factual) {
        updated = updated.replace(
          FACTS_REGEX,
          `## Facts\n\n${updates.factual}`,
        )
      }

      if (updates.reflection) {
        updated = updated.replace(
          REFLECTION_REGEX,
          `## Reflection\n\n${updates.reflection}`,
        )
      }

      await fs.writeFile(eventPath, updated, 'utf-8')
    }
    catch {
      console.error(`Failed to update event: ${eventId}`)
    }
  }

  /**
   * Sync event to all related indexes (three-tier structure)
   */
  private async syncIndex(event: MemoryEvent): Promise<void> {
    const memoryDir = await this.getMemoryDir()
    const eventId = event.id || `memory_${event.date.replace(/-/g, '')}`

    for (const anchorName of event.anchors) {
      const anchorConfig = ANCHOR_CONFIGS.find(a => a.name === anchorName)
      if (!anchorConfig)
        continue

      const anchorDir = path.join(memoryDir, anchorName)
      await fs.mkdir(anchorDir, { recursive: true })

      // Parse tags to determine category
      for (const tag of event.tags) {
        const categoryName = this.sanitizeCategoryName(tag)
        const categoryDir = path.join(anchorDir, categoryName)

        // Find current active index file (highest i)
        const activeIndexFile = await this.getActiveIndexFile(categoryDir, categoryName)

        // Check if file needs pagination (> 5000 tokens)
        let indexContent = ''
        try {
          indexContent = await fs.readFile(activeIndexFile, 'utf-8')
        }
        catch {
          // Create new category index file
          indexContent = [
            `# ${anchorConfig.label}索引详情: ${categoryName} - Page 0`,
            '---',
            '---',
            '',
          ].join('\n')
        }

        // Check tokens (rough estimate: 4 chars per token)
        const tokens = Math.ceil(indexContent.length / 4)
        let newIndexFile = activeIndexFile

        if (tokens > 4500) {
          // Need pagination - create new file
          const match = activeIndexFile.match(CATEGORY_INDEX_REGEX)
          const nextIndex = match ? Number.parseInt(match[1], 10) + 1 : 1
          newIndexFile = path.join(categoryDir, `${categoryName}_${nextIndex}.md`)
          indexContent = [
            `# ${anchorConfig.label}索引详情: ${categoryName} - Page ${nextIndex}`,
            '---',
            '---',
            '',
          ].join('\n')
        }

        // Append event link
        const eventLink = `- [${event.date}] | 原因: ${event.factual.substring(0, 50)}... | 关联: [[../../events/${eventId}.md]]\n`
        indexContent += eventLink

        await fs.mkdir(categoryDir, { recursive: true })
        await fs.writeFile(newIndexFile, indexContent, 'utf-8')

        // Update anchor index (tier 1)
        await this.updateAnchorIndex(anchorName, categoryName, newIndexFile)
      }
    }
  }

  /**
   * Get active index file for a category (highest pagination number)
   */
  private async getActiveIndexFile(categoryDir: string, categoryName: string): Promise<string> {
    try {
      const files = await fs.readdir(categoryDir)
      const indexFiles = files
        .filter(f => f.startsWith(categoryName) && f.endsWith('.md'))
        .sort()

      if (indexFiles.length > 0) {
        return path.join(categoryDir, indexFiles.at(-1))
      }
    }
    catch {
      // Directory doesn't exist
    }

    return path.join(categoryDir, `${categoryName}_0.md`)
  }

  /**
   * Update anchor index (tier 1 routing table)
   */
  private async updateAnchorIndex(anchorName: string, categoryName: string, activeFilePath: string): Promise<void> {
    const anchorConfig = ANCHOR_CONFIGS.find(a => a.name === anchorName)
    if (!anchorConfig)
      return

    const memoryDir = await this.getMemoryDir()
    const anchorDir = path.join(memoryDir, anchorName)
    const indexPath = path.join(anchorDir, anchorConfig.indexFile)

    let indexContent = ''
    try {
      indexContent = await fs.readFile(indexPath, 'utf-8')
    }
    catch {
      indexContent = [
        `# ${anchorConfig.label}路由总表`,
        '---',
        '| 分类 | 子文件夹路径 | 当前活跃索引文件 | 事件计数 |',
        '| :--- | :--- | :--- | :--- |',
        '---',
      ].join('\n')
    }

    // Check if category already exists
    const categoryExists = indexContent.includes(`| ${categoryName} |`)

    if (!categoryExists) {
      const relativePath = `${categoryName}/`
      const fileName = path.basename(activeFilePath)
      const newRow = `| ${categoryName} | \`${relativePath}\` | \`${fileName}\` | 1 |\n`

      // Insert before the closing --- or at end
      const lines = indexContent.split('\n')
      const insertIndex = lines.findIndex(l => l.startsWith('---') && l !== lines[0])
      if (insertIndex > 0) {
        lines.splice(insertIndex, 0, newRow)
      }
      else {
        lines.push(newRow)
      }

      indexContent = lines.join('\n')
    }
    else {
      // Update existing row - increment count and update active file
      const lines = indexContent.split('\n')
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(`| ${categoryName} |`)) {
          const fileName = path.basename(activeFilePath)
          // Parse and update count
          const parts = lines[i].split('|')
          if (parts.length >= 5) {
            const count = Number.parseInt(parts[4].trim(), 10) || 0
            parts[3] = `\`${fileName}\``
            parts[4] = `${count + 1}`
            lines[i] = parts.join('|')
          }
        }
      }
      indexContent = lines.join('\n')
    }

    await fs.writeFile(indexPath, indexContent, 'utf-8')
  }

  /**
   * Sanitize category name for filesystem
   */
  private sanitizeCategoryName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
  }

  /**
   * Check for dead links in indexes
   */
  async checkDeadLinks(): Promise<string[]> {
    const memoryDir = await this.getMemoryDir()
    const eventsDir = path.join(memoryDir, 'events')
    const deadLinks: string[] = []

    try {
      const eventFiles = await fs.readdir(eventsDir)
      const validEventIds = new Set(eventFiles.map(f => f.replace('.md', '')))

      // Check all anchor indexes
      for (const anchor of ANCHOR_CONFIGS) {
        const anchorDir = path.join(memoryDir, anchor.name)

        try {
          const files = await fs.readdir(anchorDir)
          const indexFiles = files.filter(f => f.endsWith('.md'))

          for (const indexFile of indexFiles) {
            const content = await fs.readFile(path.join(anchorDir, indexFile), 'utf-8')

            // Find all event links
            let match

            while ((match = EVENT_LINK_REGEX.exec(content)) !== null) {
              const eventId = match[1]
              if (!validEventIds.has(eventId)) {
                deadLinks.push(`${anchor.name}/${indexFile} references non-existent event: ${eventId}`)
              }
            }
          }
        }
        catch {
          // Anchor directory might not exist
        }
      }
    }
    catch {
      // Events directory might not exist
    }

    return deadLinks
  }

  /**
   * Update character with new acquired traits (append, don't overwrite)
   */
  async updateCharacter(newTraits: string): Promise<void> {
    const charPath = this.getCharacterPath()

    try {
      const existing = await fs.readFile(charPath, 'utf-8')
      const timestamp = this.formatTimestamp()

      // Append new traits to Acquired Personality section
      const updated = existing.replace(
        /## Acquired Personality[\s\S]*?(?=## User Habits|$)/,
        `## Acquired Personality\n\n<!-- Updated: ${timestamp} -->\n${newTraits}`,
      )

      await fs.writeFile(charPath, updated, 'utf-8')
    }
    catch {
      console.error('Failed to update character')
    }
  }

  async updateFromNight(): Promise<void> {
    const latestDream = await this.nightService.getLatestDream()
    if (!latestDream) {
      console.log('No dream content to process')
      return
    }

    // Ensure directory structure exists
    await this.ensureDirectoryStructure()

    if (this.subAgent) {
      try {
        const character = await this.getCharacter()
        const nature = await this.getNature()
        const memories = await this.queryMemory()

        const result = await this.subAgent.run('inner_thought', {
          dayContents: [latestDream],
          nature: nature ?? undefined,
          character: character ?? undefined,
          memories,
        })

        await this.applyDreamerInsights(result.text, latestDream)
      }
      catch (error) {
        console.error('Mind update via subAgent failed:', error)
      }
    }
  }

  private async applyDreamerInsights(dreamerOutput: string, originalDream: string): Promise<void> {
    const timestamp = this.formatTimestamp()

    // Parse dreamer output for events and traits
    // This is simplified - in production would use structured parsing

    // Update character with acquired traits
    await this.updateCharacter(`\n<!-- Updated: ${timestamp} -->\n${dreamerOutput}`)

    // Create memory events (simplified)
    const eventDate = new Date().toISOString().split('T')[0]
    await this.createEvent({
      id: `memory_${eventDate.replace(/-/g, '')}_${Date.now()}`,
      date: eventDate,
      content: dreamerOutput,
      anchors: ['topics'],
      tags: ['dream_insight'],
      factual: originalDream,
      reflection: dreamerOutput,
    })
  }

  async getCharacter(): Promise<string | null> {
    try {
      return await fs.readFile(this.getCharacterPath(), 'utf-8')
    }
    catch {
      return null
    }
  }

  async getNature(): Promise<string | null> {
    try {
      return await fs.readFile(this.getNaturePath(), 'utf-8')
    }
    catch {
      return null
    }
  }

  async queryMemory(query?: string): Promise<string[]> {
    const memoryDir = await this.getMemoryDir()
    const eventsDir = path.join(memoryDir, 'events')

    try {
      const files = await fs.readdir(eventsDir)
      const memories = files
        .filter(f => f.startsWith('memory_') && f.endsWith('.md'))
        .sort()
        .reverse() // Most recent first

      const results: string[] = []
      for (const file of memories) {
        const filepath = path.join(eventsDir, file)
        const content = await fs.readFile(filepath, 'utf-8')

        // Simple keyword matching if query provided
        if (query) {
          if (content.toLowerCase().includes(query.toLowerCase())) {
            results.push(content)
          }
        }
        else {
          results.push(content)
        }
      }

      return results
    }
    catch {
      return []
    }
  }

  async getMindOverview(): Promise<{
    nature: string | null
    character: string | null
    memoryCount: number
  }> {
    const nature = await this.getNature()
    const character = await this.getCharacter()

    let memoryCount = 0
    const memoryDir = await this.getMemoryDir()
    const eventsDir = path.join(memoryDir, 'events')

    try {
      const files = await fs.readdir(eventsDir)
      memoryCount = files.filter(f => f.startsWith('memory_') && f.endsWith('.md')).length
    }
    catch {
      memoryCount = 0
    }

    return { nature, character, memoryCount }
  }
}
