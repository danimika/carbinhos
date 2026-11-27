'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/Provedor';
import Foto from '@/components/Foto';
import { norm } from '@/lib/texto';
import type { Receita } from '@/lib/tipos';

export default function Lista() {
  const { dados, filtros, dona, favoritar } = useApp();
  const router = useRouter();
  if (!dados) return <p className="carregando">Carregando receitas…</p>;

  const busca = norm(filtros.busca);
  const passa = (r: Receita) => {
    if (filtros.fav && !r.favorita) return false;
    if (filtros.cat && r.categoria !== filtros.cat) return false;
    const rt = r.tags.map(norm);
    if (filtros.tags.some((t) => !rt.includes(t))) return false;
    if (!busca) return true;
    const alvo = norm([r.nome, r.categoria, r.tags.join(' '), ...r.grupos.flatMap((g) => g.itens.map((i) => i.ingrediente))].join(' '));
    return busca.split(/\s+/).every((p) => alvo.includes(p));
  };
  // favoritas primeiro, o resto na ordem em que foram criadas
  const rs = dados.receitas
    .map((r, i) => [r, i] as const)
    .filter(([r]) => passa(r))
    .sort((a, b) => Number(b[0].favorita) - Number(a[0].favorita) || a[1] - b[1])
    .map(([r]) => r);

  return (
    <>
      {rs.length ? (
        <div className="grade">
          {rs.map((r) => {
            const meta = [r.categoria, r.tempo ? r.tempo + ' min' : ''].filter(Boolean).join(' · ');
            return (
              <div key={r.id} className={'card' + (r.favorita ? ' fav' : '')} onClick={() => router.push('/r/' + r.id)}>
                <Foto r={r} />
                {(dona || r.favorita) && (
                  <button
                    className={'estrela' + (r.favorita ? ' on' : '')}
                    title={r.favorita ? 'Tirar das favoritas' : 'Favoritar'}
                    disabled={!dona}
                    onClick={(e) => {
                      e.stopPropagation();
                      favoritar(r.id);
                    }}
                  >
                    {r.favorita ? '★' : '☆'}
                  </button>
                )}
                <h3>
                  <Link href={'/r/' + r.id} style={{ color: 'inherit', textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>
                    {r.nome || r.id}
                  </Link>
                </h3>
                {meta && <div className="meta">{meta}</div>}
                {r.tags.length > 0 && (
                  <div className="tags">
                    {r.tags.map((t) => (
                      <span className="tag" key={t}>{t}</span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="vazio">{dados.receitas.length ? 'Nenhuma receita encontrada.' : 'Nenhuma receita ainda.'}</div>
      )}
      {dona && dados.tagsDesconhecidas.length > 0 && (
        <div className="aviso">Tags usadas nas receitas mas sem cadastro: {dados.tagsDesconhecidas.join(', ')}</div>
      )}
    </>
  );
}
