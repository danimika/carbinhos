-- Estoque: o mesmo ingrediente em embalagens de tamanhos diferentes (1 pacote de 500 g + 2 de 1 kg).
-- tamanho/fechadas continuam sendo o tamanho da última compra; os outros tamanhos ficam em "outros".

alter table public.estoque
  add column outros          jsonb not null default '[]' check (jsonb_typeof(outros) = 'array'), -- [{"tamanho": 500, "fechadas": 1}]
  add column aberta_tamanho  numeric check (aberta_tamanho > 0); -- de que tamanho é a que está aberta (null = o de sempre)

-- para o "desfazer" devolver as embalagens certas
alter table public.estoque_mov
  add column abertas           jsonb check (abertas is null or jsonb_typeof(abertas) = 'array'), -- tamanhos das que este movimento abriu: [500, 1000]
  add column aberta_tam_antes  numeric;

-- igual à 0016, gravando também os tamanhos (quem mandar sem eles, a tela antiga, não muda nada neles)
create or replace function public.gravar_estoque(p_mudancas jsonb, p_feito bigint default null, p_apagar_feito bigint default null)
returns void language plpgsql security invoker set search_path = ''
as $$
declare m jsonb;
begin
  for m in select * from jsonb_array_elements(p_mudancas) loop
    update public.estoque
       set fechadas       = (m ->> 'fechadas')::integer,
           resto          = (m ->> 'resto')::numeric,
           aberta_em      = (m ->> 'aberta_em')::date,
           visto_em       = (m ->> 'visto_em')::date,
           nivel          = m ->> 'nivel',
           tamanho        = coalesce((m ->> 'tamanho')::numeric, tamanho),
           outros         = coalesce(m -> 'outros', outros),
           aberta_tamanho = case when m ? 'aberta_tamanho' then (m ->> 'aberta_tamanho')::numeric else aberta_tamanho end,
           versao         = versao + 1
     where id = (m ->> 'id')::bigint and user_id = auth.uid() and versao = (m ->> 'versao')::integer;
    if not found then raise exception 'estoque_mudou'; end if;
    insert into public.estoque_mov (estoque_id, feito_id, motivo, qtd, aberta_antes, abertas, aberta_tam_antes)
    values ((m ->> 'id')::bigint, p_feito, m ->> 'motivo', coalesce((m ->> 'qtd')::numeric, 0), (m ->> 'aberta_antes')::date,
            nullif(m -> 'abertas', 'null'::jsonb), (m ->> 'aberta_tam_antes')::numeric);
  end loop;
  if p_apagar_feito is not null then
    delete from public.feitos where id = p_apagar_feito and user_id = auth.uid();
    if not found then raise exception 'Este prato já saiu do histórico.'; end if;
  end if;
end;
$$;
