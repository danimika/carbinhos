-- Renomear (ou juntar) um ingrediente em todas as receitas, de uma vez, só a dona.
-- Troca o nome nos ingredientes (e alternativas), nas marcações {ingrediente} do modo de preparo
-- e nas conversões específicas daquele ingrediente. O catálogo de sugestões acompanha.
create or replace function public.renomear_ingrediente(antigo text, novo text)
returns integer
language plpgsql security invoker set search_path = public
as $$
declare
  a text := trim(antigo);
  n text := trim(novo);
  pad text;
  qtd integer;
begin
  if not public.eh_dono() then raise exception 'Só a dona.'; end if;
  if a = '' or n = '' then raise exception 'Nome vazio.'; end if;
  if a = n then return 0; end if;

  update public.receita_ingredientes set ingrediente = n where lower(trim(ingrediente)) = lower(a);
  get diagnostics qtd = row_count;

  -- {antigo} ou {antigo, extra} no modo de preparo (sem diferenciar maiúsculas)
  pad := '\{\s*' || regexp_replace(a, '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '\s*(,|\})';
  update public.receita_passos
     set passo = regexp_replace(passo, pad, '{' || replace(n, '\', '\\') || '\1', 'gi')
   where passo ~* pad;

  update public.conversoes set ingrediente = n where lower(trim(ingrediente)) = lower(a);

  insert into public.ingredientes (nome)
  select n where not exists (select 1 from public.ingredientes where lower(nome) = lower(n));
  delete from public.ingredientes i
   where lower(i.nome) = lower(a)
     and not exists (select 1 from public.receita_ingredientes r where lower(trim(r.ingrediente)) = lower(a))
     and not exists (select 1 from public.conversoes c where lower(trim(c.ingrediente)) = lower(a));

  return qtd;
end;
$$;

revoke all on function public.renomear_ingrediente(text, text) from public, anon;
grant execute on function public.renomear_ingrediente(text, text) to authenticated;
