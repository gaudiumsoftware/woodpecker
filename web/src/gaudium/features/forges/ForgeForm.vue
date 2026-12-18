<template>
  <form class="g-forge" @submit.prevent="submit">
    <GNote v-if="!isNew && forge.id === 1" :text="$t('forge_managed_by_env')" data-note="primary" />

    <div class="g-forge__types" data-field="type">
      <span class="g-forge__label">{{ $t('forge_type') }}</span>
      <GRadioCards
        :model-value="forge.type ?? 'github'"
        :options="typeOptions"
        :label="$t('forge_type')"
        @update:model-value="update(withForgeType(forge, $event as ForgeType))"
      />
    </div>

    <div class="g-mform__pair">
      <GField :label="$t('forge_name')">
        <GTextInput
          :model-value="forge.name ?? ''"
          :placeholder="$t('forge_name_placeholder')"
          data-field="name"
          @update:model-value="set({ name: $event })"
        />
      </GField>
      <GField v-if="forge.type !== 'bitbucket'" :label="$t('url')">
        <GTextInput
          :model-value="forge.url ?? ''"
          mono
          required
          :placeholder="$t('url')"
          data-field="url"
          @update:model-value="set({ url: $event })"
        />
      </GField>
    </div>

    <div class="g-forge__redirect" data-field="redirect">
      <GCodeBlock
        :code="redirectUri"
        :title="$t('oauth_redirect_url')"
        language="text"
        :numbered="false"
        anchor-prefix="redirect"
      />
      <p class="g-mform__info">
        {{ $t('use_this_redirect_url_to_create') }}
        <i18n-t v-if="forge.type !== 'addon'" keypath="developer_settings_to_create" tag="span">
          <a
            rel="noopener noreferrer"
            :href="oauthAppUrl(forge)"
            target="_blank"
            class="g-forge__link"
            data-link="developer-settings"
            v-text="$t('developer_settings')"
          />
        </i18n-t>
      </p>
    </div>

    <div v-if="forge.type !== 'addon'" class="g-mform__pair">
      <GField :label="$t('oauth_client_id')">
        <GTextInput
          :model-value="forge.client ?? ''"
          mono
          required
          :placeholder="$t('oauth_client_id')"
          data-field="client"
          @update:model-value="set({ client: $event })"
        />
      </GField>
      <GField :label="$t('oauth_client_secret')">
        <GTextInput
          :model-value="forge.oauth_client_secret ?? ''"
          type="password"
          mono
          :required="isNew"
          :placeholder="isNew ? $t('oauth_client_secret') : $t('leave_empty_to_keep_current_value')"
          data-field="client_secret"
          @update:model-value="set({ oauth_client_secret: $event })"
        />
      </GField>
    </div>
    <GField v-else :label="$t('executable')" :help="$t('executable_desc')">
      <GTextInput
        :model-value="textOption('executable')"
        mono
        :placeholder="$t('executable')"
        data-field="executable"
        @update:model-value="setOption('executable', $event)"
      />
    </GField>

    <template v-if="forge.type !== 'bitbucket'">
      <button
        type="button"
        class="g-forge__disclosure"
        :aria-expanded="advanced ? 'true' : 'false'"
        :aria-controls="advancedId"
        data-action="advanced"
        @click="advanced = !advanced"
      >
        <Icon :name="advanced ? 'chevron-down' : 'chevron-right'" class="g-forge__chevron" />
        {{ $t('advanced_options') }}
      </button>
      <div v-show="advanced" :id="advancedId" class="g-forge__advanced" data-section="advanced">
        <GField :label="$t('oauth_host')">
          <GTextInput
            :model-value="forge.oauth_host ?? ''"
            mono
            :placeholder="$t('public_url_for_oauth_if', [forge.url])"
            data-field="oauth_host"
            @update:model-value="set({ oauth_host: $event })"
          />
        </GField>

        <template v-if="forge.type === 'github'">
          <GCheckbox
            :model-value="flagOption('merge-ref')"
            :label="$t('merge_ref')"
            :description="$t('merge_ref_desc')"
            data-field="merge-ref"
            @update:model-value="setOption('merge-ref', $event)"
          />
          <GCheckbox
            :model-value="flagOption('public-only')"
            :label="$t('public_only')"
            :description="$t('public_only_desc')"
            data-field="public-only"
            @update:model-value="setOption('public-only', $event)"
          />
        </template>

        <div v-if="forge.type === 'bitbucket-dc'" class="g-mform__pair">
          <GField :label="$t('git_username')" :help="$t('git_username_desc')">
            <GTextInput
              :model-value="textOption('git-username')"
              :placeholder="$t('git_username')"
              data-field="git-username"
              @update:model-value="setOption('git-username', $event)"
            />
          </GField>
          <GField :label="$t('git_password')" :help="$t('git_password_desc')">
            <GTextInput
              :model-value="textOption('git-password')"
              type="password"
              :placeholder="$t('git_password')"
              data-field="git-password"
              @update:model-value="setOption('git-password', $event)"
            />
          </GField>
        </div>

        <GField :label="$t('allowed_orgs')" :help="$t('allowed_orgs_desc')">
          <template #default="{ id: fieldId }">
            <GListEditor
              :id="fieldId"
              ref="orgsEditor"
              :model-value="forge.orgs ?? []"
              :label="$t('allowed_orgs')"
              :placeholder="$t('allowed_orgs_placeholder')"
              @update:model-value="set({ orgs: $event })"
            />
          </template>
        </GField>

        <GCheckbox
          :model-value="forge.skip_verify ?? false"
          :label="$t('skip_verify')"
          :description="$t('skip_verify_desc')"
          data-field="skip_verify"
          @update:model-value="set({ skip_verify: $event })"
        />
      </div>
    </template>

    <div class="g-forge__foot">
      <GButton :text="$t('cancel')" :to="{ name: 'admin-settings-forges' }" data-action="cancel" />
      <GButton
        type="submit"
        variant="primary"
        :loading="isSaving"
        :text="isNew ? $t('add') : $t('save')"
        data-action="submit"
      />
    </div>
  </form>
</template>

<script lang="ts" setup>
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import type { RadioOption } from '~/components/form/form.types';
import useConfig from '~/compositions/useConfig';
import type { Forge, ForgeType } from '~/lib/api/types';

import GButton from '../../ui/GButton.vue';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GNote from '../../ui/GNote.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GListEditor from '../../ui/form/GListEditor.vue';
import GRadioCards from '../../ui/form/GRadioCards.vue';
import GTextInput from '../../ui/form/GTextInput.vue';
import { defaultForgeUrl, normalizeForge, oauthAppUrl, withForgeType, withOption } from './forge-options';

// The fields of a forge (upstream AdminForgeForm), for adding and editing: the type picks the
// fields (no URL for Bitbucket, the executable instead of the OAuth client for an addon, the
// options of GitHub and Bitbucket Data Center), the advanced options start closed, and the
// type-specific options go in `additional_options`, as upstream. Submitting adds the URL scheme and
// drops an OAuth host equal to the URL, then emits `submit`; the host view saves.
defineProps<{
  isNew?: boolean;
  isSaving?: boolean;
}>();

const emit = defineEmits<{
  submit: [];
}>();

const model = defineModel<Partial<Forge>>('forge', { required: true });

// A working copy, so changes in the same tick (the organization committed on submit, then the URL
// scheme) build on each other and not on a prop the host has not passed back yet.
const forge = ref<Partial<Forge>>(model.value);
watch(model, (value) => {
  forge.value = value;
});

function update(next: Partial<Forge>) {
  forge.value = next;
  model.value = next;
}

const { t } = useI18n();
const config = useConfig();
const advancedId = useId();
const advanced = ref(false);
const orgsEditor = useTemplateRef<InstanceType<typeof GListEditor>>('orgsEditor');

// A new forge starts as GitHub on github.com.
if (!forge.value.type) {
  update({ ...forge.value, type: 'github', url: forge.value.url || defaultForgeUrl('github') });
}

const typeNames: Record<ForgeType, string> = {
  github: t('github'),
  gitlab: t('gitlab'),
  gitea: t('gitea'),
  forgejo: t('forgejo'),
  bitbucket: t('bitbucket'),
  'bitbucket-dc': t('bitbucket_dc'),
  addon: t('addon'),
};
const typeOptions: RadioOption[] = (Object.keys(typeNames) as ForgeType[]).map((value) => ({
  value,
  text: typeNames[value],
}));

const redirectUri = computed(() => [window.location.origin, config.rootPath, 'authorize'].filter(Boolean).join('/'));

function set(values: Partial<Forge>) {
  update({ ...forge.value, ...values });
}

function textOption(key: string): string {
  const value = forge.value.additional_options?.[key];
  return typeof value === 'string' ? value : '';
}

function flagOption(key: string): boolean {
  return forge.value.additional_options?.[key] === true;
}

function setOption(key: string, value: unknown) {
  update(withOption(forge.value, key, value));
}

function submit() {
  // An organization typed without confirming it is still saved.
  orgsEditor.value?.commitPendingItem();
  update(normalizeForge(forge.value));
  emit('submit');
}
</script>

<style src="../manager.css" scoped></style>

<style scoped>
.g-forge {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.g-forge__types {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.g-forge__label {
  font-size: 13px;
  font-weight: 500;
}

.g-forge__types :deep(.g-radios) {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.g-forge__redirect {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.g-forge__link {
  color: var(--g-accent-text);
  text-decoration: underline;
}

.g-forge__link:focus-visible,
.g-forge__disclosure:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-forge__disclosure {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--g-text);
  font-weight: 600;
}

.g-forge__chevron {
  width: 16px;
  height: 16px;
}

.g-forge__advanced {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: -6px 0 0;
  padding: 8px 0 4px 16px;
  border-left: 2px solid var(--g-border);
}

.g-forge__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin: 2px -20px -20px;
  padding: 14px 20px;
  border-top: 1px solid var(--g-border);
}

@media (max-width: 720px) {
  .g-forge__types :deep(.g-radios) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
