-- Estoque: só o que a pessoa cadastrar. Embalagens fechadas separadas da aberta, total por peso/unidade,
-- ou só tenho/acabando/acabou (temperos). Por enquanto só a dona usa (tirar o eh_dono() das políticas abre para todos).
-- As contas são feitas no site (web/lib/estoque.ts); aqui grava tudo de uma vez, e "versao" impede que um
-- aparelho com a tela antiga grave por cima do que outro mudou.

create table public.estoque (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ingrediente text not null check (trim(ingrediente) <> ''),
  tipo        text not null check (tipo in ('embalagem', 'total', 'nivel')),
  unidade     text not null default 'g' check (unidade in ('g', 'ml', 'un')),
  embalagem   text not null default 'caixinha',
  tamanho     numeric not null default 1 check (tamanho > 0),
  fechadas    integer not null default 0 check (fechadas >= 0),
  resto       numeric not null default 0 check (resto >= 0), -- o que sobrou na aberta; no tipo total, tudo o que tem
  aberta_em   date,
  visto_em    date, -- último "ainda tenho"
  aviso_dias  integer not null default 4 check (aviso_dias between 1 and 365),
  nivel       text not null default 'tenho' check (nivel in ('tenho', 'acabando', 'acabou')),
  versao      integer not null default 1,
  criado_em   timestamptz not null default now()
);
create unique index estoque_um_por_ingrediente on public.estoque (user_id, lower(ingrediente));
alter table public.estoque enable row level security;
create policy "so o proprio" on public.estoque for all to authenticated
  using (user_id = auth.uid() and public.eh_dono())
  with check (user_id = auth.uid() and public.eh_dono());
revoke all on public.estoque from anon, authenticated;
grant select, insert, update, delete on public.estoque to authenticated;

-- o que entrou e saiu, e por quê (serve para desfazer um "Fiz" e, depois, ver o que mais vai fora)
create table public.estoque_mov (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  estoque_id   bigint not null references public.estoque (id) on delete cascade,
  feito_id     bigint references public.feitos (id) on delete set null,
  motivo       text not null check (motivo in ('cadastro', 'fiz', 'desfez', 'comprei', 'usei', 'acabou', 'fora', 'ajuste')),
  qtd          numeric not null default 0, -- na unidade do item; negativo = saiu
  aberta_antes date, -- quando a embalagem aberta tinha sido aberta, antes deste movimento
  criado_em    timestamptz not null default now()
);
create index estoque_mov_item on public.estoque_mov (estoque_id);
create index estoque_mov_feito on public.estoque_mov (feito_id);
create index estoque_mov_user on public.estoque_mov (user_id);
alter table public.estoque_mov enable row level security;
create policy "so o proprio" on public.estoque_mov for all to authenticated
  using (user_id = auth.uid() and public.eh_dono())
  with check (
    user_id = auth.uid() and public.eh_dono()
    and exists (select 1 from public.estoque e where e.id = estoque_id and e.user_id = auth.uid())
    and (feito_id is null or exists (select 1 from public.feitos f where f.id = feito_id and f.user_id = auth.uid()))
  );
revoke all on public.estoque_mov from anon, authenticated;
grant select, insert, delete on public.estoque_mov to authenticated;

-- grava uma ou mais mudanças de uma vez (tudo ou nada)
-- p_feito: o prato que gastou. p_apagar_feito: desfazer, tira o prato do histórico junto.
create or replace function public.gravar_estoque(p_mudancas jsonb, p_feito bigint default null, p_apagar_feito bigint default null)
returns void language plpgsql security invoker set search_path = ''
as $$
declare m jsonb;
begin
  for m in select * from jsonb_array_elements(p_mudancas) loop
    update public.estoque
       set fechadas  = (m ->> 'fechadas')::integer,
           resto     = (m ->> 'resto')::numeric,
           aberta_em = (m ->> 'aberta_em')::date,
           visto_em  = (m ->> 'visto_em')::date,
           nivel     = m ->> 'nivel',
           versao    = versao + 1
     where id = (m ->> 'id')::bigint and user_id = auth.uid() and versao = (m ->> 'versao')::integer;
    if not found then raise exception 'estoque_mudou'; end if;
    insert into public.estoque_mov (estoque_id, feito_id, motivo, qtd, aberta_antes)
    values ((m ->> 'id')::bigint, p_feito, m ->> 'motivo', coalesce((m ->> 'qtd')::numeric, 0), (m ->> 'aberta_antes')::date);
  end loop;
  if p_apagar_feito is not null then
    delete from public.feitos where id = p_apagar_feito and user_id = auth.uid();
    if not found then raise exception 'Este prato já saiu do histórico.'; end if;
  end if;
end;
$$;
revoke all on function public.gravar_estoque(jsonb, bigint, bigint) from public, anon;
grant execute on function public.gravar_estoque(jsonb, bigint, bigint) to authenticated;

-- ingrediente renomeado nas receitas: o estoque acompanha (se o nome novo já existir no estoque, fica como está)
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
  update public.estoque e set ingrediente = n
   where lower(trim(e.ingrediente)) = lower(a)
     and (lower(a) = lower(n) or not exists (select 1 from public.estoque x where x.user_id = e.user_id and lower(x.ingrediente) = lower(n)));

  insert into public.ingredientes (nome)
  select n where not exists (select 1 from public.ingredientes where lower(nome) = lower(n));
  delete from public.ingredientes i
   where lower(i.nome) = lower(a)
     and not exists (select 1 from public.receita_ingredientes r where lower(trim(r.ingrediente)) = lower(a))
     and not exists (select 1 from public.conversoes c where lower(trim(c.ingrediente)) = lower(a));

  return qtd;
end;
$$;
