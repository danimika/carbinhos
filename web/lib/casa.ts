/*
 * Dentro da receita: de cada ingrediente, quanto tem em casa e se dá. Usa a mesma conta do "Fiz" (escolha do ⓘ,
 * opções "ou", substituições e receitas ligadas), então o que aparece aqui é o que vai ser descontado depois.
 */
import { percorrerCompras, SEMPRE } from './compras.ts';
import { acabou, paraEstoque, partesDe, qtdEstoque, totalDe, usoDaReceita, type ItemEstoque, type Trocas } from './estoque.ts';
import { chaveIng, qtdNum, type Medidas } from './medidas.ts';
import { origemDe } from './sugestoes.ts';
import { substitutos } from './substituicoes.ts';
import type { Item, Receita, Substituicao } from './tipos.ts';

/** falta: não chega · justo: dá, mas sobra pouco · sobra: dá para pôr mais · tem: não dá para comparar · os de tempero. */
export type Situacao = 'falta' | 'justo' | 'sobra' | 'tem' | 'tenho' | 'acabando' | 'acabou';
export type Casa = {
  pedido: string;
  item: ItemEstoque;
  situacao: Situacao;
  precisa: number | null; // na unidade do item, somando a receita toda
  somado: boolean; // o mesmo item aparece mais de uma vez na receita
  opcional: boolean;
  semPeso: boolean; // tem, mas falta a conversão para saber se dá
  conjunto?: { nome: string; partes: Casa[] }; // vai usar mais de um no lugar (saquê seco + adoçante); item e situacao: os do pior
  outro?: ItemEstoque; // não chega, mas este outro que tem em casa resolve
};
/** Pedido que não está no estoque; tem: outro que está e pode ir no lugar (alho em pó por alho). */
export type Fora = { nome: string; opcional: boolean; contar: Contar; tem?: string };
/** Como sugerir a conta ao cadastrar: na medida que a receita usa; a gosto, sem quantidade. */
export type Contar = 'g' | 'ml' | 'un' | 'nivel';
export type NaCozinha = { por: Map<string, Casa>; fora: Fora[] };

/** Faltar até isto não muda a receita (247 g para 250 g). */
const TOLERA = 0.05;
/** Depois de fazer, ainda sobra pelo menos metade do que a receita usa. */
const FOLGA = 1.5;

export const PIORES: Situacao[] = ['falta', 'acabou', 'acabando', 'justo', 'tem', 'tenho', 'sobra'];

function situacaoDe(i: ItemEstoque, precisa: number | null): Situacao {
  if (i.tipo === 'nivel') return i.nivel;
  if (acabou(i)) return 'acabou';
  if (precisa == null) return 'tem';
  const tem = totalDe(i);
  return tem < precisa * (1 - TOLERA) ? 'falta' : tem < precisa * FOLGA ? 'justo' : 'sobra';
}

function contarDe(it: Item): Contar {
  const k = chaveIng(it.ingrediente);
  if (it.aGosto || /^caldo de \S+$| em po$/.test(k)) return 'nivel';
  if (/^(suco|raspa) de /.test(k)) return 'un';
  return it.unidade === 'ml' || it.unidade === 'l' ? 'ml' : !it.unidade || it.unidade === 'un' ? 'un' : 'g';
}

/** Com que nome cadastrar: "suco de limão" entra como limão (se alguma receita usa esse nome). */
export function nomeNoEstoque(nome: string, ingredientes: string[]): string {
  const k = chaveIng(origemDe(nome) ?? '');
  return (k && ingredientes.find((x) => chaveIng(x) === k)) || nome;
}

export function naCozinha(
  r: Receita, fator: number, todas: Receita[], estoque: ItemEstoque[], M: Medidas, subs: Substituicao[] = [], naReceita: Trocas = {}, costume: Trocas = {},
): NaCozinha {
  const por: NaCozinha['por'] = new Map();
  const fora = new Map<string, Fora>();
  const porId = new Map(estoque.map((i) => [i.id, i]));
  const porChave = new Map(estoque.map((i) => [chaveIng(i.ingrediente), i]));

  type Pedido = { k: string; pedido: string; item: ItemEstoque; q: number | null; vezes: number; opcional: boolean; semPeso: boolean; outros: { item: ItemEstoque; q: number | null }[]; de?: Conjunto };
  type Conjunto = { k: string; pedido: string; nome: string; opcional: boolean };
  const pedidos: Pedido[] = [];
  const vistos = new Set<string>();
  for (const u of usoDaReceita(r, fator, todas, estoque, M, subs, naReceita, costume)) {
    const k = chaveIng(u.pedido);
    const o = u.opcoes.find((x) => x.estoque === u.escolhida);
    if (!o) continue; // escolheu no ⓘ um que não está no estoque
    vistos.add(k);
    if (o.partes) {
      const de = { k, pedido: u.pedido, nome: o.nome!, opcional: u.opcional };
      for (const p of partesDe(o)) pedidos.push({ k: k + ' > ' + p.estoque, pedido: p.pedido!, item: porId.get(p.estoque)!, q: p.incompleto ? null : p.qtd, vezes: p.receita.length, opcional: u.opcional, semPeso: !!p.semConversao?.length, outros: [], de });
      continue;
    }
    pedidos.push({
      k, pedido: u.pedido, item: porId.get(o.estoque)!, q: o.incompleto ? null : o.qtd, vezes: o.receita.length, opcional: u.opcional, semPeso: !!o.semConversao?.length,
      outros: u.opcoes.filter((x) => x !== o && !x.partes).map((x) => ({ item: porId.get(x.estoque)!, q: x.incompleto ? null : x.qtd })),
    });
  }
  percorrerCompras(r, fator, todas, (it, f) => {
    const k = chaveIng(it.ingrediente);
    if (!k || vistos.has(k)) return;
    const nome = naReceita[k] ?? it.ingrediente.trim();
    // "suco de limão" sai do limão que está no estoque
    const origem = naReceita[k] ? undefined : porChave.get(chaveIng(origemDe(it.ingrediente) ?? ''));
    if (!origem) {
      if (SEMPRE.test(k)) return; // água, sal: toda cozinha tem
      const opcional = !!it.opcional || it.aGosto;
      const x = fora.get(k);
      const lugar = naReceita[k] ? undefined : substitutos(it, f, subs, M).lista.map((o) => porChave.get(chaveIng(o.ingrediente))).find((i) => i && !acabou(i));
      fora.set(k, { nome, opcional: opcional && (x?.opcional ?? true), contar: x?.contar ?? contarDe(it), ...(lugar && { tem: lugar.ingrediente }) });
      return;
    }
    const n = qtdNum(it.qtd);
    const q = n == null ? null : paraEstoque(n * f, it.unidade, origem, M);
    const p = pedidos.find((x) => x.k === k);
    if (!p) pedidos.push({ k, pedido: it.ingrediente.trim(), item: origem, q, vezes: 1, opcional: !!it.opcional, semPeso: false, outros: [] });
    else Object.assign(p, { q: p.q == null || q == null ? null : p.q + q, vezes: p.vezes + 1, opcional: p.opcional && !!it.opcional });
  });

  // o mesmo item pode atender dois pedidos (manteiga, e manteiga como "gordura"): soma; o opcional só pesa na linha dele
  const conjuntos = new Map<Conjunto, Casa[]>();
  for (const p of pedidos) {
    const juntos = pedidos.filter((x) => x.item === p.item && (x === p || !x.opcional));
    const precisa = juntos.some((x) => x.q == null) ? null : juntos.reduce((s, x) => s + x.q!, 0);
    const situacao = situacaoDe(p.item, precisa);
    const c: Casa = { pedido: p.pedido, item: p.item, situacao, precisa, somado: juntos.reduce((s, x) => s + x.vezes, 0) > 1, opcional: p.opcional, semPeso: situacao === 'tem' && p.semPeso };
    if (situacao === 'falta' || situacao === 'acabou') {
      c.outro = p.outros.find((x) => !acabou(x.item) && ['justo', 'sobra', 'tenho', 'acabando'].includes(situacaoDe(x.item, x.q)))?.item;
    }
    if (p.de) conjuntos.set(p.de, [...(conjuntos.get(p.de) ?? []), c]);
    else por.set(p.k, c);
  }
  // a combinação vale o que vale o pior dos ingredientes dela
  for (const [de, partes] of conjuntos) {
    const pior = [...partes].sort((a, b) => PIORES.indexOf(a.situacao) - PIORES.indexOf(b.situacao))[0];
    por.set(de.k, { ...pior, pedido: de.pedido, precisa: null, somado: false, opcional: de.opcional, semPeso: partes.some((c) => c.semPeso), conjunto: { nome: de.nome, partes } });
  }
  return { por, fora: [...fora.values()] };
}

/** O que mostrar na linha deste ingrediente (gema e clara saem do ovo). */
export function casaDe(n: NaCozinha, ingrediente: string): Casa | undefined {
  const k = chaveIng(ingrediente);
  return n.por.get(k) ?? (/^(gema|clara)( de ovo)?$/.test(k) ? n.por.get('ovo') : undefined);
}

const faltam = (q: number, u: string) => (q > 1 ? 'Faltam ' : 'Falta ') + qtdEstoque(q, u);

/** ["Pode abusar", "tem 900 g"]. Em doce a medida é a medida: diz só que tem de sobra. */
export function textoCasa(c: Casa, doce: boolean): [string, string] {
  const { item: i, precisa } = c;
  if (c.conjunto) {
    const cada = c.conjunto.partes.map((p) => {
      const forte = p.item.tipo === 'nivel' || ['falta', 'acabou'].includes(p.situacao) ? textoCasa(p, doce)[0] : 'tem ' + qtdEstoque(totalDe(p.item), p.item.unidade);
      return p.item.ingrediente + ': ' + forte.toLowerCase();
    });
    return [['falta', 'acabou'].includes(c.situacao) ? 'Não chega' : 'Dá para usar', cada.join('; ')];
  }
  const tem = i.tipo === 'nivel' ? '' : 'tem ' + qtdEstoque(totalDe(i), i.unidade);
  const toda = c.somado && precisa ? `, a receita toda usa ${qtdEstoque(precisa, i.unidade)}` : '';
  const outro = c.outro ? `; dá para usar ${c.outro.ingrediente}` : '';
  switch (c.situacao) {
    case 'acabou': return ['Acabou', outro.slice(2)];
    case 'acabando': return ['Está acabando', ''];
    case 'tenho': return ['Tenho', ''];
    case 'tem': return [tem.replace('tem', 'Tem'), ''];
    case 'falta': return [faltam(precisa! - totalDe(i), i.unidade), tem + toda + outro];
    case 'justo': return ['Dá, sem exagerar', tem + toda];
    case 'sobra': return [doce ? 'Tem de sobra' : 'Pode abusar', tem + toda];
  }
}
