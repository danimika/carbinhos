'use client';
/* Botão de apagar com ícone de lixeira. Primeiro toque arma (fica vermelho), o segundo apaga. */
export default function Lixeira({ armado, onClick, disabled, rotulo, confirmar }: {
  armado: boolean; onClick: () => void; disabled?: boolean; rotulo: string; confirmar: string;
}) {
  const texto = armado ? confirmar : rotulo;
  return (
    <button type="button" className={'lixeira' + (armado ? ' armado' : '')} disabled={disabled} onClick={onClick} title={texto} aria-label={texto}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
      </svg>
      {armado && <span>?</span>}
    </button>
  );
}
