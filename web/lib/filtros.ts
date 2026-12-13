/* Ingredientes de uma receita para o filtro da lista (inclui as alternativas "ou …"). */
import { norm } from './texto';
import type { Receita } from './tipos';

export function ingsDe(r: Receita): Set<string> {
  const s = new Set<string>();
  for (const g of r.grupos)
    for (const i of g.itens)
      for (const n of [i.ingrediente, ...(i.alternativas ?? []).map((a) => a.ingrediente)]) {
        const k = norm(n || '').trim();
        if (k) s.add(k);
      }
  return s;
}

/** O nome como aparece na receita, para mostrar na lista de opções. */
export function nomeIng(r: Receita, k: string): string {
  for (const g of r.grupos)
    for (const i of g.itens)
      for (const n of [i.ingrediente, ...(i.alternativas ?? []).map((a) => a.ingrediente)])
        if (norm(n || '').trim() === k) return n.trim();
  return k;
}
