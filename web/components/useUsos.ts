'use client';
import { useMemo } from 'react';
import { useApp } from './Provedor';
import type { ItemEstoque } from '@/lib/estoque';
import { usosDoEstoque, type UsoItem } from '@/lib/quanto';

/** Quanto as receitas usam de cada item do estoque. */
export function useUsos(): Map<string, UsoItem> {
  const { dados, medidas, estoque, trocas } = useApp();
  // só o que muda a conta: dar baixa num item não precisa ler todas as receitas de novo
  const itens = JSON.stringify(estoque.map((i) => ({ ...i, fechadas: 0, outros: [], resto: 0, nivel: 'tenho', abertaTam: null, abertaEm: null, vistoEm: null, usarAte: null, versao: 0 })));
  return useMemo(() => {
    const l = JSON.parse(itens) as ItemEstoque[];
    return dados && medidas && l.length ? usosDoEstoque(dados.receitas, l, medidas, dados.substituicoes, trocas) : new Map();
  }, [dados, medidas, itens, trocas]);
}
