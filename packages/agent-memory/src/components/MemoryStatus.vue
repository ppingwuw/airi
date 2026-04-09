<!--
  MemoryStatus.vue - Component to display current memory system status
  Shows mind state, memory counts, and recent emotional context
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { useAgentMemoryStore } from '../stores/memory-store'

const memoryStore = useAgentMemoryStore()

const mindState = ref<{
  nature: string | null
  character: string | null
  memoryCount: number
  isInitialized: boolean
} | null>(null)

const emotionalContext = ref('')

onMounted(async () => {
  mindState.value = await memoryStore.getMindState()
  emotionalContext.value = memoryStore.getEmotionalContinuity()
})

function refresh() {
  memoryStore.getMindState().then((state) => {
    mindState.value = state
  })
  emotionalContext.value = memoryStore.getEmotionalContinuity()
}

defineExpose({ refresh })
</script>

<template>
  <div class="memory-status">
    <h3>Memory System Status</h3>

    <div v-if="!mindState?.isInitialized" class="not-initialized">
      <p>Memory system not initialized. Please complete setup.</p>
    </div>

    <div v-else class="status-content">
      <div class="status-item">
        <span class="label">Nature:</span>
        <span class="value">{{ mindState.nature ? 'Initialized' : 'Not set' }}</span>
      </div>

      <div class="status-item">
        <span class="label">Character:</span>
        <span class="value">{{ mindState.character ? 'Developed' : 'Empty' }}</span>
      </div>

      <div class="status-item">
        <span class="label">Memory Records:</span>
        <span class="value">{{ mindState.memoryCount }}</span>
      </div>

      <div v-if="memoryStore.recentEmotionalStates.length > 0" class="emotional-context">
        <h4>Recent Emotional Context</h4>
        <pre>{{ emotionalContext }}</pre>
      </div>
    </div>

    <div class="actions">
      <button @click="refresh">
        Refresh
      </button>
    </div>
  </div>
</template>

<style scoped>
.memory-status {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 1rem;
}

.status-item {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--color-border);
}

.label {
  color: var(--color-text-muted);
}

.emotional-context {
  margin-top: 1rem;
}

.emotional-context h4 {
  font-size: 0.875rem;
  color: var(--color-text-muted);
  margin-bottom: 0.5rem;
}

.emotional-context pre {
  font-size: 0.75rem;
  background: var(--color-surface-secondary);
  padding: 0.5rem;
  border-radius: 4px;
  overflow-x: auto;
}

.actions {
  margin-top: 1rem;
  display: flex;
  gap: 0.5rem;
}

button {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  cursor: pointer;
}

button:hover {
  background: var(--color-surface-hover);
}
</style>
