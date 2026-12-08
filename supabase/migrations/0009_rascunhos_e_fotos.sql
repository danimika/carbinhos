-- Rascunhos (receitas que só a dona vê, ex.: as importadas do Notas) e fotos enviadas pelo site.

-- ---------- rascunho ----------
alter table public.receitas add column if not exists rascunho boolean not null default false;

-- visitante não vê rascunho; a dona vê tudo. (eh_dono() não é executável por anon: política separada)
drop policy if exists "leitura publica" on public.receitas;
create policy "leitura publica" on public.receitas for select to anon using (not rascunho);
create policy "leitura logada" on public.receitas for select to authenticated using (not rascunho or public.eh_dono());

-- ingredientes e passos seguem a receita (a subconsulta já passa pela regra acima)
drop policy if exists "leitura publica" on public.receita_ingredientes;
create policy "leitura publica" on public.receita_ingredientes for select to anon, authenticated
  using (exists (select 1 from public.receitas r where r.id = receita_id));
drop policy if exists "leitura publica" on public.receita_passos;
create policy "leitura publica" on public.receita_passos for select to anon, authenticated
  using (exists (select 1 from public.receitas r where r.id = receita_id));

-- salvar_receita grava o rascunho (o resto igual à 0006)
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
  v_rasc  boolean := coalesce((r ->> 'rascunho')::boolean, false);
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

  insert into public.receitas (id, nome, rendimento, tempo_min, link_insta, foto_url, tags, categoria, obs, favorita, criado_em, rascunho)
  values (v_id, v_nome, nullif(trim(r ->> 'rendimento'), ''), nullif(trim(r ->> 'tempo'), ''),
          nullif(trim(r ->> 'insta'), ''), nullif(trim(r ->> 'foto'), ''), v_tags, v_cat,
          nullif(trim(r ->> 'obs'), ''), coalesce(v_fav, false), coalesce(v_criado, now()), v_rasc);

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

-- ---------- fotos ----------
-- bucket público (as fotos aparecem para todos pelo link); só a dona envia, troca e apaga
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos: dona envia" on storage.objects;
drop policy if exists "fotos: dona troca" on storage.objects;
drop policy if exists "fotos: dona apaga" on storage.objects;
drop policy if exists "fotos: dona lista" on storage.objects;
create policy "fotos: dona envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.eh_dono());
create policy "fotos: dona troca" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.eh_dono()) with check (bucket_id = 'fotos' and public.eh_dono());
create policy "fotos: dona apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_dono());
create policy "fotos: dona lista" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.eh_dono());
