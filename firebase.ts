// Firebase has been completely stopped and replaced by Supabase (src/lib/supabase.ts & src/lib/supabaseStore.ts).
// This module remains only as a zero-Firebase shim for legacy references.
export { authFetch } from './supabase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export async function testFirestoreConnection(): Promise<boolean> {
  return false;
}
