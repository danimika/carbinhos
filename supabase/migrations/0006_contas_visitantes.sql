-- Contas de visitantes (login com Google): favoritas pessoais, 👍/👎 e comentários.
-- A dona continua sendo quem está em public.donos; só ela altera receitas.
-- Referências a receitas SEM chave estrangeira de propósito: salvar_receita apaga e recria a receita
-- ao editar, e um "on delete cascade" apagaria favoritas, votos e comentários a cada edição.
-- Renomear (salvar_receita) e apagar (apagar_receita) ajustam essas tabelas.

-- Funções com poder extra ficam fora da API (o PostgREST só expõe o schema public).
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
grant usage on schema privado to authenticated;

-- ---------- perfis: nome e foto que aparecem nos comentários (nunca o e-mail) ----------
create table public.perfis (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  nome      text check (char_length(nome) <= 80),
  foto_url  text,
  dona      boolean not null default false, -- selo "dona do caderno" nos comentários (só a migração marca)
  criado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;
create policy "leitura publica" on public.perfis for select to anon, authenticated using (true);
create policy "edita o proprio" on public.perfis for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select on public.perfis to anon, authenticated;
grant update (nome) on public.perfis to authenticated;

-- conta nova (Google): cria o perfil com o nome e a foto da conta Google
create or replace function privado.criar_perfil()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfis (user_id, nome, foto_url)
  values (new.id,
          left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80),
          new.raw_user_meta_data ->> 'avatar_url')
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function privado.criar_perfil() from public, anon, authenticated;
create trigger criar_perfil after insert on auth.users
  for each row execute function privado.criar_perfil();

-- quem já existe (a dona) ganha um perfil sem nome, com o selo de dona
insert into public.perfis (user_id) select id from auth.users on conflict do nothing;
update public.perfis set dona = true where user_id in (select user_id from public.donos);

-- ---------- favoritas pessoais (cada um vê só as suas) ----------
create table public.favoritas (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receita_id text not null,
  criado_em  timestamptz not null default now(),
  primary key (user_id, receita_id)
);
alter table public.favoritas enable row level security;
create policy "so as proprias" on public.favoritas for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.receitas r where r.id = receita_id));
grant select, insert, delete on public.favoritas to authenticated;

-- ---------- 👍 / 👎 (um voto por pessoa e receita; ninguém vê quem votou) ----------
create table public.votos (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receita_id text not null,
  valor      smallint not null check (valor in (-1, 1)),
  primary key (user_id, receita_id)
);
alter table public.votos enable row level security;
create policy "so os proprios" on public.votos for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.receitas r where r.id = receita_id));
grant select, insert, update, delete on public.votos to authenticated;

-- contagem pública, mantida por gatilho
create table public.receita_votos (
  receita_id text primary key,
  likes      int not null default 0,
  dislikes   int not null default 0
);
alter table public.receita_votos enable row level security;
create policy "leitura publica" on public.receita_votos for select to anon, authenticated using (true);
grant select on public.receita_votos to anon, authenticated;

create or replace function privado.contar_votos()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r text;
begin
  for r in select distinct x from unnest(array[
    case when tg_op <> 'INSERT' then old.receita_id end,
    case when tg_op <> 'DELETE' then new.receita_id end]) x where x is not null loop
    insert into public.receita_votos (receita_id, likes, dislikes)
    select r, count(*) filter (where valor = 1), count(*) filter (where valor = -1)
      from public.votos where receita_id = r
    on conflict (receita_id) do update set likes = excluded.likes, dislikes = excluded.dislikes;
  end loop;
  return null;
end;
$$;
revoke all on function privado.contar_votos() from public, anon, authenticated;
create trigger contar_votos after insert or update or delete on public.votos
  for each row execute function privado.contar_votos();

-- ---------- comentários (aparecem na hora; cada um apaga os seus, a dona apaga qualquer um) ----------
create table public.comentarios (
  id         bigint generated always as identity primary key,
  receita_id text not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  texto      text not null check (char_length(trim(texto)) between 1 and 2000),
  criado_em  timestamptz not null default now()
);
create index comentarios_receita on public.comentarios (receita_id, criado_em);
alter table public.comentarios enable row level security;
create policy "leitura publica" on public.comentarios for select to anon, authenticated using (true);
create policy "publica como si" on public.comentarios for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.receitas r where r.id = receita_id));
create policy "apaga o proprio ou a dona" on public.comentarios for delete to authenticated
  using (user_id = auth.uid() or public.eh_dono());
grant select on public.comentarios to anon, authenticated;
grant insert (receita_id, texto), delete on public.comentarios to authenticated;

-- ---------- receita renomeada / apagada ----------
create or replace function privado.mover_refs(antiga text, nova text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_dono() then raise exception 'Só a dona.'; end if;
  update public.favoritas set receita_id = nova where receita_id = antiga;
  update public.votos set receita_id = nova where receita_id = antiga;
  update public.comentarios set receita_id = nova where receita_id = antiga;
  delete from public.receita_votos where receita_id = antiga; -- o gatilho recria com o id novo
end;
$$;

create or replace function privado.limpar_refs(rid text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_dono() then raise exception 'Só a dona.'; end if;
  delete from public.favoritas where receita_id = rid;
  delete from public.votos where receita_id = rid;
  delete from public.comentarios where receita_id = rid;
  delete from public.receita_votos where receita_id = rid;
end;
$$;
revoke all on function privado.mover_refs(text, text), privado.limpar_refs(text) from public, anon;
grant execute on function privado.mover_refs(text, text), privado.limpar_refs(text) to authenticated;

create or replace function public.apagar_receita(rid text)
returns void language plpgsql security invoker set search_path = public
as $$
begin
  if not public.eh_dono() then raise exception 'Só a dona do caderninho pode apagar receitas.'; end if;
  delete from public.receitas where id = rid;
  if not found then raise exception 'Receita não encontrada.'; end if;
  perform privado.limpar_refs(rid);
end;
$$;
revoke all on function public.apagar_receita(text) from public, anon;
grant execute on function public.apagar_receita(text) to authenticated;

-- ---------- só Google cria conta nova (hook "Before User Created" do Supabase Auth) ----------
-- Contas por e-mail/senha continuam só a que a dona criou no painel.
create or replace function public.antes_de_criar_usuario(event jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
begin
  if coalesce(event -> 'user' -> 'app_metadata' ->> 'provider', '') <> 'google' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403,
      'message', 'Para criar conta, entre com o Google.'));
  end if;
  return '{}'::jsonb;
end;
$$;
revoke all on function public.antes_de_criar_usuario(jsonb) from public, anon, authenticated;
grant execute on function public.antes_de_criar_usuario(jsonb) to supabase_auth_admin;

-- ---------- salvar_receita: renomear leva favoritas, votos e comentários junto ----------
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
  v_cat   text := nullif(trim(r ->> 'categoria'), '');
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

  insert into public.receitas (id, nome, rendimento, tempo_min, link_insta, foto_url, tags, categoria, obs, favorita, criado_em)
  values (v_id, v_nome, nullif(trim(r ->> 'rendimento'), ''), nullif(trim(r ->> 'tempo'), ''),
          nullif(trim(r ->> 'insta'), ''), nullif(trim(r ->> 'foto'), ''), v_tags, v_cat,
          nullif(trim(r ->> 'obs'), ''), coalesce(v_fav, false), coalesce(v_criado, now()));

  for g in select * from jsonb_array_elements(coalesce(r -> 'grupos', '[]'::jsonb)) loop
    v_ordem := 0;
    for it in select * from jsonb_array_elements(coalesce(g -> 'itens', '[]'::jsonb)) loop
      v_ing := nullif(trim(it ->> 'ingrediente'), '');
      continue when v_ing is null;
      v_ordem := v_ordem + 1;
      v_qtd := public.qtd_num(it ->> 'qtd');
      insert into public.receita_ingredientes (receita_id, grupo, ordem, opcao, qtd, qtd_texto, unidade, ingrediente, obs, a_gosto, receita_link)
      values (v_id, coalesce(trim(g ->> 'nome'), ''), v_ordem, 0, v_qtd,
              case when v_qtd is null then nullif(trim(it ->> 'qtd'), '') end,
              public.resolver_unidade(it ->> 'unidade'), v_ing,
              nullif(trim(it ->> 'obs'), ''), coalesce((it ->> 'aGosto')::boolean, false),
              nullif(nullif(trim(it ->> 'receita'), ''), v_id));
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
