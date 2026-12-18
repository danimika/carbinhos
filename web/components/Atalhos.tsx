'use client';
/* Atalhos da página inicial: uma linha de chips grudada abaixo do topo; cada um leva à sua fileira.
 * O chip da fileira que está na tela fica marcado (e rola pra ficar visível). */
import { useEffect, useRef, useState } from 'react';

export default function Atalhos({ fileiras }: { fileiras: { id: string; nome: string }[] }) {
  const [atual, setAtual] = useState('');
  const nav = useRef<HTMLElement>(null);
  const chave = fileiras.map((f) => f.id).join(',');

  useEffect(() => {
    const ids = chave.split(',');
    const medir = () => {
      const linha = (nav.current?.getBoundingClientRect().bottom ?? 0) + 40;
      let a = '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= linha) a = id;
      }
      // no fim da página a última fileira pode não chegar lá em cima: marca ela mesmo assim
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) a = ids[ids.length - 1];
      setAtual(a);
    };
    medir();
    window.addEventListener('scroll', medir, { passive: true });
    return () => window.removeEventListener('scroll', medir);
  }, [chave]);

  useEffect(() => {
    const n = nav.current;
    const b = n?.querySelector<HTMLElement>('[data-atual]');
    if (n && b) n.scrollTo({ left: b.offsetLeft - n.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
  }, [atual]);

  return (
    <nav className="atalhos" aria-label="Ir para" ref={nav}>
      {fileiras.map((f) => (
        <button
          key={f.id}
          className={'chip' + (f.id === atual ? ' on' : '')}
          data-atual={f.id === atual ? '' : undefined}
          onClick={() => document.getElementById(f.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          {f.nome}
        </button>
      ))}
    </nav>
  );
}
