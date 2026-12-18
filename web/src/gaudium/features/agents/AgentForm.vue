<template>
  <form :id="id" class="g-mform" @submit.prevent="emit('save')">
    <GNote v-if="justCreated" tone="info" data-note="created">
      {{ $t('gaudium.agents.created_note') }}
    </GNote>

    <GField :label="$t('admin.settings.agents.name.name')">
      <GTextInput
        :model-value="agent.name ?? ''"
        required
        :placeholder="$t('admin.settings.agents.name.placeholder')"
        data-field="name"
        @update:model-value="update({ name: $event })"
      />
    </GField>

    <GField :label="$t('admin.settings.agents.filters.name')" :help="$t('admin.settings.agents.filters.desc')">
      <template #default="{ id: fieldId }">
        <GKeyValueEditor
          :id="fieldId"
          :model-value="agent.filters ?? {}"
          :key-placeholder="$t('admin.settings.agents.filters.key')"
          :value-placeholder="$t('admin.settings.agents.filters.value')"
          :delete-title="$t('admin.settings.agents.filters.delete')"
          @update:model-value="update({ filters: $event })"
          @update:is-valid="emit('update:valid', $event)"
        />
      </template>
    </GField>

    <GCheckbox
      :model-value="agent.no_schedule ?? false"
      :label="$t('admin.settings.agents.no_schedule.name')"
      :description="$t('admin.settings.agents.no_schedule.placeholder')"
      data-field="no_schedule"
      @update:model-value="update({ no_schedule: $event })"
    />

    <div v-if="agent.id" class="g-agent-ro" data-section="read-only">
      <GCodeBlock
        :code="agent.token ?? ''"
        :title="$t('admin.settings.agents.token')"
        language="text"
        anchor-prefix="token"
        data-field="token"
      />
      <dl class="g-agent-ro__list">
        <div>
          <dt>{{ $t('admin.settings.agents.id') }}</dt>
          <dd data-field="id">{{ agent.id }}</dd>
        </div>
        <div>
          <dt>
            {{ $t('admin.settings.agents.backend.backend') }}
            <DocsLink
              :topic="$t('admin.settings.agents.backend.backend')"
              :url="backendDocsUrl"
              class="g-agent-ro__docs"
            />
          </dt>
          <dd data-field="backend">{{ agent.backend || $t('gaudium.ui.none') }}</dd>
        </div>
        <div>
          <dt>{{ $t('admin.settings.agents.platform.platform') }}</dt>
          <dd data-field="platform">{{ agent.platform || $t('gaudium.ui.none') }}</dd>
        </div>
        <div>
          <dt :title="$t('admin.settings.agents.capacity.desc')">
            {{ $t('admin.settings.agents.capacity.capacity') }}
            <DocsLink
              :topic="$t('admin.settings.agents.capacity.capacity')"
              url="docs/administration/configuration/agent#max_workflows"
              class="g-agent-ro__docs"
            />
          </dt>
          <dd data-field="capacity">{{ agent.capacity ?? $t('gaudium.ui.none') }}</dd>
        </div>
        <div>
          <dt>{{ $t('admin.settings.agents.version') }}</dt>
          <dd data-field="version">{{ agent.version || $t('gaudium.ui.none') }}</dd>
        </div>
        <div>
          <dt>{{ $t('admin.settings.agents.last_contact.last_contact') }}</dt>
          <dd data-field="last_contact">
            {{ agent.last_contact ? date.timeAgo(agent.last_contact * 1000) : $t('admin.settings.agents.never') }}
          </dd>
        </div>
        <div v-if="customLabels" class="g-agent-ro__wide">
          <dt>{{ $t('admin.settings.agents.custom_labels.custom_labels') }}</dt>
          <dd data-field="custom_labels">{{ customLabels }}</dd>
          <dd class="g-agent-ro__help">{{ $t('admin.settings.agents.custom_labels.desc') }}</dd>
        </div>
      </dl>
    </div>
  </form>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import DocsLink from '~/components/atomic/DocsLink.vue';
import { useDate } from '~/compositions/useDate';
import type { Agent } from '~/lib/api/types';

import GCodeBlock from '../../ui/GCodeBlock.vue';
import GNote from '../../ui/GNote.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GKeyValueEditor from '../../ui/form/GKeyValueEditor.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The fields of an agent (upstream AgentForm), in a dialog. A saved agent also shows what the
// server knows about it, read-only: its token (what the agent needs to connect), id, backend,
// platform, capacity, version, last contact and the labels it reported.
defineProps<{
  id: string;
  // The agent was just created: the note asks to copy the token now.
  justCreated?: boolean;
}>();

const emit = defineEmits<{
  save: [];
  'update:valid': [valid: boolean];
}>();

const agent = defineModel<Partial<Agent>>({ required: true });
const date = useDate();

function update(values: Partial<Agent>) {
  agent.value = { ...agent.value, ...values };
}

const BACKEND_DOCS = 'https://woodpecker-ci.org/docs/administration/configuration/backends/';

const backendDocsUrl = computed(() => {
  let suffix = agent.value.backend?.toLowerCase() ?? '';
  if (suffix === 'custom') suffix = 'custom-backends';
  return `${BACKEND_DOCS}${suffix === '' ? 'docker' : suffix}`;
});

const customLabels = computed(() => {
  const labels = agent.value.custom_labels;
  if (!labels || Object.keys(labels).length === 0) return '';
  return Object.entries(labels)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
});
</script>

<style src="../manager.css" scoped></style>

<style scoped>
.g-agent-ro {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 16px;
  border-top: 1px solid var(--g-border);
}

.g-agent-ro__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
  margin: 0;
}

.g-agent-ro__list dt {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-agent-ro__list dd {
  margin: 2px 0 0;
  font:
    13px/20px var(--font-mono),
    monospace;
  overflow-wrap: anywhere;
}

.g-agent-ro__list dd.g-agent-ro__help {
  color: var(--g-text-3);
  font: inherit;
  font-size: 12px;
}

.g-agent-ro__wide {
  grid-column: 1 / -1;
}

.g-agent-ro__docs :deep(svg) {
  width: 14px !important;
  height: 14px !important;
}
</style>
