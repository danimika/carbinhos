/*
 * Põe a quantidade no modo de preparo: "bata os ovos, a manteiga derretida e o adoçante" vira
 * "bata os ovos {ovo}, a manteiga derretida {manteiga} e o adoçante {adoçante}" (a tela mostra "(2 unid.)" etc.).
 * Só a primeira vez que cada ingrediente aparece na receita, e nunca dentro de parênteses
 * ("(se precisar, mais 1 colher de água)") nem logo depois de uma quantidade escrita.
 */
import { acharIng, qtdNum } from './medidas.ts';
import { pluralIng } from './nomeIng.ts';
import type { Item } from './tipos.ts';

export type IngGrupo = { ingrediente: string; qtd: Item['qtd']; grupo: string };
export type PassoGrupo = { grupo: string; passo: string };

// palavras que, sozinhas, costumam ser a preparação e não o ingrediente ("despeje o creme nas forminhas")
const GENERICAS = new Set(['creme', 'molho', 'massa', 'calda', 'recheio', 'cobertura', 'base', 'mistura', 'pasta', 'caldo', 'farinha', 'queijo', 'leite', 'oleo', 'po']);
// jeito de preparar logo depois do nome: a quantidade vai depois dele ("a manteiga derretida (3 cs)")
const DEPOIS = /^ (?:(?:derretid|picad|ralad|amolecid|gelad|peneirad|batid|cozid|amassad|picadinh|fatiad|morn|quent|fri)[oa]s?|em temperatura ambiente|em po)\b/;

/** Minúsculo e sem acento, letra a letra (o texto continua com o mesmo tamanho, para achar a posição no original). */
function normLetra(s: string): string {
  let o = '';
  for (const c of s) {
    const n = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    o += n.length === c.length ? n : c.toLowerCase();
  }
  return o;
}
// palavras que encerram o nome do ingrediente no texto ("o adoçante | até dissolver", "a cebola | e o alho")
const PARA = new Set(['e', 'ou', 'com', 'ate', 'em', 'por', 'a', 'o', 'as', 'os', 'no', 'na', 'nos', 'nas', 'ao', 'aos', 'para', 'sobre', 'de', 'do', 'da', 'dos', 'das', 'que', 'se', 'sem', 'mas', 'ja', 'bem', 'depois', 'antes', 'um', 'uma', 'num', 'numa', 'pouco', 'mais', 'menos', 'ainda', 'tambem', 'so', 'entre', 'dentro', 'junto', 'aos']);
/** Até onde vai o nome no texto: "o psyllium husk", "as algas wakame secas", no máximo 3 palavras a mais, sem verbo. */
function fimDoNome(n: string, fim: number): number {
  let f = fim;
  for (let k = 0; k < 3; k++) {
    const m = n.slice(f).match(/^ ([a-z\u00c0-\u024f]+)(?=$|[^a-z0-9\u00c0-\u024f])/);
    if (!m) break;
    const w = m[1];
    if (PARA.has(w) || /(ar|er|ir|ndo|mente|ou|am|em)$/.test(w) || w.length < 3) break;
    f += m[0].length;
  }
  return f;
}
const letra = (c: string | undefined) => !!c && /[a-z0-9À-ɏ]/i.test(c);

/** Jeitos de o passo chamar o ingrediente, do mais longo ao mais curto. */
function nomes(ing: string, outros: string[]): string[] {
  const n = normLetra(ing.trim());
  const set = new Set([n, normLetra(pluralIng(ing.trim(), 2))]);
  const unico = (w: string) => w.length > 3 && !GENERICAS.has(w) && !outros.some((o) => (' ' + o + ' ').includes(' ' + w + ' '));
  const de = n.match(/^(\S+) (?:de|do|da|dos|das) (.+)$/);
  if (de) {
    if (unico(de[2])) set.add(de[2]); // "extrato de baunilha" -> "baunilha"
    if (unico(de[1])) set.add(de[1]); // "raspas de limão" -> "raspas"
  } else {
    const p = n.split(' ');
    if (p.length > 1 && unico(p[0])) {
      set.add(p[0]); // "fermento químico" -> "fermento"
      set.add(normLetra(pluralIng(p[0], 2)));
    }
  }
  return [...set].filter(Boolean).sort((a, b) => b.length - a.length);
}

/** Trechos entre parênteses ou chaves: ali não se marca nada. */
function protegidos(t: string): boolean[] {
  const out: boolean[] = [];
  let par = 0;
  let cha = 0;
  for (const c of t) {
    if (c === '(') par++;
    if (c === '{') cha++;
    out.push(par > 0 || cha > 0);
    if (c === ')') par = Math.max(0, par - 1);
    if (c === '}') cha = Math.max(0, cha - 1);
  }
  return out;
}

/**
 * Devolve os passos com {ingrediente} depois da primeira menção de cada ingrediente da receita.
 * Ingrediente sem quantidade (a gosto) fica de fora; o que já tem {…} em algum passo também.
 * Nome repetido em grupos diferentes (adoçante da massa e do crumble) só é marcado em passo de grupo com o mesmo nome.
 */
export function marcarIngredientes(passos: PassoGrupo[], ings: IngGrupo[]): string[] {
  const comQtd = ings.filter((i) => i.ingrediente.trim() && qtdNum(i.qtd) != null);
  const chave = (i: IngGrupo) => normLetra(i.ingrediente.trim());
  const repetido = (i: IngGrupo) => new Set(comQtd.filter((x) => chave(x) === chave(i)).map((x) => normLetra(x.grupo))).size > 1;
  const feito = new Set<string>();
  // o que já está marcado em algum passo não ganha outra marca
  const itens = comQtd.map((i) => ({ qtd: i.qtd, unidade: '', ingrediente: i.ingrediente, obs: '', aGosto: false }) as Item);
  for (const p of passos)
    for (const m of p.passo.matchAll(/\{([^{},]+)/g)) {
      const it = acharIng(itens, m[1]);
      if (it) for (const i of comQtd) if (chave(i) === normLetra(it.ingrediente.trim())) feito.add(chave(i) + '|' + normLetra(i.grupo));
    }
  const todos = [...new Set(comQtd.map(chave))];

  return passos.map((p) => {
    const t = p.passo;
    const n = normLetra(t);
    const prot = protegidos(t);
    const grupoPasso = normLetra(p.grupo ?? '');
    type Achado = { ini: number; fim: number; ing: IngGrupo };
    const achados: Achado[] = [];
    for (const i of comQtd) {
      const amb = repetido(i);
      if (amb && normLetra(i.grupo) !== grupoPasso) continue;
      const k = chave(i) + '|' + (amb ? normLetra(i.grupo) : '');
      if (feito.has(k) || feito.has(chave(i) + '|' + normLetra(i.grupo)) || achados.some((a) => chave(a.ing) === chave(i))) continue;
      for (const nome of nomes(i.ingrediente, todos.filter((o) => o !== chave(i)))) {
        let pos = n.indexOf(nome);
        let ok: Achado | null = null;
        while (pos >= 0 && !ok) {
          const fim = pos + nome.length;
          const antes = t.slice(Math.max(0, pos - 25), pos);
          if (!letra(n[pos - 1]) && !letra(n[fim]) && !prot[pos] && !/[\d½⅓⅔¼¾⅛]\s*\S*\s*(de\s+)?\S*\s*(de\s+)?$/.test(antes)) ok = { ini: pos, fim, ing: i };
          pos = n.indexOf(nome, pos + 1);
        }
        if (ok) {
          achados.push(ok);
          break;
        }
      }
    }
    // dois nomes no mesmo lugar ("leite" dentro de "creme de leite"): fica o que começa antes e é mais longo
    achados.sort((a, b) => a.ini - b.ini || b.fim - a.fim);
    const usados: Achado[] = [];
    for (const a of achados) if (!usados.some((u) => a.ini < u.fim && u.ini < a.fim)) usados.push(a);
    let out = t;
    for (const a of [...usados].sort((x, y) => y.ini - x.ini)) {
      let fim = a.fim;
      const dep = normLetra(t.slice(fim)).match(DEPOIS);
      if (dep) fim += dep[0].length;
      fim = fimDoNome(normLetra(t), fim);
      // já tem quantidade escrita logo depois, no mesmo trecho: "pistache sem sal moído fino (30 g)"
      if (/^[^,.;:{}()]*(\{|\(\s*(s\.\s*)?[\d½⅓⅔¼¾⅛])/.test(t.slice(a.fim))) continue;
      out = out.slice(0, fim) + ' {' + a.ing.ingrediente.trim() + '}' + out.slice(fim);
      feito.add(chave(a.ing) + '|' + (repetido(a.ing) ? normLetra(a.ing.grupo) : ''));
      feito.add(chave(a.ing) + '|' + normLetra(a.ing.grupo));
    }
    return out;
  });
}
