'use client';
/*
 * Estoque: o que a dona cadastrou, com embalagens fechadas separadas da aberta.
 * Aqui dá baixa sem receita (usei, acabou, joguei fora) e registra o que comprou.
 */
import { useState } from 'react';
import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { useApp } from '@/components/Provedor';
import EstoqueForm from '@/components/EstoqueForm';
import { hojeISO } from '@/lib/compras';
import { qtdNum } from '@/lib/medidas';
import {
  acabou, darBaixa, descontar, embalagemDe, precisaVer, qtdEstoque, textoAberta, textoEstoque, totalDe, type ItemEstoque, type Motivo, type Nivel,
} from '@/lib/estoque';

const NIVEIS: { v: Nivel; t: string }[] = [{ v: 'tenho', t: 'Tenho' }, { v: 'acabando', t: 'Acabando' }, { v: 'acabou', t: 'Acabou' }];

export default function Estoque() {
  const { dados, dona, estoque, mexerEstoque } = useApp();
  const hoje = hojeISO();
  const [form, setForm] = useState<{ item: ItemEstoque | null } | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; antes: ItemEstoque } | null>(null);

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
  const desfazer = () => {
    if (!aviso) return;
    const { fechadas, resto, abertaEm, vistoEm, nivel } = aviso.antes;
    mexerEstoque(aviso.antes.id, 'ajuste', (x) => ({ ...x, fechadas, resto, abertaEm, vistoEm, nivel }));
    setAviso(null);
  };

  const cartao = (i: ItemEstoque) => <Cartao key={i.id} i={i} hoje={hoje} mudar={mudar} editar={() => setForm({ item: i })} />;
  const ordem = [...estoque].sort((a, b) => a.ingrediente.localeCompare(b.ingrediente, 'pt-BR', { sensitivity: 'base' }));
  const ver = ordem.filter((i) => precisaVer(i, hoje));
  const tenho = ordem.filter((i) => i.tipo !== 'nivel' && !acabou(i) && !ver.includes(i));
  const acabados = ordem.filter((i) => i.tipo !== 'nivel' && acabou(i));
  const temperos = ordem.filter((i) => i.tipo === 'nivel');

  return (
    <div className="estoque">
      {topo}
      <p className="eyebrow">Só você vê</p>
      <div className="est-titulo">
        <h2>O que tenho em casa</h2>
        <button className="btn primary tiny" onClick={() => setForm({ item: null })}><Icone nome="mais" /> Cadastrar</button>
      </div>

      {estoque.length === 0 && <p className="vazio">Cadastre o que vale a pena acompanhar: o que estraga, custa caro ou sempre falta. O resto continua como hoje.</p>}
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
        <div className="est-aviso" role="status">
          <span>{aviso.texto}</span>
          <button onClick={desfazer}>Desfazer</button>
          <button onClick={() => setAviso(null)} aria-label="Fechar aviso"><Icone nome="fechar" tam={16} /></button>
        </div>
      )}
      {form && <EstoqueForm item={form.item} onFechar={() => setForm(null)} />}
    </div>
  );
}

type Mudar = (i: ItemEstoque, motivo: Motivo, texto: string, conta: (x: ItemEstoque) => ItemEstoque) => void;

function Cartao({ i, hoje, mudar, editar }: { i: ItemEstoque; hoje: string; mudar: Mudar; editar: () => void }) {
  const [campo, setCampo] = useState<'usei' | 'comprei' | null>(null);
  const [q, setQ] = useState('');
  const [erro, setErro] = useState('');
  const e = embalagemDe(i.embalagem);
  const emb = i.tipo === 'embalagem';
  const vazio = acabou(i);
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
    if (campo === 'comprei') mudar(i, 'comprei', `entrou ${qtdEstoque(n, i.unidade)}.`, (x) => ({ ...x, resto: x.resto + n }));
    else mudar(i, 'usei', `saiu ${qtdEstoque(Math.min(n, totalDe(i)), i.unidade)}.`, (x) => descontar(x, n, hoje).item);
    setCampo(null);
  };

  return (
    <section className={'est-item' + (ver ? ' ver' : '') + (vazio ? ' vazio-est' : '')}>
      <header>
        <h4 className="est-nome">{i.ingrediente}</h4>
        <button className="est-editar" onClick={editar} aria-label={'Editar ' + i.ingrediente} title="Editar"><Icone nome="editar" tam={16} /></button>
      </header>
      <p className="est-qtd">{textoEstoque(i)}</p>
      {emb && <p className="hint">{e.um} de {qtdEstoque(i.tamanho, i.unidade)}{vazio ? '' : ` · ao todo ${qtdEstoque(totalDe(i), i.unidade)}`}</p>}
      {emb && i.resto > 0 && (
        <p className="est-aberta">
          <span>Na {e.fem ? 'aberta' : 'embalagem aberta'}: uns {qtdEstoque(i.resto, i.unidade)}</span>
          <span className={'est-selo' + (ver ? ' ver' : '')}>{textoAberta(i, hoje)}{ver ? ', ainda tem?' : ''}</span>
        </p>
      )}
      <div className="est-acoes">
        {ver && <button className="chip" onClick={() => mudar(i, 'ajuste', 'certo, ainda tem.', (x) => ({ ...x, vistoEm: hoje }))}>Ainda tenho</button>}
        {i.resto > 0 && (
          <>
            <button className="chip" onClick={() => mudar(i, 'acabou', emb ? `${e.fem ? 'a aberta' : 'o aberto'} acabou.` : 'acabou.', (x) => darBaixa(x).item)}>Acabou</button>
            <button className="chip" onClick={() => mudar(i, 'fora', `${qtdEstoque(i.resto, i.unidade)} para o lixo.`, (x) => darBaixa(x).item)}>Joguei fora</button>
          </>
        )}
        {!vazio && <button className={'chip' + (campo === 'usei' ? ' on' : '')} onClick={() => abrir('usei')} aria-expanded={campo === 'usei'}>Usei…</button>}
        {emb ? (
          <span className="est-passo">
            {i.fechadas > 0 && (
              <button className="chip" onClick={() => mudar(i, 'usei', `saiu 1 ${e.um}.`, (x) => ({ ...x, fechadas: Math.max(0, x.fechadas - 1) }))} aria-label={`Tirar 1 ${e.um} de ${i.ingrediente}`} title={`Tirar 1 ${e.um} ${e.fem ? 'fechada' : 'fechado'}`}>−1</button>
            )}
            <button className="chip" onClick={() => mudar(i, 'comprei', `entrou 1 ${e.um}.`, (x) => ({ ...x, fechadas: x.fechadas + 1 }))} title={`Pôr mais 1 ${e.um} no estoque`}>Comprei +1</button>
          </span>
        ) : (
          <button className={'chip' + (campo === 'comprei' ? ' on' : '')} onClick={() => abrir('comprei')} aria-expanded={campo === 'comprei'}>Comprei…</button>
        )}
      </div>
      {campo && (
        <form className="est-campo" onSubmit={(ev) => { ev.preventDefault(); confirmar(); }}>
          <input inputMode="decimal" autoFocus value={q} onChange={(ev) => { setQ(ev.target.value); setErro(''); }} aria-label={(campo === 'usei' ? 'Quanto usou, em ' : 'Quanto comprou, em ') + un} placeholder="Quanto" />
          <span>{un}</span>
          <button className="btn primary tiny">{campo === 'usei' ? 'Descontar' : 'Pôr no estoque'}</button>
          {erro && <p className="est-erro">{erro}</p>}
        </form>
      )}
    </section>
  );
}
