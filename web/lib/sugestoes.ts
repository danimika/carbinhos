/*
 * "O que fazer": compara cada receita com o estoque (a mesma conta da lista de compras) e separa
 * o que falta em dois: o fresco, que estraga rápido e se compra na hora de qualquer jeito (carne, peixe,
 * fruta, verdura), e o resto. Uma receita que só não tem a carne vale mais que uma sem três itens de despensa.
 */
import { listaDeCompras, SEMPRE, type LinhaCompra } from './compras.ts';
import { acabou, comEstoque, diasParaUsar, precisaVer, type ItemEstoque, type LinhaLista } from './estoque.ts';
import { chaveIng, type Medidas } from './medidas.ts';
import type { Receita, Substituicao } from './tipos.ts';

export type Falta = { nome: string; qtd: string; nota: string; item?: ItemEstoque };
export type Sugestao = {
  receita: Receita;
  grupo: 'agora' | 'fresco' | 'pouco' | 'longe';
  fresco: Falta[]; // falta, mas compraria na hora de qualquer jeito
  outros: Falta[]; // falta da despensa ou da geladeira
  confere: string[]; // tem, mas não deu para saber se é o bastante
  trocas: string[]; // "monk fruit no lugar de adoçante"
  dispensa: string[]; // opcional ou a gosto, que não tem: dá para fazer sem
  logo: { nome: string; dias: number | null }[]; // aproveita o que está para vencer (null = aberto há um tempo)
};

/** Até quantos itens que não são frescos podem faltar para ainda ser "falta pouco". */
export const POUCO = 3;

// o que não é fresco mesmo levando o nome de carne, fruta ou verdura
const GUARDADO = /\b(po|seco|seca|desidratad[oa]|enlatad[oa]|pronta?|farinha|farofa|extrato|essencia|oleo|leite|molho|caldo|geleia|gordura|banha|pasta|creme|chantilly|cheesecake|pure|polpa|konjac|torresmo|pururuca|passata|pelado|manteiga|azeite|corante|refrigerante|vinagre|semente|semola|sal|flocos|doce de|low carb)\b/;
const FRESCO = new RegExp('\\b(' + [
  'carne', 'acem', 'patinho', 'file', 'bife', 'alcatra', 'picanha', 'musculo', 'coxao', 'lombo', 'pernil', 'costela', 'costelinha', 'figado', 'scalope', 'almondega', 'hamburguer',
  'frango', 'coxa', 'sobrecoxa', 'asa', 'asinha', 'linguica', 'salsicha',
  'peixe', 'salmao', 'atum', 'bacalhau', 'cacao', 'meca', 'sardinha', 'tilapia', 'truta', 'anchova', 'robalo', 'linguado', 'pescada', 'namorado', 'pargo', 'pintado', 'saint peter', 'tainha', 'cambucu', 'posta',
  'camarao', 'lula', 'polvo', 'tentaculo', 'mexilhao', 'vongole', 'marisco', 'ostra',
  'morango', 'mirtilo', 'limao', 'laranja', 'maca', 'cereja', 'pessego', 'fruta', 'banana', 'abacate', 'framboesa', 'amora', 'goiaba', 'yuzu',
  'abobrinha', 'abobora', 'kabocha', 'acelga', 'brocoli', 'couve', 'couve-flor', 'cenoura', 'cebola', 'alho', 'repolho', 'pepino', 'tomate', 'rucula', 'alface', 'espinafre', 'cogumelo', 'shiitake', 'shimeji',
  'aspargo', 'pimentao', 'renkon', 'bardana', 'gengibre', 'berinjela', 'chuchu', 'palmito fresco',
  'salsinha', 'cebolinha', 'coentro', 'cheiro-verde', 'dill', 'hortela', 'alecrim fresco', 'manjericao fresco', 'tomilho fresco', 'tempero verde', 'temperos verde',
].join('|') + ')\\b');

/** Estraga rápido: carne, peixe, fruta, verdura, erva fresca. O que a pessoa marcou no estoque vale mais que o nome. */
export function ehFresco(nome: string, item?: ItemEstoque): boolean {
  if (item?.duraDias) return true;
  const k = chaveIng(nome);
  return FRESCO.test(k) && !GUARDADO.test(k);
}

/** O mesmo produto pedido por outro nome: "suco de limão" sai do limão; "gema", do ovo; "orégano seco", do orégano; "caldo de carne", do caldo em pó. */
export function origemDe(nome: string): string | null {
  const k = chaveIng(nome).replace(/-siciliano/, ' siciliano');
  const m = k.match(/^(?:suco|raspa) de (.+)$/) ?? k.match(/^(.+) seco$/) ?? k.match(/^(limao siciliano) \(/);
  if (m) return m[1];
  if (/^caldo de \S+$/.test(k)) return k.replace('galinha', 'frango') + ' em po';
  return k === 'gema' || k === 'clara' ? 'ovo' : null;
}

export function sugerir(receitas: Receita[], todas: Receita[], estoque: ItemEstoque[], M: Medidas, subs: Substituicao[], hoje: string): Sugestao[] {
  const porChave = new Map(estoque.map((i) => [chaveIng(i.ingrediente), i]));
  const olhar = (l: LinhaCompra, trocas = {}) => comEstoque({ linhas: [l], aGosto: [] }, estoque, M, hoje, subs, trocas);
  const out: Sugestao[] = [];

  for (const receita of receitas) {
    const lista = listaDeCompras([{ receita, fator: 1 }], todas, M);
    if (!lista.linhas.length) continue;
    const s: Sugestao = { receita, grupo: 'longe', fresco: [], outros: [], confere: [], trocas: [], dispensa: [], logo: [] };
    const usados = new Set<ItemEstoque>();
    let generico = false; // achou em casa um que serve como o genérico (azeite para "gordura")

    const ver = (l: LinhaCompra, dispensavel: boolean) => {
      if (SEMPRE.test(chaveIng(l.nome)) && !porChave.has(l.chave)) return;
      const r = olhar(l);
      if (r.emCasa.length) {
        const i = r.emCasa[0].item!;
        generico ||= chaveIng(i.ingrediente) !== l.chave;
        return void usados.add(i);
      }
      const linha: LinhaLista = r.linhas[0];
      const tem = linha.item && !acabou(linha.item) ? linha.item : undefined;
      const duvida = tem && (linha.confira || tem.tipo === 'nivel') ? tem : undefined;
      // não tem o que a receita pede: vale outro que tem em casa e cobre a quantidade toda
      if (!duvida) for (const o of linha.outros ?? []) {
        if (!olhar(l, { [l.chave]: chaveIng(o.ingrediente) }).emCasa.length) continue;
        usados.add(o);
        s.trocas.push(`${o.ingrediente} no lugar de ${l.nome}`);
        return;
      }
      const juntos = duvida ? undefined : linha.conjuntos?.[0];
      if (juntos) {
        juntos.itens.forEach((i) => usados.add(i));
        s.trocas.push(`${juntos.nome} no lugar de ${l.nome}`);
        return;
      }
      const origem = porChave.get(origemDe(l.nome) ?? '');
      const talvez = duvida ?? (origem && !acabou(origem) ? origem : undefined) ?? linha.outros?.find((o) => olhar(l, { [l.chave]: chaveIng(o.ingrediente) }).linhas[0]?.confira);
      if (talvez) {
        usados.add(talvez);
        s.confere.push(talvez === linha.item ? l.nome : `${talvez.ingrediente} (para ${l.nome})`);
        return;
      }
      if (dispensavel) return void s.dispensa.push(l.nome);
      if (tem) usados.add(tem); // tem uma parte: ainda aproveita
      const f: Falta = { nome: l.nome, qtd: linha.qtd, nota: tem ? (linha.nota ?? '') : '', item: linha.item };
      (ehFresco(l.nome, linha.item) ? s.fresco : s.outros).push(f);
    };
    for (const l of lista.linhas) ver(l, !!l.opcional);
    for (const l of lista.aGosto) ver(l, true);

    // sem nada de quantidade em casa, "só falta o fresco" não quer dizer nada
    if (!generico && ![...usados].some((i) => i.tipo !== 'nivel')) continue;
    for (const i of usados) {
      const dias = diasParaUsar(i, hoje);
      if (dias != null ? dias <= 3 : precisaVer(i, hoje)) s.logo.push({ nome: i.ingrediente, dias });
    }
    s.grupo = s.outros.length ? (s.outros.length <= POUCO ? 'pouco' : 'longe') : s.fresco.length ? 'fresco' : 'agora';
    out.push(s);
  }
  // primeiro o que aproveita o que vai vencer; depois o que pede menos compra (o fresco pesa menos)
  const pressa = (s: Sugestao) => Math.min(99, ...s.logo.map((l) => l.dias ?? 3));
  return out.sort((a, b) => pressa(a) - pressa(b) || a.outros.length - b.outros.length || a.fresco.length - b.fresco.length
    || a.confere.length - b.confere.length || a.receita.nome.localeCompare(b.receita.nome, 'pt-BR'));
}
