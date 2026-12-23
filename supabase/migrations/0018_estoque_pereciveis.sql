-- Estoque: o que estraga rápido (carnes, frutas) tem um dia para usar, e aparece separado.
-- dura_dias: em quantos dias costuma estragar (null = não é perecível). usar_ate: o dia de agora (vazio = congelado ou sem pressa).

alter table public.estoque
  add column dura_dias integer check (dura_dias between 1 and 60),
  add column usar_ate  date;

-- igual à 0017, gravando também o dia (a tela antiga, que não manda, não muda nada nele)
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
           usar_ate       = case when m ? 'usar_ate' then (m ->> 'usar_ate')::date else usar_ate end,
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
