'use client';
/*
 * Janelinha da receita: "+ Planejar" (quanto e em que dia, ou sem dia) ou "✓ Fiz" (quanto e quando).
 */
import { useState } from 'react';
import Janela from './Janela';
import { useApp } from './Provedor';
import { fmt } from '@/lib/medidas';
import { hojeISO, nomeDia, somarDias } from '@/lib/compras';
import type { Trocas } from '@/lib/estoque';
import type { Receita } from '@/lib/tipos';

const FATORES = [0.5, 1, 1.5, 2, 3];

export default function PlanejarJanela({ receita, modo, fatorInicial = 1, trocas, onFechar }: { receita: Receita; modo: 'planejar' | 'fiz'; fatorInicial?: number; trocas?: Trocas; onFechar: () => void }) {
  const { planejar, fiz } = useApp();
  const hoje = hojeISO();
  const [fator, setFator] = useState(FATORES.includes(fatorInicial) ? fatorInicial : 1);
  const [dia, setDia] = useState<string | null>(modo === 'fiz' ? hoje : null);
  const proximos = modo === 'fiz' ? [somarDias(hoje, -2), somarDias(hoje, -1), hoje] : Array.from({ length: 7 }, (_, i) => somarDias(hoje, i));
  const rotulo = (d: string) => (d === hoje ? 'Hoje' : d === somarDias(hoje, 1) ? 'Amanhã' : d === somarDias(hoje, -1) ? 'Ontem' : nomeDia(d));

  function confirmar() {
    if (modo === 'fiz') fiz(receita.id, fator, dia || hoje, undefined, trocas);
    else planejar(receita.id, fator, dia);
    onFechar();
  }

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">{modo === 'fiz' ? 'Marcar como feito' : 'Planejar'}</p>
          <h2>{receita.nome}</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <div className="campo-plano">
          <span className="rot">Quanto</span>
          <div className="chips">
            {FATORES.map((f) => (
              <button key={f} type="button" className={'chip' + (fator === f ? ' on' : '')} onClick={() => setFator(f)}>
                × {fmt(f)}
              </button>
            ))}
          </div>
        </div>
        <div className="campo-plano">
          <span className="rot">{modo === 'fiz' ? 'Quando' : 'Dia'}</span>
          <div className="chips">
            {modo === 'planejar' && (
              <button type="button" className={'chip' + (dia == null ? ' on' : '')} onClick={() => setDia(null)}>
                Sem dia
              </button>
            )}
            {proximos.map((d) => (
              <button key={d} type="button" className={'chip' + (dia === d ? ' on' : '')} onClick={() => setDia(d)}>
                {rotulo(d)}
              </button>
            ))}
            <input
              type="date"
              className="chip data"
              aria-label="Outro dia"
              value={dia && !proximos.includes(dia) ? dia : ''}
              max={modo === 'fiz' ? hoje : undefined}
              onChange={(e) => setDia(e.target.value || (modo === 'fiz' ? hoje : null))}
            />
          </div>
        </div>
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={onFechar}>Cancelar</button>
          <button type="button" className="btn primary" onClick={confirmar}>
            {modo === 'fiz' ? 'Marcar como feito' : 'Pôr no planejamento'}
          </button>
        </div>
      </div>
    </Janela>
  );
}
