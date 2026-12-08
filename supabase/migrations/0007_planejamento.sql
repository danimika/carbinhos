-- Planejamento (o que vou fazer, com ou sem dia) e histórico (o que fiz em cada dia).
-- Cada pessoa vê e mexe só nos seus. Visitante sem login planeja no próprio aparelho (não chega aqui).
-- A dona vê só totais (métricas), nunca o histórico de ninguém.
-- Sem FK para receitas.id (salvar_receita recria a linha ao editar); renomear/apagar é tratado em
-- privado.mover_refs / privado.limpar_refs, como nas favoritas.

-- ---------- planejamento ----------
create table public.plano (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receita_id text not null,
  fator      numeric not null default 1 check (fator > 0 and fator <= 20),
  dia        date, -- null = sem dia
  criado_em  timestamptz not null default now()
);
create index plano_user on public.plano (user_id, dia);
alter table public.plano enable row level security;
create policy "so o proprio" on public.plano for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.receitas r where r.id = receita_id));
grant select, delete on public.plano to authenticated;
grant insert (receita_id, fator, dia), update (fator, dia) on public.plano to authenticated;

-- ---------- histórico: pratos feitos ----------
create table public.feitos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receita_id text not null,
  fator      numeric not null default 1 check (fator > 0 and fator <= 20),
  dia        date not null default current_date,
  criado_em  timestamptz not null default now()
);
create index feitos_user on public.feitos (user_id, dia desc);
create index feitos_receita on public.feitos (receita_id);
alter table public.feitos enable row level security;
create policy "so o proprio" on public.feitos for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.receitas r where r.id = receita_id));
grant select, delete on public.feitos to authenticated;
grant insert (receita_id, fator, dia), update (fator, dia) on public.feitos to authenticated;

-- ---------- receita renomeada / apagada: plano e histórico acompanham ----------
create or replace function privado.mover_refs(antiga text, nova text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.eh_dono() then raise exception 'Só a dona.'; end if;
  update public.favoritas set receita_id = nova where receita_id = antiga;
  update public.votos set receita_id = nova where receita_id = antiga;
  update public.comentarios set receita_id = nova where receita_id = antiga;
  update public.plano set receita_id = nova where receita_id = antiga;
  update public.feitos set receita_id = nova where receita_id = antiga;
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
  delete from public.plano where receita_id = rid;
  delete from public.feitos where receita_id = rid;
end;
$$;
revoke all on function privado.mover_refs(text, text), privado.limpar_refs(text) from public, anon;
grant execute on function privado.mover_refs(text, text), privado.limpar_refs(text) to authenticated;

-- ---------- métricas da dona: só totais, sem dizer quem fez o quê ----------
create or replace function public.metricas_dona()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.eh_dono() then raise exception 'Só a dona.'; end if;
  return jsonb_build_object(
    'usuarios',        (select count(*) from auth.users),
    'novos_30d',       (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'ativos_30d',      (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'planejando',      (select count(distinct user_id) from public.plano),
    'com_historico',   (select count(distinct user_id) from public.feitos),
    'comentarios_30d', (select count(*) from public.comentarios where criado_em > now() - interval '30 days'),
    'feitos', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.vezes desc, x.ultima desc)
      from (select receita_id, count(*) as vezes, count(distinct user_id) as pessoas, max(dia) as ultima
            from public.feitos group by receita_id order by count(*) desc limit 30) x), '[]'::jsonb),
    'feitos_mes', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.mes)
      from (select to_char(date_trunc('month', dia), 'YYYY-MM') as mes, count(*) as vezes
            from public.feitos where dia > current_date - interval '12 months' group by 1) x), '[]'::jsonb),
    'favoritas', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.pessoas desc)
      from (select receita_id, count(*) as pessoas from public.favoritas
            group by receita_id order by count(*) desc limit 30) x), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.metricas_dona() from public, anon;
grant execute on function public.metricas_dona() to authenticated;
