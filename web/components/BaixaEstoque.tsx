'use client';
/* Ao marcar "Fiz": mostra o que vai sair do estoque, para confirmar com um toque ou corrigir. */
import { useState } from 'react';
import Janela from './Janela';
import { useApp } from './Provedor';
import { fmt, qtdNum } from '@/lib/medidas';
import { qtdEstoque, textoEstoque, totalDe, type Uso } from '@/lib/estoque';

type Props = { nome: string; fator: number; usos: Uso[]; onConfirmar: (gasto: { id: string; qtd: number }[]) => void; onFechar: () => void };

const texto = (q: number | null) => (q == null ? '' : String(Math.round(q * 10) / 10).replace('.', ','));

export default function BaixaEstoque({ nome, fator, usos, onConfirmar, onFechar }: Props) {
  const { estoque } = useApp();
  const [linhas, setLinhas] = useState(() => usos.map((u) => ({ ...u, q: texto(u.qtd), usa: !u.opcional })));
  const [erro, setErro] = useState('');
  const mudar = (n: number, m: { q?: string; usa?: boolean }) => {
    setErro('');
    setLinhas((l) => l.map((x, i) => (i === n ? { ...x, ...m } : x)));
  };
  const confirmar = () => {
    const gasto: { id: string; qtd: number }[] = [];
    for (const l of linhas) {
      if (!l.usa) continue;
      const q = qtdNum(l.q);
      if (q == null || q < 0) return setErro('Preencha a quantidade ou desmarque o que não usou.');
      if (q > 0) gasto.push({ id: l.estoque, qtd: q });
    }
    onConfirmar(gasto);
  };

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Vai sair do estoque</p>
          <h2>{nome}{fator !== 1 && ' × ' + fmt(fator)}</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <ul className="baixa">
          {linhas.map((l, n) => {
            const i = estoque.find((x) => x.id === l.estoque);
            if (!i) return null;
            const falta = (qtdNum(l.q) ?? 0) - totalDe(i);
            return (
              <li key={l.estoque} className={l.usa ? '' : 'nao-usa'}>
                <label className="baixa-ing">
                  <input type="checkbox" checked={l.usa} onChange={(e) => mudar(n, { usa: e.target.checked })} />
                  <span>
                    <b>{i.ingrediente}</b>
                    {l.opcional && <span className="selo-opc">opcional</span>}
                    {l.noLugarDe && <span className="obs"> no lugar de {l.noLugarDe}</span>}
                    <span className="hint">Na receita: {l.receita.join(' + ') || 'sem quantidade'} · Tem: {textoEstoque(i)}</span>
                  </span>
                </label>
                <span className="baixa-q">
                  <input inputMode="decimal" value={l.q} disabled={!l.usa} onChange={(e) => mudar(n, { q: e.target.value })} aria-label={`Quanto usou de ${i.ingrediente}`} />
                  {i.unidade === 'un' ? 'unid.' : i.unidade}
                </span>
                {l.usa && l.incompleto && <p className="baixa-nota">Não sei converter {l.receita.join(' + ')} para {i.unidade === 'un' ? 'unidades' : i.unidade}. Confira a quantidade.</p>}
                {l.usa && falta > 0 && <p className="baixa-nota">Faltam {qtdEstoque(falta, i.unidade)} no estoque: vai ficar zerado.</p>}
              </li>
            );
          })}
        </ul>
        {erro && <p className="est-erro" role="alert">{erro}</p>}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={() => onConfirmar([])}>Fiz, sem descontar</button>
          <button type="button" className="btn primary" onClick={confirmar}>Fiz e descontar</button>
        </div>
      </div>
    </Janela>
  );
}
