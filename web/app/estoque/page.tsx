'use client';
/*
 * Estoque: o que a dona cadastrou, com embalagens fechadas separadas da aberta.
 * Aqui dá baixa sem receita (usei, acabou, joguei fora) e registra o que comprou.
 */
import { useState } from 'react';
import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { useApp } from '@/components/Provedor';
import AvisoDesfazer, { type AvisoEstoque } from '@/components/AvisoDesfazer';
import { AbrirQual, CampoComprei } from '@/components/Embalagens';
import EstoqueForm from '@/components/EstoqueForm';
import Quanto from '@/components/Quanto';
import { useUsos } from '@/components/useUsos';
import { hojeISO } from '@/lib/compras';
import { qtdNum } from '@/lib/medidas';
import { norm } from '@/lib/texto';
import {
  acabou, darBaixa, diasParaUsar, textoUsar, descontar, embalagemDe, lotesDe, mudarFechadas, NIVEIS, precisaVer, qtdEstoque, textoAberta, textoEstoque, totalDe, type ItemEstoque, type Motivo,
} from '@/lib/estoque';
import { quantoTem, type UsoItem } from '@/lib/quanto';

type Filtro = '' | 'acabando' | 'medio' | 'bastante' | 'peso';

export default function Estoque() {
  const { dados, dona, estoque, mexerEstoque } = useApp();
  const hoje = hojeISO();
  const [form, setForm] = useState<{ item: ItemEstoque | null; nome?: string } | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('');
  const usos = useUsos();
  const [aviso, setAviso] = useState<AvisoEstoque | null>(null);

  if (!dados) return <p className="carregando">Carregando…</p>;
  const topo = (
    <div className="det-top">
      <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
      <Link className="btn ghost tiny" href="/planejar"><Icone nome="calendario" /> Planejamento</Link>
    </div>
  );
  if (!dona) return <div className="estoque">{topo}<p className="vazio">O estoque ainda não está disponível.</p></div>;

  /** Grava e deixa desfazer (um toque errado em "Acabou" não perde a conta). */
  const mudar = (i: ItemEstoque, motivo: Motivo, texto: string, conta: (x: ItemEstoque) => ItemEstoque) => {
    mexerEstoque(i.id, motivo, conta).then((ok) => ok && setAviso({ texto: i.ingrediente + ': ' + texto, antes: i }));
  };
  const cartao = (i: ItemEstoque) => <Cartao key={i.id} i={i} uso={usos.get(i.id)} hoje={hoje} mudar={mudar} editar={() => setForm({ item: i })} />;
  // cada palavra digitada precisa aparecer no nome ("coco fino" acha "coco ralado fino")
  const palavras = norm(busca).split(' ').filter(Boolean);
  // "Acabando": acabou, tem pouco, ou o tempero está marcado assim
  const passa = (i: ItemEstoque, f: Filtro) => {
    if (!f) return true;
    if (f === 'peso') return Object.keys(usos.get(i.id)?.sem ?? {}).length > 0;
    const q = quantoTem(i, usos.get(i.id));
    return f === 'acabando' ? (i.tipo === 'nivel' ? i.nivel !== 'tenho' : acabou(i) || q === 'pouco') : q === f;
  };
  const filtros = ([['acabando', 'Acabando'], ['medio', 'Mais ou menos'], ['bastante', 'Bastante'], ['peso', '! Falta o peso']] as [Filtro, string][])
    .map(([f, t]) => ({ f, t, n: estoque.filter((i) => passa(i, f)).length })).filter((x) => x.n > 0 || x.f === filtro);
  const ordem = estoque.filter((i) => passa(i, filtro) && palavras.every((p) => norm(i.ingrediente).includes(p))).sort((a, b) => a.ingrediente.localeCompare(b.ingrediente, 'pt-BR', { sensitivity: 'base' }));
  const logo = ordem.filter((i) => diasParaUsar(i, hoje) != null).sort((a, b) => a.usarAte!.localeCompare(b.usarAte!));
  const ver = ordem.filter((i) => precisaVer(i, hoje) && !logo.includes(i));
  const tenho = ordem.filter((i) => i.tipo !== 'nivel' && !acabou(i) && !ver.includes(i) && !logo.includes(i));
  const acabados = ordem.filter((i) => i.tipo !== 'nivel' && acabou(i));
  const temperos = ordem.filter((i) => i.tipo === 'nivel');

  return (
    <div className="estoque">
      {topo}
      <p className="eyebrow">Só você vê</p>
      <div className="est-titulo">
        <h2>O que tenho em casa</h2>
        <div className="est-botoes">
          <Link className="btn ghost tiny" href="/o-que-fazer"><Icone nome="talheres" /> O que fazer</Link>
          <button className="btn primary tiny" onClick={() => setForm({ item: null })}><Icone nome="mais" /> Cadastrar</button>
        </div>
      </div>

      {estoque.length > 0 && (
        <div className="campo-busca est-busca">
          <input id="busca-estoque" type="search" placeholder="Buscar no estoque" aria-label="Buscar no estoque" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {busca && (
            <button className="limpar" onClick={() => { setBusca(''); document.getElementById('busca-estoque')?.focus(); }} aria-label="Limpar busca" title="Limpar busca">
              <Icone nome="fechar" tam={18} />
            </button>
          )}
        </div>
      )}
      {filtros.length > 0 && (
        <div className="sug-filtros" role="group" aria-label="Filtrar pelo quanto tem">
          <button className={'chip' + (filtro ? '' : ' on')} aria-pressed={!filtro} onClick={() => setFiltro('')}>Tudo</button>
          {filtros.map((x) => (
            <button key={x.f} className={'chip' + (filtro === x.f ? ' on' : '')} aria-pressed={filtro === x.f} onClick={() => setFiltro(filtro === x.f ? '' : x.f)}>
              {x.t} ({x.n})
            </button>
          ))}
        </div>
      )}
      {filtro && ordem.length === 0 && (
        <p className="vazio">Nada aqui{palavras.length > 0 && ` com “${busca.trim()}”`}. <button className="link-alt inline" onClick={() => setFiltro('')}>Ver tudo</button></p>
      )}
      {!filtro && palavras.length > 0 && ordem.length === 0 && (
        <p className="vazio">
          Nada com “{busca.trim()}” no estoque. <button className="link-alt inline" onClick={() => setForm({ item: null, nome: busca.trim() })}>Cadastrar</button>
        </p>
      )}
      {estoque.length === 0 && <p className="vazio">Cadastre o que vale a pena acompanhar: o que estraga, custa caro ou sempre falta. O resto continua como hoje.</p>}
      {logo.length > 0 && (
        <>
          <h3 className="secao">Usar logo</h3>
          <div className="est-grade">{logo.map(cartao)}</div>
        </>
      )}
      {ver.length > 0 && (
        <>
          <h3 className="secao">Ainda tem?</h3>
          <div className="est-grade">{ver.map(cartao)}</div>
        </>
      )}
      {tenho.length > 0 && (
        <>
          <h3 className="secao">Tenho</h3>
          <div className="est-grade">{tenho.map(cartao)}</div>
        </>
      )}
      {temperos.length > 0 && (
        <>
          <h3 className="secao">Temperos e básicos</h3>
          <ul className="est-niveis">
            {temperos.map((i) => (
              <li key={i.id}>
                <span className="est-nome">{i.ingrediente}</span>
                <span className="chips" role="group" aria-label={i.ingrediente}>
                  {NIVEIS.map((n) => (
                    <button key={n.v} className={'chip' + (i.nivel === n.v ? ' on' : '')} aria-pressed={i.nivel === n.v}
                      onClick={() => i.nivel !== n.v && mudar(i, 'ajuste', n.t.toLowerCase() + '.', (x) => ({ ...x, nivel: n.v }))}>
                      {n.t}
                    </button>
                  ))}
                </span>
                <button className="est-editar" onClick={() => setForm({ item: i })} aria-label={'Editar ' + i.ingrediente} title="Editar"><Icone nome="editar" tam={16} /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      {acabados.length > 0 && (
        <>
          <h3 className="secao">Acabou</h3>
          <div className="est-grade">{acabados.map(cartao)}</div>
        </>
      )}

      {aviso && (
        <AvisoDesfazer aviso={aviso} onFechar={() => setAviso(null)} />
      )}
      {form && <EstoqueForm item={form.item} nome={form.nome} onFechar={() => setForm(null)} />}
    </div>
  );
}

type Mudar = (i: ItemEstoque, motivo: Motivo, texto: string, conta: (x: ItemEstoque) => ItemEstoque) => void;

function Cartao({ i, uso, hoje, mudar, editar }: { i: ItemEstoque; uso?: UsoItem; hoje: string; mudar: Mudar; editar: () => void }) {
  const [campo, setCampo] = useState<'usei' | 'comprei' | null>(null);
  const [q, setQ] = useState('');
  const [tamAbrir, setTamAbrir] = useState<number>();
  const [erro, setErro] = useState('');
  const e = embalagemDe(i.embalagem);
  const emb = i.tipo === 'embalagem';
  const vazio = acabou(i);
  const usar = diasParaUsar(i, hoje);
  const urgente = usar != null && usar <= 1;
  const fechadas = emb ? lotesDe(i).filter((l) => l.fechadas > 0) : [];
  // tamanhos que estão em casa agora, contando a aberta
  const tams = [...new Set([...fechadas.map((l) => l.tamanho), ...(i.resto > 0 ? [i.abertaTam ?? i.tamanho] : [])])];
  if (!tams.length) tams.push(i.tamanho);
  const ver = precisaVer(i, hoje);
  const un = i.unidade === 'un' ? 'unid.' : i.unidade;

  const abrir = (c: 'usei' | 'comprei') => {
    setCampo(campo === c ? null : c);
    setQ('');
    setErro('');
  };
  const confirmar = () => {
    const n = qtdNum(q);
    if (n == null || n <= 0) return setErro('Digite uma quantidade maior que zero.');
    mudar(i, 'usei', `saiu ${qtdEstoque(Math.min(n, totalDe(i)), i.unidade)}.`, (x) => descontar(x, n, hoje, tamAbrir).item);
    setCampo(null);
  };

  return (
    <section className={'est-item' + (ver || urgente ? ' ver' : '') + (vazio ? ' vazio-est' : '')}>
      <header>
        <h4 className="est-nome">{i.ingrediente}</h4>
        <button className="est-editar" onClick={editar} aria-label={'Editar ' + i.ingrediente} title="Editar"><Icone nome="editar" tam={16} /></button>
      </header>
      <p className="est-qtd">{textoEstoque(i)}</p>
      {emb && <p className="hint">{[tams.length > 1 ? '' : `${e.um} de ${qtdEstoque(tams[0], i.unidade)}`, vazio ? '' : `ao todo ${qtdEstoque(totalDe(i), i.unidade)}`].filter(Boolean).join(' · ')}</p>}
      {usar != null && <p className="est-aberta"><span className={'est-selo' + (urgente ? ' ver' : '')}>{textoUsar(usar)}</span></p>}
      {i.duraDias && !i.usarAte && !vazio && <p className="est-aberta"><span className="est-selo">congelado ou sem dia</span></p>}
      {emb && i.resto > 0 && (
        <p className="est-aberta">
          <span>Na {e.fem ? 'aberta' : 'embalagem aberta'}{tams.length > 1 ? ` (de ${qtdEstoque(i.abertaTam ?? i.tamanho, i.unidade)})` : ''}: uns {qtdEstoque(i.resto, i.unidade)}</span>
          <span className={'est-selo' + (ver ? ' ver' : '')}>{textoAberta(i, hoje)}{ver ? ', ainda tem?' : ''}</span>
        </p>
      )}
      <Quanto i={i} uso={uso} />
      <div className="est-acoes">
        {usar != null && <button className="chip" onClick={() => mudar(i, 'ajuste', 'congelado.', (x) => ({ ...x, usarAte: null }))}>Congelei</button>}
        {ver && <button className="chip" onClick={() => mudar(i, 'ajuste', 'certo, ainda tem.', (x) => ({ ...x, vistoEm: hoje }))}>Ainda tenho</button>}
        {i.resto > 0 && (
          <>
            <button className="chip" onClick={() => mudar(i, 'acabou', emb ? `${e.fem ? 'a aberta' : 'o aberto'} acabou.` : 'acabou.', (x) => darBaixa(x).item)}>Acabou</button>
            <button className="chip" onClick={() => mudar(i, 'fora', `${qtdEstoque(i.resto, i.unidade)} para o lixo.`, (x) => darBaixa(x).item)}>Joguei fora</button>
          </>
        )}
        {!vazio && <button className={'chip' + (campo === 'usei' ? ' on' : '')} onClick={() => abrir('usei')} aria-expanded={campo === 'usei'}>Usei…</button>}
        {fechadas.map((l) => (
          <button key={l.tamanho} className="chip" title={`Tirar 1 ${e.um} ${e.fem ? 'fechada' : 'fechado'} de ${qtdEstoque(l.tamanho, i.unidade)}`}
            onClick={() => mudar(i, 'usei', `saiu 1 ${e.um} de ${qtdEstoque(l.tamanho, i.unidade)}.`, (x) => mudarFechadas(x, l.tamanho, -1))}>
            −1{fechadas.length > 1 ? ' de ' + qtdEstoque(l.tamanho, i.unidade) : ' ' + e.um}
          </button>
        ))}
        <button className={'chip' + (campo === 'comprei' ? ' on' : '')} onClick={() => abrir('comprei')} aria-expanded={campo === 'comprei'}>Comprei…</button>
      </div>
      {campo === 'comprei' && <CampoComprei i={i} sugestao={emb ? 1 : undefined} onComprou={(conta, texto) => { mudar(i, 'comprei', texto, conta); setCampo(null); }} />}
      {campo === 'usei' && (
        <form className="est-campo" onSubmit={(ev) => { ev.preventDefault(); confirmar(); }}>
          <input inputMode="decimal" autoFocus value={q} onChange={(ev) => { setQ(ev.target.value); setErro(''); }} aria-label={'Quanto usou, em ' + un} placeholder="Quanto" />
          <span>{un}</span>
          <button className="btn primary tiny">Descontar</button>
          <AbrirQual i={i} q={qtdNum(q) ?? 0} valor={tamAbrir} onChange={setTamAbrir} />
          {erro && <p className="est-erro">{erro}</p>}
        </form>
      )}
    </section>
  );
}
