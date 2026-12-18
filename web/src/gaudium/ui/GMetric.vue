<template>
  <div class="g-metric">
    <span class="g-metric__label">{{ label }}</span>
    <b class="g-metric__value" :class="tone ? `g-metric__value--${tone}` : undefined">{{
      value ?? $t('gaudium.ui.none')
    }}</b>
    <span v-if="support" class="g-metric__support">{{ support }}</span>
  </div>
</template>

<script lang="ts" setup>
// `null` means the value could not be computed (no pipelines, or the endpoint failed): it shows
// as a dash, never as zero.
defineProps<{
  label: string;
  value: string | number | null;
  support?: string;
  tone?: 'ok' | 'bad' | 'warn';
}>();
</script>

<style scoped>
.g-metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 14px 18px;
}

.g-metric__label {
  color: var(--g-text-3);
  font-size: 12.5px;
}

.g-metric__value {
  overflow: hidden;
  font:
    500 20px/28px var(--font-mono),
    monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-metric__value--ok {
  color: var(--g-ok-text);
}

.g-metric__value--bad {
  color: var(--g-bad-text);
}

.g-metric__value--warn {
  color: var(--g-warn-text);
}

.g-metric__support {
  color: var(--g-text-2);
  font-size: 12.5px;
}
</style>
