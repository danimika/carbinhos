import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Chave publicável (pode ir no navegador): quem pode o quê é decidido pelas regras (RLS) do banco.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let cliente: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!URL || !CHAVE) {
    throw new Error('Faltam NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (veja web/.env.example).');
  }
  if (!cliente) {
    cliente = createClient(URL, CHAVE, {
      // implicit: o link do e-mail funciona em qualquer navegador (com pkce, só no mesmo em que foi pedido)
      auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return cliente;
}
