# chat_beta.ts 接口文档

基于 `chat.ts` 的 agent-memory 集成测试版本，提供三层记忆系统的完整集成。

## 核心差异 vs chat.ts

| 功能 | chat.ts | chat_beta.ts |
|------|---------|--------------|
| Day 层存储 | ❌ 无 | ✅ onChatTurnComplete 自动保存 |
| Dream 处理 | ❌ 无 | ✅ handleSessionEnd 自动触发 |
| Mind 层更新 | ❌ 无 | ✅ Dream 后自动更新 |
| 心理状态查询 | ❌ 无 | ✅ 响应前查询生成偏好 |

## 导入

```typescript
import { useChatBetaStore } from '@/stores/chat_beta'
```

## Store 方法

### 核心方法 (继承自 chat.ts)

| 方法 | 参数 | 返回 | 说明 |
|------|------|------|------|
| `ingest(message, options)` | sendingMessage, SendOptions | Promise\<void\> | 发送消息（与 chat.ts 相同） |
| `ingestOnFork(message, options, forkOptions?)` | 同上 + ForkOptions | Promise\<void\> | Fork 后发送 |
| `cancelPendingSends(sessionId?)` | sessionId?: string | void | 取消待发送消息 |
| `discoverToolsCompatibility()` | - | - | 发现工具兼容性 |

### Hooks 注册方法

| 方法 | 参数 | 返回 | 说明 |
|------|------|------|------|
| `onChatTurnComplete(cb)` | (chat, context) => Promise | unsubscribe | 对话轮次完成 |
| `onBeforeMessageComposed(cb)` | (message, context) => Promise | unsubscribe | 消息组成前 |
| `onAfterMessageComposed(cb)` | (message, context) => Promise | unsubscribe | 消息组成后 |
| `onBeforeSend(cb)` | (message, context) => Promise | unsubscribe | 发送前 |
| `onAfterSend(cb)` | (message, context) => Promise | unsubscribe | 发送后 |
| `onTokenLiteral(cb)` | (literal, context) => Promise | unsubscribe | Token 字面量 |
| `onTokenSpecial(cb)` | (special, context) => Promise | unsubscribe | 特殊 Token |
| `onStreamEnd(cb)` | (context) => Promise | unsubscribe | Stream 结束 |
| `onAssistantResponseEnd(cb)` | (message, context) => Promise | unsubscribe | 助手响应结束 |
| `onAssistantMessage(cb)` | (message, messageText, context) => Promise | unsubscribe | 助手消息 |

## Agent Memory 状态

```typescript
const store = useChatBetaStore()
const { memoryState } = store
```

### memoryState 对象

| 属性 | 类型 | 说明 |
|------|------|------|
| `isInitialized` | ComputedRef\<boolean\> | 记忆系统是否初始化 |
| `isProcessingDream` | ComputedRef\<boolean\> | 是否正在处理 Dream |
| `lastError` | ComputedRef\<string\|null\> | 最近错误 |
| `queryMentalState` | (userMessage, history) => Promise | 查询心理状态 |
| `processSessionEnd` | () => Promise | 手动处理会话结束 |
| `getMindState` | () => Promise\<MindState\> | 获取 Mind 层状态 |
| `setUserRole` | (role: string) => void | 设置用户角色 |

### queryMentalState 返回值

```typescript
interface ResponsePreferenceJSON {
  emotional_trajectory: string // 情感轨迹描述
  historical_context: string // 历史上下文（相关记忆）
  internal_state: string // 内部心理状态
  response_style: string // 建议的响应风格
}
```

### getMindState 返回值

```typescript
interface MindState {
  nature: string | null // Agent 本质设定
  character: string | null // Agent 性格特征
  memoryCount: number // 记忆条目数量
  isInitialized: boolean // 是否已完成初始化
}
```

## 对话历史

```typescript
const store = useChatBetaStore()

// 访问对话历史（用于调试）
console.log(store.conversationHistory)
// [{ role: 'user', content: '...' }, { role: 'assistant', content: '...' }]
```

## 使用示例

### 基础使用

```typescript
import { useChatBetaStore } from '@/stores/chat_beta'

const store = useChatBetaStore()

// 发送消息
await store.ingest('你好', {
  model: 'gpt-4',
  chatProvider: 'openai',
})

// 查询心理状态
const guidance = await store.memoryState.queryMentalState(
  '我今天很开心',
  ['你好', '我今天很开心']
)
console.log(guidance)
// {
//   emotional_trajectory: 'Transitioning carefully from neutral to joy',
//   historical_context: 'User mentioned their dream of traveling...',
//   internal_state: 'Moderate resonance with current context (resonance intensity: 60%)',
//   response_style: 'Warm and empathetic'
// }
```

### 会话结束处理

```typescript
// 手动触发 Dream 处理
await store.handleSessionEnd('session-id-123')

// 或者通过 memoryState
await store.memoryState.processSessionEnd()
```

### 获取 Mind 层状态

```typescript
const mindState = await store.memoryState.getMindState()
console.log(mindState)
// {
//   nature: 'Warm and professional AI assistant',
//   character: 'Friendly, uses nicknames, curious about user interests',
//   memoryCount: 42,
//   isInitialized: true
// }
```

### 设置用户角色（用于记忆隔离）

```typescript
store.memoryState.setUserRole('developer')
store.memoryState.setUserRole('friend')
```

### 注册自定义 Hook

```typescript
const unsubscribe = store.onChatTurnComplete(async (chat, context) => {
  console.log('Turn complete:', chat.outputText)
  // 自定义处理...
})

// 取消注册
unsubscribe()
```

## 生命周期

```
用户输入
    ↓
ingest()
    ↓
┌─────────────────────────────────────┐
│ queryMentalStateBeforeResponse()   │  ← 响应前查询心理状态
│ (生成 ResponsePreferenceJSON)       │
└─────────────────────────────────────┘
    ↓
performSend()
    ↓
LLM Stream
    ↓
┌─────────────────────────────────────┐
│ onChatTurnComplete Hook            │  ← agent-memory 保存到 Day 层
└─────────────────────────────────────┘
    ↓
┌─────────────────────────────────────┐
│ conversationHistory 更新           │
└─────────────────────────────────────┘
    ↓
handleSessionEnd() 调用时:
    ↓
┌─────────────────────────────────────┐
│ processDream() → Night 层处理      │
│ updateMind() → Mind 层更新         │
└─────────────────────────────────────┘
```

## 配置

### 初始化配置

```typescript
const memoryIntegration = useMemoryIntegration({
  basePath: './memory', // 记忆存储根路径
  agentName: 'airi', // Agent 名称
  config: {
    subAgent: {
      dreamSkillPath: './src/skills/dream/SKILL.md',
      mentalitySkillPath: './src/skills/mentality/SKILL.md',
      subjectivitySkillPath: './src/skills/subjectivity/SKILL.md',
    },
  },
  autoProcessDreamOnSessionEnd: true, // 会话结束时自动处理 Dream
  autoUpdateMindOnDream: true, // Dream 后自动更新 Mind
})
```

### 修改默认路径

```typescript
// 在 chat_beta.ts 中修改
const DEFAULT_MEMORY_BASE_PATH = './memory'
const DEFAULT_AGENT_NAME = 'airi'
```

## 调试

### 查看心理状态引导

```typescript
// 在 performSend 中会打印到 console
console.log('[chat_beta] Mental State Guidance:', mentalStateGuidance)
```

### 查看会话结束处理

```typescript
// handleSessionEnd 会打印
console.log('[chat_beta] Session ended, processing dreams...', { sessionId })
```

### 查看记忆系统状态

```typescript
const store = useChatBetaStore()

watch(() => store.memoryState.isInitialized.value, (val) => {
  console.log('Memory initialized:', val)
})

watch(() => store.memoryState.lastError.value, (val) => {
  if (val)
    console.error('Memory error:', val)
})
```

## 注意事项

1. **Hook 顺序**: `onChatTurnComplete` 会被 agent-memory 拦截处理后，再传递给其他处理器
2. **对话历史**: `conversationHistory` 仅存在于内存中，重启后丢失
3. **Dream 处理**: 需要手动调用 `handleSessionEnd()` 或配置 `autoProcessDreamOnSessionEnd: true`
4. **多 Agent 支持**: 不同 Agent 使用不同的 `agentName` 以隔离记忆存储
