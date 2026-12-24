<script setup lang="ts">
defineProps<{
  title: string;
  value: string;
  icon: string;
  ariaValue?: string;
  /** Plain-language comparison with the previous period, already worded. */
  change?: string;
  changeDirection?: "up" | "down" | "flat" | "none";
}>();

const arrows = { up: "lucide:arrow-up-right", down: "lucide:arrow-down-right", flat: "lucide:minus" } as const;
</script>

<template>
  <div
    role="group"
    :aria-label="`${title}: ${ariaValue ?? value}${change && changeDirection !== 'none' ? `. ${change}` : ''}`"
    class="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4"
  >
    <div class="flex items-center gap-2 text-sm text-muted-foreground">
      <Icon :name="icon" class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <span>{{ title }}</span>
    </div>
    <p class="text-2xl font-bold tabular-nums [overflow-wrap:anywhere]" aria-hidden="true">{{ value }}</p>
    <p
      v-if="change && changeDirection !== 'none'"
      class="flex items-center gap-1 text-xs text-muted-foreground"
      aria-hidden="true"
    >
      <Icon
        v-if="changeDirection"
        :name="arrows[changeDirection]"
        class="h-4 w-4 shrink-0"
      />
      <span>{{ change }}</span>
    </p>
  </div>
</template>
