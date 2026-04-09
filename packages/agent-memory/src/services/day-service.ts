// Day Service - Conversation Storage Layer
// Stores conversation context to day/{userRole}/content_{date}_{i}.md

import crypto from 'node:crypto'
import path from 'node:path'

import { promises as fs } from 'node:fs'

const MAX_TOKENS_PER_FILE = 5000
const TOKENS_PER_CHAR_APPROX = 4 // Rough estimation

// Pre-compiled regex patterns
const SANITIZE_ROLE_REGEX = /[^\w-]/g
const CONTENT_DATE_REGEX = /content_\d{4}-\d{2}-\d{2}_(\d+)\.md/
const SENTENCE_SPLIT_REGEX = /(?<=\.|\n)/

export class DayService {
  private basePath: string
  private agentName: string

  constructor(basePath: string, agentName: string) {
    this.basePath = basePath
    this.agentName = agentName
  }

  // New directory structure: characters/{agentName}/memory/day/{usr_role}/
  private getNewDayDir(userRole: string): string {
    return path.join(this.basePath, 'characters', this.agentName, 'memory', 'day', this.sanitizeRole(userRole))
  }

  // Legacy directory structure: {basePath}/{agentName}/day/{userRole}/
  private getLegacyDayDir(userRole: string): string {
    return path.join(this.basePath, this.agentName, 'day', this.sanitizeRole(userRole))
  }

  // Get current day directory (prefer new structure, fallback to legacy)
  private async getDayDir(userRole: string): Promise<string> {
    const newDir = this.getNewDayDir(userRole)
    try {
      await fs.access(newDir)
      return newDir
    }
    catch {
      return this.getLegacyDayDir(userRole)
    }
  }

  // Get legacy base path for migration check
  private getLegacyBaseDir(): string {
    return path.join(this.basePath, this.agentName)
  }

  private getNewBaseDir(): string {
    return path.join(this.basePath, 'characters', this.agentName, 'memory')
  }

  private sanitizeRole(role: string): string {
    return role.replace(SANITIZE_ROLE_REGEX, '_')
  }

  private getDatePrefix(): string {
    const now = new Date()
    return now.toISOString().split('T')[0] // YYYY-MM-DD
  }

  private formatTimestamp(): string {
    return new Date().toISOString()
  }

  /**
   * Ensure new directory structure exists
   */
  async ensureDirectoryStructure(): Promise<void> {
    const newBase = this.getNewBaseDir()
    await fs.mkdir(path.join(newBase, 'day'), { recursive: true })
    await fs.mkdir(path.join(newBase, 'night'), { recursive: true })
    await fs.mkdir(path.join(newBase, 'mind', 'memory'), { recursive: true })
  }

  /**
   * Check if migration is needed and perform it
   * Returns true if migration was performed
   */
  async migrateFromLegacy(): Promise<boolean> {
    const legacyBase = this.getLegacyBaseDir()
    const newBase = this.getNewBaseDir()
    const migratedMarker = path.join(newBase, '.migrated')

    // Check if already migrated
    try {
      await fs.access(migratedMarker)
      return false // Already migrated
    }
    catch {
      // Continue with migration check
    }

    // Check if legacy directory exists
    try {
      await fs.access(legacyBase)
    }
    catch {
      return false // No legacy directory, no migration needed
    }

    // Perform migration
    await this.ensureDirectoryStructure()

    // Migrate day directory
    const legacyDay = path.join(legacyBase, 'day')
    const newDay = path.join(newBase, 'day')
    try {
      const dayFiles = await fs.readdir(legacyDay)
      for (const file of dayFiles) {
        const src = path.join(legacyDay, file)
        const dest = path.join(newDay, file)
        await fs.copyFile(src, dest)
      }
    }
    catch {
      // Day directory might not exist
    }

    // Migrate night directory
    const legacyNight = path.join(legacyBase, 'night')
    const newNight = path.join(newBase, 'night')
    try {
      const nightFiles = await fs.readdir(legacyNight)
      for (const file of nightFiles) {
        const src = path.join(legacyNight, file)
        const dest = path.join(newNight, file)
        await fs.copyFile(src, dest)
      }
    }
    catch {
      // Night directory might not exist
    }

    // Migrate mind directory
    const legacyMind = path.join(legacyBase, 'mind')
    const newMind = path.join(newBase, 'mind')
    try {
      const mindFiles = await fs.readdir(legacyMind)
      for (const file of mindFiles) {
        const src = path.join(legacyMind, file)
        const stat = await fs.stat(src)
        if (stat.isDirectory()) {
          await fs.mkdir(path.join(newMind, file), { recursive: true })
          const subFiles = await fs.readdir(src)
          for (const subFile of subFiles) {
            await fs.copyFile(path.join(src, subFile), path.join(newMind, file, subFile))
          }
        }
        else {
          await fs.copyFile(src, path.join(newMind, file))
        }
      }
    }
    catch {
      // Mind directory might not exist
    }

    // Write migration marker
    const timestamp = new Date().toISOString()
    await fs.writeFile(migratedMarker, JSON.stringify({
      migratedAt: timestamp,
      sourcePath: legacyBase,
    }), 'utf-8')

    return true
  }

  /**
   * Get next file index for a given day based on existing files
   * Uses filesystem scan instead of memory Map
   */
  private async getNextFileIndex(userRole: string): Promise<number> {
    const dayDir = await this.getDayDir(userRole)
    const datePrefix = this.getDatePrefix()

    try {
      const files = await fs.readdir(dayDir)
      const existingIndices = files
        .filter(f => f.startsWith(`content_${datePrefix}_`) && f.endsWith('.md'))
        .map((f) => {
          const match = f.match(CONTENT_DATE_REGEX)
          return match ? Number.parseInt(match[1], 10) : -1
        })
        .filter(i => i >= 0)
        .sort((a, b) => b - a)

      return existingIndices.length > 0 ? existingIndices[0] + 1 : 0
    }
    catch {
      return 0
    }
  }

  async saveContent(
    userRole: string,
    content: string,
    metadata?: Record<string, string>,
  ): Promise<string> {
    const dayDir = await this.getDayDir(userRole)
    await fs.mkdir(dayDir, { recursive: true })

    const index = await this.getNextFileIndex(userRole)
    const datePrefix = this.getDatePrefix()
    const filename = `content_${datePrefix}_${index}.md`
    const filepath = path.join(dayDir, filename)

    // Calculate approximate tokens
    const tokens = Math.ceil(content.length / TOKENS_PER_CHAR_APPROX)

    // Build frontmatter
    const frontmatter = [
      '---',
      `agent: ${this.agentName}`,
      `user_role: ${userRole}`,
      `timestamp: ${this.formatTimestamp()}`,
      `tokens: ${tokens}`,
      `index: ${index}`,
    ]

    if (metadata) {
      for (const [key, value] of Object.entries(metadata)) {
        frontmatter.push(`${key}: ${value}`)
      }
    }

    frontmatter.push('---', '')

    // Wrap content if exceeds token limit (split into chunks)
    if (tokens > MAX_TOKENS_PER_FILE) {
      return this.saveChunkedContent(dayDir, userRole, content, frontmatter, index)
    }

    const fullContent = [...frontmatter, content].join('\n')
    await fs.writeFile(filepath, fullContent, 'utf-8')

    return filepath
  }

  private async saveChunkedContent(
    dayDir: string,
    userRole: string,
    content: string,
    frontmatter: string[],
    baseIndex: number,
  ): Promise<string> {
    const chunks = this.splitIntoChunks(content, MAX_TOKENS_PER_FILE * TOKENS_PER_CHAR_APPROX)
    const savedFiles: string[] = []

    for (let i = 0; i < chunks.length; i++) {
      const chunkIndex = baseIndex + i
      const datePrefix = this.getDatePrefix()
      const filename = `content_${datePrefix}_${chunkIndex}.md`
      const filepath = path.join(dayDir, filename)

      const chunkFrontmatter = [
        ...frontmatter.slice(0, 7), // Keep base frontmatter
        `chunk: ${i + 1}/${chunks.length}`,
        `base_index: ${baseIndex}`,
        '---',
        '',
      ].join('\n')

      await fs.writeFile(filepath, chunkFrontmatter + chunks[i], 'utf-8')
      savedFiles.push(filepath)
    }

    return savedFiles[0] // Return first file path
  }

  private splitIntoChunks(content: string, maxLength: number): string[] {
    const chunks: string[] = []
    let current = ''

    // Split by sentences/prose paragraphs when possible
    const paragraphs = content.split(SENTENCE_SPLIT_REGEX)

    for (const paragraph of paragraphs) {
      if ((current + paragraph).length <= maxLength) {
        current += paragraph
      }
      else {
        if (current)
          chunks.push(current)
        current = paragraph
      }
    }

    if (current)
      chunks.push(current)
    return chunks
  }

  async getContents(userRole?: string): Promise<string[]> {
    const searchPath = userRole
      ? await this.getDayDir(userRole)
      : this.getNewDayDir('default')

    try {
      const files = await fs.readdir(searchPath)
      const mdFiles = files
        .filter(f => f.startsWith('content_') && f.endsWith('.md'))
        .sort()

      const contents: string[] = []
      for (const file of mdFiles) {
        const filepath = path.join(searchPath, file)
        const content = await fs.readFile(filepath, 'utf-8')
        contents.push(content)
      }

      return contents
    }
    catch {
      return []
    }
  }

  async getFilePaths(userRole?: string): Promise<string[]> {
    const searchPath = userRole
      ? await this.getDayDir(userRole)
      : this.getNewDayDir('default')

    try {
      const files = await fs.readdir(searchPath)
      return files
        .filter(f => f.startsWith('content_') && f.endsWith('.md'))
        .sort()
        .map(f => path.join(searchPath, f))
    }
    catch {
      return []
    }
  }

  /**
   * Mark files as processed by adding [Processed: timestamp] at the beginning of each file
   */
  async markAsProcessed(filePaths: string[]): Promise<void> {
    const timestamp = this.formatTimestamp()

    for (const filepath of filePaths) {
      try {
        const existing = await fs.readFile(filepath, 'utf-8')
        // Check if already processed
        if (existing.includes('[Processed:')) {
          continue
        }
        // Add [Processed] marker at the beginning after frontmatter
        const processedMarker = `[Processed: ${timestamp}]\n`
        const lines = existing.split('\n')

        // Find the end of frontmatter (after ---)
        let insertIndex = 0
        let inFrontmatter = false
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].trim() === '---') {
            if (!inFrontmatter) {
              inFrontmatter = true
            }
            else {
              insertIndex = i + 1
              break
            }
          }
        }

        // Insert processed marker after frontmatter
        lines.splice(insertIndex, 0, processedMarker)
        await fs.writeFile(filepath, lines.join('\n'), 'utf-8')
      }
      catch {
        // Skip files that can't be read
      }
    }
  }

  /**
   * Check if a file is already processed by reading its content
   */
  async isFileProcessed(filePath: string): Promise<boolean> {
    try {
      const content = await fs.readFile(filePath, 'utf-8')
      return content.includes('[Processed:')
    }
    catch {
      return false
    }
  }

  /**
   * Get all unprocessed files
   */
  async getUnprocessedFiles(userRole?: string): Promise<string[]> {
    const allFiles = await this.getFilePaths(userRole)
    const processed: string[] = []

    for (const file of allFiles) {
      if (!(await this.isFileProcessed(file))) {
        processed.push(file)
      }
    }

    return processed
  }

  /**
   * Compute content fingerprint for deduplication
   * Uses length + first 200 characters hash
   */
  computeContentFingerprint(content: string): string {
    const length = content.length
    const first200 = content.substring(0, 200)
    const hash = crypto.createHash('sha256').update(first200).digest('hex').substring(0, 16)
    return `${length}-${hash}`
  }

  /**
   * Check if content has already been processed (by fingerprint)
   */
  async isContentProcessed(fingerprint: string, _userRole?: string): Promise<boolean> {
    const processedLogPath = path.join(this.getNewBaseDir(), 'day', '.fingerprints.log')

    try {
      const content = await fs.readFile(processedLogPath, 'utf-8')
      return content.split('\n').some(line => line.includes(fingerprint))
    }
    catch {
      return false
    }
  }

  /**
   * Log processed content fingerprint
   */
  async logProcessedFingerprint(fingerprint: string): Promise<void> {
    const processedLogPath = path.join(this.getNewBaseDir(), 'day', '.fingerprints.log')
    const timestamp = this.formatTimestamp()
    const entry = `[${timestamp}] ${fingerprint}\n`

    try {
      const existing = await fs.readFile(processedLogPath, 'utf-8')
      await fs.writeFile(processedLogPath, existing + entry, 'utf-8')
    }
    catch {
      await fs.writeFile(processedLogPath, entry, 'utf-8')
    }
  }
}
