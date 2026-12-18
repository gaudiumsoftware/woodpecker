<template>
  <form :id="id" class="g-mform" @submit.prevent="emit('save')">
    <GField :label="$t('repo.settings.crons.name.name')">
      <GTextInput
        :model-value="cron.name ?? ''"
        required
        :placeholder="$t('repo.settings.crons.name.placeholder')"
        data-field="name"
        @update:model-value="cron.name = $event"
      />
    </GField>

    <GCheckbox v-model="enabled" :label="$t('repo.settings.crons.enabled')" data-field="enabled" />

    <div class="g-mform__pair">
      <GField :label="$t('repo.settings.crons.branch.title')">
        <GTextInput
          :model-value="cron.branch ?? ''"
          mono
          :placeholder="$t('repo.settings.crons.branch.placeholder')"
          data-field="branch"
          @update:model-value="cron.branch = $event"
        />
      </GField>
      <GField :label="$t('repo.settings.crons.timezone')">
        <GSelect v-model="timezone" :options="timezones" data-field="timezone" />
      </GField>
    </div>

    <GField :label="$t('repo.settings.crons.schedule.title')" :docs-url="SCHEDULE_DOCS">
      <GTextInput
        :model-value="cron.schedule ?? ''"
        mono
        required
        :placeholder="$t('repo.settings.crons.schedule.placeholder')"
        data-field="schedule"
        @update:model-value="cron.schedule = $event"
      />
    </GField>

    <p v-if="editing && enabled" class="g-mform__info" data-field="next">
      <template v-if="cron.next_exec && cron.next_exec > 0">
        {{
          $t('repo.settings.crons.next_exec_both', {
            local: date.toLocaleString(new Date(cron.next_exec * 1000)),
            zoned: date.toLocaleString(new Date(cron.next_exec * 1000), cron.timezone),
            timezone: cron.timezone,
          })
        }}
      </template>
      <template v-else>{{ $t('repo.settings.crons.not_executed_yet') }}</template>
    </p>

    <GField :label="$t('repo.manual_pipeline.variables.title')" :help="$t('repo.manual_pipeline.variables.desc')">
      <template #default="{ id: fieldId }">
        <GKeyValueEditor
          :id="fieldId"
          v-model="variables"
          :key-placeholder="$t('repo.manual_pipeline.variables.name')"
          :value-placeholder="$t('repo.manual_pipeline.variables.value')"
          :delete-title="$t('repo.manual_pipeline.variables.delete')"
          @update:is-valid="emit('update:valid', $event)"
        />
      </template>
    </GField>

    <p v-if="error" class="g-mform__error" role="alert" data-field="error">{{ error }}</p>
  </form>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import { useDate } from '~/compositions/useDate';
import type { Cron } from '~/lib/api/types';

import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GKeyValueEditor from '../../ui/form/GKeyValueEditor.vue';
import GSelect from '../../ui/form/GSelect.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The fields of a cron (upstream Crons.vue form), in a dialog. The server checks the schedule;
// its answer shows under the form (`error`).
defineProps<{
  id: string;
  error?: string;
}>();

const emit = defineEmits<{
  save: [];
  'update:valid': [valid: boolean];
}>();

const cron = defineModel<Partial<Cron>>({ required: true });

const SCHEDULE_DOCS = 'https://pkg.go.dev/github.com/gdgvda/cron#hdr-CRON_Expression_Format';

const date = useDate();
const editing = computed(() => Boolean(cron.value.id));

// Every IANA zone of the browser; UTC, the default, even where the list leaves it out.
const zones = Intl.supportedValuesOf('timeZone');
const timezones = (zones.includes('UTC') ? zones : ['UTC', ...zones]).map((tz) => ({ value: tz, text: tz }));

const timezone = computed<string>({
  get: () => cron.value.timezone ?? 'UTC',
  set: (tz) => {
    cron.value.timezone = tz;
  },
});

const enabled = computed<boolean>({
  get: () => cron.value.enabled ?? true,
  set: (value) => {
    cron.value.enabled = value;
  },
});

const variables = computed<Record<string, string>>({
  get: () => cron.value.variables ?? {},
  set: (value) => {
    cron.value.variables = value;
  },
});
</script>

<style src="../manager.css" scoped></style>
