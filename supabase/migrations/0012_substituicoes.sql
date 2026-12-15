-- Substituições entre ingredientes diferentes ("1 dente de alho = ⅛ colher de chá de alho em pó").
-- Cada linha vale nos dois sentidos; na receita aparece um ⓘ com as opções já na quantidade certa.

create table public.substituicoes (
  id                bigint generated always as identity primary key,
  ingrediente       text not null check (trim(ingrediente) <> ''),
  qtd               numeric not null check (qtd > 0),
  unidade           text not null references public.unidades (codigo) on update cascade,
  ingrediente_equiv text not null check (trim(ingrediente_equiv) <> ''),
  qtd_equiv         numeric not null check (qtd_equiv > 0),
  unidade_equiv     text not null references public.unidades (codigo) on update cascade,
  obs               text,
  check (lower(trim(ingrediente)) <> lower(trim(ingrediente_equiv)))
);

alter table public.substituicoes enable row level security;
create policy "leitura publica" on public.substituicoes for select to anon, authenticated using (true);
create policy "dona altera" on public.substituicoes for all to authenticated using (public.eh_dono()) with check (public.eh_dono());
grant select on public.substituicoes to anon, authenticated;
grant insert, update, delete on public.substituicoes to authenticated;

insert into public.substituicoes (ingrediente, qtd, unidade, ingrediente_equiv, qtd_equiv, unidade_equiv, obs) values
  ('adoçante', 1, 'colher_cha', 'monk fruit com eritritol 1:1', 1,     'colher_cha', 'adoça como açúcar, 1 para 1'),
  ('adoçante', 1, 'colher_cha', 'Truvia Original',              0.375, 'colher_cha', '¾ colher de chá adoça como 2 de açúcar; confira o rótulo'),
  ('alho',     1, 'dente',      'alho em pó',                   0.125, 'colher_cha', 'dente médio'),
  ('cebola',   1, 'un',         'cebola em pó',                 1,     'colher_sopa', 'cebola média'),
  ('gengibre', 1, 'colher_sopa','gengibre em pó',               0.25,  'colher_cha', 'gengibre fresco ralado');
