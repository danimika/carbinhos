/*
 * O que tem em casa é bastante, mais ou menos ou pouco? Compara com o que as receitas pedem.
 * A medida é a quantidade que atende 4 de cada 5 receitas: olha para as que usam bastante (doces ou salgadas) sem
 * deixar uma receita exagerada mandar no resultado.
 */
import { percorrerItens } from './compras.ts';
import { acabou, qtdEstoque, partesDe, totalDe, usoDaReceita, type ItemEstoque, type Trocas } from './estoque.ts';
import { chaveIng, qtdNum, type Medidas } from './medidas.ts';
import type { Receita, Substituicao } from './tipos.ts';

export type UsoReceita = { receita: string; nome: string; categoria: string; q: number };
export type UsoItem = {
  usos: UsoReceita[]; // do que usa menos para o que usa mais, na unidade do item
  sem: Record<string, number>; // medida que não converte -> em quantas receitas
};

// não pesam na conta: nem vale a pena cadastrar
const MIUDAS = new Set(['pitada', 'gota']);

/** Quanto cada receita usa de cada item do estoque (chave: id do item). */
export function usosDoEstoque(receitas: Receita[], estoque: ItemEstoque[], M: Medidas, subs: Substituicao[] = [], trocas: Trocas = {}): Map<string, UsoItem> {
  // como se tivesse de tudo: a escolha não pode mudar porque um acabou
  const cheio = estoque.map((i) => ({ ...i, resto: 1, nivel: 'tenho' as const }));
  const out = new Map<string, UsoItem>();
  for (const r of receitas) {
    const q = new Map<string, number>();
    const sem = new Map<string, Set<string>>();
    for (const u of usoDaReceita(r, 1, receitas, cheio, M, subs, {}, trocas)) {
      if (u.soTempero) continue;
      for (const o of partesDe(u.opcoes.find((x) => x.estoque === u.escolhida))) {
        const faltam = (o.semConversao ?? []).filter((x) => !MIUDAS.has(x));
        if (faltam.length) sem.set(o.estoque, new Set([...(sem.get(o.estoque) ?? []), ...faltam]));
        else if (o.qtd) q.set(o.estoque, (q.get(o.estoque) ?? 0) + o.qtd);
      }
    }
    for (const id of new Set([...q.keys(), ...sem.keys()])) {
      const x = out.get(id) ?? { usos: [], sem: {} };
      out.set(id, x);
      const faltam = sem.get(id);
      if (faltam) for (const u of faltam) x.sem[u] = (x.sem[u] ?? 0) + 1;
      else x.usos.push({ receita: r.id, nome: r.nome, categoria: r.categoria, q: q.get(id)! });
    }
  }
  for (const x of out.values()) x.usos.sort((a, b) => a.q - b.q);
  return out;
}

/** A quantidade que atende 4 de cada 5 receitas. */
export const medidaDe = (usos: UsoReceita[]) => (usos.length ? usos[Math.ceil(usos.length * 0.8) - 1].q : 0);

const semPesoDe = (u?: UsoItem) => Object.values(u?.sem ?? {}).reduce((s, n) => s + n, 0);

export type Quanto = 'bastante' | 'medio' | 'pouco';
export const QUANTOS: Record<Quanto, string> = { pouco: 'Pouco', medio: 'Mais ou menos', bastante: 'Bastante' };

/** null = não dá para dizer: nenhuma receita usa, ou falta o peso na maioria delas. */
export function quantoTem(i: ItemEstoque, u?: UsoItem): Quanto | null {
  if (i.tipo === 'nivel' || acabou(i) || !u?.usos.length || semPesoDe(u) > u.usos.length) return null;
  const vezes = totalDe(i) / medidaDe(u.usos);
  return vezes >= 2 ? 'bastante' : vezes >= 1 ? 'medio' : 'pouco';
}

/** "dá para umas 4 receitas"; quando é pouco, para quantas das receitas ainda dá. */
export function paraQuantas(i: ItemEstoque, usos: UsoReceita[]): string {
  const tem = totalDe(i);
  const n = Math.floor(tem / medidaDe(usos));
  if (n > 20) return 'dá para mais de 20 receitas';
  if (n >= 1) return n === 1 ? 'dá para 1 receita' : `dá para umas ${n} receitas`;
  const cabem = usos.filter((x) => x.q <= tem).length;
  if (cabem) return `só dá para ${cabem} das ${usos.length} receitas que usam`;
  return usos.length === 1 ? 'não dá para a receita que usa' : `não dá para nenhuma das ${usos.length} receitas que usam`;
}

/** O mesmo, separado: a medida costuma ser outra nas doces e nas salgadas. */
export function porTipo(i: ItemEstoque, usos: UsoReceita[]): { tipo: string; receitas: number; medida: string; vezes: number }[] {
  const tipo = (c: string) => (!c ? 'Sem categoria' : chaveIng(c) === 'doce' ? 'Doces' : 'Salgadas e outras');
  return ['Doces', 'Salgadas e outras', 'Sem categoria'].flatMap((t) => {
    const l = usos.filter((u) => tipo(u.categoria) === t);
    return l.length ? [{ tipo: t, receitas: l.length, medida: qtdEstoque(medidaDe(l), i.unidade), vezes: Math.floor(totalDe(i) / medidaDe(l)) }] : [];
  });
}

/** Uma conversão que falta: "1 {de} de {ingrediente} = ? {para}". */
export type FaltaPeso = { ingrediente: string; de: string; para: string; receitas: number; item?: string };

/** Uma pergunta só por tipo de medida: sabendo a colher de sopa, a xícara sai sozinha. */
function perguntas(ingrediente: string, sem: Record<string, number>, alvo: string, M: Medidas, item?: string): FaltaPeso[] {
  const porDim = new Map<string, { u: string; n: number; total: number }>();
  for (const [u, n] of Object.entries(sem)) {
    const d = M.dimensao(u)[0];
    const x = porDim.get(d);
    if (!x) porDim.set(d, { u, n, total: n });
    else porDim.set(d, { ...(n > x.n ? { u, n } : { u: x.u, n: x.n }), total: x.total + n });
  }
  return [...porDim].map(([d, { u, total }]) => {
    // o lado fácil de medir fica à esquerda: "1 unidade = ? g", "1 colher de sopa = ? g"
    const [de, para] = alvo === 'un' ? ['un', d === 'vol' ? 'ml' : d === 'peso' ? 'g' : u] : d === 'peso' ? ['colher_sopa', 'g'] : [u === 'ml' ? 'colher_sopa' : u, alvo];
    return { ingrediente, de, para, receitas: total, item };
  });
}

/** Falta o peso: primeiro o que está no estoque; depois os outros que as receitas medem em colher ou xícara. */
export function faltaPeso(receitas: Receita[], estoque: ItemEstoque[], usos: Map<string, UsoItem>, M: Medidas): { doEstoque: FaltaPeso[]; outros: FaltaPeso[] } {
  const ordem = (a: FaltaPeso, b: FaltaPeso) => b.receitas - a.receitas || a.ingrediente.localeCompare(b.ingrediente, 'pt-BR');
  const doEstoque = estoque.flatMap((i) => perguntas(i.ingrediente, usos.get(i.id)?.sem ?? {}, i.unidade, M, i.id)).sort(ordem);
  const noEstoque = new Set(estoque.map((i) => chaveIng(i.ingrediente)));
  const outros = new Map<string, { nome: string; sem: Record<string, number> }>();
  for (const r of receitas) {
    const vistos = new Set<string>();
    percorrerItens({ ...r, grupos: r.grupos.map((g) => ({ ...g, itens: g.itens.filter((it) => !it.receita) })) }, 1, receitas, (it) => {
      const k = chaveIng(it.ingrediente);
      const q = qtdNum(it.qtd);
      if (!k || !q || noEstoque.has(k) || vistos.has(k) || !M.ML[it.unidade] || M.paraUnidade(1, it.unidade, 'g', it.ingrediente) != null) return;
      vistos.add(k);
      const x = outros.get(k) ?? { nome: it.ingrediente, sem: {} };
      outros.set(k, x);
      x.sem[it.unidade] = (x.sem[it.unidade] ?? 0) + 1;
    });
  }
  return { doEstoque, outros: [...outros.values()].flatMap((x) => perguntas(x.nome, x.sem, 'g', M)).sort(ordem) };
}
