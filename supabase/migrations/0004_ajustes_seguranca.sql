-- Ajustes do Security Advisor do Supabase (nada muda no funcionamento do site).

-- qtd_num ("1/2" -> 0.5) não usa nenhuma tabela: search_path vazio e fixo.
alter function public.qtd_num(text) set search_path = '';

-- eh_dono() só é chamada com login (políticas "dona altera" e o site depois de entrar).
revoke execute on function public.eh_dono() from public, anon;
grant execute on function public.eh_dono() to authenticated;

-- rls_auto_enable() é do próprio Supabase (liga o RLS em tabela nova, por gatilho de evento).
-- O gatilho continua funcionando; só tira a permissão de chamar pela API.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
