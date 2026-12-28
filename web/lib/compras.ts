/*
 * Planejamento: pratos que a pessoa vai fazer (com ou sem dia) e a lista de compras somada.
 * Ingredientes iguais em receitas diferentes viram uma linha só, já multiplicados; unidades
 * diferentes são convertidas quando dá (mesmo tipo, ou pelas conversões cadastradas) e,
 * quando não dá, aparecem lado a lado ("1 xícara + 50 g"). Receita ligada a um ingrediente
 * (ex.: arroz de couve-flor dentro da lula) entra com os ingredientes dela.
 */
import { chaveIng, opcoesOu, qtdNum, fmt, type Medidas } from './medidas.ts';
import type { Item, Receita } from './tipos.ts';

/** Um prato no planejamento. dia: 'AAAA-MM-DD' ou null (sem dia). */
export type ItemPlano = { id: string; receita: string; fator: number; dia: string | null };

/** De onde veio cada parte de uma linha da lista ("Strogonoff ×2: 200 g"). */
export type Origem = { receita: string; texto: string };

/** Quantidade sem formatar; alts: as opções "ou" da receita, cada uma com a sua quantidade. */
export type ParteCrua = { q: number | null; u: string; alts: Alternativa[] };
type Quantia = { ing: string; q: number | null; u: string };
/** com: a opção é mais de um ingrediente junto; ing vira o nome de todos ("saquê seco + adoçante"). */
export type Alternativa = Quantia & { com?: Quantia[] };

export type LinhaCompra = {
  chave: string; // para lembrar o "já tenho"
  nome: string;
  qtd: string; // "500 g", "1 xícara + 50 g", "" (sem quantidade)
  aGosto: boolean; // além da quantidade, alguma receita pede "a gosto"
  opcional?: boolean; // todas as receitas que pedem este ingrediente dizem que é opcional
  alternativas: string[]; // "ou ..." de alguma receita
  link?: string; // página do produto (onde comprar), da primeira receita que tiver
  linksAlt?: Record<string, string>; // idem, para as alternativas (pelo nome)
  origens: Origem[];
  partes?: ParteCrua[]; // as quantidades cruas, para comparar com o estoque
};

export type ListaCompras = { linhas: LinhaCompra[]; aGosto: LinhaCompra[] };

// toda cozinha tem: só conta como falta se estiver no estoque como acabou
export const SEMPRE = /^(agua|gelo|pimenta-do-reino|sal|sal (fino|marinho|grosso|marinho grosso|kosher))\b(?! de)/;

type Parte = { q: number | null; texto: string | null; u: string; ing: string; fator: number; alts?: ParteCrua['alts'] };

/** As opções "ou" de um ingrediente, já multiplicadas. */
export function altsDe(it: Item, fator: number): ParteCrua['alts'] {
  return opcoesOu(it.alternativas).map((xs) => {
    const com = xs.map((x) => {
      const q = qtdNum(x.qtd);
      return { ing: x.ingrediente.trim(), q: q == null ? null : q * fator, u: x.unidade };
    });
    return com.length > 1 ? { ing: com.map((x) => x.ing).join(' + '), q: null, u: '', com } : com[0];
  });
}

/** Passa por cada ingrediente da receita, entrando nas receitas ligadas (ex.: a base do cheesecake). */
export function percorrerItens(
  r: Receita, fator: number, todas: Receita[], cada: (it: Item, fator: number, rotulo: string) => void, rotulo = '', visto = new Set([r.id]),
): void {
  for (const g of r.grupos)
    for (const it of g.itens) {
      const sub = it.receita ? todas.find((x) => x.id === it.receita) : undefined;
      if (sub && !visto.has(sub.id) && visto.size < 4) {
        percorrerItens(sub, fator, todas, cada, rotulo + ' › ' + (sub.nome || sub.id), new Set([...visto, sub.id]));
      } else cada(it, fator, rotulo);
    }
}

/**
 * Como percorrerItens, mas gema e clara viram ovo, que é o que se compra e se tem em casa. Do mesmo ovo saem uma gema
 * e uma clara: 3 gemas e 6 claras são 6 ovos. Vem no fim, com a explicação em nota ("para 3 gemas e 6 claras").
 */
export function percorrerCompras(r: Receita, fator: number, todas: Receita[], cada: (it: Item, fator: number, rotulo: string, nota?: string) => void, rotulo = ''): void {
  const conta = { gema: [0, 0], clara: [0, 0] }; // [o que a receita precisa, o opcional]
  percorrerItens(r, fator, todas, (it, f, rot) => {
    const parte = chaveIng(it.ingrediente).match(/^(gema|clara)(?: de ovo)?$/)?.[1] as 'gema' | 'clara' | undefined;
    const q = qtdNum(it.qtd);
    if (!parte || q == null || it.aGosto || (it.unidade && it.unidade !== 'un') || it.alternativas?.length) return cada(it, f, rot);
    conta[parte][it.opcional ? 1 : 0] += q * f;
  }, rotulo);
  const { gema, clara } = conta;
  const precisa = Math.max(gema[0], clara[0]);
  // o opcional só pede mais ovo se passar dos que já vão ser abertos
  const aMais = Math.max(gema[0] + gema[1], clara[0] + clara[1]) - precisa;
  [precisa, aMais].forEach((q, i) => {
    if (q <= 0) return;
    const n = [[gema[i], 'gema'], [clara[i], 'clara']].flatMap(([x, nome]) => (x ? [fmt(+x) + ' ' + nome + (+x > 1 ? 's' : '')] : []));
    cada({ qtd: q, unidade: 'un', ingrediente: 'ovo', obs: '', aGosto: false, opcional: i === 1 }, 1, rotulo, 'para ' + n.join(' e '));
  });
}

/** Junta os pratos (com o multiplicador de cada) numa lista de compras. */
export function listaDeCompras(pratos: { receita: Receita; fator: number }[], todas: Receita[], M: Medidas): ListaCompras {
  type Acc = { nome: string; partes: Parte[]; aGosto: boolean; soGosto: boolean; soOpcional: boolean; alternativas: Set<string>; origens: Origem[]; link?: string; linksAlt: Record<string, string> };
  const acc = new Map<string, Acc>();

  const somar = (it: Item, fator: number, rotulo: string, nota?: string) => {
    const chave = chaveIng(it.ingrediente);
    if (!chave) return;
    let a = acc.get(chave);
    if (!a) {
      a = { nome: it.ingrediente.trim(), partes: [], aGosto: false, soGosto: true, soOpcional: true, alternativas: new Set(), origens: [], linksAlt: {} };
      acc.set(chave, a);
    }
    if (!it.opcional) a.soOpcional = false;
    const opc = it.opcional ? ' (opcional)' : '';
    if (it.link && !a.link) a.link = it.link;
    for (const xs of opcoesOu(it.alternativas)) {
      const n = xs.map((x) => x.ingrediente.trim()).join(' + ');
      a.alternativas.add(n);
      const link = xs.find((x) => x.link)?.link;
      if (link && !a.linksAlt[n]) a.linksAlt[n] = link;
    }
    if (it.aGosto) {
      a.aGosto = true;
      a.origens.push({ receita: rotulo, texto: 'a gosto' + opc });
      return;
    }
    a.soGosto = false;
    const q = qtdNum(it.qtd);
    const p: Parte = { q: q == null ? null : q * fator, texto: q == null && it.qtd != null && it.qtd !== '' ? String(it.qtd) : null, u: it.unidade, ing: it.ingrediente, fator, alts: altsDe(it, fator) };
    a.partes.push(p);
    a.origens.push({ receita: rotulo, texto: textoParte(p, M) + (nota ? ` (${nota})` : '') + opc });
  };

  for (const { receita, fator } of pratos) {
    const rot = (receita.nome || receita.id) + (fator !== 1 ? ' ×' + fmt(fator) : '');
    percorrerCompras(receita, fator, todas, somar, rot);
  }

  const linhas: LinhaCompra[] = [];
  const gosto: LinhaCompra[] = [];
  for (const [chave, a] of acc) {
    const l: LinhaCompra = { chave, nome: a.nome, qtd: somarPartes(a.partes, M), aGosto: a.aGosto, opcional: a.soOpcional, alternativas: [...a.alternativas], origens: a.origens, partes: a.partes.map(({ q, u, alts }) => ({ q, u, alts: alts ?? [] })) };
    if (a.link) l.link = a.link;
    if (Object.keys(a.linksAlt).length) l.linksAlt = a.linksAlt;
    (a.soGosto ? gosto : linhas).push(l);
  }
  const ordem = (x: LinhaCompra, y: LinhaCompra) => x.nome.localeCompare(y.nome, 'pt-BR', { sensitivity: 'base' });
  return { linhas: linhas.sort(ordem), aGosto: gosto.sort(ordem) };
}

/** Soma as partes: as que se convertem entre si viram um número só, as outras ficam ao lado. */
function somarPartes(partes: Parte[], M: Medidas): string {
  const baldes: { u: string; q: number; ing: string }[] = [];
  const textos: string[] = [];
  // peso primeiro: na hora de comprar, "91 g de manteiga" ajuda mais que "7 colheres de sopa"
  const ordenadas = [...partes].sort((a, b) => Number(!!b.q && !!M.GR[b.u]) - Number(!!a.q && !!M.GR[a.u]));
  for (const p of ordenadas) {
    if (p.q == null) {
      const t = textoParte(p, M);
      if (t && !textos.includes(t)) textos.push(t);
      continue;
    }
    let b = baldes.find((x) => M.paraUnidade(p.q!, p.u, x.u, p.ing) != null);
    if (b) b.q += M.paraUnidade(p.q, p.u, b.u, p.ing)!;
    else baldes.push((b = { u: p.u, q: p.q, ing: p.ing }));
  }
  return [...baldes.map((b) => textoQtd(b.q, b.u, b.ing, M)), ...textos].join(' + ');
}

function textoParte(p: Parte, M: Medidas): string {
  if (p.q != null) return textoQtd(p.q, p.u, p.ing, M);
  const n = p.u && p.u !== 'un' ? M.nomeU(p.u, 1) : '';
  if (p.texto) return p.texto + (n ? ' ' + n : '') + (p.fator !== 1 ? ' (×' + fmt(p.fator) + ')' : '');
  return n;
}

/** "500 g", "1,2 kg", "1¾ xícara", "3" (unidades). Volumes viram a medida caseira mais prática. */
export function textoQtd(q: number, u: string, ing: string, M: Medidas): string {
  if (u === 'g' && q >= 1000 && M.GR.kg) return fmt(Math.round(q / 100) / 10) + ' kg';
  // colheres e xícaras viram a medida caseira mais prática (9 cc -> 3 cs); ml fica em ml (como vem na embalagem)
  const c = u === 'ml' ? { q, u } : M.converter(q, u, ing, { modo: 'auto', fator: 1, alt: {} });
  const n = c.u === 'un' || !c.u ? '' : M.nomeU(c.u, c.q);
  return M.fmtU(c.q, c.u) + (n ? ' ' + n : '');
}

/* ---------- datas (dia local, semana começando na segunda) ---------- */

export function hojeISO(d = new Date()): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function somarDias(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return hojeISO(d);
}

/** Segunda-feira da semana do dia. */
export function inicioSemana(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  return somarDias(iso, -((d.getDay() + 6) % 7));
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "seg, 8 dez" */
export function nomeDia(iso: string, comSemana = true): string {
  const d = new Date(iso + 'T12:00:00');
  return (comSemana ? DIAS[d.getDay()] + ', ' : '') + d.getDate() + ' ' + MESES[d.getMonth()];
}

/** "8 a 14 dez" / "29 dez a 4 jan" */
export function nomeSemana(seg: string): string {
  const dom = somarDias(seg, 6);
  const a = new Date(seg + 'T12:00:00');
  const b = new Date(dom + 'T12:00:00');
  return a.getMonth() === b.getMonth() ? `${a.getDate()} a ${nomeDia(dom, false)}` : `${nomeDia(seg, false)} a ${nomeDia(dom, false)}`;
}

/* ---------- exportar ---------- */

export type Exportar = { titulo: string; pratos: { nome: string; fator: number; dia: string | null }[]; lista: ListaCompras; tenho: Set<string> };

function linhaTexto(l: LinhaCompra): string {
  const extra = [l.opcional ? 'opcional' : '', l.aGosto && l.qtd ? 'e a gosto' : '', l.alternativas.length ? 'ou ' + l.alternativas.join(' ou ') : ''].filter(Boolean).join('; ');
  return l.nome + (l.qtd ? ' — ' + l.qtd : '') + (extra ? ' (' + extra + ')' : '');
}

function pratoTexto(p: Exportar['pratos'][number]): string {
  return p.nome + (p.fator !== 1 ? ' ×' + fmt(p.fator) : '') + (p.dia ? ' (' + nomeDia(p.dia) + ')' : '');
}

/** Texto para compartilhar/copiar (WhatsApp, Notas…). Itens marcados "já tenho" ficam de fora. */
export function exportarTexto(e: Exportar): string {
  const falta = e.lista.linhas.filter((l) => !e.tenho.has(l.chave));
  const gosto = e.lista.aGosto.filter((l) => !e.tenho.has(l.chave));
  const out = [e.titulo, '', 'Pratos:', ...e.pratos.map((p) => '• ' + pratoTexto(p)), '', 'Comprar:', ...falta.map((l) => '☐ ' + linhaTexto(l))];
  if (gosto.length) out.push('', 'A gosto:', ...gosto.map((l) => '☐ ' + l.nome));
  return out.join('\n');
}
