<script setup lang="ts">
import InteractiveAreaBeta from '../components/InteractiveAreaBeta.vue'
import WindowTitleBar from '../components/Window/TitleBar.vue'
</script>

<template>
  <div h-full w-full pt="44px" overflow-y-scroll>
    <WindowTitleBar
      title="Chat Beta"
      icon="i-solar:chat-round-bold"
    />
    <InteractiveAreaBeta
      class="interaction-area block"
      h-full w-full p-4 transition="opacity duration-250"
    />
  </div>
</template>

<route lang="yaml">
meta:
  layout: stage
</route>
