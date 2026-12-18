import type { Owner, TxKind, UserId, WalletType, CategoryKind } from '../shared/logic';

export interface Wallet {
  id: number;
  name: string;
  type: WalletType;
  owner: Owner;
  opening_balance: number;
  archived: number;
  balance: number;
}

export interface Category {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  system_key: string | null;
  sort: number;
  archived: number;
}

export interface Tx {
  id: number;
  date: string;
  kind: TxKind;
  amount: number;
  category_id: number | null;
  wallet_id: number;
  to_wallet_id: number | null;
  owner: Owner;
  note: string;
  created_by: UserId;
  updated_by: UserId;
  created_at: number;
  updated_at: number;
  category_name: string | null;
  category_icon: string | null;
  category_key: string | null;
  wallet_name: string;
  to_wallet_name: string | null;
}

export interface AuditRow {
  id: number;
  at: number;
  user_id: UserId | '-';
  action: string;
  entity: string;
  entity_id: number | null;
  detail: string;
}
