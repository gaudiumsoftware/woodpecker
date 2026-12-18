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

  it('starts with the classic page off and the graph view when nothing is saved', async () => {
    const useGaudiumPrefs = await loadPrefs();
    const { classicPipelinePage, pipelineView } = useGaudiumPrefs();

    expect(classicPipelinePage.value).toBe(false);
    expect(pipelineView.value).toBe('graph');
  });

  it('stores a changed value under gaudium:prefs and returns it on the next call', async () => {
    const useGaudiumPrefs = await loadPrefs();
    useGaudiumPrefs().classicPipelinePage.value = true;
    useGaudiumPrefs().pipelineView.value = 'timeline';
    await nextTick();

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      classicPipelinePage: true,
      pipelineView: 'timeline',
    });
    expect(useGaudiumPrefs().classicPipelinePage.value).toBe(true);

    const reloaded = await loadPrefs();
    expect(reloaded().classicPipelinePage.value).toBe(true);
    expect(reloaded().pipelineView.value).toBe('timeline');
  });

  it('fills a key missing from the saved object with its default', async () => {
    localStorage.setItem(KEY, JSON.stringify({ classicPipelinePage: true }));
    const useGaudiumPrefs = await loadPrefs();
    const { classicPipelinePage, pipelineView } = useGaudiumPrefs();

    expect(classicPipelinePage.value).toBe(true);
    expect(pipelineView.value).toBe('graph');
  });
});
