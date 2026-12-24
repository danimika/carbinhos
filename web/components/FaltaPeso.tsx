'use client';
/* No topo das Conversões: medidas que as receitas usam e o site não sabe pesar. Preenche ali mesmo. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './Provedor';
import { useUsos } from './useUsos';
import { carregarDados, salvarConversao } from '@/lib/dados';
import { chaveIng, qtdNum } from '@/lib/medidas';
import { faltaPeso, type FaltaPeso as Falta } from '@/lib/quanto';

export default function FaltaPeso({ foco }: { foco?: string }) {
  const { dados, medidas: M, estoque } = useApp();
  const usos = useUsos();
  const { doEstoque, outros } = useMemo(() => (dados && M ? faltaPeso(dados.receitas, estoque, usos, M) : { doEstoque: [], outros: [] }), [dados, M, estoque, usos]);
  if (!doEstoque.length && !outros.length) return null;
  const linha = (f: Falta) => <Linha key={f.ingrediente + f.de + f.para} f={f} foco={!!foco && chaveIng(foco) === chaveIng(f.ingrediente)} />;
  return (
    <section className="falta-peso" aria-label="Falta o peso">
      <h3><span className="exclama" aria-hidden="true">!</span> Falta o peso</h3>
      <p className="hint">Sem isso não dá para descontar do estoque nem saber se tem bastante. Olhe no rótulo ou pese uma vez.</p>
      {doEstoque.length > 0 && <ul>{doEstoque.map(linha)}</ul>}
      {outros.length > 0 && (
        <details open={!doEstoque.length}>
          <summary>Outros ingredientes, fora do estoque ({outros.length})</summary>
          <ul>{outros.map(linha)}</ul>
        </details>
      )}
    </section>
  );
}

function Linha({ f, foco }: { f: Falta; foco: boolean }) {
  const { medidas: M, aplicar } = useApp();
  const [q, setQ] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!foco) return;
    // depois que a janela abre (ela põe o foco no primeiro botão)
    const t = setTimeout(() => {
      campo.current?.scrollIntoView({ block: 'center' });
      campo.current?.focus();
    });
    return () => clearTimeout(t);
  }, [foco]);
  const nome = (u: string) => (u === 'un' ? 'unidade' : M!.nomeU(u, 1));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!((qtdNum(q) ?? 0) > 0)) return setErro('Digite um número maior que zero.');
    setOcupado(true);
    setErro('');
    try {
      await salvarConversao({ ingrediente: f.ingrediente, qtd: '1', unidade: f.de, qtd_equiv: q, unidade_equiv: f.para });
      aplicar(await carregarDados()); // some da lista
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className={foco ? 'foco' : ''}>
      <span>
        <b>{f.ingrediente}</b>
        <span className="hint">em {f.receitas} {f.receitas === 1 ? 'receita' : 'receitas'}</span>
      </span>
      <form onSubmit={salvar}>
        1 {nome(f.de)} =
        <input ref={campo} inputMode="decimal" value={q} onChange={(e) => { setQ(e.target.value); setErro(''); }} aria-label={`1 ${nome(f.de)} de ${f.ingrediente}, em ${nome(f.para)}`} />
        {nome(f.para)}
        <button className="btn primary tiny" disabled={ocupado || !q.trim()}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
      </form>
      {erro && <p className="est-erro" role="alert">{erro}</p>}
    </li>
  );
}
