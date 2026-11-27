-- Dados copiados da planilha "Receitas Carbinhos" (rodar uma vez, depois de 0001_carbinhos.sql).
-- Rodar no SQL Editor do Supabase (lá ele roda como dono do banco, então as regras de acesso não bloqueiam).

begin;

insert into public.receitas (id, nome, categoria, rendimento, tempo_min, link_insta, foto_url, tags, obs, criado_em) values
  ('bolo-caneca', 'Bolo de caneca (exemplo)', 'Bolos', '1 caneca', '5', null, null, array['doce', 'sobremesa'], 'Receita de exemplo — pode apagar.', now() + interval '0 second'),
  ('robalo-crocante-com-parmesao', 'Robalo Crocante com Parmesão', 'Peixes', null, null, null, null, array['almoço', 'peixe'], null, now() + interval '1 second'),
  ('pintado-grelhado-com-farofa-crocante', '🐟 Pintado Grelhado com Farofa Crocante', 'Peixes', null, null, 'https://www.instagram.com/p/DRDozi5DZoa/?img_index=1', null, array['almoço', 'peixe'], null, now() + interval '2 second');

insert into public.receita_ingredientes (receita_id, grupo, ordem, qtd, unidade, ingrediente, obs, a_gosto) values
  ('bolo-caneca', 'Secos', 1, 4, 'colher_sopa', 'farinha de amêndoas', null, false),
  ('bolo-caneca', 'Secos', 2, 1, 'colher_sopa', 'cacau em pó', null, false),
  ('bolo-caneca', 'Secos', 3, 1, 'colher_sopa', 'adoçante', null, true),
  ('bolo-caneca', 'Secos', 4, 1, 'colher_cha', 'fermento em pó', null, false),
  ('bolo-caneca', 'Úmidos', 1, 1, 'un', 'ovo', null, false),
  ('bolo-caneca', 'Úmidos', 2, 1, 'colher_sopa', 'manteiga', 'derretida', false),
  ('bolo-caneca', 'Úmidos', 3, 2, 'colher_sopa', 'creme de leite', null, false),
  ('robalo-crocante-com-parmesao', '', 1, 400, 'g', 'filé de robalo', 'com ou sem pele', false),
  ('robalo-crocante-com-parmesao', '', 2, 0.5, 'colher_cha', 'sal', null, false),
  ('robalo-crocante-com-parmesao', '', 3, 0.125, 'colher_cha', 'pimenta-do-reino', null, false),
  ('robalo-crocante-com-parmesao', '', 4, 1, 'colher_cha', 'alho em pó', null, false),
  ('robalo-crocante-com-parmesao', '', 5, 2, 'colher_sopa', 'parmesão ralado fino', null, false),
  ('robalo-crocante-com-parmesao', '', 6, 0.25, 'colher_cha', 'páprica defumada', 'opcional, mas combina MUITO', false),
  ('robalo-crocante-com-parmesao', '', 7, 1, 'colher_sopa', 'gordura de picanha ou gordura de bacon', 'para dourar', false),
  ('pintado-grelhado-com-farofa-crocante', 'Para o peixe (com pele)', 1, 400, 'g', 'filé de pintado', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Para o peixe (com pele)', 2, 0.5, 'colher_cha', 'sal', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Para o peixe (com pele)', 3, 0.125, 'colher_cha', 'pimenta-do-reino', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Para o peixe (com pele)', 4, 1, 'colher_cha', 'alho em pó', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Para o peixe (com pele)', 5, 1, 'colher_sopa', 'gordura de bacon', 'ou outra para untar a bistequeira', false),
  ('pintado-grelhado-com-farofa-crocante', 'Farofinha crocante', 1, 2, 'colher_sopa', 'farofa de bacon pronta', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Farofinha crocante', 2, 1, 'colher_sopa', 'farinha de amêndoas', null, false),
  ('pintado-grelhado-com-farofa-crocante', 'Farofinha crocante', 3, 1, 'colher_sopa', 'parmesão ralado fino', null, false);

insert into public.receita_passos (receita_id, grupo, ordem, passo) values
  ('bolo-caneca', '', 1, 'Misture os secos na caneca.'),
  ('bolo-caneca', '', 2, 'Junte os úmidos e mexa até ficar homogêneo.'),
  ('bolo-caneca', '', 3, 'Leve ao micro-ondas por 1min30.'),
  ('robalo-crocante-com-parmesao', '', 1, 'Seque muito bem o robalo {filé de robalo} com papel-toalha.'),
  ('robalo-crocante-com-parmesao', '', 2, 'Tempere com sal {sal}, pimenta {pimenta-do-reino} e alho em pó {alho em pó}.'),
  ('robalo-crocante-com-parmesao', '', 3, 'Em um pratinho, misture o parmesão {parmesão ralado fino} e a páprica defumada {páprica defumada, se usar}.'),
  ('robalo-crocante-com-parmesao', '', 4, 'Passe apenas um lado do peixe no parmesão, pressionando levemente para aderir. (Se tiver pele, a crosta vai no lado da carne.)'),
  ('robalo-crocante-com-parmesao', '', 5, 'Aqueça a gordura de picanha/bacon {gordura de picanha ou gordura de bacon} em fogo médio-alto.'),
  ('robalo-crocante-com-parmesao', '', 6, 'Coloque o robalo com o lado do parmesão voltado para baixo.'),
  ('robalo-crocante-com-parmesao', '', 7, 'Deixe dourar por 2–3 minutos sem mexer.'),
  ('robalo-crocante-com-parmesao', '', 8, 'Vire com cuidado e doure o outro lado por 2–3 minutos, até ficar firme.'),
  ('robalo-crocante-com-parmesao', '', 9, 'Desligue o fogo e deixe descansar 1 minuto na frigideira.'),
  ('pintado-grelhado-com-farofa-crocante', '1️⃣ Prepare o peixe', 1, 'Seque muito bem a pele e a carne com papel-toalha.'),
  ('pintado-grelhado-com-farofa-crocante', '1️⃣ Prepare o peixe', 2, 'Tempere somente a carne com sal {sal}, pimenta {pimenta-do-reino} e alho em pó {alho em pó}.'),
  ('pintado-grelhado-com-farofa-crocante', '1️⃣ Prepare o peixe', 3, 'Não coloque nada diretamente sobre a pele.'),
  ('pintado-grelhado-com-farofa-crocante', '2️⃣ Unte a bistequeira', 1, 'Aqueça a gordura {gordura de bacon} em fogo médio-alto até começar a brilhar.'),
  ('pintado-grelhado-com-farofa-crocante', '3️⃣ Grelhe assim', 1, 'Comece com a pele para baixo, por 5–7 minutos, sem mexer. A pele deve chiar, encolher levemente e dourar. Só vire quando soltar naturalmente da grelha. Vire e grelhe o lado da carne por mais 2–3 minutos, apenas para finalizar.'),
  ('pintado-grelhado-com-farofa-crocante', '4️⃣ Farofinha crocante', 1, 'Em uma frigideira seca, toste a farofa de bacon {farofa de bacon pronta}, farinha de amêndoas {farinha de amêndoas} e parmesão {parmesão ralado fino} por 1–2 minutos em fogo baixo, até dourar.'),
  ('pintado-grelhado-com-farofa-crocante', '4️⃣ Farofinha crocante', 2, 'Cubra o peixe com a farofinha somente sobre a carne (não sobre a pele) na hora de servir.'),
  ('pintado-grelhado-com-farofa-crocante', 'Toque final (opcional)', 1, 'Esprema 1/2 cc de suco de limão sobre o peixe depois de pronto — realça o sabor e equilibra a gordura.');

insert into public.ingredientes (nome) values
  ('farinha de amêndoas'),
  ('cacau em pó'),
  ('adoçante'),
  ('fermento em pó'),
  ('ovo'),
  ('manteiga'),
  ('creme de leite'),
  ('filé de robalo'),
  ('sal'),
  ('pimenta-do-reino'),
  ('alho em pó'),
  ('parmesão ralado fino'),
  ('páprica defumada'),
  ('gordura de picanha ou gordura de bacon'),
  ('filé de pintado'),
  ('gordura de bacon'),
  ('farofa de bacon pronta')
on conflict do nothing;

insert into public.tags (tag, en) values
  ('sobremesa', 'dessert'),
  ('doce', 'sweet'),
  ('almoço', 'lunch'),
  ('peixe', null)
on conflict do nothing;

insert into public.conversoes (ingrediente, qtd, unidade, qtd_equiv, unidade_equiv) values
  ('manteiga', 1, 'colher_sopa', 13, 'g'),
  ('ovo', 1, 'un', 50, 'g');

commit;
