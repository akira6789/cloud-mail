<template>
  <el-config-provider :locale="settingStore.lang === 'zh' ? zhCn : null">
    <router-view />
  </el-config-provider>
</template>
<script setup>
import { useI18n } from "vue-i18n";
import { watch } from "vue";
import {useSettingStore} from "@/store/setting.js";
const settingStore = useSettingStore()
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import('@/icons/index.js')
const { locale } = useI18n()
locale.value = settingStore.lang
watch(() => settingStore.lang, () => locale.value = settingStore.lang)
watch(() => settingStore.settings.akiraLogo, logo => {
  const icon = document.querySelector('link[rel="icon"]')
  if (!icon) return
  icon.href = logo || `${import.meta.env.BASE_URL}mail.png`
  icon.type = logo ? logo.slice(5, logo.indexOf(';')) : 'image/png'
}, {immediate: true})
</script>
