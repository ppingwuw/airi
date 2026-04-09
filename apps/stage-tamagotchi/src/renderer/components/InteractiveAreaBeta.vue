<script setup lang="ts">
import type { ChatHistoryItem } from '@proj-airi/stage-ui/types/chat'
import type { ChatProvider } from '@xsai-ext/providers/utils'

import { MemoryStatus } from '@proj-airi/agent-memory'
import { ChatHistory } from '@proj-airi/stage-ui/components'
import { useChatBetaStore } from '@proj-airi/stage-ui/stores/chat_beta'
import { useChatMaintenanceStore } from '@proj-airi/stage-ui/stores/chat/maintenance'
import { useChatSessionStore } from '@proj-airi/stage-ui/stores/chat/session-store'
import { useChatStreamStore } from '@proj-airi/stage-ui/stores/chat/stream-store'
import { useConsciousnessStore } from '@proj-airi/stage-ui/stores/modules/consciousness'
import { useProvidersStore } from '@proj-airi/stage-ui/stores/providers'
import { BasicTextarea } from '@proj-airi/ui'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { widgetsTools } from '../stores/tools/builtin/widgets'

const messageInput = ref('')
const attachments = ref<{ type: 'image', data: string, mimeType: string, url: string }[]>([])

// ============================================
// Memory System State
// ============================================
const showMemoryPanel = ref(false)
const memoryPanelTab = ref<'status' | 'debug' | 'history'>('status')
const mindState = ref<{
  nature: string | null
  character: string | null
  memoryCount: number
  isInitialized: boolean
} | null>(null)
const isRefreshingMind = ref(false)

const chatBeta = useChatBetaStore()
const chatSession = useChatSessionStore()
const chatStream = useChatStreamStore()
const { cleanupMessages } = useChatMaintenanceStore()
const { ingest, onAfterMessageComposed, discoverToolsCompatibility } = chatBeta
const { messages } = storeToRefs(chatSession)
const { streamingMessage } = storeToRefs(chatStream)
const { sending } = storeToRefs(chatBeta)
const { t } = useI18n()
const providersStore = useProvidersStore()
const { activeModel, activeProvider } = storeToRefs(useConsciousnessStore())
const isComposing = ref(false)

// Memory state - storeToRefs extracts computed refs from the plain object
const memoryStateRefs = storeToRefs(chatBeta.memoryState as ReturnType<typeof chatBeta>['memoryState'])

// Memory state helpers - access computed refs via .value in script, template auto-unwraps
const isMemoryInitialized = memoryStateRefs.isInitialized
const isMemoryProcessingDream = memoryStateRefs.isProcessingDream

async function refreshMindState() {
  isRefreshingMind.value = true
  try {
    mindState.value = await chatBeta.memoryState.getMindState()
  }
  finally {
    isRefreshingMind.value = false
  }
}

async function handleProcessDream() {
  if (isMemoryProcessingDream.value)
    return
  await chatBeta.memoryState.processSessionEnd()
  await refreshMindState()
}

async function handleUpdateMind() {
  await chatBeta.memoryState.processSessionEnd()
  await refreshMindState()
}

watch(showMemoryPanel, (visible) => {
  if (visible && mindState.value === null) {
    refreshMindState()
  }
})

// Watch for new messages to refresh guidance display
watch(() => messages.value.length, async () => {
  if (!showMemoryPanel.value)
    return
  await refreshMindState()
})

async function handleSend() {
  if (isComposing.value) {
    return
  }

  if (!messageInput.value.trim() && !attachments.value.length) {
    return
  }

  const textToSend = messageInput.value
  const attachmentsToSend = attachments.value.map(att => ({ ...att }))

  // optimistic clear
  messageInput.value = ''
  attachments.value = []

  try {
    const providerConfig = providersStore.getProviderConfig(activeProvider.value)
    await ingest(textToSend, {
      model: activeModel.value,
      chatProvider: await providersStore.getProviderInstance<ChatProvider>(activeProvider.value),
      providerConfig,
      attachments: attachmentsToSend,
      tools: widgetsTools,
    })

    attachmentsToSend.forEach(att => URL.revokeObjectURL(att.url))
  }
  catch (error) {
    // restore on failure
    messageInput.value = textToSend
    attachments.value = attachmentsToSend.map(att => ({
      ...att,
      url: URL.createObjectURL(new Blob([Uint8Array.from(atob(att.data), c => c.charCodeAt(0))], { type: att.mimeType })),
    }))
    messages.value.pop()
    messages.value.push({
      role: 'error',
      content: (error as Error).message,
    })
  }
}

async function handleFilePaste(files: File[]) {
  for (const file of files) {
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        const base64Data = (e.target?.result as string)?.split(',')[1]
        if (base64Data) {
          attachments.value.push({
            type: 'image' as const,
            data: base64Data,
            mimeType: file.type,
            url: URL.createObjectURL(file),
          })
        }
      }
      reader.readAsDataURL(file)
    }
  }
}

function removeAttachment(index: number) {
  const attachment = attachments.value[index]
  if (attachment) {
    URL.revokeObjectURL(attachment.url)
    attachments.value.splice(index, 1)
  }
}

watch([activeProvider, activeModel], async () => {
  if (activeProvider.value && activeModel.value) {
    await discoverToolsCompatibility(activeModel.value, await providersStore.getProviderInstance<ChatProvider>(activeProvider.value), [])
  }
}, { immediate: true })

onAfterMessageComposed(async () => {
  messageInput.value = ''
  attachments.value.forEach(att => URL.revokeObjectURL(att.url))
  attachments.value = []
  // Refresh memory state after message is fully composed
  if (showMemoryPanel.value) {
    await refreshMindState()
  }
})

const historyMessages = computed(() => messages.value as unknown as ChatHistoryItem[])
</script>

<template>
  <div h-full w-full pt="44px" overflow-y-scroll>
    <!-- Memory Panel Toggle Button -->
    <div
      class="fixed right-4 top-[60px] z-50 flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs"
      bg="neutral-200 dark:neutral-700"
      @click="showMemoryPanel = !showMemoryPanel"
    >
      <div
        class="i-solar:brain-bold-duotone"
        :class="isMemoryInitialized ? 'text-green-500' : 'text-yellow-500'"
      />
      <span>Memory</span>
      <div
        class="i-solar:alt-arrow-up-bold"
        :class="showMemoryPanel ? 'rotate-180' : ''"
        transition-transform
      />
    </div>

    <!-- Memory Debug Panel (Collapsible) -->
    <Transition name="slide">
      <div
        v-if="showMemoryPanel"
        class="fixed right-4 top-[100px] z-50 w-80 border border-primary-200/30 rounded-xl bg-primary-100/95 p-4 shadow-xl dark:bg-primary-900/95"
        backdrop-blur
      >
        <!-- Panel Header -->
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold">
            Memory System
          </h3>
          <button
            class="h-6 w-6 flex items-center justify-center rounded"
            bg="hover:neutral-200 dark:hover:neutral-700"
            @click="showMemoryPanel = false"
          >
            <div class="i-solar:close-circle-bold text-sm" />
          </button>
        </div>

        <!-- Tab Navigation -->
        <div class="mb-3 flex gap-1 rounded-lg bg-neutral-200/50 p-1 dark:bg-neutral-800/50">
          <button
            v-for="tab in ['status', 'debug', 'history'] as const"
            :key="tab"
            class="flex-1 rounded-md px-2 py-1 text-xs transition-colors"
            :bg="memoryPanelTab === tab ? 'primary-500 text-white' : 'hover:neutral-300 dark:hover:neutral-600'"
            @click="memoryPanelTab = tab"
          >
            {{ tab }}
          </button>
        </div>

        <!-- Status Tab -->
        <div v-if="memoryPanelTab === 'status'">
          <MemoryStatus ref="memoryStatusRef" />

          <!-- Quick Actions -->
          <div class="mt-3 flex gap-2">
            <button
              class="flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              bg="primary-500 hover:primary-600 text-white"
              :disabled="isMemoryProcessingDream"
              @click="handleProcessDream"
            >
              {{ isMemoryProcessingDream ? 'Processing...' : 'Process Dream' }}
            </button>
            <button
              class="flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              bg="neutral-300 hover:neutral-400 dark:bg-neutral-700 dark:hover:neutral-600"
              :disabled="isRefreshingMind"
              @click="refreshMindState"
            >
              {{ isRefreshingMind ? '...' : 'Refresh' }}
            </button>
          </div>
        </div>

        <!-- Debug Tab -->
        <div v-if="memoryPanelTab === 'debug'">
          <div class="mb-3 flex flex-col gap-2">
            <button
              class="w-full rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              bg="green-500 hover:green-600 text-white"
              @click="handleProcessDream"
            >
              Process Dream & Update Mind
            </button>
            <button
              class="w-full rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              bg="orange-500 hover:orange-600 text-white"
              @click="refreshMindState"
            >
              Refresh Mind State
            </button>
          </div>

          <!-- Conversation History Count -->
          <div class="mt-3 text-xs text-neutral-500">
            Conversation turns: {{ chatBeta.conversationHistory.length }}
          </div>
        </div>

        <!-- History Tab -->
        <div v-if="memoryPanelTab === 'history'">
          <div v-if="chatBeta.conversationHistory.length === 0" class="text-xs text-neutral-500">
            No conversation history yet.
          </div>
          <div v-else class="max-h-60 overflow-y-auto space-y-2">
            <div
              v-for="(msg, i) in chatBeta.conversationHistory"
              :key="i"
              class="rounded-lg bg-neutral-200/50 p-2 dark:bg-neutral-800/50"
            >
              <p class="text-xs font-semibold" :class="msg.role === 'user' ? 'text-blue-500' : 'text-green-500'">
                {{ msg.role }}
              </p>
              <p class="mt-1 text-xs">
                {{ msg.content.substring(0, 100) }}{{ msg.content.length > 100 ? '...' : '' }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Setup Overlay (shown when memory not initialized) -->
    <Transition name="fade">
      <div
        v-if="!isMemoryInitialized && showMemoryPanel && memoryPanelTab === 'status'"
        class="fixed right-4 top-[100px] z-50 w-80 border border-primary-200/30 rounded-xl bg-primary-100/95 p-4 shadow-xl dark:bg-primary-900/95"
        backdrop-blur
      >
        <div class="mb-3 flex items-center gap-2">
          <div class="i-solar:alert-circle-bold text-yellow-500" />
          <h3 class="text-sm font-semibold">
            Memory Not Initialized
          </h3>
        </div>
        <p class="mb-3 text-xs text-neutral-500">
          Set up the AI companion's nature to enable memory features.
        </p>
        <button
          class="w-full rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
          bg="primary-500 hover:primary-600 text-white"
          @click="memoryPanelTab = 'status'"
        >
          Go to Setup
        </button>
      </div>
    </Transition>

    <!-- Main Chat Area -->
    <div h-full w-full flex="~ col gap-1">
      <div w-full flex-1 overflow-hidden>
        <ChatHistory
          :messages="historyMessages"
          :sending="sending"
          :streaming-message="streamingMessage"
        />
      </div>
      <div v-if="attachments.length > 0" class="flex flex-wrap gap-2 border-t border-primary-100 p-2">
        <div v-for="(attachment, index) in attachments" :key="index" class="relative">
          <img :src="attachment.url" class="h-20 w-20 rounded-md object-cover">
          <button
            class="absolute right-1 top-1 h-5 w-5 flex items-center justify-center rounded-full bg-red-500 text-xs text-white"
            @click="removeAttachment(index)"
          >
            &times;
          </button>
        </div>
      </div>
      <div class="flex items-center justify-end gap-2 py-1">
        <button
          class="max-h-[10lh] min-h-[1lh]"
          bg="neutral-100 dark:neutral-800"
          text="lg neutral-500 dark:neutral-400"
          hover:text="red-500 dark:red-400"
          flex items-center justify-center rounded-md p-2 outline-none
          transition-colors transition-transform active:scale-95
          @click="() => cleanupMessages()"
        >
          <div class="i-solar:trash-bin-2-bold-duotone" />
        </button>
      </div>
      <BasicTextarea
        v-model="messageInput"
        :placeholder="t('stage.message')"
        class="ph-no-capture"
        text="primary-600 dark:primary-100  placeholder:primary-500 dark:placeholder:primary-200"
        border="solid 2 primary-200/20 dark:primary-400/20"
        bg="primary-100/50 dark:primary-900/70"
        max-h="[10lh]" min-h="[1lh]"
        w-full shrink-0 resize-none overflow-y-scroll rounded-xl p-2 font-medium outline-none
        transition="all duration-250 ease-in-out placeholder:all placeholder:duration-250 placeholder:ease-in-out"
        @compositionstart="isComposing = true"
        @compositionend="isComposing = false"
        @keydown.enter.exact.prevent="handleSend"
        @paste-file="handleFilePaste"
      />
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: stage
</route>
