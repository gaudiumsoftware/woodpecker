import '~/compositions/useFavicon';
import '~/tailwind.css';
import '~/style.css';
// Modified by Gaudium (G-001): load the Gaudium theme after the upstream styles. See .gaudium/README.md.
import '~/gaudium/theme/theme.css';

import { createPinia } from 'pinia';
import { createApp } from 'vue';

import useEvents from '~/compositions/useEvents';
import { i18n } from '~/compositions/useI18n';
import { notifications } from '~/compositions/useNotifications';
// Modified by Gaudium (G-008): mount the Gaudium root component instead of App.vue. See .gaudium/README.md.
import App from '~/gaudium/app/GaudiumApp.vue';
import router from '~/router';

// eslint-disable-next-line ts/no-unsafe-argument
const app = createApp(App);

app.use(router);
app.use(notifications);
app.use(i18n);

app.use(createPinia());
app.mount('#app');

useEvents();
