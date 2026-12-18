'use client';
/*
 * Página inicial. Sem filtro: atalhos pra cada fileira e uma fileira por categoria (estilo streaming), na ordem das categorias,
 * as mais recentes primeiro (no "Ver todas" volta a ordem alfabética);
 * "Últimas receitas" (as mais novas) antes de tudo, "Minhas favoritas" e "Destaques" logo depois e "Sem categoria" no fim. Os rascunhos também abrem em fileiras por categoria. Com busca/tag/favoritas ou "Ver todas": grade.
 */
import { Icone } from '@/components/Icone';
import { useApp, SEM_CAT, SEM_FILTRO } from '@/components/Provedor';
import Card from '@/components/Card';
import Carrossel from '@/components/Carrossel';
import Atalhos from '@/components/Atalhos';
import { norm } from '@/lib/texto';
import { ingsDe } from '@/lib/filtros';
import type { Receita } from '@/lib/tipos';

const NOVAS = 12; // quantas aparecem na fileira de últimas receitas

export default function Lista() {
  const { dados, filtros, setFiltros, dona, logada, meus } = useApp();
  if (!dados) return <p className="carregando">Carregando receitas…</p>;

  // ordem alfabética pelo nome, ignorando emoji no começo, acento e maiúsculas ("🐟 Pintado" fica no P)
  const chave = (r: Receita) => (r.nome || r.id).replace(/^[^\p{L}\p{N}]+/u, '');
  // mais novas primeiro: pela data de publicação (um rascunho publicado agora vira novidade; rascunho conta a data de criação); empate pelo nome
  const recentes = (l: Receita[]) => [...l].sort((a, b) => (b.publicado ?? '').localeCompare(a.publicado ?? '') || chave(a).localeCompare(chave(b), 'pt-BR'));
  const ordenar = (l: Receita[]) => [...l].sort((a, b) => chave(a).localeCompare(chave(b), 'pt-BR', { sensitivity: 'base', numeric: true }));

  const busca = norm(filtros.busca);
  const filtrando = !!busca || filtros.tags.length > 0 || filtros.ings.length > 0 || filtros.fav || filtros.minhas;
  const aviso = dona && dados.tagsDesconhecidas.length > 0 && (
    <div className="aviso">Tags usadas nas receitas mas sem cadastro: {dados.tagsDesconhecidas.join(', ')}</div>
  );

  if (!dados.receitas.length) return <div className="vazio">Nenhuma receita ainda.</div>;

  // rascunhos (só a dona recebe do banco) ficam fora de tudo, menos do filtro "Rascunhos"
  const rascunhos = dados.receitas.filter((r) => r.rascunho);
  const todas = filtros.rascunhos ? rascunhos : filtros.comRasc ? dados.receitas : dados.receitas.filter((r) => !r.rascunho);
  // caixinha na linha da contagem: junta os rascunhos às receitas (só a dona recebe rascunhos)
  const linkRascunhos = rascunhos.length > 0 && !filtros.rascunhos && (
    <label className="incluir-rasc">
      <input type="checkbox" checked={filtros.comRasc} onChange={() => setFiltros({ ...filtros, comRasc: !filtros.comRasc })} />
      incluir {rascunhos.length === 1 ? 'o rascunho' : 'os ' + rascunhos.length + ' rascunhos'}
    </label>
  );

  // ---- fileiras ----
  // nos rascunhos também: uma fileira por categoria, pra achar o que testar conforme a vontade do dia
  const rasc = filtros.rascunhos;
  if (!filtrando && !filtros.ver && !filtros.cat) {
    const novas = recentes(todas).slice(0, NOVAS);
    const favs = rasc ? [] : ordenar(todas.filter((r) => r.favorita));
    const minhas = logada && !rasc ? ordenar(todas.filter((r) => meus.favoritas.has(r.id))) : [];
    const cats = dados.categorias.map((c) => ({ nome: c.nome, rs: recentes(todas.filter((r) => r.categoria === c.nome)) })).filter((c) => c.rs.length);
    const semCat = recentes(todas.filter((r) => !r.categoria));
    // atalhos: um toque leva direto à fileira (sem rolar até Doces lá no fim)
    const fileiras = [
      ...(novas.length ? [{ id: 'f-novas', nome: rasc ? 'Últimos rascunhos' : 'Últimas receitas' }] : []),
      ...(minhas.length ? [{ id: 'f-minhas', nome: 'Minhas favoritas' }] : []),
      ...(favs.length ? [{ id: 'f-destaques', nome: 'Destaques' }] : []),
      ...cats.map((c, i) => ({ id: 'f-cat-' + i, nome: c.nome })),
      ...(semCat.length ? [{ id: 'f-semcat', nome: 'Sem categoria' }] : []),
    ];
    return (
      <>
        {rasc ? (
          <div className="lista-top">
            <button className="voltar-ini" onClick={() => setFiltros(SEM_FILTRO)} aria-label="Voltar ao início" title="Voltar ao início"><Icone nome="voltar" /></button>
            <h2>
              Rascunhos <span className="conta">{todas.length}</span>
            </h2>
            <button className="ver-todas" onClick={() => setFiltros({ ...SEM_FILTRO, rascunhos: true, ver: 'todas' })}>Ver todos <Icone nome="seguir" tam={15} /></button>
          </div>
        ) : (
          <div className="lista-top">
            <span className="hint">{todas.length - (filtros.comRasc ? rascunhos.length : 0)} receitas{linkRascunhos && <span aria-hidden>·</span>}{linkRascunhos}</span>
            <button className="ver-todas" onClick={() => setFiltros({ ...SEM_FILTRO, ver: 'todas' })}>Ver todas <Icone nome="seguir" tam={15} /></button>
          </div>
        )}
        {rasc && <p className="hint">Só você vê. Abra cada uma, confira, edite se precisar e toque em “Publicar”.</p>}
        {fileiras.length > 2 && <Atalhos fileiras={fileiras} />}
        {novas.length > 0 && <Carrossel id="f-novas" titulo={rasc ? 'Últimos rascunhos' : 'Últimas receitas'} receitas={novas} conta={false} verTodas={() => setFiltros({ ...SEM_FILTRO, rascunhos: rasc, comRasc: filtros.comRasc, ver: 'novas' })} />}
        {minhas.length > 0 && <Carrossel id="f-minhas" titulo="Minhas favoritas" receitas={minhas} verTodas={() => setFiltros({ ...SEM_FILTRO, minhas: true })} />}
        {favs.length > 0 && <Carrossel id="f-destaques" titulo="Destaques" receitas={favs} verTodas={() => setFiltros({ ...SEM_FILTRO, fav: true })} />}
        {cats.map((c, i) => (
          <Carrossel key={c.nome} id={'f-cat-' + i} titulo={c.nome} receitas={c.rs} verTodas={() => setFiltros({ ...SEM_FILTRO, rascunhos: rasc, comRasc: filtros.comRasc, cat: c.nome })} />
        ))}
        {semCat.length > 0 && <Carrossel id="f-semcat" titulo="Sem categoria" receitas={semCat} verTodas={() => setFiltros({ ...SEM_FILTRO, rascunhos: rasc, comRasc: filtros.comRasc, cat: SEM_CAT })} />}
        {aviso}
      </>
    );
  }

  // ---- grade ----
  const passa = (r: Receita) => {
    if (filtros.cat && (filtros.cat === SEM_CAT ? !!r.categoria : r.categoria !== filtros.cat)) return false;
    if (filtros.fav && !r.favorita) return false;
    if (filtros.minhas && !meus.favoritas.has(r.id)) return false;
    const rt = r.tags.map(norm);
    if (filtros.tags.some((t) => !rt.includes(t))) return false;
    if (filtros.ings.length) {
      const ri = ingsDe(r);
      if (filtros.ings.some((i) => !ri.has(i))) return false;
    }
    if (!busca) return true;
    // a busca é só pelo nome: tags e ingredientes têm filtro próprio
    const alvo = norm(r.nome);
    return busca.split(/\s+/).every((p) => alvo.includes(p));
  };
  const rs = (filtros.ver === 'novas' && !filtrando && !filtros.cat ? recentes : ordenar)(todas.filter(passa));
  const nomeTag = (k: string) => dados.receitas.flatMap((r) => r.tags).find((t) => norm(t) === k) ?? k;
  const titulo =
    filtros.rascunhos ? 'Rascunhos' + (filtrando ? ': resultados' : '') + (filtros.cat ? ' · ' + (filtros.cat === SEM_CAT ? 'Sem categoria' : filtros.cat) : '')
    : filtros.cat && !filtrando ? (filtros.cat === SEM_CAT ? 'Sem categoria' : filtros.cat)
    : !busca && !filtros.cat && !filtros.fav && !filtros.minhas && !filtros.ings.length && filtros.tags.length === 1 ? nomeTag(filtros.tags[0])
    : !busca && !filtros.cat && filtros.fav && !filtros.minhas && !filtros.tags.length && !filtros.ings.length ? 'Destaques'
    : !busca && !filtros.cat && filtros.minhas && !filtros.fav && !filtros.tags.length && !filtros.ings.length ? 'Minhas favoritas'
    : filtros.ver === 'novas' && !filtrando && !filtros.cat ? 'Últimas receitas'
    : filtrando ? 'Resultados' + (filtros.cat ? ' em ' + (filtros.cat === SEM_CAT ? 'Sem categoria' : filtros.cat) : '')
    : 'Todas as receitas';
  const tituloFinal = titulo + (filtros.comRasc && !filtros.rascunhos ? ' + rascunhos' : '');

  // dentro dos rascunhos (categoria ou "ver todos"), a seta volta pras fileiras de rascunhos
  const voltarRasc = filtros.rascunhos && (!!filtros.cat || !!filtros.ver || filtrando);
  return (
    <>
      <div className="lista-top">
        <button className="voltar-ini" onClick={() => setFiltros(voltarRasc ? { ...SEM_FILTRO, rascunhos: true } : SEM_FILTRO)} aria-label={voltarRasc ? 'Voltar aos rascunhos' : 'Voltar ao início'} title={voltarRasc ? 'Voltar aos rascunhos' : 'Voltar ao início'}><Icone nome="voltar" /></button>
        <h2>
          {tituloFinal} <span className="conta">{rs.length}</span>
        </h2>
        {linkRascunhos}
      </div>
      {filtros.rascunhos && <p className="hint">Só você vê. Abra cada uma, confira, edite se precisar e toque em “Publicar”.</p>}
      {rs.length ? (
        <div className="grade">
          {rs.map((r) => (
            <Card key={r.id} r={r} />
          ))}
        </div>
      ) : (
        <div className="vazio">Nenhuma receita encontrada.</div>
      )}
      {aviso}
    </>
  );
}
