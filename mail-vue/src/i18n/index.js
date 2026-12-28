import { createI18n } from 'vue-i18n';
import en from './en.js'
import vi from './vi.js'
import zh from './zh.js'
const i18n = createI18n({
    legacy: false,
    fallbackLocale: 'en',
    messages: {
        zh,
        en,
        vi
    },
});

export default i18n;
