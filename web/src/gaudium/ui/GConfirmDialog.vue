<template>
  <GDialog :open="open" :title="title" @update:open="emit('update:open', $event)">
    <p v-if="message" class="g-confirm__message">{{ message }}</p>
    <slot />
    <template #footer>
      <GButton :text="$t('cancel')" data-confirm="cancel" @click="emit('update:open', false)" />
      <GButton
        :variant="danger ? 'danger' : 'primary'"
        :text="confirmText"
        :loading="loading"
        :disabled="confirmDisabled"
        data-confirm="ok"
        @click="emit('confirm')"
      />
    </template>
  </GDialog>
</template>

<script lang="ts" setup>
import GButton from './GButton.vue';
import GDialog from './GDialog.vue';

// The question before a destructive action (the native confirm() of the upstream screens): the
// message, any extra content (a name to type), Cancel and the action button.
const { danger = true } = defineProps<{
  open: boolean;
  title: string;
  confirmText: string;
  message?: string;
  loading?: boolean;
  danger?: boolean;
  confirmDisabled?: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  confirm: [];
}>();
</script>

<style scoped>
.g-confirm__message {
  margin: 0 0 8px;
  color: var(--g-text);
  white-space: pre-line;
}
</style>
