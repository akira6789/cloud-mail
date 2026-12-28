<template>
  <el-select :model-value="accountId" filterable remote :remote-method="search"
             :loading="loading" :disabled="disabled" :aria-label="t('sender')" :placeholder="t('saSearch')"
             @visible-change="visible => visible && search('')" @change="id => emit('select', id)">
    <el-option v-for="row in choices" :key="row.accountId" :value="row.accountId"
               :label="row.name ? row.name + ' <' + row.email + '>' : row.email"/>
  </el-select>
</template>
<script setup>
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {senders} from './api.js'
const props = defineProps({accountId: Number, email: String, name: String, disabled: Boolean})
const emit = defineEmits(['select'])
const {t} = useI18n()
const rows = ref([])
const loading = ref(false)
const choices = computed(() => [props, ...rows.value.filter(a => a.accountId !== props.accountId)])
let request = 0
async function search(q) {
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
