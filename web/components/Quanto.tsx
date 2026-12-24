'use client';
/* No cartão do estoque: barrinha de bastante, mais ou menos ou pouco; tocando, mostra de onde saiu a conta. */
import { useState } from 'react';
import Link from 'next/link';
import { Icone } from './Icone';
import { useApp } from './Provedor';
import { qtdEstoque, type ItemEstoque } from '@/lib/estoque';
import { medidaDe, paraQuantas, porTipo, QUANTOS, quantoTem, type UsoItem } from '@/lib/quanto';

export default function Quanto({ i, uso }: { i: ItemEstoque; uso?: UsoItem }) {
  const { abrirConversoes } = useApp();
  const [aberto, setAberto] = useState(false);
  const q = quantoTem(i, uso);
  const falta = !!uso && Object.keys(uso.sem).length > 0;
  const maior = uso?.usos.at(-1);
  if (!q && !falta) return null;
  return (
    <div className="quanto">
      {q && uso && maior && (
        <>
          <button type="button" className={'quanto-linha ' + q} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
            <span className="quanto-barra" aria-hidden="true"><i /><i /><i /></span>
            <span><b>{QUANTOS[q]}</b>: {paraQuantas(i, uso.usos)}</span>
            <Icone nome="chevron" tam={14} />
          </button>
          {aberto && (
            <div className="quanto-det">
              <p>A maioria das receitas usa até {qtdEstoque(medidaDe(uso.usos), i.unidade)}.</p>
              {porTipo(i, uso.usos).map((t, _, l) => l.length > 1 && (
                <p key={t.tipo}>{t.tipo}: até {t.medida}, {t.vezes > 20 ? 'dá para mais de 20' : t.vezes ? `dá para ${t.vezes}` : 'não dá'}</p>
              ))}
              {uso.usos.length > 1 && <p>A que mais usa: <Link href={'/r/' + maior.receita}>{maior.nome}</Link>, {qtdEstoque(maior.q, i.unidade)}</p>}
            </div>
          )}
        </>
      )}
      {falta && (
        <button type="button" className="quanto-falta" onClick={() => abrirConversoes(i.ingrediente)}>
          <span className="exclama" aria-hidden="true">!</span> {q ? 'Falta o peso em algumas receitas' : 'Falta o peso'}
        </button>
      )}
    </div>
  );
}
