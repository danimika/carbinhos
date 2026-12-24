'use client';
/* Ao marcar "Fiz": mostra o que vai sair do estoque, para confirmar com um toque ou corrigir. */
import { useState } from 'react';
import Janela from './Janela';
import { AbrirQual } from './Embalagens';
import { useApp } from './Provedor';
import { chaveIng, fmt, qtdNum } from '@/lib/medidas';
import { acabou, qtdEstoque, textoEstoque, totalDe, type Uso } from '@/lib/estoque';

type Props = { nome: string; fator: number; usos: Uso[]; onConfirmar: (gasto: { id: string; qtd: number; abrir?: number }[], temperos: string[]) => void; onFechar: () => void };

const texto = (q: number | null) => (q == null ? '' : String(Math.round(q * 10) / 10).replace('.', ','));

export default function BaixaEstoque({ nome, fator, usos, onConfirmar, onFechar }: Props) {
  const { estoque, lembrarTroca } = useApp();
  const [linhas, setLinhas] = useState(() =>
    usos.map((u) => ({ ...u, q: texto(u.opcoes.find((o) => o.estoque === u.escolhida)?.qtd ?? null), usa: !u.opcional, mexeu: false })),
  );
  const [abrir, setAbrir] = useState<Record<string, number>>({}); // item -> tamanho da embalagem que vai abrir
  const [erro, setErro] = useState('');
  const item = (id: string) => estoque.find((x) => x.id === id);
  const mudar = (n: number, m: { q?: string; usa?: boolean; escolhida?: string; mexeu?: boolean }) => {
    setErro('');
    setLinhas((l) => l.map((x, i) => (i === n ? { ...x, ...m } : x)));
  };
  const desconta = (l: (typeof linhas)[number]) => l.usa && !!l.escolhida && item(l.escolhida)?.tipo !== 'nivel';
  // o mesmo item pode servir a dois pedidos da receita: soma
  const gastos = new Map<string, number>();
  for (const l of linhas) if (desconta(l)) gastos.set(l.escolhida, (gastos.get(l.escolhida) ?? 0) + (qtdNum(l.q) ?? 0));

  // escolheu um que não tem quantidade (azeite no lugar da manteiga): entra no aviso dos temperos
  const semQtd = linhas.filter((l) => l.usa && item(l.escolhida)?.tipo === 'nivel').map((l) => l.escolhida);

  const confirmar = () => {
    if (linhas.some((l) => desconta(l) && !((qtdNum(l.q) ?? -1) >= 0))) return setErro('Preencha a quantidade ou desmarque o que não usou.');
    // escolheu o que usa no lugar de algo que não está no estoque (adoçante): vem assim da próxima vez
    for (const l of linhas) {
      const temPedido = estoque.some((x) => chaveIng(x.ingrediente) === chaveIng(l.pedido));
      if (l.usa && l.mexeu && !temPedido) lembrarTroca(l.pedido, item(l.escolhida)?.ingrediente ?? null);
    }
    onConfirmar([...gastos].filter(([, qtd]) => qtd > 0).map(([id, qtd]) => ({ id, qtd, abrir: abrir[id] })), semQtd);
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
            const i = item(l.escolhida);
            const o = l.opcoes.find((x) => x.estoque === l.escolhida);
            const un = i?.unidade === 'un' ? 'unid.' : i?.unidade;
            const proprio = l.opcoes.some((x) => chaveIng(item(x.estoque)?.ingrediente ?? '') === chaveIng(l.pedido));
            const falta = i ? (gastos.get(i.id) ?? 0) - totalDe(i) : 0;
            return (
              <li key={l.pedido} className={l.usa ? '' : 'nao-usa'}>
                <label className="baixa-ing">
                  <input type="checkbox" checked={l.usa} onChange={(e) => mudar(n, { usa: e.target.checked })} />
                  <span>
                    <b>{l.pedido}</b>
                    {l.opcional && <span className="selo-opc">opcional</span>}
                    <span className="hint">
                      {o ? `${i && chaveIng(i.ingrediente) !== chaveIng(l.pedido) ? `De ${i.ingrediente}` : 'Na receita'}: ${o.receita.join(' + ') || 'sem quantidade'}` : 'Não desconta nada'}{i && ` · Tem: ${textoEstoque(i)}`}
                    </span>
                  </span>
                </label>
                {i && i.tipo !== 'nivel' && (
                  <span className="baixa-q">
                    <input inputMode="decimal" value={l.q} disabled={!l.usa} onChange={(e) => mudar(n, { q: e.target.value })} aria-label={`Quanto usou de ${i.ingrediente}`} />
                    {un}
                  </span>
                )}
                {(l.opcoes.length > 1 || !proprio) && (
                  <label className="baixa-qual">
                    Usei
                    <select value={l.escolhida} disabled={!l.usa} onChange={(e) => {
                      const nova = l.opcoes.find((x) => x.estoque === e.target.value);
                      mudar(n, { escolhida: e.target.value, q: texto(nova?.qtd ?? null), mexeu: true });
                    }}>
                      {l.opcoes.map((x) => {
                        const y = item(x.estoque)!;
                        return <option key={x.estoque} value={x.estoque}>{y.ingrediente}{y.tipo === 'nivel' ? ' (não desconta)' : acabou(y) ? ' (acabou)' : ''}</option>;
                      })}
                      <option value="">{proprio ? 'outro, fora do estoque' : `${l.pedido}, fora do estoque`}</option>
                    </select>
                  </label>
                )}
                {desconta(l) && i && <AbrirQual i={i} q={gastos.get(i.id) ?? 0} valor={abrir[i.id]} onChange={(t) => setAbrir({ ...abrir, [i.id]: t })} />}
                {desconta(l) && o?.incompleto && <p className="baixa-nota">{o.receita.length ? `Não sei converter ${o.receita.join(' + ')} para ${un}.` : 'A receita não diz quanto.'} Confira a quantidade.</p>}
                {desconta(l) && i && falta > 0 && <p className="baixa-nota">Faltam {qtdEstoque(falta, i.unidade)} no estoque: vai ficar zerado.</p>}
              </li>
            );
          })}
        </ul>
        {erro && <p className="est-erro" role="alert">{erro}</p>}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={() => onConfirmar([], semQtd)}>Fiz, sem descontar</button>
          <button type="button" className="btn primary" onClick={confirmar}>Fiz e descontar</button>
        </div>
      </div>
    </Janela>
  );
}
