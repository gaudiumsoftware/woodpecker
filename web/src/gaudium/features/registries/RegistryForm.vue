<template>
  <form :id="id" class="g-mform" @submit.prevent="emit('save')">
    <GNote v-if="readOnly" tone="info" :text="$t('gaudium.registries.readonly_note')" />

    <GField :label="$t('registries.address.address')">
      <GTextInput
        :model-value="registry.address ?? ''"
        mono
        required
        :disabled="editing || readOnly"
        :placeholder="$t('registries.address.desc')"
        data-field="address"
        @update:model-value="registry.address = $event"
      />
    </GField>

    <GField :label="$t('username')">
      <GTextInput
        :model-value="registry.username ?? ''"
        required
        :disabled="readOnly"
        :placeholder="$t('username')"
        data-field="username"
        @update:model-value="registry.username = $event"
      />
    </GField>

    <GField
      v-if="!readOnly"
      :label="$t('password')"
      :help="editing ? $t('gaudium.registries.password_keep') : undefined"
    >
      <GTextInput
        :model-value="registry.password ?? ''"
        type="password"
        autocomplete="new-password"
        :required="!editing"
        :placeholder="$t('password')"
        data-field="password"
        @update:model-value="registry.password = $event"
      />
    </GField>
  </form>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import type { Registry } from '~/lib/api/types';

import GNote from '../../ui/GNote.vue';
import GField from '../../ui/form/GField.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The fields of a registry (upstream RegistryEdit), in a dialog: the address is the key, so it is
// locked when editing; a registry from the server configuration (`readonly`) is only shown.
defineProps<{
  id: string;
}>();

const emit = defineEmits<{
  save: [];
}>();

const registry = defineModel<Partial<Registry>>({ required: true });

const editing = computed(() => Boolean(registry.value.id));
const readOnly = computed(() => Boolean(registry.value.readonly));
</script>

<style src="../manager.css" scoped></style>
