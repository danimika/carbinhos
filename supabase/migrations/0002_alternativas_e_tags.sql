-- 0002 — alternativas de ingrediente, categoria vira tag, funções para gerenciar tags.

-- ---------- alternativas ----------
-- Linhas com o mesmo (receita, grupo, ordem) são o mesmo ingrediente: opcao 0 é o principal,
-- 1, 2... são alternativas ("1 cs gordura de picanha OU gordura de bacon").
alter table public.receita_ingredientes add column opcao smallint not null default 0;

-- ---------- categoria vira tag ----------
-- Se a receita ainda não tem uma tag parecida (sem acento/plural), a categoria entra como tag
-- em minúsculo e no singular simples ("Carnes" -> "carne"; "Peixes" já tem "peixe").
do $$
declare r record; t text; achou boolean;
begin
  for r in select id, categoria, tags from public.receitas where coalesce(trim(categoria), '') <> '' loop
    t := lower(trim(r.categoria));
    if t ~ '[^s]s$' and length(t) > 3 then t := left(t, -1); end if;
    select exists (
      select 1 from unnest(r.tags) x
      where lower(x) = t or lower(x) = lower(trim(r.categoria)) or lower(x) || 's' = lower(trim(r.categoria))
    ) into achou;
    if not achou then
      update public.receitas set tags = array_append(tags, t) where id = r.id;
    end if;
    insert into public.tags (tag) select t where not exists (select 1 from public.tags where lower(tag) = t);
  end loop;
end $$;

alter table public.receitas drop column categoria;

-- ---------- salvar_receita sem categoria e com alternativas ----------
-- itens: [{ qtd, unidade, ingrediente, obs, aGosto, alternativas: [{ qtd, unidade, ingrediente, obs }] }]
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
  v_tags  text[];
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
    select favorita, criado_em into v_fav, v_criado from public.receitas where id = v_orig;
    delete from public.receitas where id = v_orig;
  end if;

  select coalesce(array_agg(distinct trim(t)) filter (where trim(t) <> ''), '{}')
    into v_tags
    from jsonb_array_elements_text(coalesce(r -> 'tags', '[]'::jsonb)) as t;

  insert into public.receitas (id, nome, rendimento, tempo_min, link_insta, foto_url, tags, obs, favorita, criado_em)
  values (v_id, v_nome, nullif(trim(r ->> 'rendimento'), ''), nullif(trim(r ->> 'tempo'), ''),
          nullif(trim(r ->> 'insta'), ''), nullif(trim(r ->> 'foto'), ''), v_tags,
          nullif(trim(r ->> 'obs'), ''), coalesce(v_fav, false), coalesce(v_criado, now()));

  for g in select * from jsonb_array_elements(coalesce(r -> 'grupos', '[]'::jsonb)) loop
    v_ordem := 0;
    for it in select * from jsonb_array_elements(coalesce(g -> 'itens', '[]'::jsonb)) loop
      v_ing := nullif(trim(it ->> 'ingrediente'), '');
      continue when v_ing is null;
      v_ordem := v_ordem + 1;
      v_qtd := public.qtd_num(it ->> 'qtd');
      insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto)
      values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, 0, v_qtd,
              case when v_qtd is null then nullif(trim(it ->> 'qtd'), '') end,
              public.resolver_unidade(it ->> 'unidade'), v_ing,
              nullif(trim(it ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false));
      insert into public.ingredientes (nome)
      select v_ing where not exists (select 1 from public.ingredientes where lower(nome) = lower(v_ing));

      v_opcao := 0;
      for alt in select * from jsonb_array_elements(coalesce(it -> 'alternativas', '[]'::jsonb)) loop
        v_ing := nullif(trim(alt ->> 'ingrediente'), '');
        continue when v_ing is null;
        v_opcao := v_opcao + 1;
        v_qtd := public.qtd_num(alt ->> 'qtd');
        insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto)
        values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, v_opcao, v_qtd,
                case when v_qtd is null then nullif(trim(alt ->> 'qtd'), '') end,
                public.resolver_unidade(alt ->> 'unidade'), v_ing,
                nullif(trim(alt ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false));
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

  insert into public.tags (tag)
  select t from unnest(v_tags) as t
  where not exists (select 1 from public.tags where lower(tag) = lower(t));

  return v_id;
end;
$$;

-- ---------- gerenciar tags ----------
-- Cria (antiga vazia) ou edita uma tag. Renomear troca a tag em todas as receitas.
create or replace function public.salvar_tag(antiga text, t jsonb)
returns text
language plpgsql security invoker set search_path = public
as $$
declare
  v_ant  text := nullif(trim(coalesce(antiga, '')), '');
  v_nova text := nullif(trim(t ->> 'tag'), '');
begin
  if not public.eh_dono() then
    raise exception 'Só a dona do caderninho pode alterar as tags.';
  end if;
  if v_nova is null then raise exception 'A tag precisa de um nome.'; end if;
  if exists (select 1 from public.tags where lower(tag) = lower(v_nova) and (v_ant is null or lower(tag) <> lower(v_ant))) then
    raise exception 'Já existe a tag "%".', v_nova;
  end if;
  if v_ant is null then
    insert into public.tags (tag, en, tipo) values (v_nova, nullif(trim(t ->> 'en'), ''), nullif(trim(t ->> 'tipo'), ''));
  else
    update public.tags set tag = v_nova, en = nullif(trim(t ->> 'en'), ''), tipo = nullif(trim(t ->> 'tipo'), '')
     where tag = v_ant;
    if not found then raise exception 'A tag "%" não existe mais.', v_ant; end if;
    if v_nova <> v_ant then
      update public.receitas set tags = array_replace(tags, v_ant, v_nova) where v_ant = any (tags);
      -- se a receita já tinha as duas, fica uma só
      update public.receitas set tags = array(select distinct x from unnest(tags) x) where v_nova = any (tags);
    end if;
  end if;
  return v_nova;
end;
$$;

-- Apaga a tag e tira de todas as receitas.
create or replace function public.apagar_tag(t text)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  if not public.eh_dono() then
    raise exception 'Só a dona do caderninho pode alterar as tags.';
  end if;
  delete from public.tags where tag = t;
  update public.receitas set tags = array_remove(tags, t) where t = any (tags);
end;
$$;

revoke all on function public.salvar_tag(text, jsonb), public.apagar_tag(text) from public, anon;
grant execute on function public.salvar_tag(text, jsonb), public.apagar_tag(text) to authenticated;

-- ---------- dados: no Robalo, as duas gorduras viram alternativas ----------
do $$
declare v_id text := 'robalo-crocante-com-parmesao'; linha record;
begin
  select * into linha from public.receita_ingredientes
   where receita_id = v_id and ingrediente = 'gordura de picanha ou gordura de bacon' and opcao = 0;
  if found then
    update public.receita_ingredientes set ingrediente = 'gordura de picanha' where id = linha.id;
    insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, unidade, ingrediente, obs, a_gosto)
    values (v_id, linha.grupo, linha.ordem, 1, linha.qtd, linha.unidade, 'gordura de bacon', null, linha.a_gosto);
    update public.receita_passos
       set passo = replace(passo, '{gordura de picanha ou gordura de bacon}', '{gordura de picanha}')
     where receita_id = v_id;
    insert into public.ingredientes (nome)
    select 'gordura de picanha' where not exists (select 1 from public.ingredientes where lower(nome) = 'gordura de picanha');
    delete from public.ingredientes where nome = 'gordura de picanha ou gordura de bacon';
  end if;
end $$;
