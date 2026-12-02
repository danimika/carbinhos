'use client';
/* Janelinha "Tem certeza?" antes de apagar. Esc ou Cancelar fecham sem fazer nada. */
import { useEffect, useRef } from 'react';

type Props = { titulo: string; mensagem?: string; botao?: string; onSim: () => void; onNao: () => void };

export default function Confirmar({ titulo, mensagem, botao = 'Apagar', onSim, onNao }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirma"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation(); // não fecha a janela de baixo
        onNao();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sheet">
        <div className="confirma-corpo">
          <h3>{titulo}</h3>
          {mensagem && <p>{mensagem}</p>}
        </div>
        <div className="confirma-botoes">
          <button type="button" className="btn ghost" onClick={onNao} autoFocus>Cancelar</button>
          <button type="button" className="btn apagar" onClick={onSim}>{botao}</button>
        </div>
      </div>
    </dialog>
  );
}
