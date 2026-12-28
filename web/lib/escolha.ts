/*
 * O que a pessoa vai usar em cada "ou" da receita (mirin, ou saquê seco + adoçante). Sem escolher, vale o principal.
 * A lista mostra todas as opções; o preparo mostra só a escolhida, já somada com o que a receita pede do mesmo
 * ingrediente (½ cc de adoçante + ¼ cc que vai com o saquê = ¾ cc). Fica guardado no aparelho, por receita.
 */
import { acharIng, chaveIng, ingredientesDe, ingsDoGrupo, opcoesOu, qtdNum, type Medidas, type PartePasso } from './medidas.ts';
import { norm } from './texto.ts';
import type { Grupo, Item, Receita } from './tipos.ts';

/** ingrediente principal -> opção escolhida (o nome dela, e não a posição: editar a receita não troca a escolha por outra). */
export type Escolhas = Record<string, string>;

const chaveDe = (xs: Item[]) => xs.map((x) => chaveIng(x.ingrediente)).join('+');
/** [[mirin], [saquê seco, adoçante]]: a primeira é o ingrediente principal. */
export const opcoesDe = (it: Item): Item[][] => [[it], ...opcoesOu(it.alternativas)];

/** O nome de cada opção. Repetido (salsinha seca ou salsinha fresca), leva o número junto, para dar para escolher. */
const chavesDe = (it: Item): string[] => {
  const ks = opcoesDe(it).map(chaveDe);
  return ks.map((k, n) => (ks.indexOf(k) < n ? k + '#' + n : k));
};

/** Qual opção vale: 0 é o principal; null = a pessoa ainda não escolheu (na tela, vale o principal). */
export function escolhida(it: Item, e: Escolhas): number | null {
  const v = e[chaveIng(it.ingrediente)];
  const n = v == null ? -1 : chavesDe(it).indexOf(v);
  return n < 0 ? null : n;
}
export const escolher = (it: Item, n: number, e: Escolhas): Escolhas => ({ ...e, [chaveIng(it.ingrediente)]: chavesDe(it)[n] });

/** A receita só com o que a pessoa escolheu, para o estoque. Onde não escolheu, o "ou" continua. */
export function comEscolhas(r: Receita, e: Escolhas = {}): Receita {
  if (!r.grupos.some((g) => g.itens.some((it) => it.alternativas?.length && escolhida(it, e) != null))) return r;
  return {
    ...r,
    grupos: r.grupos.map((g) => ({
      ...g,
      itens: g.itens.flatMap((it) => {
        const n = it.alternativas?.length ? escolhida(it, e) : null;
        if (n == null) return [it];
        return opcoesDe(it)[n].map((a) => ({ ...a, alternativas: undefined, junto: undefined, opcional: it.opcional, aGosto: it.aGosto }));
      }),
    })),
  };
}

export type Soma = { total: Item; mais: { item: Item; com: string }[] };

/** O que as combinações escolhidas acrescentam a outra linha do mesmo grupo (o adoçante do saquê, na linha do adoçante). */
export function somasDe(grupos: Grupo<Item>[], qual: (it: Item) => number, M: Medidas): Map<Item, Soma> {
  const out = new Map<Item, Soma>();
  for (const g of grupos) {
    for (const it of g.itens) {
      const [primeiro, ...resto] = opcoesDe(it)[qual(it)] ?? [];
      for (const a of resto) {
        // a linha precisa estar em uso como ela mesma, e não trocada por outra opção
        const linha = g.itens.find((x) => x !== it && !x.aGosto && qual(x) === 0 && chaveIng(x.ingrediente) === chaveIng(a.ingrediente));
        const tem = linha && (out.get(linha) ?? { total: linha, mais: [] });
        const [q, base] = [qtdNum(a.qtd), tem && qtdNum(tem.total.qtd)];
        const soma = q != null && base != null ? M.paraUnidade(q, a.unidade, linha!.unidade, a.ingrediente) : null;
        if (linha && tem && soma != null) out.set(linha, { total: { ...linha, qtd: base! + soma }, mais: [...tem.mais, { item: a, com: primeiro.ingrediente }] });
      }
    }
  }
  return out;
}

const palavra = (w: string) => chaveIng(w.replace(/[^\p{L}\p{N}-]/gu, ''));

/** "Misture o mirin " -> "Misture sake seco ". Sem o artigo, que poderia não combinar. null = o nome não está logo antes. */
function trocarNome(texto: string, de: Item, por: string): string | null {
  const nomes = new Set(norm(de.ingrediente).split(/\s+/).map(palavra));
  const partes = texto.match(/\s*\S+/g) ?? [];
  let n = partes.length;
  while (n > 0 && nomes.has(palavra(partes[n - 1])) && !/[.,;:!?)]$/.test(partes[n - 1])) n--;
  // "suco de limão": o "de" sozinho não é o nome
  while (n < partes.length && /^(de|da|do|em|com|a|e)$/.test(palavra(partes[n]))) n++;
  if (n === partes.length) return null;
  const cabeca = partes.slice(0, n);
  let primeira = partes[n];
  const antes = cabeca.at(-1)?.trim();
  if (antes && /^(o|a|os|as)$/i.test(antes)) primeira = cabeca.pop()!;
  else if (antes && /^d[oa]s?$/i.test(antes)) cabeca.push(cabeca.pop()!.replace(/\S+/, 'de'));
  else if (antes && /^n[oa]s?$/i.test(antes)) cabeca.push(cabeca.pop()!.replace(/\S+/, 'em'));
  const [, espaco, abre, letra] = primeira.match(/^(\s*)([^\p{L}\p{N}]*)(.?)/u)!;
  const nome = letra && letra !== letra.toLowerCase() ? por[0].toUpperCase() + por.slice(1) : por;
  return cabeca.join('') + espaco + abre + nome + (/\s$/.test(texto) ? ' ' : '');
}

type Pedaco = { texto: string } | { chave: string; extra: string; it?: Item };
/** "Se usar gengibre em pó {…}": fala só daquela opção, então não troca pelo que foi escolhido. */
const SO_SE = /\b(se|caso)\s+(for\s+)?(usar|use|estiver usando|escolher|preferir)\b[^.;:]*$/i;

/** O passo com o que foi escolhido. fora = ele só fala de uma opção que não vai ser usada. */
export function passoEscolhido(
  texto: string, grupos: Grupo<Item>[], etapa: string | undefined, qual: (it: Item) => number, somas: Map<Item, Soma>, curta: (it: Item) => string,
): { partes: PartePasso[]; fora: boolean } {
  const [ings, preferidos] = [ingredientesDe(grupos), ingsDoGrupo(grupos, etapa)];
  const dono = new Map<Item, Item>();
  for (const it of grupos.flatMap((g) => g.itens)) if (it.alternativas?.length) for (const x of opcoesDe(it).flat()) dono.set(x, it);

  const ps: Pedaco[] = texto.split(/(\{[^{}]+\})/).filter(Boolean).map((t) => {
    if (!/^\{[^{}]+\}$/.test(t)) return { texto: t };
    const [chave, ...extra] = t.slice(1, -1).split(',');
    return { chave: chave.trim(), extra: extra.join(',').trim(), it: acharIng(preferidos, chave) || acharIng(ings, chave) };
  });

  const partes: PartePasso[] = [];
  const por = (q: string, extra = '') => {
    const dentro = [q, extra].filter(Boolean).join(', ');
    if (dentro) partes.push({ qtd: '(' + dentro + ')' });
  };
  const usar = (it: Item) => curta(somas.get(it)?.total ?? it);
  let [usados, deFora] = [0, 0];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if ('texto' in p) { partes.push(p); continue; }
    const d = p.it && dono.get(p.it);
    if (!p.it || !d) { usados++; por(p.it ? usar(p.it) : p.chave, p.extra); continue; }
    const opcao = opcoesDe(d)[qual(d)];
    const ultima = partes.at(-1);
    const antes = ultima && 'texto' in ultima ? ultima.texto : '';
    // "o mirin {mirin} ou saquê {saquê}": as opções escritas no passo viram uma só
    let fim = i;
    for (;;) {
      const [t, x] = [ps[fim + 1], ps[fim + 2]];
      if (!t || !('texto' in t) || !x || 'texto' in x || !x.it || dono.get(x.it) !== d || !/^\s*,?\s*ou\s[^.;:]*$/i.test(t.texto)) break;
      fim += 2;
    }
    const sozinha = fim === i;
    i = fim;
    if (opcao.includes(p.it)) { usados++; por(usar(p.it), p.extra); continue; }
    if (sozinha && (p.it !== d || SO_SE.test(antes))) { deFora++; por(curta(p.it), p.extra); continue; }
    usados++;
    const [a, ...resto] = opcao;
    const trocado = trocarNome(antes, p.it, a.ingrediente);
    if (trocado != null) {
      partes[partes.length - 1] = { texto: trocado };
      por(curta(a), p.extra);
    } else por([curta(a), a.ingrediente].filter(Boolean).join(' de '), p.extra);
    // o que vai junto e não entrou na soma de outra linha aparece aqui mesmo
    for (const b of resto) {
      if ([...somas.values()].some((s) => s.mais.some((m) => m.item === b))) continue;
      partes.push({ texto: ' + ' + b.ingrediente + ' ' });
      por(curta(b));
    }
  }
  return { partes, fora: deFora > 0 && usados === 0 };
}

const CHAVE = 'carbinhos:ou';
export function escolhasGuardadas(receita: string): Escolhas {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || '{}')?.[receita];
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
export function guardarEscolhas(receita: string, e: Escolhas): void {
  try {
    const todas = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    localStorage.setItem(CHAVE, JSON.stringify({ ...todas, [receita]: e }));
  } catch {}
}
