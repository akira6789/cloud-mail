<template>
  <el-select :model-value="accountId" filterable remote :remote-method="search"
             :loading="loading" :disabled="disabled" :aria-label="t('sender')" :placeholder="t('saSearch')"
             @visible-change="(visible: boolean) => visible && search('')" @change="(id: number) => emit('select', id)">
    <el-option v-for="row in choices" :key="row.accountId" :value="row.accountId"
               :label="row.name ? row.name + ' <' + row.email + '>' : row.email"/>
  </el-select>
</template>
<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {senders,type SenderRow} from './api'
const props = defineProps<{accountId:number,email:string,name:string,disabled:boolean}>()
const emit = defineEmits<{select:[id:number]}>()
const {t} = useI18n()
const rows = ref<SenderRow[]>([])
const loading = ref(false)
const choices = computed(() => [props, ...rows.value.filter(a => a.accountId !== props.accountId)])
let request = 0
async function search(q: string) {
  const id = ++request
  loading.value = true
  try {
    const matches = await senders({q})
    if (request === id) rows.value = matches
  } finally {
    if (request === id) loading.value = false
  }
}
</script>
