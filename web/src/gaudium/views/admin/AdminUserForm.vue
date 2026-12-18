<template>
  <form :id="id" class="g-mform" @submit.prevent="emit('save')">
    <GField :label="$t('admin.settings.users.login')">
      <GTextInput
        :model-value="user.login ?? ''"
        :disabled="editing"
        :placeholder="$t('admin.settings.users.login')"
        data-field="login"
        @update:model-value="user.login = $event"
      />
    </GField>

    <GField v-if="!editing" :label="$t('admin.settings.users.forge')">
      <GSelect
        :model-value="String(user.forge_id ?? DEFAULT_FORGE_ID)"
        :options="forgeOptions"
        data-field="forge"
        @update:model-value="user.forge_id = Number($event)"
      />
    </GField>
    <GField
      v-else-if="user.forge_id !== undefined && forges.has(user.forge_id)"
      :label="$t('admin.settings.users.forge')"
    >
      <GTextInput
        :model-value="forges.get(user.forge_id) ?? ''"
        disabled
        :placeholder="$t('admin.settings.users.forge')"
        data-field="forge"
      />
    </GField>

    <GField :label="$t('admin.settings.users.email')">
      <GTextInput
        :model-value="user.email ?? ''"
        type="email"
        :placeholder="$t('admin.settings.users.email')"
        data-field="email"
        @update:model-value="user.email = $event"
      />
    </GField>

    <GField :label="$t('admin.settings.users.avatar_url')">
      <div class="g-uform__avatar-field">
        <img v-if="user.avatar_url" :src="user.avatar_url" alt="" class="g-uform__avatar" data-field="avatar-preview" />
        <GTextInput
          :model-value="user.avatar_url ?? ''"
          type="url"
          :placeholder="$t('admin.settings.users.avatar_url')"
          data-field="avatar"
          @update:model-value="user.avatar_url = $event"
        />
      </div>
    </GField>

    <GNote v-if="user.admin_env" :text="$t('admin.settings.users.admin.admin_warning')" data-note="admin-env" />
    <GField :label="$t('admin.settings.users.admin.admin')">
      <GCheckbox
        :model-value="user.admin ?? false"
        :label="$t('admin.settings.users.admin.placeholder')"
        data-field="admin"
        @update:model-value="user.admin = $event"
      />
    </GField>
  </form>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import { DEFAULT_FORGE_ID } from '~/lib/api';
import type { User } from '~/lib/api/types';

import GNote from '../../ui/GNote.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GSelect from '../../ui/form/GSelect.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The fields of a user (the form of upstream AdminUsers.vue), in a dialog: the login is locked
// when editing; the forge is chosen when adding and only shown, if known, when editing.
const { forges } = defineProps<{
  id: string;
  // Display name of each forge, by id (the first page, as upstream).
  forges: Map<number, string>;
}>();

const emit = defineEmits<{
  save: [];
}>();

const user = defineModel<Partial<User>>({ required: true });

const editing = computed(() => Boolean(user.value.id));
const forgeOptions = computed(() => Array.from(forges, ([value, text]) => ({ value: String(value), text })));
</script>

<style src="../../features/manager.css" scoped></style>
<style scoped>
.g-uform__avatar-field {
  display: flex;
  align-items: center;
  gap: 10px;
}

.g-uform__avatar-field > :last-child {
  flex: 1;
  min-width: 0;
}

.g-uform__avatar {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 7px;
  object-fit: cover;
}
</style>
