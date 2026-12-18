import { defineAsyncComponent, defineComponent, h, ref } from 'vue';
import type { AsyncComponentLoader, Component } from 'vue';

import { useGaudiumPrefs } from './prefs';

// A route component that renders the Gaudium page, or the upstream one when the user turned on
// "Classic pipeline page". Route props reach the chosen page as attrs, slots go along, and the
// preference swaps the page in place. If the Gaudium chunk fails twice (a deploy in the middle of
// a session), the upstream page takes over until the next reload.
export function classicSwitch(
  classic: AsyncComponentLoader<Component>,
  modern: AsyncComponentLoader<Component>,
): Component {
  const Classic: Component = defineAsyncComponent<Component>(classic);
  const modernFailed = ref(false);
  const Modern: Component = defineAsyncComponent<Component>({
    loader: modern,
    onError(error, retry, fail, attempts) {
      if (attempts <= 1) {
        retry();
        return;
      }
      console.warn('Gaudium page failed to load, using the classic one', error);
      modernFailed.value = true;
      fail();
    },
  });

  return defineComponent({
    name: 'GaudiumClassicSwitch',
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      const { classicPipelinePage } = useGaudiumPrefs();
      return () => h(classicPipelinePage.value || modernFailed.value ? Classic : Modern, attrs, slots);
    },
  });
}
