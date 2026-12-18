import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import type { Pipeline, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import DeployDialog from './DeployDialog.vue';

const deployPipeline =
  vi.fn<
    (
      repoId: number,
      number: string,
      options: { environment: string; task: string; variables: Record<string, string> },
    ) => Promise<Pipeline>
  >();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ deployPipeline }) }));

const push = vi.fn();
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}));

function mountDialog() {
  return mount(DeployDialog, {
    props: { open: true, pipelineNumber: '42', commit: '0123456789abcdef' },
    attachTo: document.body,
    global: { plugins: [testI18n], provide: { repo: ref({ id: 7, full_name: 'acme/app' } as Repo) } },
  });
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const input = (field: string) => dialog().querySelector<HTMLInputElement>(`[data-field="${field}"]`)!;
const submit = () => dialog().querySelector<HTMLButtonElement>('[data-field="submit"]')!;
async function type(element: HTMLInputElement, value: string) {
  element.value = value;
  element.dispatchEvent(new Event('input'));
  await flushPromises();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('deployDialog', () => {
  it('offers the fields of the upstream dialog under its title', () => {
    mountDialog();

    expect(dialog().querySelector('h2')!.textContent).toBe('Trigger a deployment for current pipeline #42');
    const labels = [...dialog().querySelectorAll('label')].map((l) => l.textContent);
    expect(labels).toEqual(['Target environment for deployment', 'Deployment task', 'Additional pipeline variables']);
    expect(input('environment').required).toBe(true);
    expect(dialog().textContent).toContain('0123456789');
  });

  it('keeps Deploy disabled until the target environment is filled', async () => {
    mountDialog();
    expect(submit().disabled).toBe(true);

    await type(input('task'), 'migrate');
    expect(submit().disabled).toBe(true);

    await type(input('environment'), 'production');
    expect(submit().disabled).toBe(false);
  });

  it('keeps Deploy disabled while a variable is invalid', async () => {
    mountDialog();
    await type(input('environment'), 'production');
    const keys = () => dialog().querySelectorAll<HTMLInputElement>('.g-kv__row input[id*="-key-"]');
    await type(keys()[0], 'REGION');
    expect(submit().disabled).toBe(false);

    await type(keys()[1], 'REGION');

    expect(submit().disabled).toBe(true);
  });

  it('deploys with the same API call as upstream and goes to the new pipeline', async () => {
    deployPipeline.mockResolvedValue({ number: 43 } as Pipeline);
    const wrapper = mountDialog();
    await type(input('environment'), 'production');
    await type(input('task'), 'migrate');
    const [key, value] = dialog().querySelectorAll<HTMLInputElement>('.g-kv__row input');
    await type(key, 'REGION');
    await type(value, 'eu');

    submit().click();
    await flushPromises();

    expect(deployPipeline).toHaveBeenCalledWith(7, '42', {
      id: '',
      environment: 'production',
      task: 'migrate',
      variables: { REGION: 'eu' },
    });
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
    expect(push).toHaveBeenCalledWith({ name: 'repo-pipeline', params: { pipelineId: 43 } });
  });

  it('stays open, the form usable again, when the API fails', async () => {
    deployPipeline.mockRejectedValue(new Error('500'));
    const wrapper = mountDialog();
    await type(input('environment'), 'production');

    submit().click();
    await flushPromises();

    expect(wrapper.emitted('update:open')).toBeUndefined();
    expect(push).not.toHaveBeenCalled();
    expect(submit().disabled).toBe(false);
  });
});
