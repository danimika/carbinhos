import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { qtdNum } from './medidas';
import type { Categoria, Comentario, Conversao, Dados, Substituicao, Feito, Meus, Grupo, Item, Nutricao, Passo, Receita, Tag, Unidade } from './tipos';
import type { Anotacao, TipoNota } from './anotacoes';
import type { ItemPlano } from './compras';
import type { ItemEstoque, Lote, Movimento, Mudanca, Nivel, TipoEstoque } from './estoque';

type LinhaReceita = {
  id: string; nome: string; rendimento: string | null; tempo_min: string | null;
  link_insta: string | null; foto_url: string | null; tags: string[] | null; categoria: string | null; obs: string | null; favorita: boolean; rascunho?: boolean; nutricao?: Nutricao | null; criado_em?: string; publicado_em?: string | null;
};
type LinhaIngrediente = {
  receita_id: string; grupo: string; ordem: number; opcao: number; qtd: number | string | null; qtd_texto: string | null;
  unidade: string | null; ingrediente: string; obs: string | null; a_gosto: boolean; opcional?: boolean; junto?: boolean; link?: string | null; receita_link?: string | null;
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

/**
 * O Supabase devolve no máximo 1000 linhas por pedido: busca em páginas até acabar.
 * (Com as receitas importadas, ingredientes e passos passam de 1000.)
 */
async function tudo(tabela: string, ordem: string) {
  const sb = supabase();
  const POR = 1000;
  const linhas: unknown[] = [];
  for (let de = 0; ; de += POR) {
    const r = await sb.from(tabela).select('*').order(ordem).range(de, de + POR - 1);
    if (r.error) return { data: null, error: r.error };
    linhas.push(...r.data);
    if (r.data.length < POR) return { data: linhas, error: null };
  }
}

export async function carregarDados(): Promise<Dados> {
  const sb = supabase();
  const [rec, ing, pas, uni, conv, tg, cat, cats, vts, subs] = await Promise.all([
    tudo('receitas', 'criado_em'),
    tudo('receita_ingredientes', 'id'),
    tudo('receita_passos', 'id'),
    sb.from('unidades').select('*'),
    sb.from('conversoes').select('*').order('id'),
    sb.from('tags').select('*'),
    tudo('ingredientes', 'nome'),
    sb.from('categorias').select('*').order('ordem').order('nome'),
    sb.from('receita_votos').select('*'),
    // tabela nova: se ainda não existir no banco, o site segue sem substituições
    sb.from('substituicoes').select('*').order('id'),
  ]);
  for (const r of [rec, ing, pas, uni, conv, tg, cat, cats, vts]) falhou(r.error);

  const porId: Record<string, Receita> = {};
  const receitas = (rec.data as LinhaReceita[]).map((r) => {
    const o: Receita = {
      id: r.id, nome: r.nome, rendimento: r.rendimento ?? '', tempo: r.tempo_min ?? '',
      insta: r.link_insta ?? '', foto: r.foto_url ?? '', obs: r.obs ?? '', tags: r.tags ?? [], categoria: r.categoria ?? '', favorita: r.favorita, rascunho: !!r.rascunho, publicado: r.publicado_em ?? r.criado_em, nutricao: r.nutricao ?? null,
      grupos: [], passos: [],
    };
    porId[o.id] = o;
    return o;
  });
  // alternativas (opcao > 0) entram dentro do ingrediente principal da mesma ordem
  const linhasIng = ing.data as LinhaIngrediente[];
  const paraItem = (l: LinhaIngrediente): Item => ({
    qtd: l.qtd != null ? Number(l.qtd) : l.qtd_texto,
    unidade: l.unidade ?? '', ingrediente: l.ingrediente, obs: l.obs ?? '', aGosto: l.a_gosto, opcional: !!l.opcional,
    ...(l.link ? { link: l.link } : {}), ...(l.junto ? { junto: true } : {}),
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
    substituicoes: subs.error ? [] : (subs.data as Substituicao[]).map((c) => ({ ...c, qtd: Number(c.qtd), qtd_equiv: Number(c.qtd_equiv) })),
    tags,
    categorias: cats.data as Categoria[],
    votos: Object.fromEntries((vts.data as { receita_id: string; likes: number; dislikes: number }[]).map((v) => [v.receita_id, { likes: v.likes, dislikes: v.dislikes }])),
    ingredientes: [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    tagsDesconhecidas: [...desconhecidas],
  };
}

/** O que o formulário manda para salvar_receita (ver supabase/migrations). */
export type ReceitaParaSalvar = {
  id: string; id_original: string; nome: string; rendimento: string; tempo: string;
  insta: string; foto: string; obs: string; tags: string[]; categoria: string; rascunho: boolean;
  nutricao: Nutricao | null;
  grupos: {
    nome: string;
    itens: {
      qtd: string; unidade: string; ingrediente: string; obs: string; aGosto: boolean; opcional?: boolean; link?: string; receita: string;
      alternativas: { qtd: string; unidade: string; ingrediente: string; obs: string; link?: string; junto?: boolean }[]; // junto: ver opcoesOu
    }[];
  }[];
  passos: { nome: string; itens: { passo: string }[] }[];
};

export async function salvarReceita(r: ReceitaParaSalvar): Promise<string> {
  const { data, error } = await supabase().rpc('salvar_receita', { r });
  falhou(error);
  return data as string;
}

/** Publica (ou volta a esconder) uma receita. */
export async function marcarRascunho(id: string, rascunho: boolean): Promise<void> {
  const { data, error } = await supabase().from('receitas').update({ rascunho }).eq('id', id).select('id');
  falhou(error);
  if (!data?.length) throw new Error('Não consegui mudar (sem permissão?).');
}

/**
 * Envia a foto da receita (só a dona): reduz no aparelho para no máximo 1600 px, em JPEG,
 * e devolve o link público. O nome do arquivo leva a hora, então trocar a foto nunca reaproveita o cache.
 */
export async function enviarFoto(arquivo: File, receitaId: string): Promise<string> {
  const img = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala);
  c.height = Math.round(img.height * escala);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const blob = await new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error('Não consegui ler a imagem.'))), 'image/jpeg', 0.85));
  const caminho = `${receitaId || 'receita'}-${Date.now()}.jpg`;
  const sb = supabase();
  const { error } = await sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return sb.storage.from('fotos').getPublicUrl(caminho).data.publicUrl;
}

/** Apaga e confere que apagou: sem permissão o banco apaga zero linhas, sem erro. */
async function apagarUm(tabela: string, coluna: string, valor: string | number): Promise<void> {
  const { data, error } = await supabase().from(tabela).delete().eq(coluna, valor).select(coluna);
  falhou(error);
  if (!data?.length) throw new Error('Não consegui apagar (sem permissão ou já não existe).');
}

/** Apaga a receita e o que é dela (favoritas, votos, comentários). */
export async function apagarReceita(id: string): Promise<void> {
  const { error } = await supabase().rpc('apagar_receita', { rid: id });
  falhou(error);
}
export const apagarConversao = (id: number) => apagarUm('conversoes', 'id', id);
export const apagarSubstituicao = (id: number) => apagarUm('substituicoes', 'id', id);

export type SubstituicaoDigitada = { ingrediente: string; qtd: string; unidade: string; ingrediente_equiv: string; qtd_equiv: string; unidade_equiv: string; obs: string; so_ida: boolean };

/** Só a dona (RLS). Quantidades aceitam "1/8", "0,375", "3 3/4". Com `id`, muda a que já existe. */
export async function salvarSubstituicao(s: SubstituicaoDigitada, id?: number): Promise<void> {
  const q1 = qtdNum(s.qtd);
  const q2 = qtdNum(s.qtd_equiv);
  if (!s.ingrediente.trim() || !s.ingrediente_equiv.trim()) throw new Error('Preencha os dois ingredientes.');
  if (q1 == null || q2 == null || q1 <= 0 || q2 <= 0) throw new Error('Preencha as duas quantidades com números.');
  if (!s.unidade || !s.unidade_equiv) throw new Error('Escolha as duas unidades.');
  const linha = { ingrediente: s.ingrediente.trim(), qtd: q1, unidade: s.unidade, ingrediente_equiv: s.ingrediente_equiv.trim(), qtd_equiv: q2, unidade_equiv: s.unidade_equiv, obs: s.obs.trim() || null, so_ida: s.so_ida };
  const tabela = supabase().from('substituicoes');
  const { data, error } = await (id == null ? tabela.insert(linha) : tabela.update(linha).eq('id', id)).select('id');
  falhou(error);
  if (!data?.length) throw new Error(id == null ? 'Não consegui salvar (sem permissão?).' : 'Não consegui salvar (sem permissão, ou esta substituição já foi apagada).');
}

export async function marcarFavorita(id: string, valor: boolean): Promise<void> {
  const { data, error } = await supabase().from('receitas').update({ favorita: valor }).eq('id', id).select('id');
  falhou(error);
  if (!data?.length) throw new Error('Não consegui salvar a favorita.');
}

export type ConversaoDigitada = { ingrediente: string; qtd: string; unidade: string; qtd_equiv: string; unidade_equiv: string };

export async function salvarConversao(c: ConversaoDigitada): Promise<void> {
  const { error } = await supabase().rpc('salvar_conversao', { c });
  falhou(error);
}

/** Muda uma conversão que já existe (só a dona, pela RLS). */
export async function editarConversao(id: number, c: ConversaoDigitada): Promise<void> {
  const q1 = qtdNum(c.qtd);
  const q2 = qtdNum(c.qtd_equiv);
  if (q1 == null || q2 == null || q1 <= 0 || q2 <= 0) throw new Error('Preencha as duas quantidades com números.');
  if (!c.unidade || !c.unidade_equiv) throw new Error('Escolha as duas unidades.');
  if (c.unidade === c.unidade_equiv) throw new Error('As duas unidades são iguais.');
  const { data, error } = await supabase()
    .from('conversoes')
    .update({ ingrediente: c.ingrediente.trim(), qtd: q1, unidade: c.unidade, qtd_equiv: q2, unidade_equiv: c.unidade_equiv })
    .eq('id', id)
    .select('id');
  falhou(error);
  if (!data?.length) throw new Error('Não consegui salvar (sem permissão, ou esta conversão já foi apagada).');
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

// ---- contas de visitantes: favoritas, votos e comentários ----

/** Favoritas e votos de quem está logado (as regras do banco só devolvem os da própria pessoa). */
export async function carregarMeus(): Promise<Meus> {
  const sb = supabase();
  const [f, v] = await Promise.all([sb.from('favoritas').select('receita_id'), sb.from('votos').select('receita_id, valor')]);
  falhou(f.error);
  falhou(v.error);
  return {
    favoritas: new Set((f.data as { receita_id: string }[]).map((x) => x.receita_id)),
    votos: Object.fromEntries((v.data as { receita_id: string; valor: 1 | -1 }[]).map((x) => [x.receita_id, x.valor])),
  };
}

export async function marcarMinhaFavorita(receita: string, on: boolean): Promise<void> {
  const t = supabase().from('favoritas');
  const { error } = on ? await t.insert({ receita_id: receita }) : await t.delete().eq('receita_id', receita);
  falhou(error);
}

/** valor 1 = 👍, -1 = 👎, 0 = tira o voto. */
export async function votar(receita: string, valor: 1 | -1 | 0): Promise<void> {
  const t = supabase().from('votos');
  const { error } = valor ? await t.upsert({ receita_id: receita, valor }, { onConflict: 'user_id,receita_id' }) : await t.delete().eq('receita_id', receita);
  falhou(error);
}

export async function contagemVotos(receita: string): Promise<{ likes: number; dislikes: number }> {
  const { data, error } = await supabase().from('receita_votos').select('likes, dislikes').eq('receita_id', receita).maybeSingle();
  falhou(error);
  return data ?? { likes: 0, dislikes: 0 };
}

export async function carregarComentarios(receita: string): Promise<Comentario[]> {
  const sb = supabase();
  const { data, error } = await sb.from('comentarios').select('id, receita_id, user_id, texto, criado_em').eq('receita_id', receita).order('criado_em');
  falhou(error);
  const cs = data as Omit<Comentario, 'nome' | 'foto' | 'dona'>[];
  const ids = [...new Set(cs.map((c) => c.user_id))];
  const perfis: Record<string, { nome: string | null; foto_url: string | null; dona: boolean }> = {};
  if (ids.length) {
    const p = await sb.from('perfis').select('user_id, nome, foto_url, dona').in('user_id', ids);
    falhou(p.error);
    for (const x of p.data as { user_id: string; nome: string | null; foto_url: string | null; dona: boolean }[]) perfis[x.user_id] = x;
  }
  return cs.map((c) => ({ ...c, nome: perfis[c.user_id]?.nome || 'Visitante', foto: perfis[c.user_id]?.foto_url ?? null, dona: !!perfis[c.user_id]?.dona }));
}

export async function comentar(receita: string, texto: string): Promise<void> {
  const { error } = await supabase().from('comentarios').insert({ receita_id: receita, texto: texto.trim() });
  falhou(error);
}

export async function apagarComentario(id: number): Promise<void> {
  await apagarUm('comentarios', 'id', id);
}

export async function meuPerfil(): Promise<{ id: string; nome: string | null; foto: string | null } | null> {
  const sb = supabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from('perfis').select('nome, foto_url').eq('user_id', u.user.id).maybeSingle();
  return { id: u.user.id, nome: data?.nome ?? null, foto: data?.foto_url ?? null };
}

// ---- planejamento e histórico (cada um só os seus; sem login o planejamento fica no aparelho) ----

type LinhaPlano = { id: number; receita_id: string; fator: number | string; dia: string | null };
const paraItem = (l: LinhaPlano): ItemPlano => ({ id: String(l.id), receita: l.receita_id, fator: Number(l.fator), dia: l.dia });

export async function carregarPlano(): Promise<ItemPlano[]> {
  const { data, error } = await supabase().from('plano').select('id, receita_id, fator, dia').order('criado_em');
  falhou(error);
  return (data as LinhaPlano[]).map(paraItem);
}

export async function adicionarAoPlano(itens: { receita: string; fator: number; dia: string | null }[]): Promise<ItemPlano[]> {
  const { data, error } = await supabase()
    .from('plano')
    .insert(itens.map((i) => ({ receita_id: i.receita, fator: i.fator, dia: i.dia })))
    .select('id, receita_id, fator, dia');
  falhou(error);
  return (data as LinhaPlano[]).map(paraItem);
}

export async function mudarNoPlano(id: string, m: { fator?: number; dia?: string | null }): Promise<void> {
  const { error } = await supabase().from('plano').update(m).eq('id', Number(id));
  falhou(error);
}

export async function tirarDoPlano(id: string): Promise<void> {
  const { error } = await supabase().from('plano').delete().eq('id', Number(id));
  falhou(error);
}

export async function carregarFeitos(): Promise<Feito[]> {
  const { data, error } = await supabase().from('feitos').select('id, receita_id, fator, dia').order('dia', { ascending: false }).order('criado_em', { ascending: false });
  falhou(error);
  return (data as LinhaPlano[]).map((l) => ({ ...paraItem(l), dia: l.dia! }));
}

export async function marcarFeito(receita: string, fator: number, dia: string): Promise<Feito> {
  const { data, error } = await supabase().from('feitos').insert({ receita_id: receita, fator, dia }).select('id, receita_id, fator, dia').single();
  falhou(error);
  const l = data as LinhaPlano;
  return { ...paraItem(l), dia: l.dia! };
}

export async function apagarFeito(id: string): Promise<void> {
  await apagarUm('feitos', 'id', Number(id));
}

// ---- estoque (cada um só o seu; por enquanto só a dona) ----

type LinhaEstoque = {
  id: number; ingrediente: string; tipo: TipoEstoque; unidade: string; embalagem: string; tamanho: number | string; fechadas: number;
  outros: Lote[]; aberta_tamanho: number | string | null; resto: number | string; aberta_em: string | null; visto_em: string | null; aviso_dias: number; dura_dias: number | null; usar_ate: string | null; nivel: Nivel; versao: number;
};
const COLUNAS_ESTOQUE = 'id, ingrediente, tipo, unidade, embalagem, tamanho, fechadas, outros, aberta_tamanho, resto, aberta_em, visto_em, aviso_dias, dura_dias, usar_ate, nivel, versao';
const paraEstoque = (l: LinhaEstoque): ItemEstoque => ({
  id: String(l.id), ingrediente: l.ingrediente, tipo: l.tipo, unidade: l.unidade, embalagem: l.embalagem, tamanho: Number(l.tamanho), fechadas: l.fechadas,
  outros: l.outros, abertaTam: l.aberta_tamanho == null ? null : Number(l.aberta_tamanho),
  resto: Number(l.resto), abertaEm: l.aberta_em, vistoEm: l.visto_em, avisoDias: l.aviso_dias, duraDias: l.dura_dias, usarAte: l.usar_ate, nivel: l.nivel, versao: l.versao,
});

export async function carregarEstoque(): Promise<ItemEstoque[]> {
  const { data, error } = await supabase().from('estoque').select(COLUNAS_ESTOQUE).order('ingrediente');
  falhou(error);
  return (data as LinhaEstoque[]).map(paraEstoque);
}

/** Cadastra (id vazio) ou edita um item. */
export async function salvarItemEstoque(i: ItemEstoque): Promise<void> {
  const t = supabase().from('estoque');
  const linha = {
    ingrediente: i.ingrediente.trim(), tipo: i.tipo, unidade: i.unidade, embalagem: i.embalagem, tamanho: i.tamanho, fechadas: i.fechadas,
    outros: i.outros, aberta_tamanho: i.abertaTam,
    resto: i.resto, aberta_em: i.abertaEm, visto_em: i.vistoEm, aviso_dias: i.avisoDias, dura_dias: i.duraDias, usar_ate: i.usarAte, nivel: i.nivel,
  };
  const { data, error } = i.id
    ? await t.update({ ...linha, versao: i.versao + 1 }).eq('id', Number(i.id)).eq('versao', i.versao).select('id')
    : await t.insert(linha).select('id');
  if (error?.code === '23505') throw new Error('Este ingrediente já está no estoque.');
  falhou(error);
  if (!data?.length) throw new Error(ESTOQUE_MUDOU);
}

export async function apagarItemEstoque(id: string): Promise<void> {
  await apagarUm('estoque', 'id', Number(id));
}

export const ESTOQUE_MUDOU = 'estoque_mudou'; // outro aparelho mexeu antes: carregar de novo e refazer a conta

/** Grava as mudanças todas juntas. feito: o prato que gastou; apagarFeito: desfaz o prato junto. */
export async function gravarEstoque(ms: Mudanca[], feito?: string, apagarFeito?: string): Promise<void> {
  const { error } = await supabase().rpc('gravar_estoque', {
    p_mudancas: ms.map((m) => ({
      id: Number(m.item.id), versao: m.item.versao, fechadas: m.item.fechadas, resto: m.item.resto, aberta_em: m.item.abertaEm, visto_em: m.item.vistoEm,
      nivel: m.item.nivel, tamanho: m.item.tamanho, outros: m.item.outros, aberta_tamanho: m.item.abertaTam, usar_ate: m.item.usarAte,
      abertas: m.abertas ?? null, aberta_tam_antes: m.abertaTamAntes ?? null, motivo: m.motivo, qtd: m.qtd, aberta_antes: m.abertaAntes,
    })),
    p_feito: feito ? Number(feito) : null,
    p_apagar_feito: apagarFeito ? Number(apagarFeito) : null,
  });
  falhou(error);
}

/** O que um prato feito tirou do estoque. */
export async function movimentosDoFeito(feito: string): Promise<Movimento[]> {
  const { data, error } = await supabase().from('estoque_mov').select('estoque_id, qtd, aberta_antes, abertas, aberta_tam_antes').eq('feito_id', Number(feito)).eq('motivo', 'fiz').order('id');
  falhou(error);
  return (data as { estoque_id: number; qtd: number | string; aberta_antes: string | null; abertas: number[] | null; aberta_tam_antes: number | string | null }[]).map((l) => ({ estoque: String(l.estoque_id), qtd: -Number(l.qtd), abertaAntes: l.aberta_antes, abertas: l.abertas, abertaTamAntes: l.aberta_tam_antes == null ? null : Number(l.aberta_tam_antes) }));
}

export type Metricas = {
  usuarios: number; novos_30d: number; ativos_30d: number; planejando: number; com_historico: number; comentarios_30d: number;
  feitos: { receita_id: string; vezes: number; pessoas: number; ultima: string }[];
  feitos_mes: { mes: string; vezes: number }[];
  favoritas: { receita_id: string; pessoas: number }[];
};

/** Só totais (o banco recusa para quem não é a dona). */
export async function metricasDona(): Promise<Metricas> {
  const { data, error } = await supabase().rpc('metricas_dona');
  falhou(error);
  return data as Metricas;
}

/** Troca o nome de um ingrediente em todas as receitas (junta com outro se o novo já existir). Devolve quantas linhas mudaram. */
export async function renomearIngrediente(antigo: string, novo: string): Promise<number> {
  const { data, error } = await supabase().rpc('renomear_ingrediente', { antigo, novo });
  falhou(error);
  return data as number;
}

// ---- anotações pessoais nas receitas (cada um só as suas; por enquanto só a dona) ----

type LinhaAnotacao = { id: number; receita_id: string; tipo: TipoNota; grupo: string; ref: string; ordem: number; qtd: number | string | null; unidade: string; texto: string };
const COLUNAS_ANOTACAO = 'id, receita_id, tipo, grupo, ref, ordem, qtd, unidade, texto';
const paraAnotacao = ({ id, receita_id, qtd, ...l }: LinhaAnotacao): Anotacao => ({ ...l, id: String(id), receita: receita_id, qtd: qtd == null ? null : Number(qtd) });

export async function carregarAnotacoes(): Promise<Anotacao[]> {
  const { data, error } = await supabase().from('anotacoes').select(COLUNAS_ANOTACAO).order('id');
  falhou(error);
  return (data as LinhaAnotacao[]).map(paraAnotacao);
}

/** Cria (id vazio) ou muda uma anotação. */
export async function gravarAnotacao({ id, receita, ...n }: Anotacao): Promise<Anotacao> {
  const t = supabase().from('anotacoes');
  const linha = { ...n, texto: n.texto.trim() };
  const { data, error } = await (id ? t.update({ grupo: linha.grupo, ref: linha.ref, ordem: linha.ordem, qtd: linha.qtd, unidade: linha.unidade, texto: linha.texto, mudou_em: new Date().toISOString() }).eq('id', Number(id)) : t.insert({ ...linha, receita_id: receita })).select(COLUNAS_ANOTACAO);
  if (error?.code === '23505') throw new Error('Já existe uma anotação aqui, feita em outro aparelho. Recarregue a página.');
  falhou(error);
  if (!data?.length) throw new Error('Esta anotação já foi apagada em outro aparelho. Recarregue a página.');
  return paraAnotacao(data[0] as LinhaAnotacao);
}

export async function tirarAnotacao(id: string): Promise<void> {
  await apagarUm('anotacoes', 'id', Number(id));
}
