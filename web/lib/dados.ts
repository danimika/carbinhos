import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Categoria, Conversao, Dados, Grupo, Item, Passo, Receita, Tag, Unidade } from './tipos';

type LinhaReceita = {
  id: string; nome: string; rendimento: string | null; tempo_min: string | null;
  link_insta: string | null; foto_url: string | null; tags: string[] | null; categoria: string | null; obs: string | null; favorita: boolean;
};
type LinhaIngrediente = {
  receita_id: string; grupo: string; ordem: number; opcao: number; qtd: number | string | null; qtd_texto: string | null;
  unidade: string | null; ingrediente: string; obs: string | null; a_gosto: boolean; receita_link?: string | null;
};
type LinhaPasso = { receita_id: string; grupo: string; ordem: number; passo: string };

function falhou(e: PostgrestError | null): void {
  if (e) throw new Error(e.message);
}

/** Junta as linhas filhas em grupos, na ordem em que foram salvas (o grupo vira coluna na tela). */
function agrupar<L extends { receita_id: string; grupo: string; ordem: number }, T>(
  linhas: L[], porId: Record<string, Receita>, campo: 'grupos' | 'passos', mapear: (l: L) => T,
): void {
  for (const l of linhas) {
    const r = porId[l.receita_id];
    if (!r) continue;
    const lista = r[campo] as unknown as Grupo<T>[];
    let g = lista.find((x) => x.nome === (l.grupo || ''));
    if (!g) {
      g = { nome: l.grupo || '', itens: [] };
      lista.push(g);
    }
    (g.itens as (T & { _o?: number })[]).push(Object.assign(mapear(l) as object, { _o: l.ordem }) as T & { _o: number });
  }
  for (const r of Object.values(porId)) {
    for (const g of r[campo] as unknown as Grupo<{ _o?: number }>[]) {
      g.itens.sort((a, b) => (a._o ?? 0) - (b._o ?? 0));
      for (const it of g.itens) delete it._o;
    }
  }
}

export async function carregarDados(): Promise<Dados> {
  const sb = supabase();
  const [rec, ing, pas, uni, conv, tg, cat, cats] = await Promise.all([
    sb.from('receitas').select('*').order('criado_em'),
    sb.from('receita_ingredientes').select('*').order('id'),
    sb.from('receita_passos').select('*').order('id'),
    sb.from('unidades').select('*'),
    sb.from('conversoes').select('*').order('id'),
    sb.from('tags').select('*'),
    sb.from('ingredientes').select('nome'),
    sb.from('categorias').select('*').order('ordem').order('nome'),
  ]);
  for (const r of [rec, ing, pas, uni, conv, tg, cat, cats]) falhou(r.error);

  const porId: Record<string, Receita> = {};
  const receitas = (rec.data as LinhaReceita[]).map((r) => {
    const o: Receita = {
      id: r.id, nome: r.nome, rendimento: r.rendimento ?? '', tempo: r.tempo_min ?? '',
      insta: r.link_insta ?? '', foto: r.foto_url ?? '', obs: r.obs ?? '', tags: r.tags ?? [], categoria: r.categoria ?? '', favorita: r.favorita,
      grupos: [], passos: [],
    };
    porId[o.id] = o;
    return o;
  });
  // alternativas (opcao > 0) entram dentro do ingrediente principal da mesma ordem
  const linhasIng = ing.data as LinhaIngrediente[];
  const paraItem = (l: LinhaIngrediente): Item => ({
    qtd: l.qtd != null ? Number(l.qtd) : l.qtd_texto,
    unidade: l.unidade ?? '', ingrediente: l.ingrediente, obs: l.obs ?? '', aGosto: l.a_gosto,
  });
  const chave = (l: LinhaIngrediente) => l.receita_id + '\u0001' + (l.grupo || '') + '\u0001' + l.ordem;
  const alts: Record<string, Item[]> = {};
  for (const l of linhasIng) if (l.opcao > 0) (alts[chave(l)] ||= []).push(paraItem(l));
  agrupar<LinhaIngrediente, Item>(linhasIng.filter((l) => !l.opcao), porId, 'grupos', (l) => {
    const it = paraItem(l);
    if (l.receita_link) it.receita = l.receita_link;
    if (alts[chave(l)]) it.alternativas = alts[chave(l)];
    return it;
  });
  agrupar<LinhaPasso, Passo>(pas.data as LinhaPasso[], porId, 'passos', (l) => ({ passo: l.passo }));

  const tags = tg.data as Tag[];
  const oficiais = new Set(tags.map((t) => t.tag.toLowerCase()));
  const desconhecidas = new Set<string>();
  for (const r of receitas) for (const t of r.tags) if (!oficiais.has(t.toLowerCase())) desconhecidas.add(t);

  const nomes = new Set((cat.data as { nome: string }[]).map((c) => c.nome));
  for (const r of receitas) for (const g of r.grupos) for (const it of g.itens) nomes.add(it.ingrediente);

  return {
    receitas,
    unidades: (uni.data as Unidade[]).map((u) => ({ ...u, ml: u.ml != null ? Number(u.ml) : null, gramas: u.gramas != null ? Number(u.gramas) : null })),
    conversoes: (conv.data as Conversao[]).map((c) => ({ ...c, qtd: Number(c.qtd), qtd_equiv: Number(c.qtd_equiv) })),
    tags,
    categorias: cats.data as Categoria[],
    ingredientes: [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    tagsDesconhecidas: [...desconhecidas],
  };
}

/** O que o formulário manda para salvar_receita (ver supabase/migrations). */
export type ReceitaParaSalvar = {
  id: string; id_original: string; nome: string; rendimento: string; tempo: string;
  insta: string; foto: string; obs: string; tags: string[]; categoria: string;
  grupos: {
    nome: string;
    itens: {
      qtd: string; unidade: string; ingrediente: string; obs: string; aGosto: boolean; receita: string;
      alternativas: { qtd: string; unidade: string; ingrediente: string; obs: string }[];
    }[];
  }[];
  passos: { nome: string; itens: { passo: string }[] }[];
};

export async function salvarReceita(r: ReceitaParaSalvar): Promise<string> {
  const { data, error } = await supabase().rpc('salvar_receita', { r });
  falhou(error);
  return data as string;
}

/** Apaga e confere que apagou: sem permissão o banco apaga zero linhas, sem erro. */
async function apagarUm(tabela: string, coluna: string, valor: string | number): Promise<void> {
  const { data, error } = await supabase().from(tabela).delete().eq(coluna, valor).select(coluna);
  falhou(error);
  if (!data?.length) throw new Error('Não consegui apagar (sem permissão ou já não existe).');
}

export const apagarReceita = (id: string) => apagarUm('receitas', 'id', id);
export const apagarConversao = (id: number) => apagarUm('conversoes', 'id', id);

export async function marcarFavorita(id: string, valor: boolean): Promise<void> {
  const { data, error } = await supabase().from('receitas').update({ favorita: valor }).eq('id', id).select('id');
  falhou(error);
  if (!data?.length) throw new Error('Não consegui salvar a favorita.');
}

export async function salvarConversao(c: { ingrediente: string; qtd: string; unidade: string; qtd_equiv: string; unidade_equiv: string }): Promise<void> {
  const { error } = await supabase().rpc('salvar_conversao', { c });
  falhou(error);
}

export async function souDona(): Promise<boolean> {
  const { data, error } = await supabase().rpc('eh_dono');
  if (error) return false;
  return data === true;
}

/** Cria (antiga vazia) ou edita uma tag; renomear troca a tag em todas as receitas. */
export async function salvarTag(antiga: string, t: { tag: string; tipo: string; en: string }): Promise<void> {
  const { error } = await supabase().rpc('salvar_tag', { antiga, t });
  falhou(error);
}

/** Apaga a tag e tira de todas as receitas. */
export async function apagarTag(tag: string): Promise<void> {
  const { error } = await supabase().rpc('apagar_tag', { t: tag });
  falhou(error);
}

// ---- categorias (só a dona; o RLS barra o resto) ----
export async function criarCategoria(nome: string, ordem: number): Promise<void> {
  const { error } = await supabase().from('categorias').insert({ nome: nome.trim(), ordem });
  if (error?.code === '23505') throw new Error(`Já existe a categoria "${nome.trim()}".`);
  falhou(error);
}

/** Renomeia; as receitas acompanham (on update cascade). */
export async function renomearCategoria(antiga: string, nova: string): Promise<void> {
  const { data, error } = await supabase().from('categorias').update({ nome: nova.trim() }).eq('nome', antiga).select();
  if (error?.code === '23505') throw new Error(`Já existe a categoria "${nova.trim()}".`);
  falhou(error);
  if (!data?.length) throw new Error('Não foi possível renomear (sem permissão?).');
}

/** Grava a ordem das fileiras (posição na lista). */
export async function ordenarCategorias(nomes: string[]): Promise<void> {
  const sb = supabase();
  const rs = await Promise.all(nomes.map((nome, i) => sb.from('categorias').update({ ordem: i + 1 }).eq('nome', nome)));
  for (const r of rs) falhou(r.error);
}

/** Apaga; as receitas dela ficam sem categoria. */
export async function apagarCategoria(nome: string): Promise<void> {
  await apagarUm('categorias', 'nome', nome);
}
