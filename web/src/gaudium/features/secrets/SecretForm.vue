<template>
  <form :id="id" class="g-mform" @submit.prevent="save">
    <GField
      :label="$t('secrets.name')"
      :help="editing ? $t('gaudium.secrets.name_locked') : $t('gaudium.secrets.name_help')"
    >
      <GTextInput
        :model-value="secret.name ?? ''"
        mono
        required
        :disabled="editing"
        :placeholder="$t('secrets.name')"
        data-field="name"
        @update:model-value="secret.name = $event"
      />
    </GField>

    <GField :label="$t('secrets.value')" :help="editing ? $t('gaudium.secrets.value_keep') : undefined">
      <GTextInput
        :model-value="secret.value ?? ''"
        mono
        :lines="5"
        :required="!editing"
        :placeholder="$t('secrets.value')"
        data-field="value"
        @update:model-value="secret.value = $event"
      />
    </GField>

    <GField :label="$t('secrets.plugins.images')" :help="$t('secrets.plugins.desc')">
      <template #default="{ id: fieldId }">
        <GListEditor
          :id="fieldId"
          ref="imagesEditor"
          v-model="images"
          :label="$t('secrets.plugins.images')"
          :placeholder="$t('repo.settings.general.netrc_only_trusted.placeholder')"
        />
      </template>
    </GField>

    <GCheckboxGroup v-model="events" :options="eventOptions" :label="$t('secrets.events.events')" wide>
      <template #before>
        <GNote :text="$t('secrets.events.warning')" />
      </template>
    </GCheckboxGroup>

    <GField :label="$t('secrets.note')">
      <GTextInput
        :model-value="secret.note ?? ''"
        :lines="3"
        :placeholder="$t('secrets.note')"
        data-field="note"
        @update:model-value="secret.note = $event"
      />
    </GField>
  </form>
</template>

<script lang="ts" setup>
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

import type { CheckboxOption } from '~/components/form/form.types';
import { WebhookEvents } from '~/lib/api/types';
import type { Secret } from '~/lib/api/types';

import GNote from '../../ui/GNote.vue';
import GCheckboxGroup from '../../ui/form/GCheckboxGroup.vue';
import GField from '../../ui/form/GField.vue';
import GListEditor from '../../ui/form/GListEditor.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The fields of a secret (upstream SecretEdit), in a dialog: the name is the key, so it is locked
// when editing; the stored value is never shown, so an empty value keeps it.
defineProps<{
  id: string;
}>();

const emit = defineEmits<{
  save: [];
}>();

const secret = defineModel<Partial<Secret>>({ required: true });

const { t } = useI18n();

const editing = computed(() => Boolean(secret.value.id));

const events = computed<string[]>({
  get: () => secret.value.events ?? [],
  set: (value) => {
    secret.value.events = value as WebhookEvents[];
  },
});

const images = computed<string[]>({
  get: () => secret.value.images ?? [],
  set: (value) => {
    secret.value.images = value;
  },
});

const eventOptions: CheckboxOption[] = [
  { value: WebhookEvents.Push, text: t('repo.pipeline.event.push') },
  { value: WebhookEvents.Tag, text: t('repo.pipeline.event.tag') },
  { value: WebhookEvents.Release, text: t('repo.pipeline.event.release') },
  { value: WebhookEvents.PullRequest, text: t('repo.pipeline.event.pr') },
  { value: WebhookEvents.Deploy, text: t('repo.pipeline.event.deploy') },
  { value: WebhookEvents.Cron, text: t('repo.pipeline.event.cron') },
  { value: WebhookEvents.Manual, text: t('repo.pipeline.event.manual') },
];

const imagesEditor = useTemplateRef<InstanceType<typeof GListEditor>>('imagesEditor');

function save() {
  // An image typed but not confirmed with Enter or + is still saved.
  imagesEditor.value?.commitPendingItem();
  emit('save');
}
</script>

<style src="../manager.css" scoped></style>
