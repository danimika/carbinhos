-- O Supabase dá ALL para anon/authenticated em toda tabela nova do schema public, então os
-- "grant insert (colunas)" de 0006/0007 não restringiam nada (ex.: um visitante podia pôr
-- perfis.dona = true no próprio perfil e aparecer com o selo "dona"). Aqui tira tudo e devolve
-- só o que cada tabela precisa. O RLS continua valendo por cima.

revoke all on public.perfis, public.favoritas, public.votos, public.receita_votos,
              public.comentarios, public.plano, public.feitos
  from anon, authenticated;

-- perfis: todo mundo lê; cada um só muda o próprio nome
grant select on public.perfis to anon, authenticated;
grant update (nome) on public.perfis to authenticated;

-- favoritas e votos: cada um os seus (RLS)
grant select, delete on public.favoritas to authenticated;
grant insert (receita_id) on public.favoritas to authenticated;
grant select, delete on public.votos to authenticated;
grant insert (receita_id, valor), update (receita_id, valor) on public.votos to authenticated; -- upsert regrava as duas

-- contagem pública de votos: só leitura (o gatilho mantém)
grant select on public.receita_votos to anon, authenticated;

-- comentários: todo mundo lê; publica só texto e receita; apaga o próprio (ou a dona, pelo RLS)
grant select on public.comentarios to anon, authenticated;
grant insert (receita_id, texto), delete on public.comentarios to authenticated;

-- planejamento e histórico: só logado, só os seus (RLS)
grant select, delete on public.plano, public.feitos to authenticated;
grant insert (receita_id, fator, dia), update (fator, dia) on public.plano, public.feitos to authenticated;

-- ninguém de fora pode ter ficado com o selo de dona
update public.perfis set dona = (user_id in (select user_id from public.donos));
