<template>
  <el-config-provider :locale="settingStore.lang === 'zh' ? zhCn : settingStore.lang === 'vi' ? vi : undefined">
    <router-view />
  </el-config-provider>
</template>
<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { watch } from "vue";
import {useSettingStore} from "@/store/setting";
const settingStore = useSettingStore()
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import vi from 'element-plus/es/locale/lang/vi';
import('@/icons/index')
const { locale } = useI18n()
locale.value = settingStore.lang
watch(() => settingStore.lang, () => locale.value = settingStore.lang)
watch(() => settingStore.settings.akiraLogo, logo => {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!icon) return
  icon.href = logo || `${import.meta.env.BASE_URL}mail.png`
  icon.type = logo ? logo.slice(5, logo.indexOf(';')) : 'image/png'
}, {immediate: true})
</script>
