'use client';
/* Uma fileira rolável de receitas (estilo streaming), com título, contagem e "Ver todas". */
import { Icone } from './Icone';
import { useEffect, useRef, useState } from 'react';
import Card from './Card';
import type { Receita } from '@/lib/tipos';

export default function Carrossel({ id, titulo, receitas, verTodas, conta = true }: { id?: string; titulo: string; receitas: Receita[]; verTodas: () => void; conta?: boolean }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [pontas, setPontas] = useState({ ini: true, fim: true });

  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const medir = () => setPontas({ ini: el.scrollLeft < 4, fim: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    medir();
    el.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      el.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, [receitas.length]);

  const rolar = (dir: number) => {
    const el = trilho.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  return (
    <section className="fileira" id={id}>
      <div className="fileira-top">
        <h2>
          {titulo} {conta && <span className="conta">{receitas.length}</span>}
        </h2>
        <button className="ver-todas" onClick={verTodas}>Ver todas <Icone nome="seguir" tam={15} /></button>
      </div>
      <div className="trilho-caixa">
        {!pontas.ini && (
          <button className="seta esq" onClick={() => rolar(-1)} aria-label="Anteriores">‹</button>
        )}
        <div className="trilho" ref={trilho}>
          {receitas.map((r) => (
            <Card key={r.id} r={r} />
          ))}
        </div>
        {!pontas.fim && (
          <button className="seta dir" onClick={() => rolar(1)} aria-label="Próximas">›</button>
        )}
      </div>
    </section>
  );
}
