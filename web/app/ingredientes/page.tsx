'use client';
/*
 * Ingredientes (só a dona): todos os nomes usados nas receitas, em quantas aparecem e quais são.
 * Serve para achar o mesmo ingrediente escrito de jeitos diferentes e trocar o nome em todas de uma vez.
 */
import { Icone } from '@/components/Icone';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/Provedor';
import Combo from '@/components/Combo';
import Janela from '@/components/Janela';
import Confirmar from '@/components/Confirmar';
import { renomearIngrediente } from '@/lib/dados';
import { chaveIng } from '@/lib/medidas';
import { norm } from '@/lib/texto';
import type { Receita } from '@/lib/tipos';

type Uso = { nome: string; receitas: Receita[] };

/** Palavras que contam para dizer que dois nomes são parecidos ("queijo parmesão" ~ "parmesão ralado"). */
const FRACAS = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'com', 'sem', 'e', 'ou', 'a', 'o', 'ralado', 'picado', 'fresco', 'po', 'inteiro', 'integral', 'light']);
const fortes = (s: string) => chaveIng(s).split(' ').filter((w) => w.length > 2 && !FRACAS.has(w));

const quantas = (n: number) => (n === 1 ? '1 receita' : n + ' receitas');

export default function Ingredientes() {
  const { dados, dona, recarregar } = useApp();
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<'az' | 'uso'>('az');
  const [aberto, setAberto] = useState('');
  const [so, setSo] = useState<'' | 'parecidos'>('');

  if (!dados) return <p className="carregando">Carregando…</p>;
  if (!dona)
    return (
      <div className="vazio">
        Só a dona do caderno vê esta página. <Link href="/">Voltar</Link>
      </div>
    );

  // nome exato -> receitas que usam (ingrediente ou alternativa)
  const mapa = new Map<string, Set<Receita>>();
  for (const r of dados.receitas)
    for (const g of r.grupos)
      for (const it of g.itens)
        for (const n of [it.ingrediente, ...(it.alternativas ?? []).map((a) => a.ingrediente)]) {
          const nome = n.trim();
          if (!nome) continue;
          if (!mapa.has(nome)) mapa.set(nome, new Set());
          mapa.get(nome)!.add(r);
        }
  const usos: Uso[] = [...mapa].map(([nome, rs]) => ({ nome, receitas: [...rs].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) }));
  const nomes = usos.map((u) => u.nome);

  // mesmo nome com outra grafia (acento, maiúscula, plural): quase certo que é repetido
  const porChave = new Map<string, string[]>();
  for (const n of nomes) {
    const k = chaveIng(n);
    porChave.set(k, [...(porChave.get(k) ?? []), n]);
  }
  const iguais = (n: string) => (porChave.get(chaveIng(n)) ?? []).filter((x) => x !== n);
  // parecidos: um nome contém as palavras importantes do outro
  const parecidos = (n: string) => {
    const f = fortes(n);
    if (!f.length) return [];
    return nomes.filter((x) => {
      if (x === n) return false;
      const g = fortes(x);
      return g.length > 0 && (f.every((w) => g.includes(w)) || g.every((w) => f.includes(w)));
    });
  };

  const b = norm(busca);
  let lista = usos.filter((u) => !b || norm(u.nome).includes(b));
  if (so === 'parecidos') lista = lista.filter((u) => iguais(u.nome).length > 0);
  lista.sort((x, y) => (ordem === 'uso' ? y.receitas.length - x.receitas.length : 0) || x.nome.localeCompare(y.nome, 'pt-BR', { sensitivity: 'base' }));
  const nIguais = usos.filter((u) => iguais(u.nome).length).length;
  // em ordem alfabética, um bloco por letra; por uso, um bloco só
  const letraDe = (n: string) => { const l = norm(n)[0] ?? ''; return /[a-z]/.test(l) ? l.toUpperCase() : '#'; };
  const porLetra = new Map<string, Uso[]>();
  for (const u of lista) {
    const l = ordem === 'az' ? letraDe(u.nome) : '';
    porLetra.set(l, [...(porLetra.get(l) ?? []), u]);
  }
  const grupos = [...porLetra];
  const escolhido = usos.find((u) => u.nome === aberto);

  return (
    <div className="ingredientes">
      <div className="det-top">
        <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
      </div>
      <p className="eyebrow">Caderno</p>
      <h2>Ingredientes</h2>
      <p className="hint">
        {usos.length} nomes, com o número de receitas de cada um (rascunhos incluídos). Toque para ver quais são ou trocar o nome em todas.
      </p>
      <div className="ing-filtros">
        <span className="campo-busca">
          <input type="search" placeholder="Buscar ingrediente" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {busca && <button className="limpar" onClick={() => setBusca('')} aria-label="Limpar busca"><Icone nome="fechar" tam={16} /></button>}
        </span>
        <button className={'chip' + (ordem === 'az' ? ' on' : '')} onClick={() => setOrdem('az')}>A–Z</button>
        <button className={'chip' + (ordem === 'uso' ? ' on' : '')} onClick={() => setOrdem('uso')}>Mais usados</button>
        {nIguais > 0 && (
          <button className={'chip' + (so ? ' on' : '')} onClick={() => setSo(so ? '' : 'parecidos')} title="Mesmo nome com acento, maiúscula ou plural diferente">
            <Icone nome="alerta" tam={15} /> Escritos de jeitos diferentes ({nIguais})
          </button>
        )}
      </div>
      {grupos.map(([letra, us]) => (
        <section key={letra} className="ing-letra">
          {letra && <h3>{letra}</h3>}
          <ul>
            {us.map((u) => (
              <li key={u.nome}>
                <button className="ing-cab" onClick={() => setAberto(u.nome)} aria-label={`${u.nome}, ${quantas(u.receitas.length)}`} title={quantas(u.receitas.length)}>
                  <span className="ing-nome">{u.nome} <small>{u.receitas.length}</small></span>
                  {iguais(u.nome).length > 0 && <span className="ing-alerta" title={'Também escrito: ' + iguais(u.nome).join(', ')}><Icone nome="alerta" tam={15} /></span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!lista.length && <p className="vazio">Nenhum ingrediente.</p>}
      {escolhido && (
        <Detalhe
          key={escolhido.nome}
          u={escolhido}
          outros={[...new Set([...iguais(escolhido.nome), ...parecidos(escolhido.nome)])]}
          nomes={nomes}
          usos={(n) => mapa.get(n)?.size ?? 0}
          onFechar={() => setAberto('')}
          onTrocou={async (novo) => {
            await recarregar();
            setAberto(novo);
          }}
        />
      )}
    </div>
  );
}

/** Janela de um ingrediente: em que receitas está e a troca de nome. */
function Detalhe(p: {
  u: Uso; outros: string[]; nomes: string[]; usos: (n: string) => number; onFechar: () => void; onTrocou: (novo: string) => Promise<void>;
}) {
  const { u, outros } = p;
  const [novo, setNovo] = useState('');
  const [confirma, setConfirma] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const n = u.receitas.length;

  async function trocar(para: string) {
    setConfirma('');
    setOcupado(true);
    setErro('');
    try {
      await renomearIngrediente(u.nome, para);
      setNovo('');
      await p.onTrocou(para);
    } catch (e) {
      setErro((e as Error).message);
    }
    setOcupado(false);
  }

  return (
    <Janela onFechar={p.onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">{quantas(n)}</p>
          <h2>{u.nome}</h2>
        </div>
        <button type="button" className="icon-x" onClick={p.onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <div className="ing-corpo">
          {outros.length > 0 && (
            <div className="ing-sugestoes">
              <span className="hint">Parecidos (toque para trocar por um deles):</span>
              {outros.map((o) => (
                <button key={o} className="chip" onClick={() => setNovo(o)} disabled={ocupado}>
                  {o} · {p.usos(o)}
                </button>
              ))}
            </div>
          )}
          <div className="ing-trocar">
            <Combo
              className="ing-combo"
              opcoes={p.nomes.filter((x) => x !== u.nome).map((x) => ({ v: x, t: `${x} (${p.usos(x)})` }))}
              valor={novo}
              onChange={setNovo}
              criar
              dica="Trocar por… (escolha um nome ou digite)"
            />
            <button className="btn primary tiny" disabled={ocupado || !novo.trim() || novo.trim() === u.nome} onClick={() => setConfirma(novo.trim())}>
              {ocupado ? 'Trocando…' : 'Trocar'}
            </button>
          </div>
          {erro && <p className="erro">{erro}</p>}
          <ul className="ing-receitas">
            {u.receitas.map((r) => (
              <li key={r.id}>
                <Link href={'/r/' + r.id}>{r.nome || r.id}</Link>
                {r.rascunho && <span className="selo-rascunho">Rascunho</span>}
              </li>
            ))}
          </ul>
          {confirma && (
            <Confirmar
              titulo={`Trocar “${u.nome}” por “${confirma}”?`}
              mensagem={
                `Muda em ${quantas(n)}, nos ingredientes e no modo de preparo.` +
                (p.usos(confirma) ? ` “${confirma}” já aparece em ${p.usos(confirma)}: os dois viram um só.` : '')
              }
              botao="Trocar"
              onSim={() => trocar(confirma)}
              onNao={() => setConfirma('')}
            />
          )}
        </div>
      </div>
    </Janela>
  );
}
