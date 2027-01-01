import http from '@/axios/index'
import type {SendAsPolicy} from '@entity/../akira/send-as/policy'
export type SenderRow = {accountId:number,email:string,name:string,delegated:boolean,signature?:string}
export const senders = (params:{q?:string,id?:number,manage?:number}) => http.get<SenderRow[]>('/email/senders',{params})
export const defaultPolicy = (): SendAsPolicy => ({scope:'off',domains:[],accounts:[],reply:false,forward:false})
