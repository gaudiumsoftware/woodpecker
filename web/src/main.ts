import '~/compositions/useFavicon';
import '~/tailwind.css';
import '~/style.css';
// Modified by Gaudium (G-001): load the Gaudium theme after the upstream styles. See .gaudium/README.md.
import '~/gaudium/theme/theme.css';

import { createPinia } from 'pinia';
import { createApp } from 'vue';

import App from '~/App.vue';
import useEvents from '~/compositions/useEvents';
import { i18n } from '~/compositions/useI18n';
import { notifications } from '~/compositions/useNotifications';
import router from '~/router';

// eslint-disable-next-line ts/no-unsafe-argument
const app = createApp(App);

app.use(router);
app.use(notifications);
app.use(i18n);

app.use(createPinia());
app.mount('#app');

useEvents();
