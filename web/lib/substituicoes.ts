/*
 * Substituições entre ingredientes diferentes: "1 colher de chá de adoçante = ⅜ colher de chá de Truvia Original",
 * "1 dente de alho = ⅛ colher de chá de alho em pó". Cada linha liga dois ingredientes nos dois sentidos, e as ligações
 * se encadeiam (Truvia -> adoçante -> monk fruit). A unidade da receita pode ser outra (¼ xícara de adoçante),
 * desde que dê para converter (volume com volume, ou pelas conversões cadastradas).
 * As de um sentido só (so_ida) são os genéricos: "gordura" pode ser azeite, manteiga ou banha, e não o contrário.
 */
import { casaIng, chaveIng, qtdNum, type Medidas } from './medidas.ts';
import type { Item, Substituicao } from './tipos.ts';

type Lado = { ing: string; qtd: number; unidade: string };
export type Substituto = { ingrediente: string; q: number | null; unidade: string; obs: string; serve?: boolean; igual?: boolean }; // serve: o pedido é genérico; igual: na mesma quantidade

/** Quanto o nome do lado combina com o ingrediente da receita: 2 igual, 1 contido ("alho" em "alho picado"), 0 não. */
function nota(lado: string, ing: string): number {
  if (chaveIng(lado) === chaveIng(ing)) return 2;
  return casaIng(lado, ing) ? 1 : 0;
}

/**
 * Ingredientes que podem entrar no lugar deste, já na quantidade da receita (vezes o fator da porção).
 * Sem quantidade (a gosto), devolve a proporção da própria substituição (q = null não acontece: usa a da linha).
 */
export function substitutos(it: Item, fator: number, subs: Substituicao[], M: Medidas): { base: Lado | null; lista: Substituto[] } {
  if (!subs.length || !it.ingrediente) return { base: null, lista: [] };
  // de que lado de cada linha este ingrediente está ("alho em pó" é o lado B de "alho = alho em pó", não o A)
  const arestas: { de: Lado; para: Lado; obs: string; serve: boolean }[] = [];
  for (const s of subs) {
    const a: Lado = { ing: s.ingrediente, qtd: Number(s.qtd), unidade: s.unidade };
    const b: Lado = { ing: s.ingrediente_equiv, qtd: Number(s.qtd_equiv), unidade: s.unidade_equiv };
    // a observação descreve o primeiro ingrediente ("fresco, ralado"): aparece quando ele é a opção sugerida
    arestas.push({ de: a, para: b, obs: '', serve: !!s.so_ida });
    if (!s.so_ida) arestas.push({ de: b, para: a, obs: s.obs ?? '', serve: false });
  }
  let inicio: Lado | null = null;
  let melhor = 0;
  for (const { de, serve } of arestas) {
    const n = nota(de.ing, it.ingrediente);
    if (serve && n < 2) continue; // "gordura de bacon" não é o genérico "gordura"
    if (n > melhor || (n === melhor && n > 0 && inicio && chaveIng(de.ing).length > chaveIng(inicio.ing).length)) {
      melhor = n;
      inicio = de;
    }
  }
  if (!inicio) return { base: null, lista: [] };

  // quantidade de partida: a da receita; sem número, a da própria linha (mostra a proporção)
  const q0 = qtdNum(it.qtd);
  const partida: Lado = q0 != null && it.unidade ? { ing: inicio.ing, qtd: q0 * fator, unidade: it.unidade } : inicio;
  const base = q0 != null && it.unidade ? null : inicio;

  const visto = new Set([chaveIng(inicio.ing)]);
  const fila: (Lado & { serve?: boolean; igual?: boolean })[] = [{ ...partida, igual: true }];
  const lista: Substituto[] = [];
  while (fila.length) {
    const at = fila.shift()!;
    for (const { de, para, obs, serve } of arestas) {
      if (chaveIng(de.ing) !== chaveIng(at.ing) || visto.has(chaveIng(para.ing))) continue;
      const q = M.paraUnidade(at.qtd, at.unidade, de.unidade, de.ing);
      if (q == null) continue;
      const qp = (q / de.qtd) * para.qtd;
      visto.add(chaveIng(para.ing));
      const gen = { serve: serve || at.serve, igual: at.igual && de.unidade === para.unidade && de.qtd === para.qtd };
      lista.push({ ingrediente: para.ing, q: qp, unidade: para.unidade, obs, ...gen });
      fila.push({ ing: para.ing, qtd: qp, unidade: para.unidade, ...gen });
    }
  }
  return { base, lista };
}
