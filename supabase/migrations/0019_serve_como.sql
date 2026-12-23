-- "Serve como": substituição num sentido só. A receita pede "gordura" e pode ser azeite, manteiga, banha…,
-- mas quem pede manteiga continua pedindo manteiga.
alter table public.substituicoes add column if not exists so_ida boolean not null default false;

insert into public.substituicoes (ingrediente, qtd, unidade, ingrediente_equiv, qtd_equiv, unidade_equiv, so_ida)
select 'gordura', 1, 'colher_sopa', x.nome, 1, 'colher_sopa', true
  from unnest(array['azeite', 'manteiga', 'óleo de coco', 'banha', 'gordura de bacon', 'gordura de picanha']) with ordinality as x(nome, ordem)
 where not exists (select 1 from public.substituicoes s where s.ingrediente = 'gordura' and s.ingrediente_equiv = x.nome)
 order by x.ordem;
