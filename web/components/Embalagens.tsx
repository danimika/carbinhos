'use client';
/* Duas perguntas sobre embalagens de tamanhos diferentes: "quanto comprou, e de que tamanho?" e "qual vai abrir?". */
import { useState } from 'react';
import { hojeISO } from '@/lib/compras';
import { qtdNum, qtdTexto } from '@/lib/medidas';
import { comprei, embalagemDe, paraAbrir, qtdEstoque, tamanhosDe, type ItemEstoque } from '@/lib/estoque';

const OUTRO = 'outro';

/** Campo do "Comprei". Sugere o último tamanho comprado; "outro tamanho" abre mais um campo. */
export function CampoComprei({ i, sugestao, onComprou }: { i: ItemEstoque; sugestao?: number; onComprou: (conta: (x: ItemEstoque) => ItemEstoque, texto: string) => void }) {
  const [q, setQ] = useState(sugestao ? qtdTexto(sugestao) : '');
  const [tam, setTam] = useState(String(i.tamanho));
  const [novo, setNovo] = useState('');
  const [erro, setErro] = useState('');
  const e = embalagemDe(i.embalagem);
  const emb = i.tipo === 'embalagem';
  const un = i.unidade === 'un' ? 'unid.' : i.unidade;
  const confirmar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const n = qtdNum(q);
    if (n == null || n <= 0) return setErro('Digite uma quantidade maior que zero.');
    if (!emb) return onComprou((x) => comprei(x, n, x.tamanho, hojeISO()), `entrou ${qtdEstoque(n, i.unidade)}.`);
    if (!Number.isInteger(n)) return setErro(`Digite ${e.fem ? 'quantas' : 'quantos'} ${e.varios}, sem fração.`);
    const t = tam === OUTRO ? qtdNum(novo) : Number(tam);
    if (t == null || t <= 0) return setErro(`Diga quanto vem em cada ${e.um}.`);
    onComprou((x) => comprei(x, n, t, hojeISO()), `entrou ${n} ${n === 1 ? e.um : e.varios} de ${qtdEstoque(t, i.unidade)}.`);
  };
  return (
    <form className="est-campo" onSubmit={confirmar}>
      <input inputMode="decimal" autoFocus value={q} onChange={(ev) => { setQ(ev.target.value); setErro(''); }} aria-label={`Quanto comprou de ${i.ingrediente}`} placeholder="Quanto" />
      <span>{emb ? (qtdNum(q) === 1 ? e.um : e.varios) + ' de' : un}</span>
      {emb && (
        <select value={tam} onChange={(ev) => { setTam(ev.target.value); setErro(''); }} aria-label="Tamanho">
          {tamanhosDe(i).map((t) => <option key={t} value={t}>{qtdEstoque(t, i.unidade)}</option>)}
          <option value={OUTRO}>outro tamanho…</option>
        </select>
      )}
      {emb && tam === OUTRO && (
        <>
          <input inputMode="decimal" value={novo} onChange={(ev) => { setNovo(ev.target.value); setErro(''); }} aria-label={`Quanto vem em cada ${e.um}`} placeholder="Tamanho" />
          <span>{un}</span>
        </>
      )}
      <button className="btn primary tiny">Pôr no estoque</button>
      {erro && <p className="est-erro" role="alert">{erro}</p>}
    </form>
  );
}

/** Só aparece quando o que vai usar passa da aberta e há fechadas de mais de um tamanho. */
export function AbrirQual({ i, q, valor, onChange }: { i: ItemEstoque; q: number; valor?: number; onChange: (t: number) => void }) {
  const ts = paraAbrir(i, q);
  if (ts.length < 2) return null;
  return (
    <label className="baixa-qual">
      Abrir
      <select value={valor && ts.includes(valor) ? valor : ts[0]} onChange={(ev) => onChange(Number(ev.target.value))}>
        {ts.map((t) => <option key={t} value={t}>{embalagemDe(i.embalagem).um} de {qtdEstoque(t, i.unidade)}</option>)}
      </select>
    </label>
  );
}
