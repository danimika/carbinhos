'use client';
/* Ao marcar "Fiz": quanto tem, quanto usou e quanto sobra de cada um, mais os temperos, tudo para confirmar de uma vez. */
import { useState } from 'react';
import Janela from './Janela';
import { AbrirQual } from './Embalagens';
import { useApp } from './Provedor';
import { chaveIng, fmt, qtdNum } from '@/lib/medidas';
import { useUsos } from './useUsos';
import { hojeISO } from '@/lib/compras';
import { acabou, descontar, NIVEIS, qtdEstoque, quaseAcabando, temSobra, textoEstoque, totalDe, type ItemEstoque, type Nivel, type Uso } from '@/lib/estoque';
import { quantoTem } from '@/lib/quanto';

export type Gasto = { id: string; qtd: number; abrir?: number };
type Props = {
  nome: string; fator: number; usos: Uso[]; temperos: string[]; // temperos: itens sem quantidade que a receita usa
  onConfirmar: (gasto: Gasto[], niveis: Record<string, Nivel>) => void; onFechar: () => void;
};

const texto = (q: number | null) => (q == null ? '' : String(Math.round(q * 10) / 10).replace('.', ','));

export default function BaixaEstoque({ nome, fator, usos, temperos, onConfirmar, onFechar }: Props) {
  const { estoque, lembrarTroca } = useApp();
  const [linhas, setLinhas] = useState(() =>
    usos.map((u) => ({ ...u, q: texto(u.opcoes.find((o) => o.estoque === u.escolhida)?.qtd ?? null), usa: !u.opcional, mexeu: false })),
  );
  const [abrir, setAbrir] = useState<Record<string, number>>({}); // item -> tamanho da embalagem que vai abrir
  const [niveis, setNiveis] = useState<Record<string, Nivel>>({}); // tempero -> o que marcou (grava junto com o Fiz)
  const [erro, setErro] = useState('');
  const receitas = useUsos();
  const item = (id: string) => estoque.find((x) => x.id === id);
  const mudar = (n: number, m: { q?: string; usa?: boolean; escolhida?: string; mexeu?: boolean }) => {
    setErro('');
    setLinhas((l) => l.map((x, i) => (i === n ? { ...x, ...m } : x)));
  };
  const desconta = (l: (typeof linhas)[number]) => l.usa && !!l.escolhida && item(l.escolhida)?.tipo !== 'nivel';
  // o mesmo item pode servir a dois pedidos da receita: soma
  const gastos = new Map<string, number>();
  for (const l of linhas) if (desconta(l)) gastos.set(l.escolhida, (gastos.get(l.escolhida) ?? 0) + (qtdNum(l.q) ?? 0));

  // escolheu um que não tem quantidade (azeite no lugar da manteiga): entra na lista dos temperos
  const semQtd = [...new Set([...linhas.filter((l) => l.usa && item(l.escolhida)?.tipo === 'nivel').map((l) => l.escolhida), ...temperos])].flatMap((id) => item(id) ?? []);
  const niveisNovos = () => Object.fromEntries(semQtd.filter((i) => niveis[i.id] && niveis[i.id] !== i.nivel).map((i) => [i.id, niveis[i.id]]));

  // a mesma regra do estoque; se nenhuma receita diz quanto usa, compara com o que vai sair agora
  const quase = (depois: ItemEstoque, usado: number) => {
    const q = quantoTem(depois, receitas.get(depois.id));
    return q ? q === 'pouco' : quaseAcabando(depois, usado);
  };
  const conta = (i: ItemEstoque) => {
    const usado = gastos.get(i.id) ?? 0;
    if (acabou(i)) return <span className="selo-fim acabou">Acabou</span>;
    if (!(usado > 0)) return <span>Tem {temSobra(i, i)[0]}</span>;
    const depois = descontar(i, usado, hojeISO(), abrir[i.id]).item;
    const [tem, sobra] = temSobra(i, depois);
    return (
      <>
        <span>Tem {tem}</span> <span><span aria-hidden="true">→ </span>{acabou(depois) ? <span className="selo-fim acabou">Vai acabar</span> : <>sobra <b>{sobra}</b></>}</span>
        {!acabou(depois) && quase(depois, usado) && <span className="selo-fim">Quase acabando</span>}
        {linhas.filter((l) => desconta(l) && l.escolhida === i.id).length > 1 && <span className="hint">(somando as linhas dele)</span>}
      </>
    );
  };

  const confirmar = () => {
    if (linhas.some((l) => desconta(l) && !((qtdNum(l.q) ?? -1) >= 0))) return setErro('Preencha a quantidade ou desmarque o que não usou.');
    // escolheu o que usa no lugar de algo que não está no estoque (adoçante): vem assim da próxima vez
    for (const l of linhas) {
      const temPedido = estoque.some((x) => chaveIng(x.ingrediente) === chaveIng(l.pedido));
      if (l.usa && l.mexeu && !temPedido) lembrarTroca(l.pedido, item(l.escolhida)?.ingrediente ?? null);
    }
    onConfirmar([...gastos].filter(([, qtd]) => qtd > 0).map(([id, qtd]) => ({ id, qtd, abrir: abrir[id] })), niveisNovos());
  };

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">{linhas.length ? 'O que usou do estoque' : 'Algum está acabando?'}</p>
          <h2>{nome}{fator !== 1 && ' × ' + fmt(fator)}</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        {linhas.length > 0 && <ul className="baixa">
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
                      {o ? `${i && chaveIng(i.ingrediente) !== chaveIng(l.pedido) ? `De ${i.ingrediente}` : 'Na receita'}: ${o.receita.join(' + ') || 'sem quantidade'}` : 'Não desconta nada'}{i?.tipo === 'nivel' && ` · ${textoEstoque(i)}`}
                    </span>
                  </span>
                </label>
                {i && i.tipo !== 'nivel' && (
                  <span className="baixa-q">
                    <input inputMode="decimal" value={l.q} disabled={!l.usa} onChange={(e) => mudar(n, { q: e.target.value })} aria-label={`Quanto usou de ${i.ingrediente}`} />
                    {un}
                  </span>
                )}
                {i && i.tipo !== 'nivel' && <p className="baixa-conta">{conta(i)}</p>}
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
                {desconta(l) && i && falta > 0 && <p className="baixa-nota">Faltam {qtdEstoque(falta, i.unidade)} no estoque.</p>}
              </li>
            );
          })}
        </ul>}
        {semQtd.length > 0 && (
          <>
            {linhas.length > 0 && <p className="rot temperos-rot">Sem quantidade: algum está acabando?</p>}
            <ul className="temperos">
              {semQtd.map((i) => {
                const v = niveis[i.id] ?? i.nivel;
                return (
                  <li key={i.id} className={v === 'tenho' ? '' : 'baixo'}>
                    <b>{i.ingrediente}</b>
                    <span className="chips" role="group" aria-label={i.ingrediente}>
                      {NIVEIS.map((n) => <button key={n.v} type="button" className={'chip' + (v === n.v ? ' on' : '')} aria-pressed={v === n.v} onClick={() => setNiveis({ ...niveis, [i.id]: n.v })}>{n.t}</button>)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {erro && <p className="est-erro" role="alert">{erro}</p>}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          {linhas.length > 0 && <button type="button" className="btn ghost" onClick={() => onConfirmar([], niveisNovos())}>Fiz, sem descontar</button>}
          <button type="button" className="btn primary" onClick={confirmar}>{linhas.length ? 'Fiz e descontar' : 'Fiz'}</button>
        </div>
      </div>
    </Janela>
  );
}
