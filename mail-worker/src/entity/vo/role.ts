import type { SendAsPolicy } from '../../akira/send-as/policy';
import type { Perm } from '../perm';
import type { Role } from '../role';

// 角色权限与权限树。
export interface RoleVo extends Omit<Role, 'banEmail' | 'availDomain'> {
	banEmail: string[];
	availDomain: string[];
	permIds: number[];
	sendAs?: SendAsPolicy;
	senderLabels?: {accountId:number,email:string}[];
}

export interface PermVo extends Perm {
	children: Perm[];
}
