/*
 * Estoque: só o que a pessoa cadastrou. Três jeitos de controlar:
 *  - embalagem: fechadas (duram meses) separadas da aberta (dura dias), ex.: 3 caixinhas + 170 ml
 *  - total: um número só, por peso ou unidade (ex.: 1000 g de patinho, 12 ovos)
 *  - nivel: temperos e básicos, sem quantidade (tenho / acabando / acabou)
 * As contas ficam aqui; o banco só grava o resultado (e recusa se outro aparelho mexeu antes).
 */
import { altsDe, percorrerItens, type LinhaCompra, type ListaCompras } from './compras.ts';
import { chaveIng, fmt, qtdNum, type Medidas } from './medidas.ts';
import { substitutos } from './substituicoes.ts';
import type { Item, Receita, Substituicao } from './tipos.ts';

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

/** Um item do estoque que serve para o que a receita pede. */
export type OpcaoUso = {
  estoque: string; // id do item
  qtd: number | null; // na unidade do estoque; null = não deu para calcular (a pessoa preenche). Tempero não desconta: 0
  receita: string[]; // quanto a receita pede deste: "2 colheres de sopa", "a gosto"
  incompleto: boolean; // parte não deu para converter: conferir a quantidade
};
export type Uso = {
  pedido: string; // o ingrediente como está na receita
  opcoes: OpcaoUso[]; // ele mesmo, as opções "ou" e as substituições cadastradas que estão no estoque
  escolhida: string; // id do item; '' = usou outro, que não está no estoque
  opcional: boolean; // vem desmarcado
};

type Quanto = { ing: string; q: number | null; u: string };

/** O ingrediente pedido e tudo o que pode ir no lugar dele, cada um na sua quantidade. */
function opcoesPara(p: Quanto, alts: Quanto[], subs: Substituicao[], M: Medidas): Quanto[] {
  const item: Item = { qtd: p.q, unidade: p.u || 'un', ingrediente: p.ing, obs: '', aGosto: false };
  const trocas = substitutos(item, 1, subs, M).lista.map((x) => ({ ing: x.ingrediente, q: p.q == null ? null : x.q, u: x.unidade }));
  const vistos = new Set<string>();
  return [p, ...alts, ...trocas].filter((o) => !vistos.has(chaveIng(o.ing)) && vistos.add(chaveIng(o.ing)));
}

const porIngrediente = (estoque: ItemEstoque[]) => new Map(estoque.map((i) => [chaveIng(i.ingrediente), i]));

/** O que a pessoa costuma usar no lugar (chave do pedido -> chave do que usa), ex.: adoçante -> Truvia. */
export type Trocas = Record<string, string>;

/**
 * O que a receita gasta do estoque, já multiplicado e somado por ingrediente pedido.
 * naReceita: o que ela escolheu no ⓘ da receita (vale mais que tudo). costume: a última escolha, usada só quando
 * o pedido em si não está no estoque (é o caso de "adoçante", que é genérico).
 */
export function usoDaReceita(
  r: Receita, fator: number, todas: Receita[], estoque: ItemEstoque[], M: Medidas, subs: Substituicao[] = [], naReceita: Trocas = {}, costume: Trocas = {},
): Uso[] {
  const porChave = porIngrediente(estoque);
  const usos = new Map<string, Uso>();
  percorrerItens(r, fator, todas, (it, f) => {
    const n = qtdNum(it.qtd);
    const pedido = { ing: it.ingrediente.trim(), q: n == null ? null : n * f, u: it.unidade };
    const opcoes = opcoesPara(pedido, altsDe(it, f), subs, M).flatMap((o): OpcaoUso[] => {
      const e = porChave.get(chaveIng(o.ing));
      if (!e) return [];
      const nome = !o.u || o.u === 'un' ? '' : M.nomeU(o.u, o.q ?? 1);
      const texto = o.q == null ? (it.aGosto ? 'a gosto' : '') : (M.fmtU(o.q, o.u) + ' ' + nome).trim();
      const q = e.tipo === 'nivel' ? 0 : o.q == null ? null : paraEstoque(o.q, o.u, e, M);
      return [{ estoque: e.id, qtd: q, receita: texto ? [texto] : [], incompleto: q == null }];
    });
    if (!opcoes.length) return;
    const k = chaveIng(pedido.ing);
    const u = usos.get(k);
    if (!u || (u.opcional && !it.opcional)) usos.set(k, { pedido: pedido.ing, opcoes, escolhida: '', opcional: !!it.opcional });
    else if (!it.opcional || u.opcional) {
      // o mesmo ingrediente em outra parte da receita: soma opção por opção
      for (const o of opcoes) {
        const a = u.opcoes.find((x) => x.estoque === o.estoque);
        if (!a) continue;
        a.qtd = a.qtd == null || o.qtd == null ? (a.qtd ?? o.qtd) : redondo(a.qtd + o.qtd);
        a.incompleto ||= o.incompleto;
        a.receita.push(...o.receita);
      }
    }
  });
  const porId = new Map(estoque.map((i) => [i.id, i]));
  const conta = (id: string) => porId.get(id)?.tipo !== 'nivel';
  const out: Uso[] = [];
  for (const [k, u] of usos) {
    if (!u.opcoes.some((o) => conta(o.estoque))) continue; // só temperos: nada a descontar
    const da = (chave?: string) => u.opcoes.find((o) => chave && chaveIng(porId.get(o.estoque)!.ingrediente) === chaveIng(chave));
    const temEste = (o?: OpcaoUso) => o && !acabou(porId.get(o.estoque)!);
    const escolhaDela = naReceita[k];
    const doCostume = porChave.has(k) ? undefined : da(costume[k]);
    // escolheu no ⓘ algo que não está no estoque: não desconta nada
    const o = escolhaDela ? da(escolhaDela) : temEste(doCostume) ? doCostume : (u.opcoes.find(temEste) ?? u.opcoes[0]);
    out.push({ ...u, escolhida: o?.estoque ?? '' });
  }
  return out;
}

/* ---------- a lista de compras olhando o estoque ---------- */

/** Linha da lista. Com item, o ingrediente está no estoque; comprar: quanto sugerir no "Comprei" (embalagens, ou g/ml/un). */
export type LinhaLista = LinhaCompra & {
  item?: ItemEstoque;
  nota?: string;
  comprar?: number;
  outros?: ItemEstoque[]; // tem em casa e dá para usar no lugar
  troca?: boolean; // a pessoa disse que vai usar outro no lugar
};
export type ListaComEstoque = { linhas: LinhaLista[]; aGosto: LinhaLista[]; emCasa: LinhaLista[] };

/** Tira da lista o que o estoque cobre e troca a quantidade pelo que falta. */
export function comEstoque(lista: ListaCompras, estoque: ItemEstoque[], M: Medidas, hoje: string, subs: Substituicao[] = [], trocas: Trocas = {}): ListaComEstoque {
  const porChave = porIngrediente(estoque);
  const emCasa: LinhaLista[] = [];

  const olhar = (l: LinhaCompra): LinhaLista | null => {
    const partes = l.partes ?? [];
    // cada parte com as suas opções; uma opção só vale se servir para todas
    const porParte = (partes.length ? partes : [{ q: null, u: '', alts: [] }]).map((p) => opcoesPara({ ing: l.nome, q: p.q, u: p.u }, p.alts, subs, M));
    const quanto = (i: ItemEstoque): Quanto[] | null => {
      const qs = porParte.map((os) => os.find((o) => chaveIng(o.ing) === chaveIng(i.ingrediente)));
      return qs.every((x) => x != null) ? qs : null;
    };
    const lugar = trocas[l.chave] ? porChave.get(trocas[l.chave]) : undefined;
    const troca = lugar && quanto(lugar) ? lugar : undefined;
    const i = troca ?? porChave.get(l.chave);
    const outros = porParte[0].slice(1).flatMap((o) => {
      const x = porChave.get(chaveIng(o.ing));
      return x && x !== i && !acabou(x) && quanto(x) ? [x] : [];
    });
    if (!i) return outros.length ? { ...l, outros } : l;

    const base: LinhaLista = { ...l, item: i, troca: !!troca, nome: troca ? i.ingrediente : l.nome, qtd: troca ? '' : l.qtd, alternativas: troca ? [] : l.alternativas, link: troca ? undefined : l.link };
    const vez = troca ? `no lugar de ${l.nome}, ` : '';
    const guarda = (nota: string) => {
      emCasa.push({ ...base, nota: vez + nota });
      return null;
    };
    const um = i.tipo === 'embalagem' ? 1 : 0;
    const compra = (nota: string, comprar: number, qtd = base.qtd): LinhaLista => ({ ...base, qtd, nota: vez + nota, comprar, outros });
    if (i.tipo === 'nivel') return i.nivel === 'tenho' ? guarda('tenho') : compra(i.nivel === 'acabando' ? 'está acabando' : 'acabou', 0);

    const tem = totalDe(i);
    const nota = tem > 0 ? 'tem ' + textoEstoque(i) + (precisaVer(i, hoje) ? `, ${textoAberta(i, hoje)}: confira` : '') : 'acabou';
    if (!partes.length) return tem > 0 ? guarda(nota) : compra(nota, um); // só "a gosto"
    let precisa = 0;
    for (const p of quanto(i) ?? []) {
      const q = p.q == null ? null : paraEstoque(p.q, p.u, i, M);
      if (q == null) return compra(nota + (tem > 0 ? ', veja se dá' : ''), um); // sem conversão: não arrisca
      precisa += q;
    }
    const falta = redondo(precisa - tem);
    if (falta <= 0) return guarda(nota);
    if (i.tipo === 'total') return compra(nota, falta, qtdEstoque(falta, i.unidade));
    const n = Math.ceil(redondo(falta / i.tamanho));
    const e = embalagemDe(i.embalagem);
    return compra(`${nota}, ${tem > 0 ? (falta > 1 ? 'faltam' : 'falta') : 'precisa de'} ${qtdEstoque(falta, i.unidade)}`, n, `${n} ${n === 1 ? e.um : e.varios}`);
  };
  const passar = (ls: LinhaCompra[]) => ls.map(olhar).filter((l) => l != null);
  return { linhas: passar(lista.linhas), aGosto: passar(lista.aGosto), emCasa };
}

/** Pôs no estoque o que comprou: n embalagens, ou n na unidade do item; tempero volta a "tenho". */
export function comprei(i: ItemEstoque, n: number): ItemEstoque {
  if (i.tipo === 'nivel') return { ...i, nivel: 'tenho' };
  return i.tipo === 'embalagem' ? { ...i, fechadas: i.fechadas + n } : { ...i, resto: redondo(i.resto + n) };
}
