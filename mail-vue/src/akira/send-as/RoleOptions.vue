<template>
  <fieldset class="delegate">
    <legend>{{ t('saTitle') }}</legend>
    <el-select v-model="policy.scope" :aria-label="t('saTitle')">
      <el-option v-for="scope in ['off','accounts','domain','all']" :key="scope"
                 :value="scope" :label="t('saScope.' + scope)" />
    </el-select>
    <el-select v-if="policy.scope === 'domain'" v-model="policy.domains" multiple filterable
               :placeholder="t('availableDomains')">
      <el-option v-for="domain in domains" :key="domain.value" v-bind="domain" />
    </el-select>
    <el-select v-if="policy.scope === 'accounts'" v-model="policy.accounts" multiple filterable remote
               :placeholder="t('saSearch')" :remote-method="search" @visible-change="(visible: boolean) => visible && search('')">
      <el-option v-for="row in choices" :key="row.accountId" :label="row.email" :value="row.accountId"/>
    </el-select>
    <small v-if="policy.scope !== 'off'">{{ t('saHelp') }}</small>
    <div>
      <el-checkbox v-model="policy.reply">{{ t('saReply') }}</el-checkbox>
      <el-checkbox v-model="policy.forward">{{ t('saForward') }}</el-checkbox>
    </div>
    <small v-if="policy.reply || policy.forward">{{ t('saRead') }}</small>
  </fieldset>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { senders } from './api'
import type {SendAsPolicy} from '@entity/../akira/send-as/policy'
type Label = {accountId:number,email:string}
const props = defineProps<{policy: SendAsPolicy,domains:{value:string,label:string}[],labels:Label[]}>()
const {t} = useI18n()
const matches = ref<Label[]>([])
let request = 0
const choices = computed(() => [...new Map([...(props.labels || []), ...matches.value].map(a => [a.accountId, a])).values()])
async function search(q: string) {
  const id = ++request
  const rows = await senders({q, manage: 1})
  if (id === request) matches.value = [...choices.value.filter(a => props.policy.accounts.includes(a.accountId)), ...rows]
}
</script>
<style scoped>
.delegate { margin: 0 0 16px; padding: 10px 12px; border: 1px solid var(--el-border-color); border-radius: 6px; min-width: 0 }
.delegate legend { font-weight: 600; padding: 0 6px }
.delegate .el-select { display: block; margin: 4px 0 8px }
.delegate small { display: block; line-height: 1.5; color: var(--el-text-color-secondary) }
.delegate .el-checkbox { margin-right: 12px }
</style>
