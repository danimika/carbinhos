'use client';
/* Janela por cima da tela (como no Verticais), com <dialog> nativo. */
import { useEffect, useRef } from 'react';

type Props = {
  onFechar: () => void;
  bloquearEsc?: boolean; // no formulário, Esc não fecha (para não perder o que foi digitado)
  larga?: boolean; // formulário de receita: mais espaço para as linhas de ingredientes
  children: React.ReactNode;
};

export default function Janela({ onFechar, bloquearEsc, larga, children }: Props) {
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
      className={larga ? 'larga' : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!bloquearEsc) onFechar();
      }}
    >
      <div className="sheet">{children}</div>
    </dialog>
  );
}
