'use client';
/* Faixa no pé da tela depois de mexer no estoque, com "Desfazer" (um toque errado não perde a conta). */
import { Icone } from './Icone';
import { useApp } from './Provedor';
import type { ItemEstoque } from '@/lib/estoque';

export type AvisoEstoque = { texto: string; antes: ItemEstoque };

export default function AvisoDesfazer({ aviso, onFechar }: { aviso: AvisoEstoque; onFechar: () => void }) {
  const { mexerEstoque } = useApp();
  const desfazer = () => {
    const { id, tamanho, fechadas, outros, abertaTam, resto, abertaEm, vistoEm, usarAte, nivel } = aviso.antes;
    mexerEstoque(id, 'ajuste', (x) => ({ ...x, tamanho, fechadas, outros, abertaTam, resto, abertaEm, vistoEm, usarAte, nivel }));
    onFechar();
  };
  return (
    <div className="est-aviso nao-imprimir" role="status">
      <span>{aviso.texto}</span>
      <button onClick={desfazer}>Desfazer</button>
      <button onClick={onFechar} aria-label="Fechar aviso"><Icone nome="fechar" tam={16} /></button>
    </div>
  );
}
