-- Data de publicação: quando a receita ficou visível para todo mundo (rascunho → publicada).
-- A página inicial mostra as "Últimas receitas" por ela: um rascunho criado antes e publicado
-- depois entra como novidade. Rascunho fica sem data; as já publicadas herdam criado_em.

alter table public.receitas add column if not exists publicado_em timestamptz;
update public.receitas set publicado_em = criado_em where not rascunho and publicado_em is null;

-- mantém a data sozinha, venha a mudança do botão "Publicar" (update) ou do formulário (salvar_receita)
create or replace function public.marcar_publicacao()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.rascunho then
    new.publicado_em := null;
  elsif tg_op = 'UPDATE' and old.rascunho then
    new.publicado_em := now();
  elsif tg_op = 'UPDATE' then
    new.publicado_em := coalesce(new.publicado_em, old.publicado_em, now()); -- dá pra corrigir a data à mão
  else
    new.publicado_em := coalesce(new.publicado_em, now());
  end if;
  return new;
end $$;

drop trigger if exists receitas_publicacao on public.receitas;
create trigger receitas_publicacao before insert or update on public.receitas
  for each row execute function public.marcar_publicacao();

-- salvar_receita (igual à 0014) guarda a data de publicação ao regravar a receita
create or replace function public.salvar_receita(r jsonb)
returns text
language plpgsql security invoker set search_path = public
as $$
declare
  v_id    text := nullif(trim(r ->> 'id'), '');
  v_orig  text := nullif(trim(r ->> 'id_original'), '');
  v_nome  text := nullif(trim(r ->> 'nome'), '');
  v_fav   boolean := false;
  v_criado timestamptz := now();
  v_pub   timestamptz;
  v_tags  text[];
  v_cat   text := nullif(trim(r ->> 'categoria'), '');
  v_rasc  boolean := coalesce((r ->> 'rascunho')::boolean, false);
  v_nutri jsonb := nullif(jsonb_strip_nulls(coalesce(r -> 'nutricao', '{}'::jsonb)), '{}'::jsonb);
  g jsonb; it jsonb; alt jsonb; p jsonb;
  v_ordem int; v_opcao int; v_qtd numeric; v_ing text;
begin
  if not public.eh_dono() then
    raise exception 'Só a dona do caderninho pode alterar as receitas.';
  end if;
  if v_nome is null then raise exception 'A receita precisa de um nome.'; end if;
  if v_id is null then raise exception 'Receita sem identificador.'; end if;
  if v_id is distinct from v_orig and exists (select 1 from public.receitas where id = v_id) then
    raise exception 'Já existe uma receita com o identificador "%".', v_id;
  end if;

  if v_orig is not null then
    select favorita, criado_em, publicado_em into v_fav, v_criado, v_pub from public.receitas where id = v_orig;
    delete from public.receitas where id = v_orig;
  end if;

  -- categoria: usa a já cadastrada (mesmo nome sem diferenciar maiúsculas) ou cria no fim da lista
  if v_cat is not null then
    v_cat := coalesce((select nome from public.categorias where lower(nome) = lower(v_cat) limit 1), v_cat);
    insert into public.categorias (nome, ordem)
    select v_cat, coalesce((select max(ordem) from public.categorias), 0) + 1
    where not exists (select 1 from public.categorias where nome = v_cat);
  end if;

  select coalesce(array_agg(distinct trim(t)) filter (where trim(t) <> ''), '{}')
    into v_tags
    from jsonb_array_elements_text(coalesce(r -> 'tags', '[]'::jsonb)) as t;

  insert into public.receitas (id, nome, rendimento, tempo_min, link_insta, foto_url, tags, categoria, obs, favorita, criado_em, publicado_em, rascunho, nutricao)
  values (v_id, v_nome, nullif(trim(r ->> 'rendimento'), ''), nullif(trim(r ->> 'tempo'), ''),
          nullif(trim(r ->> 'insta'), ''), nullif(trim(r ->> 'foto'), ''), v_tags, v_cat,
          nullif(trim(r ->> 'obs'), ''), coalesce(v_fav, false), coalesce(v_criado, now()), v_pub, v_rasc, v_nutri);

  for g in select * from jsonb_array_elements(coalesce(r -> 'grupos', '[]'::jsonb)) loop
    v_ordem := 0;
    for it in select * from jsonb_array_elements(coalesce(g -> 'itens', '[]'::jsonb)) loop
      v_ing := nullif(trim(it ->> 'ingrediente'), '');
      continue when v_ing is null;
      v_ordem := v_ordem + 1;
      v_qtd := public.qtd_num(it ->> 'qtd');
      insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto, opcional, link, receita_link)
      values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, 0, v_qtd,
              case when v_qtd is null then nullif(trim(it ->> 'qtd'), '') end,
              public.resolver_unidade(it ->> 'unidade'), v_ing,
              nullif(trim(it ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false),
              coalesce((it ->> 'opcional')::boolean, false),
              public.link_produto(it ->> 'link'),
              nullif(nullif(trim(it ->> 'receita'), ''), v_id));
      insert into public.ingredientes (nome)
      select v_ing where not exists (select 1 from public.ingredientes where lower(nome) = lower(v_ing));

      v_opcao := 0;
      for alt in select * from jsonb_array_elements(coalesce(it -> 'alternativas', '[]'::jsonb)) loop
        v_ing := nullif(trim(alt ->> 'ingrediente'), '');
        continue when v_ing is null;
        v_opcao := v_opcao + 1;
        v_qtd := public.qtd_num(alt ->> 'qtd');
        insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto, opcional, link)
        values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, v_opcao, v_qtd,
                case when v_qtd is null then nullif(trim(alt ->> 'qtd'), '') end,
                public.resolver_unidade(alt ->> 'unidade'), v_ing,
                nullif(trim(alt ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false),
                coalesce((it ->> 'opcional')::boolean, false),
                public.link_produto(alt ->> 'link'));
        insert into public.ingredientes (nome)
        select v_ing where not exists (select 1 from public.ingredientes where lower(nome) = lower(v_ing));
      end loop;
    end loop;
  end loop;

  for g in select * from jsonb_array_elements(coalesce(r -> 'passos', '[]'::jsonb)) loop
    v_ordem := 0;
    for p in select * from jsonb_array_elements(coalesce(g -> 'itens', '[]'::jsonb)) loop
      continue when nullif(trim(p ->> 'passo'), '') is null;
      v_ordem := v_ordem + 1;
      insert into public.receita_passos (receita_id, grupo, ordem, passo)
      values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, trim(p ->> 'passo'));
    end loop;
  end loop;

  -- receita renomeada (identificador mudou): as ligações das outras receitas acompanham
  if v_orig is not null and v_orig <> v_id then
    update public.receita_ingredientes set receita_link = v_id where receita_link = v_orig;
    perform privado.mover_refs(v_orig, v_id); -- favoritas, votos e comentários acompanham
  end if;

  insert into public.tags (tag)
  select t from unnest(v_tags) as t
  where not exists (select 1 from public.tags where lower(tag) = lower(t));

  return v_id;
end;
$$;
