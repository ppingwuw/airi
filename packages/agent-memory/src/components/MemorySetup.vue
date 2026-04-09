<!--
  MemorySetup.vue - Initial setup component for agent memory system
  Use this component to let users choose their AI companion's nature preset
-->
<script setup lang="ts">
import { PRESETS } from '../presets'
import { useMemoryStore } from '../stores/memory-store'

const emit = defineEmits<{
  setupComplete: [presetId: string]
}>()

const memoryStore = useMemoryStore()

const presets = PRESETS

async function selectPreset(presetId: string) {
  await memoryStore.initializeNature(presetId)
  emit('setupComplete', presetId)
}
</script>

<template>
  <div class="memory-setup">
    <h2>Choose Your AI Companion Nature</h2>
    <p class="description">
      Each nature shapes how your AI companion approaches conversations and responds to you.
    </p>

    <div class="preset-list">
      <div
        v-for="preset in presets"
        :key="preset.id"
        class="preset-card"
        @click="selectPreset(preset.id)"
      >
        <h3>{{ preset.name }}</h3>
        <p class="preset-description">
          {{ preset.description }}
        </p>
        <div class="preset-traits">
          <span
            v-for="trait in preset.baseTraits"
            :key="trait"
            class="trait-tag"
          >
            {{ trait.split(' - ')[0] }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.memory-setup {
  padding: 1rem;
}

.description {
  color: var(--color-text-muted);
  margin-bottom: 1.5rem;
}

.preset-list {
  display: grid;
  gap: 1rem;
}

.preset-card {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 1rem;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.preset-card:hover {
  border-color: var(--color-primary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.preset-card h3 {
  margin: 0 0 0.5rem 0;
}

.preset-description {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  margin-bottom: 0.75rem;
}

.preset-traits {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.trait-tag {
  background: var(--color-surface-secondary);
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
}
</style>
