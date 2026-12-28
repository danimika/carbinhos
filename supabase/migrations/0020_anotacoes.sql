-- Anotações pessoais dentro da receita: quanto a pessoa usa de um ingrediente, o que quer lembrar de um passo
-- ou da receita toda. Cada um só as suas; por enquanto só a dona (tirar eh_dono() quando abrir para os outros).
-- Sem FK para receitas.id nem para as linhas (salvar_receita recria tudo ao editar): guarda o trecho em "ref"
-- e o site acha o lugar (web/lib/anotacoes.ts).
create table public.anotacoes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receita_id text not null,
  tipo       text not null check (tipo in ('ingrediente', 'passo', 'geral')),
  grupo      text not null default '' check (char_length(grupo) <= 200),
  ref        text not null default '' check (char_length(ref) <= 4000), -- nome do ingrediente ou texto do passo
  ordem      integer not null default 0,
  qtd        numeric check (qtd > 0 and qtd <= 100000), -- só ingrediente, para 1 receita
  unidade    text not null default '' check (char_length(unidade) <= 40),
  texto      text not null default '' check (char_length(texto) <= 1000),
  criado_em  timestamptz not null default now(),
  mudou_em   timestamptz not null default now(),
  check (qtd is null or tipo = 'ingrediente'),
  check (qtd is not null or trim(texto) <> '')
);
-- a mesma linha não ganha duas anotações (dois aparelhos ao mesmo tempo)
create unique index anotacoes_uma_por_linha on public.anotacoes (user_id, receita_id, tipo, grupo, ordem, md5(ref));
alter table public.anotacoes enable row level security;
create policy "so as proprias" on public.anotacoes for all to authenticated
  using (user_id = auth.uid() and public.eh_dono())
  with check (user_id = auth.uid() and public.eh_dono() and exists (select 1 from public.receitas r where r.id = receita_id));
revoke all on public.anotacoes from anon, authenticated;
grant select, delete on public.anotacoes to authenticated;
grant insert (receita_id, tipo, grupo, ref, ordem, qtd, unidade, texto),
      update (grupo, ref, ordem, qtd, unidade, texto, mudou_em) on public.anotacoes to authenticated;

-- ---------- receita renomeada / apagada: as anotações acompanham ----------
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
  update public.anotacoes set receita_id = nova where receita_id = antiga;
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
  delete from public.anotacoes where receita_id = rid;
end;
$$;

-- ---------- ingrediente renomeado: a anotação de qualquer pessoa acompanha ----------
create or replace function privado.renomear_nas_anotacoes()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.anotacoes set ref = new.ingrediente
   where receita_id = new.receita_id and tipo = 'ingrediente' and lower(trim(ref)) = lower(trim(old.ingrediente));
  return null;
end;
$$;
revoke all on function privado.renomear_nas_anotacoes() from public, anon, authenticated;
create trigger anotacoes_ingrediente after update of ingrediente on public.receita_ingredientes
  for each row when (old.ingrediente is distinct from new.ingrediente and new.opcao = 0)
  execute function privado.renomear_nas_anotacoes();
