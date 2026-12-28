/*
 * Anotações pessoais dentro da receita: a quantidade que a pessoa usa e o que ela quer lembrar de um passo.
 * A receita do caderno não muda: o ajuste é aplicado por cima, só para quem anotou.
 * Editar a receita recria ingredientes e passos, então cada anotação guarda o trecho a que se refere
 * (nome do ingrediente ou texto do passo) e é casada de novo aqui.
 */
import { chaveIng, opcoesOu, qtdNum } from './medidas.ts';
import { norm } from './texto.ts';
import type { Item, Receita } from './tipos.ts';

export type TipoNota = 'ingrediente' | 'passo' | 'geral';
export type Alvo = { tipo: TipoNota; grupo: string; ref: string; ordem: number };
export type Anotacao = Alvo & {
  id: string; // '' = ainda não gravada
  receita: string;
  qtd: number | null; // só ingrediente: quanto a pessoa usa, para 1 receita
  unidade: string;
  texto: string;
};

/** Anotações no lugar certo ("grupo:linha") e as que perderam o lugar porque a receita mudou. */
export type NotasCasadas = { ing: Map<string, Anotacao>; passo: Map<string, Anotacao>; geral?: Anotacao; soltas: Anotacao[] };

const palavras = (s: string) => new Set(norm(s).replace(/\{[^}]*\}/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 3));
/** Passo reescrito, mas ainda o mesmo: metade ou mais das palavras continua lá. */
function parecido(a: string, b: string): boolean {
  const [x, y] = [palavras(a), palavras(b)];
  const comuns = [...x].filter((w) => y.has(w)).length;
  return comuns > 0 && comuns * 2 >= Math.max(x.size, y.size);
}

export function casarNotas(r: Receita, notas: Anotacao[]): NotasCasadas {
  const out: NotasCasadas = { ing: new Map(), passo: new Map(), soltas: [] };
  const minhas = notas.filter((n) => n.receita === r.id);
  out.geral = minhas.find((n) => n.tipo === 'geral');
  const linhas = {
    ingrediente: r.grupos.flatMap((g, gi) => g.itens.map((it, i) => ({ k: gi + ':' + i, grupo: norm(g.nome), ordem: i, txt: chaveIng(it.ingrediente) }))),
    passo: r.passos.flatMap((g, gi) => g.itens.map((p, i) => ({ k: gi + ':' + i, grupo: norm(g.nome), ordem: i, txt: norm(p.passo) }))),
  };
  for (const tipo of ['ingrediente', 'passo'] as const) {
    const mapa = tipo === 'passo' ? out.passo : out.ing;
    const daqui = minhas.filter((n) => n.tipo === tipo).map((n) => ({ n, txt: tipo === 'passo' ? norm(n.ref) : chaveIng(n.ref), grupo: norm(n.grupo) }));
    let faltam = daqui;
    // do mais certo para o menos certo; cada linha recebe só uma
    const tentar = (serve: (l: (typeof linhas)['passo'][number], x: (typeof daqui)[number]) => boolean) => {
      faltam = faltam.filter((x) => {
        const l = linhas[tipo].find((y) => !mapa.has(y.k) && serve(y, x));
        if (l) mapa.set(l.k, x.n);
        return !l;
      });
    };
    tentar((l, x) => l.txt === x.txt && l.grupo === x.grupo && l.ordem === x.n.ordem);
    tentar((l, x) => l.txt === x.txt && l.grupo === x.grupo);
    tentar((l, x) => l.txt === x.txt);
    if (tipo === 'passo') tentar((l, x) => parecido(l.txt, x.txt));
    out.soltas.push(...faltam.map((x) => x.n));
  }
  return out;
}

const mesma = (a: Item, b: Item) => String(a.qtd ?? '') === String(b.qtd ?? '') && a.unidade === b.unidade;

/** A receita com as quantidades da pessoa. Sem ajuste, devolve a mesma receita. */
export function comAjustes(r: Receita, notas: Anotacao[]): Receita {
  const { ing } = casarNotas(r, notas);
  if (![...ing.values()].some((n) => n.qtd != null)) return r;
  return {
    ...r,
    grupos: r.grupos.map((g, gi) => ({
      ...g,
      itens: g.itens.map((it, i) => {
        const n = ing.get(gi + ':' + i);
        if (n?.qtd == null) return it;
        const novo = { qtd: n.qtd, unidade: n.unidade };
        // "ou" na mesma quantidade continua na mesma quantidade
        const sozinha = new Set(opcoesOu(it.alternativas).flatMap((xs) => (xs.length === 1 ? xs : [])));
        const alternativas = it.alternativas?.map((a) => (sozinha.has(a) && mesma(a, it) ? { ...a, ...novo } : a));
        return { ...it, ...novo, aGosto: false, ...(alternativas && { alternativas }) };
      }),
    })),
  };
}

/** Digitou a mesma quantidade da receita: não é ajuste. */
export function ehIgual(it: Item, qtd: number, unidade: string): boolean {
  return !it.aGosto && qtdNum(it.qtd) === qtd && (it.unidade || 'un') === (unidade || 'un');
}
