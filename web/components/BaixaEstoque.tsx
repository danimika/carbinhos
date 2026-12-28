'use client';
/* Ao marcar "Fiz": quanto tem, quanto usou e quanto sobra de cada um, mais os temperos, tudo para confirmar de uma vez. */
import { Fragment, useState } from 'react';
import Janela from './Janela';
import { AbrirQual } from './Embalagens';
import { useApp } from './Provedor';
import { chaveIng, fmt, qtdNum } from '@/lib/medidas';
import { useUsos } from './useUsos';
import { hojeISO } from '@/lib/compras';
import { acabou, descontar, NIVEIS, partesDe, qtdEstoque, quaseAcabando, temSobra, textoEstoque, totalDe, type ItemEstoque, type Nivel, type Uso } from '@/lib/estoque';
import { quantoTem } from '@/lib/quanto';

export type Gasto = { id: string; qtd: number; abrir?: number };
type Props = {
  nome: string; fator: number; usos: Uso[]; temperos: string[]; // temperos: itens sem quantidade que a receita usa
  onConfirmar: (gasto: Gasto[], niveis: Record<string, Nivel>) => void; onFechar: () => void;
};

const un = (i: ItemEstoque) => (i.unidade === 'un' ? 'unid.' : i.unidade);
const texto = (q: number | null) => (q == null ? '' : String(Math.round(q * 10) / 10).replace('.', ','));

/** O que vem preenchido em cada item da opção (mais de um em "saquê seco + adoçante"). */
const quantos = (u: Uso, escolhida: string) => partesDe(u.opcoes.find((o) => o.estoque === escolhida)).map((p) => texto(p.qtd));

export default function BaixaEstoque({ nome, fator, usos, temperos, onConfirmar, onFechar }: Props) {
  const { estoque, lembrarTroca } = useApp();
  const [linhas, setLinhas] = useState(() =>
    usos.map((u) => ({ ...u, qs: quantos(u, u.escolhida), usa: !u.opcional, mexeu: false })),
  );
  const [abrir, setAbrir] = useState<Record<string, number>>({}); // item -> tamanho da embalagem que vai abrir
  const [niveis, setNiveis] = useState<Record<string, Nivel>>({}); // tempero -> o que marcou (grava junto com o Fiz)
  const [erro, setErro] = useState('');
  const receitas = useUsos();
  const item = (id: string) => estoque.find((x) => x.id === id);
  const mudar = (n: number, m: { qs?: string[]; usa?: boolean; escolhida?: string; mexeu?: boolean }) => {
    setErro('');
    setLinhas((l) => l.map((x, i) => (i === n ? { ...x, ...m } : x)));
  };
  const partes = (l: (typeof linhas)[number]) => partesDe(l.opcoes.find((x) => x.estoque === l.escolhida)).map((p, n) => ({ ...p, item: item(p.estoque), q: l.qs[n] ?? '' }));
  const descontam = (l: (typeof linhas)[number]) => (l.usa ? partes(l).filter((p) => p.item?.tipo !== 'nivel') : []);
  // o mesmo item pode servir a dois pedidos da receita: soma
  const gastos = new Map<string, number>();
  for (const p of linhas.flatMap(descontam)) gastos.set(p.estoque, (gastos.get(p.estoque) ?? 0) + (qtdNum(p.q) ?? 0));

  // escolheu um que não tem quantidade (azeite no lugar da manteiga): entra na lista dos temperos
  const semQtd = [...new Set([...linhas.filter((l) => l.usa).flatMap(partes).filter((p) => p.item?.tipo === 'nivel').map((p) => p.estoque), ...temperos])].flatMap((id) => item(id) ?? []);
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
        {linhas.flatMap(descontam).filter((p) => p.estoque === i.id).length > 1 && <span className="hint">(somando as linhas dele)</span>}
      </>
    );
  };

  const confirmar = () => {
    if (linhas.flatMap(descontam).some((p) => !((qtdNum(p.q) ?? -1) >= 0))) return setErro('Preencha a quantidade ou desmarque o que não usou.');
    // escolheu o que usa no lugar de algo que não está no estoque (adoçante): vem assim da próxima vez
    for (const l of linhas) {
      const temPedido = estoque.some((x) => chaveIng(x.ingrediente) === chaveIng(l.pedido));
      if (l.usa && l.mexeu && !temPedido) lembrarTroca(l.pedido, l.opcoes.find((x) => x.estoque === l.escolhida)?.nome ?? item(l.escolhida)?.ingrediente ?? null);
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
            const ps = partes(l);
            const conjunto = l.opcoes.find((x) => x.estoque === l.escolhida)?.nome;
            const [o, i] = conjunto ? [] : [ps[0], ps[0]?.item];
            const proprio = l.opcoes.some((x) => chaveIng(item(x.estoque)?.ingrediente ?? '') === chaveIng(l.pedido));
            return (
              <li key={l.pedido} className={l.usa ? '' : 'nao-usa'}>
                <label className="baixa-ing">
                  <input type="checkbox" checked={l.usa} onChange={(e) => mudar(n, { usa: e.target.checked })} />
                  <span>
                    <b>{l.pedido}</b>
                    {l.opcional && <span className="selo-opc">opcional</span>}
                    <span className="hint">
                      {conjunto ? `No lugar: ${conjunto}` : o ? `${i && chaveIng(i.ingrediente) !== chaveIng(l.pedido) ? `De ${i.ingrediente}` : 'Na receita'}: ${o.receita.join(' + ') || 'sem quantidade'}` : 'Não desconta nada'}{i?.tipo === 'nivel' && ` · ${textoEstoque(i)}`}
                    </span>
                  </span>
                </label>
                {ps.map((p, x) => p.item && (p.item.tipo !== 'nivel' || conjunto) && (
                  <Fragment key={p.estoque}>
                    {conjunto && (
                      <span className="baixa-parte">
                        {p.item.ingrediente}
                        <span className="hint">{chaveIng(p.item.ingrediente) !== chaveIng(p.pedido!) ? `Para ${p.pedido}` : 'Na receita'}: {p.receita.join(' + ') || 'sem quantidade'}{p.item.tipo === 'nivel' && ` · ${textoEstoque(p.item)}`}</span>
                      </span>
                    )}
                    {p.item.tipo !== 'nivel' && (
                      <>
                        <span className="baixa-q">
                          <input inputMode="decimal" value={p.q} disabled={!l.usa} onChange={(e) => mudar(n, { qs: ps.map((y, z) => (z === x ? e.target.value : y.q)) })} aria-label={`Quanto usou de ${p.item.ingrediente}`} />
                          {un(p.item)}
                        </span>
                        <p className="baixa-conta">{conta(p.item)}</p>
                      </>
                    )}
                  </Fragment>
                ))}
                {(l.opcoes.length > 1 || !proprio) && (
                  <label className="baixa-qual">
                    Usei
                    <select value={l.escolhida} disabled={!l.usa} onChange={(e) => {
                      mudar(n, { escolhida: e.target.value, qs: quantos(l, e.target.value), mexeu: true });
                    }}>
                      {l.opcoes.map((x) => {
                        if (x.nome) return <option key={x.estoque} value={x.estoque}>{x.nome}</option>;
                        const y = item(x.estoque)!;
                        return <option key={x.estoque} value={x.estoque}>{y.ingrediente}{y.tipo === 'nivel' ? ' (não desconta)' : acabou(y) ? ' (acabou)' : ''}</option>;
                      })}
                      <option value="">{proprio ? 'outro, fora do estoque' : `${l.pedido}, fora do estoque`}</option>
                    </select>
                  </label>
                )}
                {descontam(l).map(({ item: y, ...p }) => {
                  if (!y) return null;
                  const falta = (gastos.get(y.id) ?? 0) - totalDe(y);
                  const de = conjunto ? y.ingrediente + ': ' : '';
                  return (
                    <Fragment key={p.estoque}>
                      <AbrirQual i={y} q={gastos.get(y.id) ?? 0} valor={abrir[y.id]} onChange={(t) => setAbrir({ ...abrir, [y.id]: t })} />
                      {p.incompleto && <p className="baixa-nota">{de}{p.receita.length ? `Não sei converter ${p.receita.join(' + ')} para ${un(y)}.` : 'A receita não diz quanto.'} Confira a quantidade.</p>}
                      {falta > 0 && <p className="baixa-nota">{de}Faltam {qtdEstoque(falta, y.unidade)} no estoque.</p>}
                    </Fragment>
                  );
                })}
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
