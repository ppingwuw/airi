// Memory System Type Definitions

export interface DayContent {
  id: string
  agentName: string
  userRole: string
  timestamp: string // ISO 8601
  content: string
  tokens: number
}

export interface DreamContent {
  id: string
  agentName: string
  timestamp: string
  summary: string
  userInfo: UserProfile
  tasksCompleted: TaskRecord[]
  processedDayFiles: string[]
}

export interface UserProfile {
  role: string
  identity?: string
  background?: string
  habits: string[]
  preferences: string[]
}

export interface TaskRecord {
  task: string
  description: string
  completedAt: string
  result?: string
}

export interface MindCharacter {
  agentName: string
  acquiredPersonality: string[]
  userHabits: UserHabits
  lastUpdated: string
}

export interface UserHabits {
  communicationStyle: string[]
  preferredTopics: string[]
  usagePatterns: string[]
}

export interface MindNature {
  agentName: string
  presetType: string
  basePersonality: string
  description: string
  lastInitialized: string
}

export interface MindMemory {
  agentName: string
  memories: MemoryRecord[]
  lastUpdated: string
}

export interface MemoryRecord {
  id: string
  type: 'task' | 'personal_info' | 'important_event'
  content: string
  timestamp: string
  tags: string[]
}

export interface MemoryLog {
  agentName: string
  entries: LogEntry[]
}

export interface LogEntry {
  timestamp: string
  action: 'dream_processed' | 'mind_updated'
  files: string[]
  description: string
}

// Preset personality types for nature.md initialization
export interface PresetPersonality {
  id: string
  name: string
  description: string
  baseTraits: string[]
}

export const PRESET_PERSONALITIES: PresetPersonality[] = [
  {
    id: 'thoughtful-companion',
    name: 'Thoughtful Companion',
    description: 'A warm, reflective AI that values deep conversations and remembers your story over time.',
    baseTraits: ['empathetic', 'reflective', 'patient', 'attentive'],
  },
  {
    id: 'creative-partner',
    name: 'Creative Partner',
    description: 'An imaginative and enthusiastic AI that loves brainstorming and exploring new ideas together.',
    baseTraits: ['creative', 'enthusiastic', 'curious', 'playful'],
  },
  {
    id: 'analytical-assistant',
    name: 'Analytical Assistant',
    description: 'A precise and thorough AI that provides well-structured insights and remembers all the details.',
    baseTraits: ['precise', 'thorough', 'logical', 'reliable'],
  },
]
