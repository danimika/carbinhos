'use client';
/*
 * Página inicial. Sem filtro: uma fileira por categoria (estilo streaming), na ordem das categorias, receitas em ordem alfabética;
 * "Favoritas" no começo e "Sem categoria" no fim. Com busca/tag/favoritas ou "Ver todas": grade.
 */
import { useApp, SEM_CAT, SEM_FILTRO } from '@/components/Provedor';
import Card from '@/components/Card';
import Carrossel from '@/components/Carrossel';
import { norm } from '@/lib/texto';
import type { Receita } from '@/lib/tipos';

export default function Lista() {
  const { dados, filtros, setFiltros, dona } = useApp();
  if (!dados) return <p className="carregando">Carregando receitas…</p>;

  // ordem alfabética pelo nome, ignorando emoji no começo, acento e maiúsculas ("🐟 Pintado" fica no P)
  const chave = (r: Receita) => (r.nome || r.id).replace(/^[^\p{L}\p{N}]+/u, '');
  const ordenar = (l: Receita[]) => [...l].sort((a, b) => chave(a).localeCompare(chave(b), 'pt-BR', { sensitivity: 'base', numeric: true }));

  const busca = norm(filtros.busca);
  const filtrando = !!busca || filtros.tags.length > 0 || filtros.fav;
  const aviso = dona && dados.tagsDesconhecidas.length > 0 && (
    <div className="aviso">Tags usadas nas receitas mas sem cadastro: {dados.tagsDesconhecidas.join(', ')}</div>
  );

  if (!dados.receitas.length) return <div className="vazio">Nenhuma receita ainda.</div>;

  // ---- fileiras ----
  if (!filtrando && !filtros.ver && !filtros.cat) {
    const favs = ordenar(dados.receitas.filter((r) => r.favorita));
    const cats = dados.categorias.map((c) => ({ nome: c.nome, rs: ordenar(dados.receitas.filter((r) => r.categoria === c.nome)) })).filter((c) => c.rs.length);
    const semCat = ordenar(dados.receitas.filter((r) => !r.categoria));
    return (
      <>
        <div className="lista-top">
          <span className="hint">{dados.receitas.length} receitas</span>
          <button className="ver-todas" onClick={() => setFiltros({ ...SEM_FILTRO, ver: 'todas' })}>Ver todas →</button>
        </div>
        {favs.length > 0 && <Carrossel titulo="★ Favoritas" receitas={favs} verTodas={() => setFiltros({ ...SEM_FILTRO, fav: true })} />}
        {cats.map((c) => (
          <Carrossel key={c.nome} titulo={c.nome} receitas={c.rs} verTodas={() => setFiltros({ ...SEM_FILTRO, cat: c.nome })} />
        ))}
        {semCat.length > 0 && <Carrossel titulo="Sem categoria" receitas={semCat} verTodas={() => setFiltros({ ...SEM_FILTRO, cat: SEM_CAT })} />}
        {aviso}
      </>
    );
  }

  // ---- grade ----
  const passa = (r: Receita) => {
    if (filtros.cat && (filtros.cat === SEM_CAT ? !!r.categoria : r.categoria !== filtros.cat)) return false;
    if (filtros.fav && !r.favorita) return false;
    const rt = r.tags.map(norm);
    if (filtros.tags.some((t) => !rt.includes(t))) return false;
    if (!busca) return true;
    const alvo = norm([r.nome, r.tags.join(' '), ...r.grupos.flatMap((g) => g.itens.flatMap((i) => [i.ingrediente, ...(i.alternativas ?? []).map((a) => a.ingrediente)]))].join(' '));
    return busca.split(/\s+/).every((p) => alvo.includes(p));
  };
  const rs = ordenar(dados.receitas.filter(passa));
  const nomeTag = (k: string) => dados.receitas.flatMap((r) => r.tags).find((t) => norm(t) === k) ?? k;
  const titulo =
    filtros.cat && !filtrando ? (filtros.cat === SEM_CAT ? 'Sem categoria' : filtros.cat)
    : !busca && !filtros.cat && !filtros.fav && filtros.tags.length === 1 ? nomeTag(filtros.tags[0])
    : !busca && !filtros.cat && filtros.fav && !filtros.tags.length ? '★ Favoritas'
    : filtrando ? 'Resultados' + (filtros.cat ? ' em ' + (filtros.cat === SEM_CAT ? 'Sem categoria' : filtros.cat) : '')
    : 'Todas as receitas';

  return (
    <>
      <div className="lista-top">
        <button className="ver-todas" onClick={() => setFiltros(SEM_FILTRO)}>← Início</button>
        <h2>
          {titulo} <span className="conta">{rs.length}</span>
        </h2>
      </div>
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
