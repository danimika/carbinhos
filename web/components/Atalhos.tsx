'use client';
/* Atalhos da página inicial: botões iguais (ícone + nome curto) grudados abaixo do topo; cada um leva à sua fileira.
 * O da fileira que está na tela fica marcado (e rola pra ficar visível). */
import { useEffect, useRef, useState } from 'react';
import { Icone, type NomeIcone } from './Icone';
import { norm } from '@/lib/texto';

// ícone e nome curto pela palavra-chave do nome da categoria (categoria nova cai nos talheres, com o nome inteiro)
const POR_NOME: [RegExp, NomeIcone, string?][] = [
  [/^ultimas/, 'novas', 'Últimas'],
  [/favorit/, 'coracao', 'Favoritas'],
  [/destaque/, 'estrela'],
  [/bovin/, 'carne', 'Bovina'],
  [/porco|suin/, 'porco', 'Porco e +'],
  [/peix|fruto/, 'peixe', 'Peixes'],
  [/^aves|frango/, 'ovo'],
  [/massa|pizza/, 'pizza', 'Massas'],
  [/acompanh|salada/, 'salada', 'Acomp.'],
  [/molho/, 'garrafa'],
  [/doce|sobremesa/, 'bolo'],
  [/lanche|pao|paes/, 'pao'],
  [/^base/, 'chapeu'],
  [/sem categoria/, 'pontos', 'Outras'],
  [/carne/, 'carne'],
];
function visual(nome: string): { ico: NomeIcone; curto: string } {
  const n = norm(nome);
  for (const [re, ico, curto] of POR_NOME) if (re.test(n)) return { ico, curto: curto ?? nome };
  return { ico: 'talheres', curto: nome };
}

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
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) a = ids[ids.length - 1];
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
      {fileiras.map((f) => {
        const v = visual(f.nome);
        return (
          <button
            key={f.id}
            className={'atalho' + (f.id === atual ? ' on' : '')}
            data-atual={f.id === atual ? '' : undefined}
            title={f.nome}
            aria-label={f.nome}
            onClick={() => document.getElementById(f.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <Icone nome={v.ico} tam={20} />
            <span>{v.curto}</span>
          </button>
        );
      })}
    </nav>
  );
}
