import { createI18n } from 'vue-i18n';
import en from './en'
import zh from './zh'
import vi from './vi'
const i18n = createI18n({
    legacy: false,
    locale: 'vi',
    fallbackLocale: ['vi','en'],
    messages: {
        zh,
        en,
        vi
    },
});

export default i18n;