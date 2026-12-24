'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icone } from './Icone';
import { usePathname } from 'next/navigation';
import { useApp } from './Provedor';
import { norm } from '@/lib/texto';
import Combo from './Combo';
import { ingsDe, nomeIng } from '@/lib/filtros';
import { hojeISO } from '@/lib/compras';
import { diasParaUsar, precisaVer } from '@/lib/estoque';
import type { Receita } from '@/lib/tipos';

export default function Topo() {
  const { dados, dona, logada, perfil, filtros, setFiltros, abrirForm, abrirConversoes, abrirSubstituicoes, abrirLogin, abrirTags, abrirCategorias, sair, plano, estoque } = useApp();
  const vencendo = estoque.filter((i) => precisaVer(i, hojeISO()) || (diasParaUsar(i, hojeISO()) ?? 9) <= 1).length;
  const naLista = usePathname() === '/';
  // celular: as ações ficam num menu (☰); no computador aparecem direto na barra
  const [menu, setMenu] = useState(false);
  // computador: o que é de arrumar o caderno fica junto em "Organizar" (no celular já está no ☰)
  const [org, setOrg] = useState(false);
  const orgRef = useRef<HTMLDivElement>(null);
  // celular: tags, ingredientes e chips ficam recolhidos atrás de um botão ao lado da busca
  const [verFiltros, setVerFiltros] = useState(false);
  const ativos = filtros.tags.length + filtros.ings.length + (filtros.minhas ? 1 : 0) + (filtros.rascunhos ? 1 : 0) + (filtros.fav ? 1 : 0);
  const barra = useRef<HTMLDivElement>(null);
  // altura do topo numa variável CSS: a barra da receita (voltar/editar) gruda logo abaixo dele
  const topo = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = topo.current;
    if (!el) return;
    const medir = () => document.documentElement.style.setProperty('--topo-h', el.offsetHeight + 'px');
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!menu && !org) return;
    const fora = (e: PointerEvent) => {
      if (!barra.current?.contains(e.target as Node)) setMenu(false);
      if (!orgRef.current?.contains(e.target as Node)) setOrg(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenu(false);
      setOrg(false);
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [menu, org]);

  return (
    <header className="top" ref={topo}>
      <div className="wrap">
        <div className="bar" ref={barra}>
          <Link href="/" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
            Carbinhos
          </Link>
          <button
            className="btn ghost tiny btn-menu"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-controls="acoes-topo"
            aria-label={menu ? 'Fechar menu' : 'Abrir menu'}
          >
            <Icone nome={menu ? 'fechar' : 'menu'} />
            {!menu && plano.length > 0 && <span className="contador">{plano.length}</span>}
          </button>
          <div
            id="acoes-topo"
            className={'acoes-topo' + (menu ? ' aberto' : '')}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a,button')) setMenu(false);
            }}
          >
            <Link className="btn ghost tiny" href="/planejar" title="Planejamento e lista de compras">
              <Icone nome="calendario" /><span className="rot-btn"> Planejar</span>
              {plano.length > 0 && <span className="contador">{plano.length}</span>}
            </Link>
            {dona && (
              <>
                <Link className="btn ghost tiny" href="/estoque" title="Estoque: o que tenho em casa">
                  <Icone nome="geladeira" /><span className="rot-btn"> Estoque</span>
                  {vencendo > 0 && <span className="contador" title="Abertos há um tempo: ainda tem?">{vencendo}</span>}
                </Link>
                <Link className="btn ghost tiny" href="/o-que-fazer" title="O que fazer com o que tenho em casa">
                  <Icone nome="talheres" /><span className="rot-btn"> O que fazer</span>
                </Link>
                <div className="org" ref={orgRef}>
                  <button className="btn ghost tiny org-btn" onClick={() => setOrg(!org)} aria-expanded={org} aria-controls="org-itens" title="Painel, ingredientes, categorias, tags, conversões e substituições">
                    <Icone nome="menu" /><span className="rot-btn"> Organizar</span> <Icone nome="chevron" tam={14} />
                  </button>
                  <div id="org-itens" className={'org-itens' + (org ? ' aberto' : '')} onClick={(e) => (e.target as HTMLElement).closest('a,button') && setOrg(false)}>
                    <Link className="btn ghost tiny" href="/painel" title="Painel: números do caderno">
                      <Icone nome="painel" /><span className="rot-btn"> Painel</span>
                    </Link>
                    <Link className="btn ghost tiny" href="/ingredientes" title="Todos os ingredientes: ver em que receitas aparecem e trocar nomes">
                      <Icone nome="lista" /><span className="rot-btn"> Ingredientes</span>
                    </Link>
                    <button className="btn ghost tiny" onClick={abrirCategorias} title="Criar, renomear, ordenar e apagar categorias">
                      <Icone nome="pasta" /><span className="rot-btn"> Categorias</span>
                    </button>
                    <button className="btn ghost tiny" onClick={abrirTags} title="Criar, renomear e apagar tags">
                      <Icone nome="tag" /><span className="rot-btn"> Tags</span>
                    </button>
                    <button className="btn ghost tiny" onClick={() => abrirConversoes()} title="Conversões de medidas">
                      <Icone nome="balanca" /><span className="rot-btn"> Conversões</span>
                    </button>
                    <button className="btn ghost tiny" onClick={abrirSubstituicoes} title="Substituições entre ingredientes (adoçantes, alho em pó…)">
                      <Icone nome="trocar" /><span className="rot-btn"> Substituições</span>
                    </button>
                  </div>
                </div>
                <button className="btn primary tiny" onClick={() => abrirForm(null)}>
                  <Icone nome="mais" /><span className="rot-btn"> Receita</span>
                </button>
              </>
            )}
            {logada ? (
              <>
                {!dona && perfil && (
                  <span className="eu" title={perfil.nome ?? ''}>
                    {perfil.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={perfil.foto} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="eu-letra">{(perfil.nome ?? '?').charAt(0).toUpperCase()}</span>
                    )}
                  </span>
                )}
                <button className="login" onClick={sair} title="Sair">
                  <span className="so-menu"><Icone nome="sair" /> </span>Sair
                </button>
              </>
            ) : (
              <button className="btn ghost tiny" onClick={abrirLogin}>Entrar</button>
            )}
          </div>
        </div>
        {naLista && (
          <>
            <div className="busca">
              <div className="busca-campo">
              <input
                id="busca"
                type="search"
                placeholder="Buscar pelo nome"
                autoComplete="off"
                value={filtros.busca}
                onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })}
              />
              {filtros.busca && (
                <button className="limpar" onClick={() => { setFiltros({ ...filtros, busca: '' }); document.getElementById('busca')?.focus(); }} aria-label="Limpar busca" title="Limpar busca">
                  <Icone nome="fechar" tam={18} />
                </button>
              )}
              </div>
              <button
                className={'btn-filtros' + (verFiltros ? ' aberto' : '') + (ativos ? ' ativo' : '')}
                onClick={() => setVerFiltros(!verFiltros)}
                aria-expanded={verFiltros}
                aria-controls="filtros"
                aria-label={verFiltros ? 'Esconder filtros' : 'Mostrar filtros'}
                title={verFiltros ? 'Esconder filtros' : 'Mostrar filtros'}
              >
                <Icone nome="filtro" tam={18} />
                {ativos > 0 && <span className="contador">{ativos}</span>}
                <Icone nome="chevron" tam={14} />
              </button>
            </div>
            {dados && <Filtros fechado={!verFiltros} />}
          </>
        )}
      </div>
    </header>
  );
}

function Filtros({ fechado }: { fechado: boolean }) {
  const { dados, filtros, setFiltros, logada, meus, dona } = useApp();
  if (!dados) return null;

  // tags e ingredientes contados só no que a lista mostra: "peixe (4)" (rascunhos, só com o filtro ou "incluir" ligado)
  const naLista = (r: Receita) => (filtros.rascunhos ? !!r.rascunho : filtros.comRasc || !r.rascunho);
  const contar = (escolhidos: string[], nomesDe: (r: Receita) => [string, string][]) => {
    const conta = new Map<string, { t: string; n: number }>();
    for (const r of dados.receitas) {
      const vale = naLista(r);
      for (const [k, t] of new Map(nomesDe(r))) {
        // o que já está escolhido continua com o nome certo mesmo sem nenhuma receita: "peixe (0)"
        if (!vale && !escolhidos.includes(k)) continue;
        const c = conta.get(k);
        conta.set(k, { t: c?.t ?? t, n: (c?.n ?? 0) + (vale ? 1 : 0) });
      }
    }
    return [...conta].sort((a, b) => a[1].t.localeCompare(b[1].t, 'pt-BR')).map(([k, { t, n }]) => ({ v: k, t: `${t} (${n})` }));
  };
  const opcoes = contar(filtros.tags, (r) => r.tags.map((x) => x.trim()).filter(Boolean).map((t) => [norm(t), t]));
  const opcoesI = contar(filtros.ings, (r) => [...ingsDe(r)].map((k) => [k, nomeIng(r, k)]));
  const temFav = dados.receitas.some((r) => r.favorita && !r.rascunho);

  return (
    <div id="filtros" className={fechado ? 'fechado' : ''}>
      <div className="filtro-linha">
        <Combo
          className="filtro-tags"
          opcoes={opcoes}
          valor={filtros.tags}
          onChange={(tags) => setFiltros({ ...filtros, tags })}
          multi
          dica="Filtrar por tags…"
        />
        <Combo
          className="filtro-tags"
          opcoes={opcoesI}
          valor={filtros.ings}
          onChange={(ings) => setFiltros({ ...filtros, ings })}
          multi
          dica="Filtrar por ingredientes…"
        />
        {logada && meus.favoritas.size > 0 && (
          <button className={'chip' + (filtros.minhas ? ' on' : '')} onClick={() => setFiltros({ ...filtros, minhas: !filtros.minhas })} title="Só as suas favoritas">
            <Icone nome="coracao" tam={15} /> Minhas
          </button>
        )}
        {dona && dados.receitas.some((r) => r.rascunho) && (
          <button className={'chip' + (filtros.rascunhos ? ' on' : '')} onClick={() => setFiltros({ ...filtros, rascunhos: !filtros.rascunhos, comRasc: false })} title="Só os rascunhos (receitas que só você vê)">
            <Icone nome="nota" tam={15} /> Rascunhos
          </button>
        )}
        {temFav && (
          <button className={'chip' + (filtros.fav ? ' on' : '')} onClick={() => setFiltros({ ...filtros, fav: !filtros.fav })} title="Destaques do caderno">
            <Icone nome="estrela" tam={15} /> Destaques
          </button>
        )}
      </div>
    </div>
  );
}
