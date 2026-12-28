import http from '@/axios/index.js'

export const senders = params => http.get('/email/senders', { params })
export const defaultPolicy = () => ({ scope: 'off', domains: [], accounts: [], reply: false, forward: false })
