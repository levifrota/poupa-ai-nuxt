<script setup lang="ts">
import { useId } from "vue";

withDefaults(defineProps<{ size?: "sm" | "md" | "lg"; showWordmark?: boolean }>(), {
  size: "md",
  showWordmark: true,
});

const maskId = `brand-mask-${useId()}`;
</script>

<template>
  <span
    class="inline-flex items-center gap-2 font-bold leading-none tracking-tight text-foreground"
    :class="{ 'text-lg': size === 'sm', 'text-2xl': size === 'md', 'text-4xl': size === 'lg' }"
  >
    <!-- Coin with a "P" cut out. Uses currentColor of the wrapper's text-primary so every theme works. -->
    <svg
      viewBox="0 0 32 32"
      class="text-primary"
      :class="{ 'h-6 w-6': size === 'sm', 'h-8 w-8': size === 'md', 'h-12 w-12': size === 'lg' }"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <mask :id="maskId">
          <rect width="32" height="32" fill="white" />
          <rect x="10.4" y="8" width="3.6" height="16.4" rx="1.8" fill="black" />
          <circle cx="17.6" cy="13.4" r="4.6" fill="none" stroke="black" stroke-width="3.6" />
        </mask>
      </defs>
      <circle cx="16" cy="16" r="15" fill="currentColor" :mask="`url(#${maskId})`" />
    </svg>
    <span v-if="showWordmark">Poupa<span class="text-primary">.</span>ai</span>
    <span v-else class="sr-only">Poupa.ai</span>
  </span>
</template>
