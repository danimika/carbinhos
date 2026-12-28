/*
 * Quantidades e conversões.
 * Dentro do mesmo tipo (volume em ml, peso em gramas) converte direto; entre tipos usa as
 * conversões cadastradas do ingrediente (ex.: manteiga 1 cs = 13 g), ou as sem ingrediente,
 * que valem para todos.
 */
import type { Conversao, Item, Unidade, Vista } from './tipos.ts';
import { norm } from './texto.ts';

// [valor, como aparece, margem]. As comuns aceitam valor aproximado (resultado de conversão,
// ex.: 0,26 xícara -> ¼); as menos comuns só valem quando o número é praticamente exato (1/16 = 0,0625).
const FR: [number, string, number][] = [
  [0, '', 0.03], [1 / 16, '1/16', 0.004], [1 / 8, '⅛', 0.03], [1 / 6, '⅙', 0.004], [1 / 4, '¼', 0.03], [1 / 3, '⅓', 0.03],
  [3 / 8, '⅜', 0.004], [1 / 2, '½', 0.03], [5 / 8, '⅝', 0.004], [2 / 3, '⅔', 0.03], [3 / 4, '¾', 0.03], [5 / 6, '⅚', 0.004],
  [7 / 8, '⅞', 0.004], [1, '', 0.03],
];
const FRAC_ASCII: Record<string, string> = {
  '⅛': '1/8', '⅙': '1/6', '¼': '1/4', '⅓': '1/3', '⅜': '3/8', '½': '1/2', '⅝': '5/8', '⅔': '2/3', '¾': '3/4', '⅚': '5/6', '⅞': '7/8', '1/16': '1/16',
};

export function qtdNum(v: unknown): number | null {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(',', '.');
  if (!s) return null;
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[1] + +m[2] / +m[3];
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[1] / +m[2];
  return isNaN(+s) ? null : +s;
}

export function fracao(q: number): { i: number; f: string } | null {
  const i = Math.floor(q + 1e-9);
  const f = q - i;
  let best: [number, string, number] | null = null;
  for (const p of FR) {
    if (Math.abs(f - p[0]) < p[2] && (!best || Math.abs(f - p[0]) < Math.abs(f - best[0]))) best = p;
  }
  return best ? { i: best[0] === 1 ? i + 1 : i, f: best[1] } : null;
}

/** 0.5 -> "½", 1.5 -> "1½", 0.0625 -> "1/16", 1.0625 -> "1 1/16", 0.42 -> "0,4". */
export function fmt(q: number): string {
  const fr = fracao(q);
  if (fr) return (fr.i ? String(fr.i) + (fr.f.includes('/') ? ' ' : '') : '') + fr.f || '0';
  return String(Math.round(q * 10) / 10).replace('.', ',');
}

/** Quantidade para editar no formulário: 0.5 -> "1/2", 2.5 -> "2 1/2". */
export function qtdTexto(v: unknown): string {
  const q = qtdNum(v);
  if (q == null) return v == null ? '' : String(v);
  const fr = fracao(q);
  if (fr && fr.f) return (fr.i ? fr.i + ' ' : '') + FRAC_ASCII[fr.f];
  return String(Math.round(q * 1000) / 1000).replace('.', ',');
}

function bonito(q: number): boolean {
  return !!fracao(q) || q >= 10;
}

/** A conversão de "ovo" vale para "ovos", e a de "manteiga" vale para "manteiga sem sal". */
export function chaveIng(s: string): string {
  let k = chaves.get(s);
  if (k == null) {
    k = norm(s)
      .split(/\s+/)
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
      .join(' ');
    chaves.set(s, k);
  }
  return k;
}
const chaves = new Map<string, string>(); // os mesmos nomes são comparados milhares de vezes
export function casaIng(convIng: string, ing: string): boolean {
  const ci = chaveIng(convIng);
  const k = chaveIng(ing);
  return !ci || ci === k || (' ' + k + ' ').includes(' ' + ci + ' ');
}

type Aresta = [string, string, number];

export class Medidas {
  ML: Record<string, number> = {};
  GR: Record<string, number> = {};
  NOMES: Record<string, string> = {};
  ABREV: Record<string, string> = {};
  private conversoes: Conversao[];

  constructor(unidades: Unidade[], conversoes: Conversao[]) {
    this.conversoes = conversoes;
    for (const u of unidades) {
      this.NOMES[u.codigo] = u.nome;
      if (u.ml) this.ML[u.codigo] = Number(u.ml);
      if (u.gramas) this.GR[u.codigo] = Number(u.gramas);
      if (u.abrev) this.ABREV[u.codigo] = u.abrev;
    }
  }

  /** Nome da unidade no plural quando precisa: "colheres de sopa", "xícaras". */
  nomeU(u: string, q: number): string {
    const n = this.NOMES[u] || u || '';
    if (u === 'un') return '';
    if (q <= 1 || /^(ml|g|kg)$/.test(n)) return n;
    if (/^colher/.test(n)) return n.replace(/^colher/, 'colheres');
    return n.replace(/^(\S+)/, '$1s');
  }

  /** Abreviação usada no modo de preparo: cs, cc, g, unid. */
  abrevU(u: string, q: number): string {
    if (u === 'un') return 'unid.';
    if (this.ABREV[u] && this.ABREV[u] !== this.NOMES[u]) return this.ABREV[u];
    return this.nomeU(u, q);
  }

  /** Peso a partir de 10 g sai inteiro (153 g, não 152,8 g). */
  fmtU(q: number, u: string): string {
    return this.GR[u] && q >= 10 ? String(Math.round(q)) : fmt(q);
  }

  dimensao(u: string): [string, number] {
    if (this.ML[u]) return ['vol', this.ML[u]];
    if (this.GR[u]) return ['peso', this.GR[u]];
    return ['u:' + u, 1];
  }

  private conversoesDe(ing: string): Aresta[] {
    const l: Aresta[] = [];
    for (const c of this.conversoes) {
      if (!casaIng(c.ingrediente, ing)) continue;
      const a = this.dimensao(c.unidade);
      const b = this.dimensao(c.unidade_equiv);
      if (a[0] === b[0]) continue;
      const r = (c.qtd_equiv * b[1]) / (c.qtd * a[1]); // 1 base de a = r bases de b
      l.push([a[0], b[0], r], [b[0], a[0], 1 / r]);
    }
    return l;
  }

  /** Converte q de u para alvo; null quando não há caminho (ex.: g -> colher sem conversão). */
  paraUnidade(q: number, u: string, alvo: string, ing: string): number | null {
    if (u === alvo) return q;
    const a = this.dimensao(u);
    const b = this.dimensao(alvo);
    const base = q * a[1];
    if (a[0] === b[0]) return base / b[1];
    const arestas = this.conversoesDe(ing);
    const visto: Record<string, boolean> = { [a[0]]: true };
    const fila: [string, number][] = [[a[0], base]];
    while (fila.length) {
      const at = fila.shift()!;
      if (at[0] === b[0]) return at[1] / b[1];
      for (const e of arestas) {
        if (e[0] === at[0] && !visto[e[1]]) {
          visto[e[1]] = true;
          fila.push([e[1], at[1] * e[2]]);
        }
      }
    }
    return null;
  }

  /** Medidas em que este ingrediente pode aparecer (a original primeiro). */
  medidasPossiveis(it: Item): string[] {
    const q = qtdNum(it.qtd);
    if (q == null || !it.unidade) return [];
    const cands = [it.unidade, 'g', 'xicara', 'colher_sopa', 'colher_cha', 'ml', 'un'];
    // unidades das conversões específicas deste ingrediente (as genéricas não viram opção)
    for (const c of this.conversoes) {
      if (c.ingrediente && casaIng(c.ingrediente, it.ingrediente)) cands.push(c.unidade, c.unidade_equiv);
    }
    const vistos: Record<string, boolean> = {};
    return cands.filter((u) => {
      if (!u || vistos[u] || !this.NOMES[u]) return false;
      vistos[u] = true;
      return this.paraUnidade(q, it.unidade, u, it.ingrediente) != null;
    });
  }

  /** Quantidade como deve aparecer, conforme o modo escolhido e a troca por ingrediente. */
  converter(q: number, u: string, ing: string, vista: Vista): { q: number; u: string } {
    const alt = vista.alt[norm(ing)];
    if (alt) {
      const r0 = this.paraUnidade(q, u, alt, ing);
      if (r0 != null) return { q: r0, u: alt };
    }
    const m = vista.modo;
    if (m === 'original') return { q, u };
    if (m !== 'auto') {
      const r = this.paraUnidade(q, u, m, ing);
      return r == null ? { q, u } : { q: r, u: m };
    }
    if (!this.ML[u]) return { q, u };
    const ml = q * this.ML[u];
    for (const k of ['xicara', 'colher_sopa', 'colher_cha']) {
      if (!this.ML[k]) continue;
      const v = ml / this.ML[k];
      if (v >= (k === 'xicara' ? 0.25 : 1) && bonito(v)) return { q: v, u: k };
    }
    return { q, u };
  }

  /** "2 colheres de sopa", já convertido. null quando não tem quantidade numérica. */
  qtdLonga(it: Item, vista: Vista): { texto: string; u: string } | null {
    const q = qtdNum(it.qtd);
    if (q == null) {
      if (it.qtd == null || it.qtd === '') {
        const n = this.nomeU(it.unidade, 1);
        return n ? { texto: n, u: it.unidade } : null;
      }
      const n = this.nomeU(it.unidade, 1);
      return { texto: String(it.qtd) + (n ? ' ' + n : ''), u: it.unidade };
    }
    const c = this.converter(q * vista.fator, it.unidade, it.ingrediente, vista);
    const n = c.u === 'un' && c.u !== it.unidade ? 'unid.' : this.nomeU(c.u, c.q);
    return { texto: this.fmtU(c.q, c.u) + (n ? ' ' + n : ''), u: c.u };
  }

  /** Quantidade resumida para o modo de preparo: "400 g", "½ cc" (também a sugestão de um "a gosto"), "a gosto". */
  qtdCurta(it: Item, vista: Vista): string {
    const q = qtdNum(it.qtd);
    let t = '';
    if (q != null) {
      const c = this.converter(q * vista.fator, it.unidade, it.ingrediente, vista);
      const a = this.abrevU(c.u, c.q);
      t = this.fmtU(c.q, c.u) + (a ? ' ' + a : '');
    } else if (it.qtd) {
      t = String(it.qtd);
    }
    if (it.aGosto) return t || 'a gosto';
    return t;
  }

  /** Conversões cadastradas em texto: "1 colher de sopa = 13 g". */
  textoConv(c: Conversao): string {
    const nome = (u: string, q: number) => (u === 'un' ? (q > 1 ? 'unidades' : 'unidade') : this.nomeU(u, q));
    return `${this.fmtU(c.qtd, c.unidade)} ${nome(c.unidade, c.qtd)} = ${this.fmtU(c.qtd_equiv, c.unidade_equiv)} ${nome(c.unidade_equiv, c.qtd_equiv)}`;
  }

  /** Ex.: com 1 cs = 13 g, devolve "1 xícara ≈ 208 g" para ajudar a conferir. */
  exemploConv(c: Conversao): string | null {
    const a = this.dimensao(c.unidade)[0];
    const b = this.dimensao(c.unidade_equiv)[0];
    if ((a === 'vol' && b === 'peso') || (a === 'peso' && b === 'vol')) {
      const g = this.paraUnidade(1, 'xicara', 'g', c.ingrediente || '');
      if (g != null && this.ML.xicara) return '1 xícara ≈ ' + this.fmtU(g, 'g') + ' g';
    }
    return null;
  }
}

/* ---------- {ingrediente} no modo de preparo ---------- */

/** As opções "ou", uma lista por opção: [[nata], [saquê seco, adoçante]]. Mais de um = usa todos juntos. */
export function opcoesOu<T extends { ingrediente: string; junto?: boolean }>(alts: T[] = []): T[][] {
  const out: T[][] = [];
  let nova = true;
  for (const a of alts) {
    if (!a.junto) nova = true;
    if (!a.ingrediente.trim()) continue; // linha em branco: a seguinte ocupa o lugar dela
    if (nova) out.push([a]);
    else out[out.length - 1].push(a);
    nova = false;
  }
  return out;
}

/** Todos os ingredientes, com as alternativas logo depois do principal (para achar {nome} no preparo). */
export function ingredientesDe(grupos: { itens: Item[] }[]): Item[] {
  const itens = grupos.flatMap((g) => g.itens);
  // os de uma combinação ("ou saquê + adoçante") por último: {adoçante} é antes o adoçante da própria receita
  const juntos = itens.flatMap((it) => opcoesOu(it.alternativas).filter((xs) => xs.length > 1).flat());
  return [...itens.flatMap((it) => [it, ...(it.alternativas ?? []).filter((a) => !juntos.includes(a))]), ...juntos];
}

/** Ingredientes do grupo com o mesmo nome da etapa do preparo ("Molho" → grupo "Molho"): têm preferência nos {…} dessa etapa. */
export function ingsDoGrupo(grupos: { nome?: string; itens: Item[] }[], nome?: string): Item[] {
  const k = norm(nome ?? '');
  return k ? ingredientesDe(grupos.filter((g) => norm(g.nome ?? '') === k)) : [];
}

export function acharIng(lista: Item[], chave: string): Item | undefined {
  const k = norm(chave);
  if (!k) return undefined;
  const por = (f: (n: string) => boolean) => lista.find((it) => f(norm(it.ingrediente)));
  return (
    por((n) => n === k) ||
    por((n) => (' ' + n + ' ').includes(' ' + k + ' ')) ||
    por((n) => n.includes(k)) ||
    por((n) => !!n && k.includes(n))
  );
}

export type PartePasso = { texto: string } | { qtd: string };

/** "Seque o robalo {filé de robalo}." -> [texto, (400 g), texto] para a tela desenhar. */
export function partesDoPasso(texto: string, ings: Item[], curta: (it: Item) => string, preferidos: Item[] = []): PartePasso[] {
  const out: PartePasso[] = [];
  const re = /\{([^{}]+)\}/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) out.push({ texto: texto.slice(ultimo, m.index) });
    const partes = m[1].split(',');
    const chave = partes.shift()!.trim();
    const extra = partes.join(',').trim();
    const it = acharIng(preferidos, chave) || acharIng(ings, chave);
    const q = it ? curta(it) : chave;
    const dentro = [q, extra].filter(Boolean).join(', ');
    if (dentro) out.push({ qtd: '(' + dentro + ')' });
    ultimo = re.lastIndex;
  }
  if (ultimo < texto.length) out.push({ texto: texto.slice(ultimo) });
  return out;
}

/** Número como se digita: "0,5", "13" (nada de "½", para dar para mexer). */
export const paraCampo = (q: number) => String(q).replace('.', ',');
