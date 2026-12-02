'use client';
/* Botão de apagar com ícone de lixeira; pergunta "Tem certeza?" antes. */
import { useState } from 'react';
import Confirmar from './Confirmar';

type Props = { rotulo: string; titulo: string; mensagem?: string; disabled?: boolean; onApagar: () => void };

export default function Lixeira({ rotulo, titulo, mensagem, disabled, onApagar }: Props) {
  const [perguntando, setPerguntando] = useState(false);
  return (
    <>
      <button type="button" className="lixeira" disabled={disabled} onClick={() => setPerguntando(true)} title={rotulo} aria-label={rotulo}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
        </svg>
      </button>
      {perguntando && (
        <Confirmar
          titulo={titulo}
          mensagem={mensagem}
          onNao={() => setPerguntando(false)}
          onSim={() => {
            setPerguntando(false);
            onApagar();
          }}
        />
      )}
    </>
  );
}
