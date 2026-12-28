export type Unidade = {
  codigo: string;
  nome: string;
  ml: number | null; // volume: quantos ml vale 1 unidade
  gramas: number | null; // peso: quantos gramas vale 1 unidade
  abrev: string | null; // usada no modo de preparo: (½ cc)
};

export type Item = {
  qtd: number | string | null; // número, ou texto quando não dá ("2-3")
  unidade: string;
  ingrediente: string;
  obs: string;
  aGosto: boolean; // qtd/unidade viram sugestão
  opcional?: boolean; // dá para fazer sem (selo "opcional" na receita e na lista de compras)
  alternativas?: Item[]; // "ou": outro ingrediente no lugar deste (mesma quantidade ou não)
  junto?: boolean; // só em alternativa: vai junto com a anterior ("ou saquê seco + adoçante"); ver opcoesOu
  link?: string; // página do produto (onde comprar), ex.: a marca de macarrão de konjac usada
  receita?: string; // id de outra receita que ensina a fazer este ingrediente (ex.: arroz de couve-flor)
};

export type Passo = { passo: string };

export type Grupo<T> = { nome: string; itens: T[] };

export type Receita = {
  id: string;
  nome: string;
  rendimento: string;
  tempo: string;
  insta: string;
  foto: string;
  obs: string;
  tags: string[];
  categoria: string; // uma por receita ('' = sem categoria)
  favorita: boolean;
  publicado?: string; // quando ficou visível pra todo mundo (ISO); rascunho: quando foi criado. Ordena as fileiras (mais novas primeiro)
  rascunho: boolean; // só a dona vê (ex.: importada do Notas, ainda não revisada)
  nutricao: Nutricao | null; // estimativa (em geral feita por IA)
  grupos: Grupo<Item>[];
  passos: Grupo<Passo>[];
};

/** Informação nutricional por porção (gramas; kcal). porcao diz a base: "por muffin", "por porção". */
export type Nutricao = {
  porcao?: string;
  kcal?: number;
  carbo_liq?: number;
  carbo?: number;
  proteina?: number;
  gordura?: number;
  fibra?: number;
};

export type Conversao = {
  id: number;
  ingrediente: string; // vazio = vale para qualquer ingrediente
  qtd: number;
  unidade: string;
  qtd_equiv: number;
  unidade_equiv: string;
  obs: string | null;
};

/**
 * Um ingrediente no lugar de outro: "1 dente de alho = ⅛ colher de chá de alho em pó" (vale nos dois sentidos).
 * so_ida: o primeiro é genérico e o segundo serve como ele (gordura pode ser manteiga, mas manteiga não vira gordura).
 */
export type Substituicao = {
  id: number;
  so_ida?: boolean;
  ingrediente: string;
  qtd: number;
  unidade: string;
  ingrediente_equiv: string;
  qtd_equiv: number;
  unidade_equiv: string;
  obs: string | null;
};

export type Categoria = { nome: string; ordem: number };

export type Tag = { tag: string; en: string | null; tipo: string | null };

export type Dados = {
  receitas: Receita[];
  unidades: Unidade[];
  conversoes: Conversao[];
  substituicoes: Substituicao[];
  tags: Tag[];
  categorias: Categoria[]; // na ordem das fileiras
  votos: Record<string, { likes: number; dislikes: number }>; // contagem pública por receita
  ingredientes: string[];
  tagsDesconhecidas: string[];
};

/** Como a receita aberta está sendo mostrada (medidas, porção, troca por ingrediente). */
export type Vista = {
  modo: string; // 'original' | 'auto' | código de unidade
  fator: number;
  alt: Record<string, string>; // ingrediente normalizado -> unidade escolhida
};

/** O que é só da pessoa logada: favoritas e votos dela. */
export type Meus = { favoritas: Set<string>; votos: Record<string, 1 | -1> };

export type Comentario = { id: number; receita_id: string; user_id: string; texto: string; criado_em: string; nome: string; foto: string | null; dona: boolean };

/** Um prato feito (histórico de quem está logado). dia: 'AAAA-MM-DD'. */
export type Feito = { id: string; receita: string; fator: number; dia: string };
