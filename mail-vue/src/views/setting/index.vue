<template>
  <div class="settings-page">
    <el-scrollbar height="100%">
  <div class="box">
    <div class="container">
      <div class="title">{{$t('profile')}}</div>
      <div class="item setting-row">
        <div>{{$t('emailAccount')}}</div>
        <div>{{ userStore.user?.email }}</div>
      </div>
      <div class="item setting-row">
        <div>{{$t('password')}}</div>
        <div>
          <el-button type="primary" @click="pwdShow = true">{{$t('changePwdBtn')}}</el-button>
        </div>
      </div>
    </div>

    <div class="signature-section">
      <div class="title">{{ $t('emailSignature') }}</div>
      <div class="setting-row">
        <div>{{ $t('selectEmailAccount') }}</div>
        <div>
          <el-select
              v-model="selectedAccountId"
              style="width: 100%"
              @change="onSelectSignatureAccount"
          >
            <el-option
                v-for="acc in myAccounts"
                :key="acc.accountId"
                :label="acc.email"
                :value="acc.accountId"
            />
          </el-select>
        </div>
      </div>
      <div class="setting-row">
        <div>{{ $t('enableSignature') }}</div>
        <div>
          <el-switch v-model="signatureEnabled" />
        </div>
      </div>
      <div class="signature-editor-wrap" v-show="signatureEnabled">
        <tiny-editor
            ref="sigEditorRef"
            editor-id="signature-editor"
            :def-value="signatureHtml"
            @change="(val) => signatureHtml = val"
        />
      </div>
      <div>
        <el-button type="primary" :loading="sigLoading" @click="saveSignature">
          {{ $t('save') }}
        </el-button>
      </div>
    </div>

    <div class="language">
      <div class="title">{{$t('language')}}</div>
      <div class="language-row setting-row">
        <div>{{$t('preferredLanguage')}}</div>
        <el-select
            :model-value="langSelect"
            class="language-select"
            placeholder="Select"
            @change="changeLang"
        >
          <el-option label="Tiếng Việt" value="vi" @pointerdown.prevent.stop="changeLang('vi')"/>
          <el-option label="English" value="en" @pointerdown.prevent.stop="changeLang('en')"/>
        </el-select>
      </div>
    </div>
    <div class="preference-item">
      <div class="title" id="theme-label">{{$t('themeStyle')}}</div>
      <ThemeSelector/>
    </div>
    
    <div class="del-email" v-perm="'my:delete'">
      <div class="title">{{$t('deleteUser')}}</div>
      <div style="color: var(--regular-text-color);">
        {{$t('delAccountMsg')}}
      </div>
      <div>
        <el-button type="primary" @click="deleteConfirm">{{$t('deleteUserBtn')}}</el-button>
      </div>
    </div>
    <el-dialog v-model="pwdShow" :title="$t('changePassword')" width="340">
      <div class="update-pwd">
        <el-input type="password" :placeholder="$t('newPassword')" v-model="form.password" autocomplete="off" @keyup.enter="submitPwd"/>
        <el-input type="password" :placeholder="$t('confirmPassword')" v-model="form.newPwd" autocomplete="off" @keyup.enter="submitPwd"/>
        <el-button type="primary" :loading="setPwdLoading" @click="submitPwd">{{$t('save')}}</el-button>
      </div>
    </el-dialog>
  </div>
    </el-scrollbar>
  </div>
</template>
<script setup lang="ts">
import {onMounted, reactive, ref, defineOptions} from 'vue'
import type {Account} from '@entity/account'
import {accountList,accountSetSignature} from '@/request/account'
import {useAccountStore} from '@/store/account'
import tinyEditor from '@/components/tiny-editor/index.vue'
import {resetPassword, userDelete} from "@/request/my";
import {useUserStore} from "@/store/user";
import router from "@/router/index";
import {useI18n} from "vue-i18n";
import {useSettingStore} from "@/store/setting";
import {useUiStore} from "@/store/ui";
import ThemeSelector from "@/components/theme-selector/index.vue";

const { t } = useI18n()
const settingStore = useSettingStore()
const uiStore = useUiStore()
const userStore = useUserStore();
const setPwdLoading = ref(false)
const langSelect = ref(settingStore.lang)

defineOptions({
  name: 'setting'
})

const accountStore = useAccountStore()

const myAccounts = ref<Account[]>([])
const selectedAccountId = ref<number | null>(null)
const signatureEnabled = ref(false)
const signatureHtml = ref('')
const sigLoading = ref(false)
const sigEditorRef = ref<InstanceType<typeof tinyEditor> | null>(null)


function parseSignaturePayload(raw?:string) {
  const str = String(raw || '')
  if (str.startsWith('<!--sig:on-->')) {
    return { enabled: true, html: str.slice('<!--sig:on-->'.length) }
  }
  if (str.startsWith('<!--sig:off-->')) {
    return { enabled: false, html: str.slice('<!--sig:off-->'.length) }
  }
  const cleaned = str.trim().toLowerCase() === 'signature' ? '' : str
  return { enabled: false, html: cleaned }
}

onMounted(async () => {
  try {
    const list = await accountList(0, 30, 9999999999)
    myAccounts.value = Array.isArray(list) ? list : []
    const defaultId = userStore.user?.account?.accountId || myAccounts.value[0]?.accountId
    if (defaultId) {
      selectedAccountId.value = defaultId
      onSelectSignatureAccount(defaultId)
    }
  } catch (e) {
    console.error('Lỗi tải danh sách địa chỉ email:', e)
  }
})

function onSelectSignatureAccount(accId: number) {
  const target = myAccounts.value.find(item => item.accountId === accId)
  const parsed = parseSignaturePayload(target?.signature)
  signatureEnabled.value = parsed.enabled
  signatureHtml.value = parsed.html
}

async function convertBlobImagesToBase64(html: string) {
  if (!html || !html.includes('blob:')) return html
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const imgs = Array.from(doc.querySelectorAll('img[src^="blob:"]'))
  for (const img of imgs) {
    try {
      const res = await fetch(img.getAttribute('src') || '')
      const blob = await res.blob()
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(String(reader.result ?? ""))
        reader.readAsDataURL(blob)
      })
      img.setAttribute('src', dataUrl)
    } catch (e) {
      console.warn('Bỏ qua ảnh blob không thể chuyển đổi:', e)
    }
  }
  return doc.body.innerHTML
}

async function saveSignature() {
  if (!selectedAccountId.value || sigLoading.value) return
  sigLoading.value = true
  try {
    const rawHtml = sigEditorRef.value ? (sigEditorRef.value.getContent() ?? "") : signatureHtml.value
    const cleanHtml = await convertBlobImagesToBase64(rawHtml)
    const strippedText = cleanHtml.replace(/<[^>]*>/g, '').trim()

    const finalBody = (!strippedText || strippedText.toLowerCase() === 'signature') ? '' : cleanHtml
    const payload = finalBody
      ? `${signatureEnabled.value ? '<!--sig:on-->' : '<!--sig:off-->'}${finalBody}`
      : ''

    await accountSetSignature(selectedAccountId.value, payload)
    const target = myAccounts.value.find(item => item.accountId === selectedAccountId.value)
    if (target) target.signature = payload
    if (accountStore.currentAccount?.accountId === selectedAccountId.value) {
      accountStore.currentAccount.signature = payload
    }
    if (userStore.user?.account?.accountId === selectedAccountId.value) {
      userStore.user.account.signature = payload
    }
    signatureHtml.value = finalBody
    ElMessage({
      message: t('saveSignatureSuccess'),
      type: 'success',
      plain: true,
    })
  } finally {
    sigLoading.value = false
  }
}

function changeLang(lang: "zh" | "en" | "vi") {
  let setting = {}
  try {
    setting = JSON.parse(localStorage.getItem('setting') || '{}')
  } catch (e) {
    setting = {}
  }
  localStorage.setItem('setting', JSON.stringify({...setting, lang}))
  window.location.reload()
}

const pwdShow = ref(false)
const form = reactive({
  password: '',
  newPwd: '',
})

const deleteConfirm = () => {
  ElMessageBox.confirm(t('delAccountConfirm'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning'
  }).then(() => {
    userDelete().then(() => {
      localStorage.removeItem('token');
      router.replace('/login');
      ElMessage({
        message: t('delSuccessMsg'),
        type: 'success',
        plain: true,
      })
    })
  })
}


function submitPwd() {

  if (setPwdLoading.value) return

  if (!form.password) {
    ElMessage({
      message: t('emptyPwdMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (form.password.length < 6) {
    ElMessage({
      message: t('pwdLengthMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (form.password !== form.newPwd) {
    ElMessage({
      message: t('confirmPwdFailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  setPwdLoading.value = true
  resetPassword(form.password).then(() => {
    ElMessage({
      message: t('saveSuccessMsg'),
      type: 'success',
      plain: true,
    })
    pwdShow.value = false
    setPwdLoading.value = false
    form.password = ''
    form.newPwd = ''
  }).catch(() => {
    setPwdLoading.value = false
  })

}

</script>
<style scoped lang="scss">
.settings-page {
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.box {
  padding: 40px 40px;

  @media (max-width: 767px) {
    padding: 30px 30px;
  }

  .update-pwd {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .title {
    font-size: 18px;
    font-weight: bold;
  }

  .container {
    font-size: 14px;
    display: grid;
    gap: 20px;
    margin-bottom: 40px;

  }

  .signature-section {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-bottom: 40px;

    .signature-editor-wrap {
      height: 240px;
      max-width: 680px;
      border: 1px solid var(--el-border-color);
      border-radius: 6px;
      overflow: hidden;
    }
  }

  .preference-item,
  .language {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-bottom: 40px;
    align-items: flex-start;

  }

  .setting-row {
    width: 100%;
    display: grid;
    grid-template-columns: 120px 220px;
    align-items: center;
    column-gap: 110px;
    font-size: 14px;

    > div:first-child {
      font-weight: bold;
      min-width: 0;
      text-align: left;
    }

    > div:last-child {
      min-width: 0;
      overflow: hidden;
      text-align: left;
    }

    @media (max-width: 767px) {
      grid-template-columns: 120px minmax(0, 1fr);
      column-gap: 24px;
    }
  }

  .language-select {
    width: 110px;
    max-width: 100%;
  }

  .del-email {
    font-size: 14px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
}
</style>
