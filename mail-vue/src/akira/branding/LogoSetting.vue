<template>
  <div class="logo-setting">
    <span>{{ t('brandLogo') }}</span>
    <div class="logo-actions">
      <img class="logo-thumbnail" :src="currentLogo || defaultLogo" alt="" @error="fallback"/>
      <el-button v-if="canEdit" size="small" type="primary" @click="open">{{ t('changeLogo') }}</el-button>
    </div>
    <el-dialog v-model="visible" :title="t('brandLogo')" width="min(420px, calc(100vw - 32px))"
               :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy"
               append-to-body>
      <div class="logo-dialog">
        <div class="logo-preview">
          <img :src="draft || defaultLogo" alt="" @error="fallback"/>
        </div>
        <span class="logo-hint">{{ t('logoHint') }}</span>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="selectFile"/>
        <div class="logo-choices">
          <el-button :disabled="busy" @click="fileInput?.click()">{{ t('chooseLogo') }}</el-button>
          <el-button :disabled="busy || !draft" @click="draft = ''">{{ t('restoreLogo') }}</el-button>
        </div>
      </div>
      <template #footer>
        <el-button :disabled="busy" @click="visible = false">{{ globalT('cancel') }}</el-button>
        <el-button type="primary" :loading="busy" :disabled="draft === currentLogo" @click="save">{{ globalT('save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {useSettingStore} from '@/store/setting.js'
import {useUserStore} from '@/store/user.js'
import http from '@/axios/index.js'

const {t: globalT} = useI18n({useScope: 'global'})
const {t} = useI18n({
  useScope: 'local',
  messages: {
    vi: {
      brandLogo: 'Logo website', changeLogo: 'Đổi logo', chooseLogo: 'Chọn ảnh',
      restoreLogo: 'Dùng mặc định', logoHint: 'PNG, JPG hoặc WebP · Tối đa 256 KB · Nên dùng ảnh vuông nền trong suốt',
      invalidLogo: 'Ảnh không hợp lệ. Hãy chọn PNG, JPG hoặc WebP tối đa 256 KB.',
      logoSaveFailed: 'Không lưu được logo. Vui lòng thử lại.'
    },
    en: {
      brandLogo: 'Website logo', changeLogo: 'Change logo', chooseLogo: 'Choose image',
      restoreLogo: 'Use default', logoHint: 'PNG, JPG or WebP · Up to 256 KB · A square image with a transparent background works best',
      invalidLogo: 'Choose a valid PNG, JPG or WebP image up to 256 KB.',
      logoSaveFailed: 'Could not save logo. Please try again.'
    },
    zh: {
      brandLogo: '网站 Logo', changeLogo: '更换 Logo', chooseLogo: '选择图片',
      restoreLogo: '恢复默认', logoHint: 'PNG、JPG 或 WebP · 最大 256 KB · 建议使用透明背景的正方形图片',
      invalidLogo: '请选择不超过 256 KB 的有效 PNG、JPG 或 WebP 图片。',
      logoSaveFailed: '无法保存 Logo，请重试。'
    }
  }
})
const settingStore = useSettingStore()
const userStore = useUserStore()
const currentLogo = computed(() => settingStore.settings.akiraLogo || '')
const canEdit = computed(() => {
  const keys = userStore.user?.permKeys || []
  return keys.includes('*') || keys.includes('setting:set')
})
const defaultLogo = `${import.meta.env.BASE_URL}mail.png`
const visible = ref(false)
const draft = ref('')
const busy = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

function fallback(event: Event) {
  const img = event.currentTarget as HTMLImageElement
  if (img.getAttribute('src') !== defaultLogo) img.setAttribute('src', defaultLogo)
}

function open() {
  draft.value = currentLogo.value
  visible.value = true
}

async function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || busy.value) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 256 * 1024) {
    ElMessage.warning(t('invalidLogo'))
    return
  }
  busy.value = true
  try {
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ""))
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    const image = new Image()
    image.src = data
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Invalid logo')
    draft.value = data
  } catch {
    ElMessage.warning(t('invalidLogo'))
  } finally {
    busy.value = false
  }
}

async function save() {
  if (busy.value || !canEdit.value) return
  busy.value = true
  try {
    const logo = await http.put<string>('/setting/setLogo', {logo: draft.value}, {noMsg: true})
    settingStore.settings.akiraLogo = logo
    visible.value = false
    ElMessage.success(globalT('saveSuccessMsg'))
  } catch {
    ElMessage.error(t('logoSaveFailed'))
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.logo-setting, .logo-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.logo-thumbnail {
  width: 40px;
  height: 40px;
  object-fit: contain;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-light);
}
.logo-dialog {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 12px;
}
.logo-preview {
  width: 132px;
  height: 132px;
  display: grid;
  place-items: center;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-light);
}
.logo-preview img {
  width: 112px;
  height: 112px;
  object-fit: contain;
}
.logo-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}
.logo-choices {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}
.logo-choices :deep(.el-button) { margin-left: 0; }
</style>
