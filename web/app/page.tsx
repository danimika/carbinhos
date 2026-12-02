'use client';
/*
 * Página inicial. Sem filtro: fileiras por tag (estilo streaming), "Favoritas" no começo e "Sem tags" no fim;
 * uma receita aparece em todas as fileiras das tags dela. Com busca/tag/favoritas ou "Ver todas": grade.
 */
import { useApp, SEM_FILTRO } from '@/components/Provedor';
import Card from '@/components/Card';
import Carrossel from '@/components/Carrossel';
import { norm } from '@/lib/texto';
import type { Receita } from '@/lib/tipos';

export default function Lista() {
  const { dados, filtros, setFiltros, dona } = useApp();
  if (!dados) return <p className="carregando">Carregando receitas…</p>;

  // favoritas primeiro, o resto na ordem em que foram criadas
  const ordem = new Map(dados.receitas.map((r, i) => [r.id, i]));
  const ordenar = (l: Receita[]) => [...l].sort((a, b) => Number(b.favorita) - Number(a.favorita) || ordem.get(a.id)! - ordem.get(b.id)!);

  const busca = norm(filtros.busca);
  const filtrando = !!busca || filtros.tags.length > 0 || filtros.fav;
  const aviso = dona && dados.tagsDesconhecidas.length > 0 && (
    <div className="aviso">Tags usadas nas receitas mas sem cadastro: {dados.tagsDesconhecidas.join(', ')}</div>
  );

  if (!dados.receitas.length) return <div className="vazio">Nenhuma receita ainda.</div>;

  // ---- fileiras ----
  if (!filtrando && !filtros.ver) {
    const porTag = new Map<string, { nome: string; rs: Receita[] }>();
    for (const r of dados.receitas)
      for (const t of new Set(r.tags.map((x) => x.trim()).filter(Boolean))) {
        const k = norm(t);
        if (!porTag.has(k)) porTag.set(k, { nome: t, rs: [] });
        porTag.get(k)!.rs.push(r);
      }
    const fileiras = [...porTag.entries()].sort((a, b) => b[1].rs.length - a[1].rs.length || a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
    const favs = dados.receitas.filter((r) => r.favorita);
    const semTag = dados.receitas.filter((r) => !r.tags.some((t) => t.trim()));
    return (
      <>
        <div className="lista-top">
          <span className="hint">{dados.receitas.length} receitas</span>
          <button className="ver-todas" onClick={() => setFiltros({ ...filtros, ver: 'todas' })}>Ver todas →</button>
        </div>
        {favs.length > 0 && <Carrossel titulo="★ Favoritas" receitas={favs} verTodas={() => setFiltros({ ...SEM_FILTRO, fav: true })} />}
        {fileiras.map(([k, f]) => (
          <Carrossel key={k} titulo={f.nome} receitas={ordenar(f.rs)} verTodas={() => setFiltros({ ...SEM_FILTRO, tags: [k] })} />
        ))}
        {semTag.length > 0 && <Carrossel titulo="Sem tags" receitas={ordenar(semTag)} verTodas={() => setFiltros({ ...SEM_FILTRO, ver: 'sem' })} />}
        {aviso}
      </>
    );
  }

  // ---- grade ----
  const passa = (r: Receita) => {
    if (filtros.ver === 'sem' && r.tags.some((t) => t.trim())) return false;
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
    filtros.ver === 'sem' ? 'Sem tags'
    : !busca && !filtros.fav && filtros.tags.length === 1 ? nomeTag(filtros.tags[0])
    : !busca && filtros.fav && !filtros.tags.length ? '★ Favoritas'
    : filtrando ? 'Resultados' : 'Todas as receitas';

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
