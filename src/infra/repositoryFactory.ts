import type { FormulaRepository } from '../domain/repositories';
import { SqliteFormulaRepository } from './sqlite/sqliteRepository';
import { SupabaseFormulaRepository } from './supabase/supabaseRepository';

export async function createFormulaRepository(): Promise<FormulaRepository> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http')) {
    return new SupabaseFormulaRepository(supabaseUrl, supabaseAnonKey);
  }

  return SqliteFormulaRepository.create();
}
