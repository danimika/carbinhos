/*
 * Estoque: só o que a pessoa cadastrou. Três jeitos de controlar:
 *  - embalagem: fechadas (duram meses) separadas da aberta (dura dias), ex.: 3 caixinhas + 170 ml
 *  - total: um número só, por peso ou unidade (ex.: 1000 g de patinho, 12 ovos)
 *  - nivel: temperos e básicos, sem quantidade (tenho / acabando / acabou)
 * As contas ficam aqui; o banco só grava o resultado (e recusa se outro aparelho mexeu antes).
 */
import { percorrerItens } from './compras.ts';
import { chaveIng, fmt, qtdNum, type Medidas } from './medidas.ts';
import type { Item, Receita } from './tipos.ts';

export type TipoEstoque = 'embalagem' | 'total' | 'nivel';
export type Nivel = 'tenho' | 'acabando' | 'acabou';
export type Motivo = 'cadastro' | 'fiz' | 'desfez' | 'comprei' | 'usei' | 'acabou' | 'fora' | 'ajuste';

export type ItemEstoque = {
  id: string;
  ingrediente: string;
  tipo: TipoEstoque;
  unidade: string; // em que o conteúdo é contado: g, ml ou un
  embalagem: string; // 'caixinha', 'pote'… (só tipo embalagem)
  tamanho: number; // quanto vem em cada embalagem
  fechadas: number;
  resto: number; // embalagem: o que sobrou na aberta; total: tudo o que tem
  abertaEm: string | null; // AAAA-MM-DD
  vistoEm: string | null; // última vez que respondeu "ainda tenho"
  avisoDias: number;
  nivel: Nivel;
  versao: number; // muda a cada gravação: evita um aparelho gravar por cima do outro
};

/** O que um "Fiz" tirou de cada item (para devolver ao desfazer). */
export type Movimento = { estoque: string; qtd: number; abertaAntes: string | null };

/** Uma mudança pronta para gravar: o item como fica e o que registrar. */
export type Mudanca = { item: ItemEstoque; motivo: Motivo; qtd: number; abertaAntes: string | null };

export const EMBALAGENS: { v: string; um: string; varios: string; fem: boolean }[] = [
  { v: 'caixinha', um: 'caixinha', varios: 'caixinhas', fem: true },
  { v: 'pote', um: 'pote', varios: 'potes', fem: false },
  { v: 'pacote', um: 'pacote', varios: 'pacotes', fem: false },
  { v: 'garrafa', um: 'garrafa', varios: 'garrafas', fem: true },
  { v: 'lata', um: 'lata', varios: 'latas', fem: true },
  { v: 'vidro', um: 'vidro', varios: 'vidros', fem: false },
  { v: 'copo', um: 'copo', varios: 'copos', fem: false },
  { v: 'envelope', um: 'envelope', varios: 'envelopes', fem: false },
  { v: 'sache', um: 'sachê', varios: 'sachês', fem: false },
  { v: 'tablete', um: 'tablete', varios: 'tabletes', fem: false },
];
export const embalagemDe = (v: string) => EMBALAGENS.find((e) => e.v === v) ?? EMBALAGENS[0];

const redondo = (n: number) => Math.round(n * 100) / 100;

/** Tudo o que tem, na unidade do item (fechadas + aberta). */
export function totalDe(i: ItemEstoque): number {
  return i.tipo === 'embalagem' ? redondo(i.fechadas * i.tamanho + i.resto) : i.resto;
}

export function acabou(i: ItemEstoque): boolean {
  return i.tipo === 'nivel' ? i.nivel === 'acabou' : totalDe(i) <= 0;
}

/** "170 ml", "1,2 kg", "12" (unidades). */
export function qtdEstoque(q: number, u: string): string {
  if (u === 'g' && q >= 1000) return fmt(redondo(q / 1000)) + ' kg';
  if (u === 'un') return fmt(q) + (q > 1 ? ' unidades' : ' unidade');
  return (q >= 10 ? String(Math.round(q)) : fmt(q)) + ' ' + u;
}

/** Desconta q: sai primeiro da aberta, depois abre as fechadas que precisar. Se faltar, zera. */
export function descontar(i: ItemEstoque, q: number, dia: string): { item: ItemEstoque; usado: number; falta: number } {
  if (i.tipo === 'nivel' || !(q > 0)) return { item: i, usado: 0, falta: 0 };
  const tem = totalDe(i);
  const usado = redondo(Math.min(tem, q));
  const falta = redondo(q - usado);
  if (i.tipo === 'total') return { item: { ...i, resto: redondo(i.resto - usado) }, usado, falta };
  if (usado < i.resto) return { item: { ...i, resto: redondo(i.resto - usado) }, usado, falta };
  // a aberta acabou: o que falta sai das fechadas
  const precisa = redondo(usado - i.resto);
  const abre = Math.ceil(redondo(precisa / i.tamanho));
  const resto = redondo(abre * i.tamanho - precisa);
  return { item: { ...i, fechadas: i.fechadas - abre, resto, abertaEm: resto > 0 ? dia : null, vistoEm: null }, usado, falta };
}

/** Devolve q (desfez o "Fiz"). O que passar do tamanho volta a ser embalagem fechada. */
export function devolver(i: ItemEstoque, q: number, abertaAntes: string | null): ItemEstoque {
  if (i.tipo === 'nivel' || !(q > 0)) return i;
  if (i.tipo === 'total') return { ...i, resto: redondo(i.resto + q) };
  const soma = redondo(i.resto + q);
  const cheias = Math.floor(soma / i.tamanho + 1e-9);
  const resto = Math.max(0, redondo(soma - cheias * i.tamanho));
  return { ...i, fechadas: i.fechadas + cheias, resto, abertaEm: resto > 0 ? (abertaAntes ?? i.abertaEm) : null, vistoEm: resto > 0 ? i.vistoEm : null };
}

/** "Acabou" / "Joguei fora": embalagem perde só a aberta; total zera. */
export function darBaixa(i: ItemEstoque): { item: ItemEstoque; usado: number } {
  if (i.tipo === 'nivel') return { item: { ...i, nivel: 'acabou' }, usado: 0 };
  return { item: { ...i, resto: 0, abertaEm: null, vistoEm: null }, usado: i.resto };
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000);
}

/** Aberta há tempo demais desde que abriu (ou desde o último "ainda tenho"). */
export function precisaVer(i: ItemEstoque, hoje: string): boolean {
  if (i.tipo !== 'embalagem' || i.resto <= 0 || !i.abertaEm) return false;
  return diasEntre(i.vistoEm ?? i.abertaEm, hoje) >= i.avisoDias;
}

export function textoAberta(i: ItemEstoque, hoje: string): string {
  if (!i.abertaEm) return '';
  const n = diasEntre(i.abertaEm, hoje);
  const a = embalagemDe(i.embalagem).fem ? 'aberta' : 'aberto';
  return a + (n <= 0 ? ' hoje' : n === 1 ? ' ontem' : ` há ${n} dias`);
}

/** "3 caixinhas fechadas + 1 aberta", "800 g", "nada". */
export function textoEstoque(i: ItemEstoque): string {
  if (i.tipo === 'nivel') return i.nivel === 'tenho' ? 'Tenho' : i.nivel === 'acabando' ? 'Acabando' : 'Acabou';
  if (totalDe(i) <= 0) return 'Acabou';
  if (i.tipo === 'total') return qtdEstoque(i.resto, i.unidade);
  const e = embalagemDe(i.embalagem);
  const f = i.fechadas ? `${i.fechadas} ${i.fechadas === 1 ? e.um : e.varios} ${e.fem ? 'fechada' : 'fechado'}${i.fechadas === 1 ? '' : 's'}` : '';
  const a = i.resto > 0 ? `1 ${f ? '' : e.um + ' '}${e.fem ? 'aberta' : 'aberto'}` : '';
  return [f, a].filter(Boolean).join(' + ');
}

/* ---------- o que uma receita gasta ---------- */

/** q na unidade do item. A medida da receita pode ser a própria embalagem ("1 caixinha"). null = não dá para converter. */
export function paraEstoque(q: number, unidade: string, i: ItemEstoque, M: Medidas): number | null {
  const u = unidade || 'un';
  if (i.tipo === 'embalagem' && u === i.embalagem) return redondo(q * i.tamanho);
  const r = M.paraUnidade(q, u, i.unidade, i.ingrediente);
  return r == null ? null : redondo(r);
}

export type Uso = {
  estoque: string; // id do item
  qtd: number | null; // na unidade do estoque; null = não deu para calcular (a pessoa preenche)
  receita: string[]; // como a receita pede: "2 colheres de sopa", "a gosto"
  noLugarDe?: string; // a receita pede outro ingrediente e este é a alternativa
  incompleto?: boolean; // parte da receita não deu para converter: conferir a quantidade
  opcional: boolean; // só aparece como opcional: vem desmarcado
};

/** Os itens do estoque (com quantidade) que a receita usa, já multiplicados e somados. */
export function usoDaReceita(r: Receita, fator: number, todas: Receita[], estoque: ItemEstoque[], M: Medidas): Uso[] {
  const porChave = new Map(estoque.filter((i) => i.tipo !== 'nivel').map((i) => [chaveIng(i.ingrediente), i]));
  const usos = new Map<string, Uso>();
  percorrerItens(r, fator, todas, (it: Item, f: number) => {
    // o ingrediente pedido; se não tem em estoque, a primeira alternativa que tiver
    const opcoes = [it, ...(it.alternativas ?? [])]
      .map((x) => ({ x, e: porChave.get(chaveIng(x.ingrediente)) }))
      .filter((o): o is { x: Item; e: ItemEstoque } => !!o.e);
    const o = opcoes.find((c) => totalDe(c.e) > 0) ?? opcoes[0];
    if (!o) return;
    const n = qtdNum(o.x.qtd);
    const q = n == null ? null : paraEstoque(n * f, o.x.unidade, o.e, M);
    const nome = o.x.unidade === 'un' ? '' : M.nomeU(o.x.unidade, (n ?? 1) * f);
    const texto = n == null ? (it.aGosto ? 'a gosto' : [o.x.qtd, nome].filter(Boolean).join(' ')) : (M.fmtU(n * f, o.x.unidade) + ' ' + nome).trim();
    const u = usos.get(o.e.id);
    const noLugarDe = o.x === it ? undefined : it.ingrediente;
    const novo: Uso = { estoque: o.e.id, qtd: q, receita: texto ? [texto] : [], noLugarDe, incompleto: q == null, opcional: !!it.opcional };
    if (!u) usos.set(o.e.id, novo);
    else {
      // opcional não entra na soma do que é obrigatório
      if (it.opcional && !u.opcional) return;
      if (u.opcional && !it.opcional) usos.set(o.e.id, novo);
      else {
        u.qtd = q == null ? u.qtd : redondo((u.qtd ?? 0) + q);
        if (q == null) u.incompleto = true;
        if (texto) u.receita.push(texto);
      }
    }
  });
  return [...usos.values()];
}
