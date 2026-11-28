'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from './Provedor';
import { norm } from '@/lib/texto';

export default function Topo() {
  const { dados, dona, logada, filtros, setFiltros, abrirForm, abrirConversoes, abrirLogin, sair } = useApp();
  const naLista = usePathname() === '/';

  return (
    <header className="top">
      <div className="wrap">
        <div className="bar">
          <Link href="/" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
            Carbinhos
          </Link>
          <div className="acoes-topo">
            {dona && (
              <>
                <button className="btn ghost tiny" onClick={abrirConversoes} title="Conversões de medidas">
                  ⚖️ Conversões
                </button>
                <button className="btn primary tiny" onClick={() => abrirForm(null)}>
                  + Receita
                </button>
              </>
            )}
            {logada ? (
              <button className="login" onClick={sair} title="Sair">Sair</button>
            ) : (
              <button className="btn ghost tiny" onClick={abrirLogin}>Entrar</button>
            )}
          </div>
        </div>
        {naLista && (
          <>
            <div className="busca">
              <input
                id="busca"
                type="search"
                placeholder="Buscar por nome, ingrediente ou tag"
                autoComplete="off"
                value={filtros.busca}
                onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })}
              />
            </div>
            {dados && <Filtros />}
          </>
        )}
      </div>
    </header>
  );
}

function Filtros() {
  const { dados, filtros, setFiltros } = useApp();
  if (!dados) return null;

  const usadas: Record<string, string> = {};
  for (const r of dados.receitas) for (const t of r.tags) usadas[norm(t)] = t;
  const tipoDe: Record<string, string> = {};
  for (const t of dados.tags) tipoDe[norm(t.tag)] = t.tipo || 'Tags';
  const grupos: Record<string, string[]> = {};
  for (const k of Object.keys(usadas)) (grupos[tipoDe[k] || 'Tags'] ||= []).push(usadas[k]);
  const cats = [...new Set(dados.receitas.map((r) => r.categoria).filter(Boolean))].sort();
  const temFav = dados.receitas.some((r) => r.favorita);
  const tipos = Object.keys(grupos).sort();

  const chip = (texto: string, on: boolean, clicar: () => void) => (
    <button key={texto} className={'chip' + (on ? ' on' : '')} onClick={clicar}>
      {texto}
    </button>
  );

  return (
    <div id="filtros">
      {(temFav || cats.length > 1) && (
        <div className="linha">
          {temFav && chip('★ Favoritas', filtros.fav, () => setFiltros({ ...filtros, fav: !filtros.fav }))}
          {cats.length > 1 &&
            cats.map((c) => chip(c, filtros.cat === c, () => setFiltros({ ...filtros, cat: filtros.cat === c ? '' : c })))}
        </div>
      )}
      {tipos.map((tp) => (
        <div className="linha" key={tp}>
          {tipos.length > 1 && <span className="rot">{tp}</span>}
          {grupos[tp].sort().map((t) => {
            const k = norm(t);
            const on = filtros.tags.includes(k);
            return chip(t, on, () =>
              setFiltros({ ...filtros, tags: on ? filtros.tags.filter((x) => x !== k) : [...filtros.tags, k] }),
            );
          })}
        </div>
      ))}
    </div>
  );
}
