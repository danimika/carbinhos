'use client';
/* Depois do "Fiz": quanto sobrou do que usou e quais temperos estão acabando (dá para corrigir ali mesmo). */
import { useState } from 'react';
import Link from 'next/link';
import Janela from './Janela';
import { useApp } from './Provedor';
import { useUsos } from './useUsos';
import { fmt } from '@/lib/medidas';
import { acabou, NIVEIS, qtdEstoque, quaseAcabando, textoSobrou, type ItemEstoque } from '@/lib/estoque';
import { quantoTem } from '@/lib/quanto';

export type Gasto = { id: string; usado: number };
type Props = { nome: string; fator: number; gastos: Gasto[]; temperos: string[]; onFechar: () => void };

export default function Sobrou({ nome, fator, gastos, temperos, onFechar }: Props) {
  const { estoque, mexerEstoque, erro } = useApp();
  const item = (id: string) => estoque.find((x) => x.id === id);
  const usos = useUsos();
  // a mesma regra do estoque; se nenhuma receita diz quanto usa, compara com o que acabou de usar
  const quase = (i: ItemEstoque, usado: number) => {
    const q = quantoTem(i, usos.get(i.id));
    return q ? q === 'pouco' : quaseAcabando(i, usado);
  };
  const urgencia = (i?: ItemEstoque, usado = 0) => (!i ? 3 : acabou(i) ? 0 : quase(i, usado) ? 1 : 2);
  // o que acabou ou está acabando vem primeiro; a ordem não muda enquanto a janela está aberta
  const [ordem] = useState(() => ({
    gastos: [...gastos].sort((a, b) => urgencia(item(a.id), a.usado) - urgencia(item(b.id), b.usado)),
    temperos: [...temperos].sort((a, b) => urgencia(item(a)) - urgencia(item(b))),
  }));
  const [gravando, setGravando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Feito! {ordem.gastos.length ? 'Veja o que sobrou' : 'Veja os temperos'}</p>
          <h2>{nome}{fator !== 1 && ' × ' + fmt(fator)}</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        {ordem.gastos.length > 0 && (
          <ul className="sobrou">
            {ordem.gastos.map((g) => {
              const i = item(g.id);
              if (!i) return null;
              const fim = acabou(i);
              return (
                <li key={g.id}>
                  <span>
                    <b>{i.ingrediente}</b>
                    <span className="hint">Usou {qtdEstoque(g.usado, i.unidade)}</span>
                  </span>
                  <span className="sobrou-q">
                    {!fim && textoSobrou(i)}
                    {fim ? <span className="selo-fim acabou">Acabou</span> : quase(i, g.usado) && <span className="selo-fim">Quase acabando</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {ordem.temperos.length > 0 && (
          <>
            <p className="rot sobrou-rot">Sem quantidade: algum está acabando?</p>
            <ul className="sobrou">
              {ordem.temperos.map((id) => {
                const i = item(id);
                if (!i) return null;
                return (
                  <li key={id} className={'tempero' + (i.nivel === 'tenho' ? '' : ' baixo')}>
                    <b>{i.ingrediente}</b>
                    <span className="chips">
                      {NIVEIS.map((n) => (
                        <button key={n.v} type="button" className={'chip' + (i.nivel === n.v ? ' on' : '')} aria-pressed={i.nivel === n.v} disabled={gravando}
                          onClick={async () => {
                            if (i.nivel === n.v) return;
                            setGravando(true);
                            setFalhou(!(await mexerEstoque(id, 'ajuste', (x) => ({ ...x, nivel: n.v }))));
                            setGravando(false);
                          }}>
                          {n.t}
                        </button>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {falhou && <p className="est-erro" role="alert">{erro || 'Não consegui gravar. Tente de novo.'}</p>}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <Link href="/estoque" className="btn ghost" onClick={onFechar}>Abrir o estoque</Link>
          <button type="button" className="btn primary" onClick={onFechar}>Pronto</button>
        </div>
      </div>
    </Janela>
  );
}
