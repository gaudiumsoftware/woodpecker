<template>
  <div class="g-note" :class="`g-note--${tone}`" role="note">
    <Icon :name="tone === 'warn' ? 'alert' : 'info'" class="g-note__icon" />
    <div class="g-note__text">
      <slot>{{ text }}</slot>
    </div>
  </div>
</template>

<script lang="ts" setup>
import Icon from '~/components/atomic/Icon.vue';

// A highlighted remark in a page or a form: a warning (secrets exposed to pull requests, global
// secrets visible to everyone) or a neutral information.
const { tone = 'warn' } = defineProps<{
  text?: string;
  tone?: 'warn' | 'info';
}>();
</script>

<style scoped>
.g-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid;
  border-radius: var(--g-radius);
  font-size: 13px;
  line-height: 19px;
}

.g-note--warn {
  border-color: var(--g-warn-line);
  background: var(--g-warn-soft);
  color: var(--g-warn-text);
}

.g-note--info {
  border-color: var(--g-accent-line);
  background: var(--g-accent-soft);
  color: var(--g-accent-text);
}

.g-note__icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-top: 1px;
}

.g-note__text {
  min-width: 0;
}
</style>
