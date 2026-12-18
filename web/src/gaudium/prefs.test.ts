import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

const KEY = 'gaudium:prefs';

async function loadPrefs() {
  vi.resetModules();
  const { useGaudiumPrefs } = await import('./prefs');
  return useGaudiumPrefs;
}

describe('useGaudiumPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts with the graph view when nothing is saved', async () => {
    const useGaudiumPrefs = await loadPrefs();

    expect(useGaudiumPrefs().pipelineView.value).toBe('graph');
  });

  it('stores a changed value under gaudium:prefs and returns it on the next call', async () => {
    const useGaudiumPrefs = await loadPrefs();
    useGaudiumPrefs().pipelineView.value = 'timeline';
    await nextTick();

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({ pipelineView: 'timeline' });
    expect(useGaudiumPrefs().pipelineView.value).toBe('timeline');

    const reloaded = await loadPrefs();
    expect(reloaded().pipelineView.value).toBe('timeline');
  });

  it('fills a key missing from the saved object with its default', async () => {
    localStorage.setItem(KEY, JSON.stringify({}));
    const useGaudiumPrefs = await loadPrefs();

    expect(useGaudiumPrefs().pipelineView.value).toBe('graph');
  });

  it('reads a preference saved with the retired classic page switch', async () => {
    localStorage.setItem(KEY, JSON.stringify({ classicPipelinePage: true, pipelineView: 'list' }));
    const useGaudiumPrefs = await loadPrefs();
    const prefs = useGaudiumPrefs();

    expect(prefs.pipelineView.value).toBe('list');
    expect(Object.keys(prefs)).toEqual(['pipelineView']);

    prefs.pipelineView.value = 'timeline';
    await nextTick();
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ pipelineView: 'timeline' });
  });
});
