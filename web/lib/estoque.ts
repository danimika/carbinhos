/*
 * Estoque: só o que a pessoa cadastrou. Três jeitos de controlar:
 *  - embalagem: fechadas (duram meses) separadas da aberta (dura dias), ex.: 3 caixinhas + 170 ml
 *  - total: um número só, por peso ou unidade (ex.: 1000 g de patinho, 12 ovos)
 *  - nivel: temperos e básicos, sem quantidade (tenho / acabando / acabou)
 * As contas ficam aqui; o banco só grava o resultado (e recusa se outro aparelho mexeu antes).
 */
import { altsDe, percorrerCompras, SEMPRE, type Alternativa, type LinhaCompra, type ListaCompras } from './compras.ts';
import { chaveIng, fmt, qtdNum, type Medidas } from './medidas.ts';
import { substitutos } from './substituicoes.ts';
import type { Item, Receita, Substituicao } from './tipos.ts';

export type TipoEstoque = 'embalagem' | 'total' | 'nivel';
export type Nivel = 'tenho' | 'acabando' | 'acabou';
export type Motivo = 'cadastro' | 'fiz' | 'desfez' | 'comprei' | 'usei' | 'acabou' | 'fora' | 'ajuste';

export const NIVEIS: { v: Nivel; t: string }[] = [{ v: 'tenho', t: 'Tenho' }, { v: 'acabando', t: 'Acabando' }, { v: 'acabou', t: 'Acabou' }];

export type Lote = { tamanho: number; fechadas: number };

export type ItemEstoque = {
  id: string;
  ingrediente: string;
  tipo: TipoEstoque;
  unidade: string; // em que o conteúdo é contado: g, ml ou un
  embalagem: string; // 'caixinha', 'pote'… (só tipo embalagem)
  tamanho: number; // quanto vem em cada embalagem (o tamanho da última compra)
  fechadas: number; // deste tamanho
  outros: Lote[]; // os outros tamanhos que já comprou; com 0 fechadas fica só para sugerir no "Comprei"
  resto: number; // embalagem: o que sobrou na aberta; total: tudo o que tem
  abertaTam: number | null; // de que tamanho é a aberta (null = tamanho)
  abertaEm: string | null; // AAAA-MM-DD
  vistoEm: string | null; // última vez que respondeu "ainda tenho"
  avisoDias: number;
  duraDias: number | null; // perecível: em quantos dias costuma estragar (null = não é)
  usarAte: string | null; // perecível: usar até este dia (null = congelado, ou sem pressa)
  nivel: Nivel;
  versao: number; // muda a cada gravação: evita um aparelho gravar por cima do outro
};

/** O que um "Fiz" tirou de cada item (para devolver ao desfazer). */
export type Movimento = { estoque: string; qtd: number; abertaAntes: string | null; abertas?: number[] | null; abertaTamAntes?: number | null };

/** Uma mudança pronta para gravar: o item como fica e o que registrar. */
export type Mudanca = { item: ItemEstoque; motivo: Motivo; qtd: number; abertaAntes: string | null; abertas?: number[]; abertaTamAntes?: number | null };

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

/** Todos os tamanhos, do menor para o maior (inclusive os que estão sem nenhuma fechada). */
export function lotesDe(i: ItemEstoque): Lote[] {
  return [{ tamanho: i.tamanho, fechadas: i.fechadas }, ...i.outros].sort((a, b) => a.tamanho - b.tamanho);
}
const comFechadas = (i: ItemEstoque) => lotesDe(i).filter((l) => l.fechadas > 0);
export const tamanhosDe = (i: ItemEstoque) => lotesDe(i).map((l) => l.tamanho);

/** Soma n (ou tira, se negativo) nas fechadas de um tamanho. */
export function mudarFechadas(i: ItemEstoque, tamanho: number, n: number): ItemEstoque {
  if (tamanho === i.tamanho) return { ...i, fechadas: Math.max(0, i.fechadas + n) };
  const tem = i.outros.some((l) => l.tamanho === tamanho);
  const outros = tem ? i.outros.map((l) => (l.tamanho === tamanho ? { ...l, fechadas: Math.max(0, l.fechadas + n) } : l)) : [...i.outros, { tamanho, fechadas: Math.max(0, n) }];
  return { ...i, outros };
}

/** Tamanhos que dá para abrir quando q passa do que sobrou na aberta (vazio = não precisa abrir). */
export function paraAbrir(i: ItemEstoque, q: number): number[] {
  return i.tipo === 'embalagem' && q > i.resto ? comFechadas(i).map((l) => l.tamanho) : [];
}

/** Tudo o que tem, na unidade do item (fechadas + aberta). */
export function totalDe(i: ItemEstoque): number {
  return i.tipo === 'embalagem' ? redondo(lotesDe(i).reduce((s, l) => s + l.fechadas * l.tamanho, i.resto)) : i.resto;
}

export function acabou(i: ItemEstoque): boolean {
  return i.tipo === 'nivel' ? i.nivel === 'acabou' : totalDe(i) <= 0;
}

// 1500 -> "1½"; 2150 -> "2,15" (a fração mais próxima, 2⅛, esconderia a diferença)
const milhar = (q: number) => (q % 250 === 0 ? fmt(q / 1000) : String(redondo(q / 1000)).replace('.', ','));

/** "170 ml", "1,2 kg", "12" (unidades). */
export function qtdEstoque(q: number, u: string): string {
  if (u === 'g' && q >= 1000) return milhar(q) + ' kg';
  if (u === 'ml' && q >= 1000) return milhar(q) + ' L';
  if (u === 'un') return fmt(q) + (q > 1 ? ' unidades' : ' unidade');
  return (q >= 10 ? String(Math.round(q)) : fmt(q)) + ' ' + u;
}

/** Desconta q: sai primeiro da aberta, depois abre as fechadas que precisar (a do tamanho escolhido, depois as menores). Se faltar, zera. */
export function descontar(i: ItemEstoque, q: number, dia: string, abrir?: number): { item: ItemEstoque; usado: number; falta: number; abertas: number[] } {
  if (i.tipo === 'nivel' || !(q > 0)) return { item: i, usado: 0, falta: 0, abertas: [] };
  const usado = redondo(Math.min(totalDe(i), q));
  const falta = redondo(q - usado);
  if (i.tipo === 'total' || usado < i.resto) return { item: { ...i, resto: redondo(i.resto - usado) }, usado, falta, abertas: [] };
  // a aberta acabou: o que falta sai das fechadas
  let precisa = redondo(usado - i.resto);
  let item: ItemEstoque = { ...i, resto: 0, abertaTam: null, abertaEm: null, vistoEm: null };
  const abertas: number[] = [];
  while (precisa > 0) {
    const ts = comFechadas(item).map((l) => l.tamanho);
    const t = abrir && ts.includes(abrir) ? abrir : ts[0];
    if (t == null) break;
    abertas.push(t);
    const resto = redondo(Math.max(0, t - precisa));
    precisa = redondo(Math.max(0, precisa - t));
    item = { ...mudarFechadas(item, t, -1), resto, abertaTam: resto > 0 ? t : null, abertaEm: resto > 0 ? dia : null };
  }
  return { item, usado, falta, abertas };
}

/** Devolve o que um "Fiz" tirou. As que ele abriu voltam a ser fechadas, se o que sobrou ainda completa. */
export function devolver(i: ItemEstoque, m: Omit<Movimento, 'estoque'>): ItemEstoque {
  if (i.tipo === 'nivel' || !(m.qtd > 0)) return i;
  let soma = redondo(i.resto + m.qtd);
  if (i.tipo === 'total') return { ...i, resto: soma };
  let item = i;
  const fechar = (t: number) => {
    soma = redondo(soma - t);
    item = mudarFechadas(item, t, 1);
  };
  for (const t of [...(m.abertas ?? [])].sort((a, b) => b - a)) if (soma >= t) fechar(t);
  // o que não cabe numa aberta só (abriu outra depois) vira fechada
  const cabe = (m.abertas ? m.abertaTamAntes : null) ?? i.abertaTam ?? i.tamanho;
  while (soma >= cabe) fechar(cabe);
  return { ...item, resto: soma, abertaTam: soma > 0 ? cabe : null, abertaEm: soma > 0 ? (m.abertaAntes ?? i.abertaEm) : null, vistoEm: soma > 0 ? i.vistoEm : null };
}

/** "Acabou" / "Joguei fora": embalagem perde só a aberta; total zera. */
export function darBaixa(i: ItemEstoque): { item: ItemEstoque; usado: number } {
  if (i.tipo === 'nivel') return { item: { ...i, nivel: 'acabou' }, usado: 0 };
  return { item: { ...i, resto: 0, abertaTam: null, abertaEm: null, vistoEm: null }, usado: i.resto };
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000);
}

/** Aberta há tempo demais desde que abriu (ou desde o último "ainda tenho"). */
export function precisaVer(i: ItemEstoque, hoje: string): boolean {
  if (i.tipo !== 'embalagem' || i.resto <= 0 || !i.abertaEm) return false;
  return diasEntre(i.vistoEm ?? i.abertaEm, hoje) >= i.avisoDias;
}

export const mais = (dia: string, n: number) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/** Perecível com dia marcado que ainda tem em casa: quantos dias faltam (negativo = já passou). null = não se aplica. */
export function diasParaUsar(i: ItemEstoque, hoje: string): number | null {
  return i.duraDias && i.usarAte && !acabou(i) ? diasEntre(hoje, i.usarAte) : null;
}

export function textoUsar(n: number): string {
  if (n < 0) return n === -1 ? 'era para usar até ontem' : `era para usar há ${-n} dias`;
  return n === 0 ? 'usar hoje' : n === 1 ? 'usar até amanhã' : `usar em até ${n} dias`;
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
  const ls = comFechadas(i);
  const n = ls.reduce((x, l) => x + l.fechadas, 0);
  // um tamanho só: "3 caixinhas fechadas"; mais de um: "1 pacote de 500 g + 2 de 1 kg fechados"
  const quais = ls.length > 1
    ? ls.map((l, k) => `${l.fechadas}${k ? '' : ' ' + (l.fechadas === 1 ? e.um : e.varios)} de ${qtdEstoque(l.tamanho, i.unidade)}`).join(' + ')
    : `${n} ${n === 1 ? e.um : e.varios}`;
  const f = n ? `${quais} ${e.fem ? 'fechada' : 'fechado'}${n === 1 ? '' : 's'}` : '';
  const a = i.resto > 0 ? `1 ${f ? '' : e.um + ' '}${e.fem ? 'aberta' : 'aberto'}` : '';
  return [f, a].filter(Boolean).join(' + ');
}

/** Depois do "Fiz", quanto sobrou: "2 caixinhas fechadas + 60 ml na aberta", "130 g no tablete aberto", "9 unidades". */
export function textoSobrou(i: ItemEstoque): string {
  if (i.tipo !== 'embalagem' || i.resto <= 0) return textoEstoque(i);
  const e = embalagemDe(i.embalagem);
  const [na, aberta] = e.fem ? ['na', 'aberta'] : ['no', 'aberto'];
  const resto = qtdEstoque(i.resto, i.unidade);
  return comFechadas(i).length ? `${textoEstoque({ ...i, resto: 0 })} + ${resto} ${na} ${aberta}` : `${resto} ${na} ${e.um} ${aberta}`;
}

/** O "tem → sobra" do Fiz. Sem fechadas na conta, a embalagem aparece uma vez só: ["573 g no pacote aberto", "533 g"]. */
export function temSobra(antes: ItemEstoque, depois: ItemEstoque): [string, string] {
  const soAberta = antes.tipo === 'embalagem' && !comFechadas(antes).length && !acabou(depois);
  // abriu a última fechada: diz quanto vinha nela ("1 pacote fechado (1 kg)" → "960 g no pacote aberto")
  const vinha = antes.tipo === 'embalagem' && antes.resto <= 0 && depois.resto > 0 && !comFechadas(depois).length ? ` (${qtdEstoque(totalDe(antes), antes.unidade)})` : '';
  return [textoSobrou(antes) + vinha, soAberta ? qtdEstoque(depois.resto, depois.unidade) : acabou(depois) ? 'nada' : textoSobrou(depois)];
}

/** Quase acabando: tempero marcado assim; com quantidade, quando o que sobrou não dá para usar o mesmo tanto de novo. */
export function quaseAcabando(i: ItemEstoque, usado = 0): boolean {
  return i.tipo === 'nivel' ? i.nivel === 'acabando' : !acabou(i) && totalDe(i) < usado;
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
  semConversao?: string[]; // medidas da receita que não sei passar para a unidade do item
  troca?: boolean; // é outro ingrediente no lugar (cebola em pó por cebola), não o pedido nem um "ou" da receita
  // "ou saquê seco + adoçante": usa todos juntos. estoque é a junção dos ids; nome, como a receita chama
  nome?: string;
  partes?: (OpcaoUso & { pedido: string })[];
};
/** Os itens que uma opção usa: ela mesma, ou cada um da combinação. */
export const partesDe = (o?: OpcaoUso): (OpcaoUso & { pedido?: string })[] => (o ? (o.partes ?? [o]) : []);
export type Uso = {
  pedido: string; // o ingrediente como está na receita
  opcoes: OpcaoUso[]; // ele mesmo, as opções "ou" e as substituições cadastradas que estão no estoque
  escolhida: string; // id do item; '' = usou outro, que não está no estoque
  soTempero: boolean; // nenhuma opção tem quantidade: não há o que descontar
  opcional: boolean; // vem desmarcado
};

type Quanto = Alternativa & { serve?: boolean }; // serve: o pedido é genérico (gordura) e este é um deles

/** O ingrediente pedido e tudo o que pode ir no lugar dele, cada um na sua quantidade. */
function opcoesPara(p: Quanto, alts: Quanto[], subs: Substituicao[], M: Medidas): Quanto[] {
  const item: Item = { qtd: p.q, unidade: p.u || 'un', ingrediente: p.ing, obs: '', aGosto: false };
  const trocas = substitutos(item, 1, subs, M).lista.map((x) => ({ ing: x.ingrediente, q: p.q == null ? null : x.q, u: x.unidade, serve: !!x.serve }));
  const vistos = new Set<string>();
  return [p, ...alts, ...trocas].filter((o) => !vistos.has(chaveIng(o.ing)) && vistos.add(chaveIng(o.ing)));
}

const porIngrediente = (estoque: ItemEstoque[]) => new Map(estoque.map((i) => [chaveIng(i.ingrediente), i]));

/**
 * De cada ingrediente de uma combinação, o item do estoque que serve: ele mesmo, o que ela costuma usar ou um substituto.
 * null se falta algum. Água e sal, que toda cozinha tem, não contam.
 */
function itensDaCombinacao(com: Quanto[], porChave: Map<string, ItemEstoque>, subs: Substituicao[], M: Medidas, costume: Trocas): { n: number; item: ItemEstoque }[] | null {
  const out: { n: number; item: ItemEstoque }[] = [];
  for (const [n, c] of com.entries()) {
    const k = chaveIng(c.ing);
    if (SEMPRE.test(k) && !porChave.has(k)) continue;
    const bons = opcoesPara(c, [], subs, M).flatMap((o) => porChave.get(chaveIng(o.ing)) ?? []).filter((i) => !acabou(i));
    const item = bons.find((i) => chaveIng(i.ingrediente) === k) ?? bons.find((i) => chaveIng(i.ingrediente) === costume[k]) ?? bons[0];
    if (!item) return null;
    out.push({ n, item });
  }
  return out.length ? out : null;
}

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
  percorrerCompras(r, fator, todas, (it, f, _, nota) => {
    const n = qtdNum(it.qtd);
    const pedido = { ing: it.ingrediente.trim(), q: n == null ? null : n * f, u: it.unidade };
    const opcaoDe = (o: Quanto, e: ItemEstoque): OpcaoUso => {
      const nome = !o.u || o.u === 'un' ? '' : M.nomeU(o.u, o.q ?? 1);
      const texto = o.q == null ? (it.aGosto ? 'a gosto' : '') : (M.fmtU(o.q, o.u) + ' ' + nome).trim() + (nota ? ` (${nota})` : '');
      const q = e.tipo === 'nivel' ? 0 : o.q == null ? null : paraEstoque(o.q, o.u, e, M);
      return { estoque: e.id, qtd: q, receita: texto ? [texto] : [], incompleto: q == null, ...(q == null && o.q != null && { semConversao: [o.u || 'un'] }), ...(o.serve === false && { troca: true }) };
    };
    const opcoes = opcoesPara(pedido, altsDe(it, f), subs, M).flatMap((o): OpcaoUso[] => {
      if (!o.com) {
        const e = porChave.get(chaveIng(o.ing));
        return e ? [opcaoDe(o, e)] : [];
      }
      const partes = itensDaCombinacao(o.com, porChave, subs, M, { ...costume, ...naReceita })?.map(({ n: c, item }) => {
        const p = o.com![c];
        const q = opcoesPara(p, [], subs, M).find((x) => chaveIng(x.ing) === chaveIng(item.ingrediente))!;
        return { ...opcaoDe({ ...q, serve: undefined }, item), pedido: p.ing };
      });
      return partes ? [{ estoque: partes.map((p) => p.estoque).join('+'), nome: o.ing, qtd: null, receita: [], incompleto: false, partes }] : [];
    });
    if (!opcoes.length) return;
    const k = chaveIng(pedido.ing);
    const u = usos.get(k);
    if (!u || (u.opcional && !it.opcional)) usos.set(k, { pedido: pedido.ing, opcoes, escolhida: '', soTempero: false, opcional: !!it.opcional });
    else if (!it.opcional || u.opcional) {
      // o mesmo ingrediente em outra parte da receita: soma opção por opção
      for (const o of opcoes) {
        const a = u.opcoes.find((x) => x.estoque === o.estoque);
        if (!a) continue;
        const daqui = partesDe(o);
        partesDe(a).forEach((x, n) => {
          const y = daqui[n];
          x.qtd = x.qtd == null || y.qtd == null ? (x.qtd ?? y.qtd) : redondo(x.qtd + y.qtd);
          x.incompleto ||= y.incompleto;
          if (y.semConversao) x.semConversao = [...(x.semConversao ?? []), ...y.semConversao];
          x.receita.push(...y.receita);
        });
      }
    }
  });
  const porId = new Map(estoque.map((i) => [i.id, i]));
  const conta = (o: OpcaoUso) => partesDe(o).some((p) => porId.get(p.estoque)?.tipo !== 'nivel');
  const out: Uso[] = [];
  for (const [k, u] of usos) {
    const da = (chave?: string) => u.opcoes.find((o) => chave && chaveIng(o.nome ?? porId.get(o.estoque)!.ingrediente) === chaveIng(chave));
    const temEste = (o?: OpcaoUso) => o && partesDe(o).every((p) => !acabou(porId.get(p.estoque)!));
    const escolhaDela = naReceita[k];
    const doCostume = porChave.has(k) ? undefined : da(costume[k]);
    // escolheu no ⓘ algo que não está no estoque: não desconta nada
    const o = escolhaDela ? da(escolhaDela) : temEste(doCostume) ? doCostume : (u.opcoes.find(temEste) ?? u.opcoes[0]);
    const soTempero = !u.opcoes.some(conta);
    if (soTempero && (!o || o.troca)) continue; // não dá para saber se usou: não pergunta dele
    out.push({ ...u, escolhida: o?.estoque ?? '', soTempero });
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
  conjuntos?: { nome: string; itens: ItemEstoque[] }[]; // idem, usando mais de um junto (e tem o bastante de todos)
  confira?: boolean; // tem, mas a medida da receita não converte: não dá para saber se é o bastante
  troca?: boolean; // a pessoa disse que vai usar outro no lugar
};
export type ListaComEstoque = { linhas: LinhaLista[]; aGosto: LinhaLista[]; emCasa: LinhaLista[] };

/** Tira da lista o que o estoque cobre e troca a quantidade pelo que falta. */
export function comEstoque(lista: ListaCompras, estoque: ItemEstoque[], M: Medidas, hoje: string, subs: Substituicao[] = [], trocas: Trocas = {}): ListaComEstoque {
  const porChave = porIngrediente(estoque);
  const emCasa: LinhaLista[] = [];
  const cobreTudo = (i: ItemEstoque, ps: Quanto[]): boolean => {
    if (i.tipo === 'nivel') return true;
    const qs = ps.map((p) => (p.q == null ? 0 : paraEstoque(p.q, p.u, i, M))); // sem quantidade ("para pincelar"): qualquer tanto serve
    return qs.every((q) => q != null) && redondo(qs.reduce<number>((s, q) => s + q!, 0)) <= totalDe(i);
  };

  const olhar = (l: LinhaCompra): LinhaLista | null => {
    const partes = l.partes ?? [];
    // cada parte com as suas opções; uma opção só vale se servir para todas
    const porParte = (partes.length ? partes : [{ q: null, u: '', alts: [] }]).map((p) => opcoesPara({ ing: l.nome, q: p.q, u: p.u }, p.alts, subs, M));
    const quanto = (i: ItemEstoque): Quanto[] | null => {
      const qs = porParte.map((os) => os.find((o) => chaveIng(o.ing) === chaveIng(i.ingrediente)));
      return qs.every((x) => x != null) ? qs : null;
    };
    // genérico ("gordura"): se tem algum que cobre tudo, não falta; o que ela costuma usar vem primeiro
    if (!porChave.has(l.chave)) {
      const servem = porParte[0].flatMap((o) => (o.serve ? [porChave.get(chaveIng(o.ing))] : [])).filter((x) => x != null);
      const cobre = [...servem].sort((a, b) => +(chaveIng(b.ingrediente) === trocas[l.chave]) - +(chaveIng(a.ingrediente) === trocas[l.chave]))
        .find((x) => {
          const ps = quanto(x);
          return ps && !(x.tipo === 'nivel' ? x.nivel !== 'tenho' : acabou(x)) && cobreTudo(x, partes.length ? ps : []);
        });
      if (cobre) {
        emCasa.push({ ...l, item: cobre, nota: `pode ser ${cobre.ingrediente}: ${cobre.tipo === 'nivel' ? 'tenho' : 'tem ' + textoEstoque(cobre)}` });
        return null;
      }
    }
    // "ou saquê seco + adoçante": só vale se todas as receitas dão essa opção e tem o bastante de cada um
    const conjuntos = porParte[0].flatMap((o) => {
      const ps = o.com ? porParte.map((os) => os.find((x) => x.com && chaveIng(x.ing) === chaveIng(o.ing))?.com) : [];
      const itens = o.com && ps.every((p) => p?.length === o.com!.length) ? itensDaCombinacao(o.com, porChave, subs, M, trocas) : null;
      const da = itens?.every(({ n, item }) => cobreTudo(item, ps.map((p) => opcoesPara(p![n], [], subs, M).find((x) => chaveIng(x.ing) === chaveIng(item.ingrediente))!)));
      return da ? [{ nome: o.ing, itens: itens!.map((x) => x.item) }] : [];
    });
    const junto = conjuntos.find((c) => chaveIng(c.nome) === trocas[l.chave]);
    if (junto) {
      emCasa.push({ ...l, nome: junto.nome, qtd: '', alternativas: [], link: undefined, item: junto.itens[0], troca: true, nota: `no lugar de ${l.nome}` });
      return null;
    }
    const lugar = trocas[l.chave] ? porChave.get(trocas[l.chave]) : undefined;
    const troca = lugar && quanto(lugar) ? lugar : undefined;
    const i = troca ?? porChave.get(l.chave);
    const outros = porParte[0].slice(1).flatMap((o) => {
      const x = porChave.get(chaveIng(o.ing));
      return x && x !== i && !acabou(x) && quanto(x) ? [x] : [];
    });
    if (!i) return outros.length || conjuntos.length ? { ...l, outros, conjuntos } : l;

    const base: LinhaLista = { ...l, item: i, troca: !!troca, nome: troca ? i.ingrediente : l.nome, qtd: troca ? '' : l.qtd, alternativas: troca ? [] : l.alternativas, link: troca ? undefined : l.link };
    const vez = troca ? `no lugar de ${l.nome}, ` : '';
    const guarda = (nota: string) => {
      emCasa.push({ ...base, nota: vez + nota });
      return null;
    };
    const um = i.tipo === 'embalagem' ? 1 : 0;
    const compra = (nota: string, comprar: number, qtd = base.qtd): LinhaLista => ({ ...base, qtd, nota: vez + nota, comprar, outros, conjuntos });
    if (i.tipo === 'nivel') return i.nivel === 'tenho' ? guarda('tenho') : compra(i.nivel === 'acabando' ? 'está acabando' : 'acabou', 0);

    const tem = totalDe(i);
    const nota = tem > 0 ? 'tem ' + textoEstoque(i) + (precisaVer(i, hoje) ? `, ${textoAberta(i, hoje)}: confira` : '') : 'acabou';
    if (!partes.length) return tem > 0 ? guarda(nota) : compra(nota, um); // só "a gosto"
    let precisa = 0;
    for (const p of quanto(i) ?? []) {
      const q = p.q == null ? null : paraEstoque(p.q, p.u, i, M);
      if (q == null) return { ...compra(nota + (tem > 0 ? ', veja se dá' : ''), um), confira: tem > 0 }; // sem conversão: não arrisca
      precisa += q;
    }
    const falta = redondo(precisa - tem);
    if (falta <= 0) return guarda(nota);
    if (i.tipo === 'total') return compra(nota, falta, qtdEstoque(falta, i.unidade));
    const n = Math.ceil(redondo(falta / i.tamanho));
    const e = embalagemDe(i.embalagem);
    return compra(`${nota}, ${tem > 0 ? (falta > 1 ? 'faltam' : 'falta') : 'precisa de'} ${qtdEstoque(falta, i.unidade)}`, n, `${n} ${n === 1 ? e.um : e.varios} de ${qtdEstoque(i.tamanho, i.unidade)}`);
  };
  const passar = (ls: LinhaCompra[]) => ls.map(olhar).filter((l) => l != null);
  return { linhas: passar(lista.linhas), aGosto: passar(lista.aGosto), emCasa };
}

/** Pôs no estoque o que comprou: n embalagens do tamanho t (que passa a ser o sugerido), ou n na unidade do item; tempero volta a "tenho". */
export function comprei(i: ItemEstoque, n: number, t = i.tamanho, hoje?: string): ItemEstoque {
  // perecível: se não tinha nenhum, começa a contar de hoje; se ainda tinha, vale o dia do mais antigo
  if (i.duraDias && hoje && acabou(i)) i = { ...i, usarAte: mais(hoje, i.duraDias) };
  if (i.tipo === 'nivel') return { ...i, nivel: 'tenho' };
  if (i.tipo === 'total') return { ...i, resto: redondo(i.resto + n) };
  const x = mudarFechadas(i, t, n);
  if (t === i.tamanho) return x;
  // a aberta sem tamanho anotado era do tamanho antigo
  return {
    ...x, tamanho: t, fechadas: x.outros.find((l) => l.tamanho === t)!.fechadas, abertaTam: x.resto > 0 ? (x.abertaTam ?? i.tamanho) : null,
    outros: [...x.outros.filter((l) => l.tamanho !== t), { tamanho: i.tamanho, fechadas: i.fechadas }],
  };
}
