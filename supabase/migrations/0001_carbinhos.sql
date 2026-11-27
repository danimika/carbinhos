-- Carbinhos — caderninho de receitas (Supabase / Postgres)
--
-- Leitura: qualquer pessoa, sem login.
-- Escrita: só quem está na tabela "donos" (o id do usuário vem do login por link no e-mail).
-- Para se tornar dona depois do primeiro login:
--   insert into public.donos (user_id) select id from auth.users where email = '<seu e-mail>';
-- (o e-mail não fica no repositório, que é público)

-- ---------- tabelas ----------

create table public.unidades (
  codigo text primary key,
  nome   text not null,
  ml     numeric,          -- volume: quantos ml vale 1 unidade
  gramas numeric,          -- peso: quantos gramas vale 1 unidade
  abrev  text              -- usada no modo de preparo: (½ cc)
);

create table public.receitas (
  id          text primary key,           -- slug, vai na URL
  nome        text not null,
  categoria   text,
  rendimento  text,
  tempo_min   text,
  link_insta  text,
  foto_url    text,
  tags        text[] not null default '{}',
  obs         text,
  favorita    boolean not null default false,
  criado_em   timestamptz not null default now()
);

create table public.receita_ingredientes (
  id          bigint generated always as identity primary key,
  receita_id  text not null references public.receitas (id) on update cascade on delete cascade,
  grupo       text not null default '',   -- "Secos", "Úmidos"... vira coluna na tela
  ordem       int  not null,
  qtd         numeric,                    -- 0.5, 400 ...
  qtd_texto   text,                       -- quando não é número ("2-3")
  unidade     text references public.unidades (codigo) on update cascade,
  ingrediente text not null,
  obs         text,
  a_gosto     boolean not null default false  -- qtd/unidade viram sugestão
);
create index on public.receita_ingredientes (receita_id);

create table public.receita_passos (
  id          bigint generated always as identity primary key,
  receita_id  text not null references public.receitas (id) on update cascade on delete cascade,
  grupo       text not null default '',
  ordem       int  not null,
  passo       text not null                -- {ingrediente} vira a quantidade na tela
);
create index on public.receita_passos (receita_id);

create table public.conversoes (
  id            bigint generated always as identity primary key,
  ingrediente   text not null default '',  -- vazio = vale para qualquer ingrediente
  qtd           numeric not null check (qtd > 0),
  unidade       text not null references public.unidades (codigo) on update cascade,
  qtd_equiv     numeric not null check (qtd_equiv > 0),
  unidade_equiv text not null references public.unidades (codigo) on update cascade,
  obs           text,
  check (unidade <> unidade_equiv)
);

create table public.tags (
  tag  text primary key,
  en   text,
  tipo text            -- agrupa os filtros na tela
);

create table public.ingredientes (   -- catálogo (sugestões do formulário)
  nome      text primary key,
  keto      boolean,
  carnivore boolean,
  obs       text
);

create table public.donos (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------- funções ----------

create or replace function public.eh_dono()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.donos where user_id = auth.uid());
$$;

-- "0,5", "1/2", "1 1/2" -> número; o resto -> null
create or replace function public.qtd_num(s text)
returns numeric
language plpgsql immutable
as $$
declare
  t text := replace(trim(coalesce(s, '')), ',', '.');
  m text[];
begin
  if t = '' then return null; end if;
  if t ~ '^\d+(\.\d+)?$' then return t::numeric; end if;
  m := regexp_match(t, '^(\d+)\s+(\d+)/(\d+)$');
  if m is not null then return m[1]::numeric + m[2]::numeric / nullif(m[3]::numeric, 0); end if;
  m := regexp_match(t, '^(\d+)/(\d+)$');
  if m is not null then return m[1]::numeric / nullif(m[2]::numeric, 0); end if;
  return null;
end;
$$;

-- Acha a unidade pelo código, nome ou abreviação; se não existir (ex.: "fatia"), cria.
create or replace function public.resolver_unidade(v text)
returns text
language plpgsql security invoker set search_path = public
as $$
declare
  k text := lower(trim(coalesce(v, '')));
  c text;
begin
  if k = '' then return null; end if;
  select codigo into c from public.unidades
   where lower(codigo) = k or lower(nome) = k or lower(abrev) = k
   limit 1;
  if c is not null then return c; end if;
  c := trim(both '_' from regexp_replace(
         translate(k, 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '[^a-z0-9]+', '_', 'g'));
  if c = '' then return null; end if;
  insert into public.unidades (codigo, nome, abrev) values (c, trim(v), trim(v))
  on conflict (codigo) do nothing;
  return c;
end;
$$;

-- Cria ou atualiza uma receita inteira numa transação só.
-- r = { id, id_original, nome, categoria, rendimento, tempo, insta, foto, obs, tags: [],
--       grupos: [{ nome, itens: [{ qtd, unidade, ingrediente, obs, aGosto }] }],
--       passos: [{ nome, itens: [{ passo }] }] }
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
  g jsonb; it jsonb; p jsonb;
  v_ordem int; v_qtd numeric; v_ing text;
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
    -- mantém a estrela e a data de criação; o cascade apaga ingredientes e passos antigos
    select favorita, criado_em into v_fav, v_criado from public.receitas where id = v_orig;
    delete from public.receitas where id = v_orig;
  end if;

  select coalesce(array_agg(distinct trim(t)) filter (where trim(t) <> ''), '{}')
    into v_tags
    from jsonb_array_elements_text(coalesce(r -> 'tags', '[]'::jsonb)) as t;

  insert into public.receitas (id, nome, categoria, rendimento, tempo_min, link_insta, foto_url, tags, obs, favorita, criado_em)
  values (v_id, v_nome,
          nullif(trim(r ->> 'categoria'), ''), nullif(trim(r ->> 'rendimento'), ''),
          nullif(trim(r ->> 'tempo'), ''), nullif(trim(r ->> 'insta'), ''),
          nullif(trim(r ->> 'foto'), ''), v_tags, nullif(trim(r ->> 'obs'), ''),
          coalesce(v_fav, false), coalesce(v_criado, now()));

  for g in select * from jsonb_array_elements(coalesce(r -> 'grupos', '[]'::jsonb)) loop
    v_ordem := 0;
    for it in select * from jsonb_array_elements(coalesce(g -> 'itens', '[]'::jsonb)) loop
      v_ing := nullif(trim(it ->> 'ingrediente'), '');
      continue when v_ing is null;
      v_ordem := v_ordem + 1;
      v_qtd := public.qtd_num(it ->> 'qtd');
      insert into public.receita_ingredientes (receita_id, grupo, ordem, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto)
      values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, v_qtd,
              case when v_qtd is null then nullif(trim(it ->> 'qtd'), '') end,
              public.resolver_unidade(it ->> 'unidade'), v_ing,
              nullif(trim(it ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false));
      insert into public.ingredientes (nome)
      select v_ing where not exists (select 1 from public.ingredientes where lower(nome) = lower(v_ing));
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

-- Conversão com unidade digitada (cria a unidade se for nova).
create or replace function public.salvar_conversao(c jsonb)
returns bigint
language plpgsql security invoker set search_path = public
as $$
declare
  q1 numeric := public.qtd_num(c ->> 'qtd');
  q2 numeric := public.qtd_num(c ->> 'qtd_equiv');
  u1 text; u2 text; v_ing text := coalesce(trim(c ->> 'ingrediente'), '');
  novo bigint;
begin
  if not public.eh_dono() then
    raise exception 'Só a dona do caderninho pode alterar as receitas.';
  end if;
  if q1 is null or q2 is null or q1 <= 0 or q2 <= 0 then
    raise exception 'Preencha as duas quantidades com números.';
  end if;
  u1 := public.resolver_unidade(c ->> 'unidade');
  u2 := public.resolver_unidade(c ->> 'unidade_equiv');
  if u1 is null or u2 is null then raise exception 'Escolha as duas unidades.'; end if;
  if u1 = u2 then raise exception 'As duas unidades são iguais.'; end if;
  insert into public.conversoes (ingrediente, qtd, unidade, qtd_equiv, unidade_equiv, obs)
  values (v_ing, q1, u1, q2, u2, nullif(trim(c ->> 'obs'), ''))
  returning id into novo;
  if v_ing <> '' then
    insert into public.ingredientes (nome)
    select v_ing where not exists (select 1 from public.ingredientes where lower(nome) = lower(v_ing));
  end if;
  return novo;
end;
$$;

-- ---------- regras de acesso (RLS) ----------

do $$
declare t text;
begin
  foreach t in array array['unidades', 'receitas', 'receita_ingredientes', 'receita_passos',
                           'conversoes', 'tags', 'ingredientes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "leitura publica" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "dona altera" on public.%I for all to authenticated using (public.eh_dono()) with check (public.eh_dono())', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.donos enable row level security;
create policy "ve o proprio registro" on public.donos for select to authenticated using (user_id = auth.uid());
grant select on public.donos to authenticated;

revoke all on function public.salvar_receita(jsonb), public.salvar_conversao(jsonb), public.resolver_unidade(text) from public, anon;
grant execute on function public.salvar_receita(jsonb), public.salvar_conversao(jsonb), public.resolver_unidade(text) to authenticated;
grant execute on function public.eh_dono(), public.qtd_num(text) to anon, authenticated;

-- ---------- unidades padrão ----------

insert into public.unidades (codigo, nome, ml, abrev, gramas) values
  ('xicara',           'xícara',              240,  'xíc.',   null),
  ('colher_sopa',      'colher de sopa',       15,  'cs',     null),
  ('colher_sobremesa', 'colher de sobremesa',  10,  'csb',    null),
  ('colher_cha',       'colher de chá',         5,  'cc',     null),
  ('colher_cafe',      'colher de café',      2.5,  'ccafé',  null),
  ('ml',               'ml',                    1,  'ml',     null),
  ('l',                'litro',              1000,  'l',      null),
  ('un',               'unidade',            null,  'unid.',  null),
  ('g',                'g',                  null,  'g',      1),
  ('kg',               'kg',                 null,  'kg',     1000),
  ('pitada',           'pitada',             null,  'pitada', null)
on conflict (codigo) do nothing;
