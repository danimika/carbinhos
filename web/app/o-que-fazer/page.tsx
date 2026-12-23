'use client';
/*
 * O que fazer: as receitas que dão certo com o que tem em casa. Primeiro as que não pedem compra, depois as que só
 * precisam do fresco (carne, peixe, fruta, verdura: compraria na hora de qualquer jeito) e as que faltam pouca coisa.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icone } from '@/components/Icone';
import PlanejarJanela from '@/components/PlanejarJanela';
import { useApp } from '@/components/Provedor';
import { hojeISO } from '@/lib/compras';
import { textoUsar } from '@/lib/estoque';
import { chaveIng } from '@/lib/medidas';
import { POUCO, sugerir, type Falta, type Sugestao } from '@/lib/sugestoes';
import type { Receita } from '@/lib/tipos';

const GRUPOS: { v: Sugestao['grupo']; t: string; e: string }[] = [
  { v: 'agora', t: 'Dá para fazer agora', e: 'Tem tudo o que a receita pede.' },
  { v: 'fresco', t: 'Só falta o fresco', e: 'O resto você tem. É só comprar a carne, o peixe, a fruta ou a verdura.' },
  { v: 'pouco', t: 'Falta pouco', e: `Faltam até ${POUCO} coisas além do fresco.` },
];
const PRIMEIRAS = 9;

export default function OQueFazer() {
  const { dados, medidas, dona, estoque, salvarEstoque, tirarEstoque } = useApp();
  const hoje = hojeISO();
  const [cat, setCat] = useState('');
  const [rascunhos, setRascunhos] = useState(false);
  const [todas, setTodas] = useState<Record<string, boolean>>({});
  const [plano, setPlano] = useState<Receita | null>(null);
  const [aviso, setAviso] = useState<{ nome: string; erro?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const sugestoes = useMemo(
    () => (dados && medidas && dona ? sugerir(dados.receitas.filter((r) => rascunhos || !r.rascunho), dados.receitas, estoque, medidas, dados.substituicoes, hoje) : []),
    [dados, medidas, dona, estoque, rascunhos, hoje],
  );
  if (!dados) return <p className="carregando">Carregando…</p>;
  const topo = (
    <div className="det-top">
      <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
      {dona && <Link className="btn ghost tiny" href="/estoque"><Icone nome="geladeira" /> Estoque</Link>}
    </div>
  );
  if (!dona) return <div className="estoque">{topo}<p className="vazio">Esta página ainda não está disponível.</p></div>;

  const perto = sugestoes.filter((s) => s.grupo !== 'longe');
  const cats = dados.categorias.map((c) => c.nome).filter((c) => perto.some((s) => s.receita.categoria === c));
  const catAtual = cats.includes(cat) ? cat : '';
  const vistas = perto.filter((s) => !catAtual || s.receita.categoria === catAtual);

  /** "Tenho": o que falta na lista mas tem em casa vira um item sem quantidade no estoque. */
  const tenho = async (f: Falta) => {
    setOcupado(true);
    try {
      await salvarEstoque(f.item ? { ...f.item, nivel: 'tenho' } : {
        id: '', versao: 1, ingrediente: f.nome, tipo: 'nivel', unidade: 'g', embalagem: 'caixinha', tamanho: 1, fechadas: 0, outros: [], abertaTam: null, resto: 0,
        abertaEm: null, vistoEm: null, avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho',
      });
      setAviso({ nome: f.nome });
    } catch (e) {
      setAviso({ nome: f.nome, erro: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  };
  const novo = aviso && !aviso.erro ? estoque.find((i) => chaveIng(i.ingrediente) === chaveIng(aviso.nome)) : undefined;

  return (
    <div className="estoque">
      {topo}
      <p className="eyebrow">Com o que tenho em casa</p>
      <h2>O que fazer</h2>
      <div className="sug-filtros" role="group" aria-label="Tipo de prato">
        <button className={'chip' + (catAtual ? '' : ' on')} aria-pressed={!catAtual} onClick={() => setCat('')}>Tudo</button>
        {cats.map((c) => <button key={c} className={'chip' + (catAtual === c ? ' on' : '')} aria-pressed={catAtual === c} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {dados.receitas.some((r) => r.rascunho) && (
        <label className="est-perece"><input type="checkbox" checked={rascunhos} onChange={(e) => setRascunhos(e.target.checked)} /> Incluir rascunhos</label>
      )}

      {GRUPOS.map((g) => {
        const l = vistas.filter((s) => s.grupo === g.v);
        if (!l.length) return null;
        const mostrar = todas[g.v] ? l : l.slice(0, PRIMEIRAS);
        return (
          <section key={g.v}>
            <h3 className="secao">{g.t}</h3>
            <p className="hint sug-expl">{g.e}</p>
            <div className="est-grade">
              {mostrar.map((s) => <Cartao key={s.receita.id} s={s} ocupado={ocupado} tenho={tenho} planejar={() => setPlano(s.receita)} />)}
            </div>
            {l.length > mostrar.length && <button className="btn ghost tiny" style={{ marginTop: 12 }} onClick={() => setTodas({ ...todas, [g.v]: true })}>Ver mais {l.length - mostrar.length}</button>}
          </section>
        );
      })}
      {!vistas.length && <p className="vazio">{estoque.length ? 'Nenhuma receita está perto de dar certo com o que você cadastrou.' : 'Cadastre no estoque o que você tem em casa para ver sugestões aqui.'}</p>}

      {aviso && (
        <div className="est-aviso" role="status">
          <span>{aviso.erro ?? `${aviso.nome}: anotado no estoque como “tenho”.`}</span>
          {novo && <button onClick={() => { tirarEstoque(novo.id); setAviso(null); }}>Desfazer</button>}
          <button onClick={() => setAviso(null)} aria-label="Fechar aviso"><Icone nome="fechar" tam={16} /></button>
        </div>
      )}
      {plano && <PlanejarJanela receita={plano} modo="planejar" onFechar={() => setPlano(null)} />}
    </div>
  );
}

const comQtd = (f: Falta) => f.nome + (f.qtd ? ` (${f.qtd})` : '');

function Cartao({ s, ocupado, tenho, planejar }: { s: Sugestao; ocupado: boolean; tenho: (f: Falta) => void; planejar: () => void }) {
  const r = s.receita;
  // o que não está cadastrado pode estar no armário; o que está cadastrado e não chega, o estoque já sabe
  const marcavel = (f: Falta) => !f.item || f.item.tipo === 'nivel';
  return (
    <section className="est-item">
      <header>
        <Link className="sug-nome" href={'/r/' + r.id}>{r.nome}</Link>
        {r.rascunho && <span className="selo-rascunho">rascunho</span>}
      </header>
      {s.logo.map((l) => (
        <p key={l.nome} className="est-aberta"><span className="est-selo ver">aproveita {l.nome}: {l.dias == null ? 'aberto há um tempo' : textoUsar(l.dias)}</span></p>
      ))}
      {s.fresco.length > 0 && <p className="sug-linha"><b>Comprar fresco:</b> {s.fresco.map(comQtd).join(', ')}</p>}
      {s.outros.length > 0 && (
        <>
          <p className="sug-linha"><b>Falta:</b> {s.outros.map(comQtd).join(', ')}</p>
          {s.outros.some(marcavel) && (
            <div className="sug-falta">
              {s.outros.filter(marcavel).map((f) => <button key={f.nome} className="chip" disabled={ocupado} onClick={() => tenho(f)}><Icone nome="check" tam={14} /> Tenho {f.nome}</button>)}
            </div>
          )}
        </>
      )}
      {s.trocas.length > 0 && <p className="sug-linha leve">Usa {s.trocas.join(', ')}</p>}
      {s.confere.length > 0 && <p className="sug-linha leve">Veja se é o bastante: {s.confere.join(', ')}</p>}
      {s.dispensa.length > 0 && <p className="sug-linha leve">Opcional ou a gosto: {s.dispensa.join(', ')}</p>}
      <div className="est-acoes"><button className="chip" onClick={planejar}><Icone nome="calendario" tam={14} /> Planejar</button></div>
    </section>
  );
}
