import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas, fmt, qtdNum, qtdTexto, partesDoPasso, ingredientesDe, ingsDoGrupo, opcoesOu } from './medidas.ts';
import { extrairDasObs } from './nutricao.ts';
import { ligarReceitas, parseReceita, separarReceitas } from './parser.ts';
import { slug } from './texto.ts';
import { limpaNome, pluralIng, separaTemperos } from './nomeIng.ts';
import type { Conversao, Unidade, Vista } from './tipos.ts';

const U: Unidade[] = [
  ['xicara', 'xícara', 240, 'xíc.', null], ['colher_sopa', 'colher de sopa', 15, 'cs', null],
  ['colher_cha', 'colher de chá', 5, 'cc', null], ['colher_cafe', 'colher de café', 2.5, 'ccafé', null], ['ml', 'ml', 1, 'ml', null], ['un', 'unidade', null, 'unid.', null],
  ['g', 'g', null, 'g', 1], ['kg', 'kg', null, 'kg', 1000], ['pitada', 'pitada', null, 'pitada', null],
  ['fatia', 'fatia', null, 'fatia', null],
].map(([codigo, nome, ml, abrev, gramas]) => ({ codigo, nome, ml, abrev, gramas }) as Unidade);

const C: Conversao[] = [
  { id: 1, ingrediente: 'manteiga', qtd: 1, unidade: 'colher_sopa', qtd_equiv: 13, unidade_equiv: 'g', obs: null },
  { id: 2, ingrediente: 'ovo', qtd: 1, unidade: 'un', qtd_equiv: 50, unidade_equiv: 'g', obs: null },
  { id: 3, ingrediente: '', qtd: 1, unidade: 'pitada', qtd_equiv: 0.5, unidade_equiv: 'g', obs: null },
];
const M = new Medidas(U, C);
const V = (modo = 'original', fator = 1, alt: Record<string, string> = {}): Vista => ({ modo, fator, alt });
const r2 = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);

test('quantidades', () => {
  assert.equal(qtdNum('1 1/2'), 1.5);
  assert.equal(qtdNum('0,5'), 0.5);
  assert.equal(fmt(1 / 3), '⅓');
  assert.equal(fmt(2.75), '2¾');
  assert.equal(qtdTexto(0.5), '1/2');
  assert.equal(qtdTexto(2.5), '2 1/2');
  // 1/16 e outras frações menos comuns (antes voltava '0,063')
  assert.equal(qtdTexto(0.0625), '1/16');
  assert.equal(fmt(1 / 16), '1/16');
  assert.equal(fmt(1 + 1 / 16), '1 1/16');
  assert.equal(fmt(0.375), '⅜');
  assert.equal(qtdTexto(0.375), '3/8');
  assert.equal(fmt(1 / 6), '⅙');
  assert.equal(fmt(0.06), '1/16'); // vem de conversão, perto de 1/16
  assert.equal(fmt(0.42), '0,4'); // não é fração conhecida
  assert.equal(slug('Pão de Queijo!'), 'pao-de-queijo');
});

test('conversões entre volume, peso e unidades', () => {
  assert.equal(r2(M.paraUnidade(100, 'g', 'colher_sopa', 'manteiga')), 7.69);
  assert.equal(r2(M.paraUnidade(1, 'xicara', 'g', 'manteiga sem sal')), 208);
  assert.equal(r2(M.paraUnidade(100, 'g', 'un', 'ovos')), 2);
  assert.equal(M.paraUnidade(400, 'g', 'colher_sopa', 'robalo'), null);
  assert.equal(r2(M.paraUnidade(2, 'pitada', 'g', 'sal')), 1);
  assert.deepEqual(M.medidasPossiveis({ qtd: 2, unidade: 'un', ingrediente: 'ovo', obs: '', aGosto: false }), ['un', 'g']);
  assert.deepEqual(M.medidasPossiveis({ qtd: 400, unidade: 'g', ingrediente: 'robalo', obs: '', aGosto: false }), ['g']);
});

test('modo mais prático e porção', () => {
  const it = { qtd: 4, unidade: 'colher_sopa', ingrediente: 'farinha', obs: '', aGosto: false };
  assert.equal(M.qtdLonga(it, V('auto'))!.texto, '¼ xícara');
  assert.equal(M.qtdLonga({ ...it, qtd: 2 }, V('auto', 2))!.texto, '¼ xícara');
  assert.equal(M.qtdLonga({ ...it, qtd: 0.5, unidade: 'xicara' }, V('colher_sopa'))!.texto, '8 colheres de sopa');
  assert.equal(M.qtdLonga({ ...it, qtd: 2, unidade: 'colher_sopa', ingrediente: 'manteiga' }, V('g'))!.texto, '26 g');
  assert.equal(M.qtdLonga({ ...it, qtd: 2, unidade: 'un', ingrediente: 'ovo' }, V('original', 1, { ovo: 'g' }))!.texto, '100 g');
  assert.equal(M.exemploConv(C[0]), '1 xícara ≈ 208 g');
  assert.equal(M.textoConv(C[1]), '1 unidade = 50 g');
});

const ROBALO = `🐟 Robalo Crocante com Parmesão

🧂 Ingredientes
• 400 g de filé de robalo (com ou sem pele)
• 1/2 colher de chá de sal
• 1/4 colher de chá de páprica defumada (opcional, mas combina MUITO)
• 1 colher de sopa de gordura de picanha ou gordura de bacon (para dourar)

⸻

👩‍🍳 Modo de preparo

• Seque muito bem o robalo (400 g) com papel-toalha.
• Tempere com sal (1/2 cc) e a páprica defumada (1/4 cc, se usar).
(Se tiver pele, a crosta vai no lado da carne.)
• Aqueça a gordura de picanha/bacon (1 cs) em fogo médio-alto.`;

const ALCATRA = `🥓 Tiras de alcatra com bacon (carne carnívora simples)

Ingredientes (1 porção bem servida)
	•	5 fatias de bacon (picadas)
	•	Sal a gosto (s. 1/2 cc)
	•	2 ovos

Modo de preparo
• Corte o bacon (5 fatias) em pedacinhos.
• Tempere com sal (s. 1/2 cc).
• Frite os ovos (2 unid.) na mesma frigideira.

👉 Sirva com o ovo por cima.`;

test('lê receita colada (robalo)', () => {
  const r = parseReceita(ROBALO, U);
  assert.equal(r.nome, 'Robalo Crocante com Parmesão');
  assert.deepEqual(r.grupos[0].itens[0], { qtd: '400', unidade: 'g', ingrediente: 'filé de robalo', obs: 'com ou sem pele', aGosto: false });
  assert.equal(r.grupos[0].itens[1].unidade, 'colher_cha');
  const passos = r.passos[0].itens.map((p) => p.passo);
  assert.equal(passos[0], 'Seque muito bem o robalo {filé de robalo} com papel-toalha.');
  assert.equal(passos[1], 'Tempere com sal {sal} e a páprica defumada {páprica defumada, se usar}. (Se tiver pele, a crosta vai no lado da carne.)');
  assert.equal(passos[2], 'Aqueça a gordura de picanha/bacon {gordura de picanha} em fogo médio-alto.');
});

test('alternativas com "ou" (mesma quantidade ou outra)', () => {
  const r = parseReceita(`X

Ingredientes
• 1 colher de sopa de gordura de picanha ou gordura de bacon (para dourar)
• 200 ml de creme de leite ou 150 g de iogurte natural

Modo de preparo
• Aqueça a gordura (1 cs).`, U);
  const [a, b] = r.grupos[0].itens;
  assert.equal(a.ingrediente, 'gordura de picanha');
  assert.equal(a.obs, 'para dourar');
  assert.deepEqual(a.alternativas, [{ qtd: '1', unidade: 'colher_sopa', ingrediente: 'gordura de bacon', obs: '', aGosto: false }]);
  assert.equal(b.ingrediente, 'creme de leite');
  assert.deepEqual(b.alternativas, [{ qtd: '150', unidade: 'g', ingrediente: 'iogurte natural', obs: '', aGosto: false }]);
  // a quantidade no preparo aponta para o principal
  assert.equal(r.passos[0].itens[0].passo, 'Aqueça a gordura {gordura de picanha}.');
  // e {alternativa} também acha a quantidade
  const ings = ingredientesDe(r.grupos);
  const vis = partesDoPasso('Ou use {gordura de bacon}.', ings, (it) => M.qtdCurta(it, V())).map((p) => ('texto' in p ? p.texto : p.qtd)).join('');
  assert.equal(vis, 'Ou use (1 cs).');
});

test('mesma quantidade em vários ingredientes: vale o citado mais perto', () => {
  const r = parseReceita(`Farofinha

Ingredientes
• 1 colher de sopa de gordura de bacon
• 2 colheres de sopa de farofa de bacon pronta
• 1 colher de sopa de farinha de amêndoas
• 1 colher de sopa de parmesão ralado fino

Modo de preparo
• Aqueça a gordura (1 cs).
• Toste a farofa de bacon (2 cs), farinha de amêndoas (1 cs) e parmesão (1 cs).`, U);
  const ps = r.passos[0].itens.map((p) => p.passo);
  assert.equal(ps[0], 'Aqueça a gordura {gordura de bacon}.');
  assert.equal(ps[1], 'Toste a farofa de bacon {farofa de bacon pronta}, farinha de amêndoas {farinha de amêndoas} e parmesão {parmesão}.');
});

test('lê receita colada (a gosto, unidade caseira, notas)', () => {
  const r = parseReceita(ALCATRA, U);
  assert.equal(r.nome, 'Tiras de alcatra com bacon');
  assert.equal(r.rendimento, '1 porção bem servida');
  assert.equal(r.obs, 'carne carnívora simples\nSirva com o ovo por cima.');
  assert.deepEqual(r.grupos[0].itens[0], { qtd: '5', unidade: 'fatia', ingrediente: 'bacon', obs: 'picadas', aGosto: false });
  assert.deepEqual(r.grupos[0].itens[1], { qtd: '1/2', unidade: 'colher_cha', ingrediente: 'sal', obs: '', aGosto: true });
  assert.deepEqual(r.grupos[0].itens[2], { qtd: '2', unidade: 'un', ingrediente: 'ovo', obs: '', aGosto: false });
  const ings = ingredientesDe(r.grupos);
  const vis = (t: string, v = V()) =>
    partesDoPasso(t, ings, (it) => M.qtdCurta(it, v)).map((p) => ('texto' in p ? p.texto : p.qtd)).join('');
  const ps = r.passos[0].itens.map((p) => p.passo);
  assert.equal(vis(ps[0]), 'Corte o bacon (5 fatias) em pedacinhos.');
  assert.equal(vis(ps[0], V('original', 2)), 'Corte o bacon (10 fatias) em pedacinhos.');
  assert.equal(vis(ps[1]), 'Tempere com sal (s. ½ cc).');
  assert.equal(vis(ps[2]), 'Frite os ovos (2 unid.) na mesma frigideira.');
});

test('"ou" dentro de parênteses também vira alternativa', () => {
  const r = parseReceita(`X

Ingredientes
• 1/4 cc de gengibre fresco ralado (ou 1/8 cc de gengibre em pó)
• 1 colher de sopa de shoyu (ou tamari)
• 1 cs de gordura de bacon (ou outra para untar)
• 400 g de filé de robalo (com ou sem pele)`, U);
  const [a, b, c, d] = r.grupos[0].itens;
  assert.equal(a.ingrediente, 'gengibre');
  assert.equal(a.obs, 'fresco, ralado');
  assert.deepEqual(a.alternativas, [{ qtd: '1/8', unidade: 'colher_cha', ingrediente: 'gengibre em pó', obs: '', aGosto: false }]);
  assert.equal(b.ingrediente, 'shoyu');
  assert.deepEqual(b.alternativas, [{ qtd: '1', unidade: 'colher_sopa', ingrediente: 'tamari', obs: '', aGosto: false }]);
  assert.equal(c.obs, 'ou outra para untar');
  assert.equal(c.alternativas, undefined);
  assert.equal(d.obs, 'com ou sem pele');
});

test('preparo sem marcadores: cada linha é um passo (e linha quebrada no meio da frase junta)', () => {
  const r = parseReceita(`Strogonoff

Ingredientes:
• 400g de tiras de filé mignon
• 1 colher de sopa de manteiga ou azeite

Modo de Preparo:

1️⃣ Selar a carne:
Aqueça bem uma frigideira grande.
Adicione a manteiga ou azeite (1 cs) e, aos poucos, as tiras de carne (400g), sem sobrepor.
Deixe dourar sem mexer demais. Quando estiver bem
selada por fora, retire e reserve.

2️⃣ Adicionar o molho:
Cozinhe em fogo baixo por 3 a 5 minutos.`, U);
  assert.equal(r.passos[0].nome, 'Selar a carne');
  assert.deepEqual(r.passos[0].itens.map((p) => p.passo), [
    'Aqueça bem uma frigideira grande.',
    'Adicione a manteiga ou azeite {manteiga} e, aos poucos, as tiras de carne {tiras de filé mignon}, sem sobrepor.',
    'Deixe dourar sem mexer demais. Quando estiver bem selada por fora, retire e reserve.',
  ]);
  assert.equal(r.passos[1].itens.length, 1);
});

test('colar: grupo com nome de receita do caderno vira ligação', () => {
  const r = parseReceita(`🦑 Lulas Recheadas
🍽 Rendimento:
Aproximadamente 15 lulas médias

📝 Ingredientes do recheio:
* 1/2 xícara de arroz de couve-flor já temperado*
* 6 colheres de sopa de cream cheese

* Arroz de couve-flor temperado com:
* 300g de arroz de couve-flor congelado
* 1 colher de sopa de manteiga

🦑 Para as lulas:
* 15 lulas limpas (tipo tubo), lavadas e secas

👩‍🍳 Modo de preparo:
1️⃣ Prepare o arroz de couve-flor:
* Refogue o arroz congelado com a manteiga. Reserve.
2️⃣ Prepare o recheio:
* Misture o arroz de couve-flor (1/2 xíc) e o cream cheese (6cs).`, U);
  assert.equal(r.rendimento, 'Aproximadamente 15 lulas médias');
  assert.deepEqual(r.grupos.map((g) => g.nome), ['Recheio', 'Arroz de couve-flor temperado com', 'Para as lulas']);
  assert.equal(r.grupos[2].itens[0].ingrediente, 'lula');
  assert.equal(r.grupos[2].itens[0].obs, 'limpas, lavadas, secas; tipo tubo');
  const lig = ligarReceitas(r, [
    { id: 'arroz-de-couve-flor', nome: 'Arroz de couve flor' },
    { id: 'arroz-cc', nome: 'Arroz de Couve-Flor com Cúrcuma e Alho' },
  ]);
  assert.deepEqual(lig, ['Arroz de couve flor']);
  assert.deepEqual(r.grupos.map((g) => g.nome), ['Recheio', 'Para as lulas']);
  assert.equal(r.grupos[0].itens[0].receita, 'arroz-de-couve-flor');
  assert.equal(r.grupos[0].itens[1].receita, undefined);
  assert.deepEqual(r.passos.map((g) => g.nome), ['Prepare o recheio']);
});

test('parser: faixas, "1 e 1/2" e "~" na quantidade', () => {
  const r = parseReceita(`X
Ingredientes
• 3-4 nós de kombu
• 1–1,2 kg de alcatra
• 2 a 3 colheres de sopa de manteiga
• 1 e 1/2 xícaras de água
• ~100g de kombu fresco
Modo de preparo
1. Faça`, U);
  // faixa vira o menor valor (multiplica com a porção) e o resto vai para a obs
  const its = r.grupos[0].itens.map((i) => [i.qtd, i.unidade, i.ingrediente, i.obs]);
  assert.deepEqual(its, [
    ['3', 'un', 'nós de kombu', 'ou até ⅓ a mais'],
    ['1', 'kg', 'alcatra', 'ou até 20% a mais'],
    ['2', 'colher_sopa', 'manteiga', 'ou até metade a mais'],
    ['1 1/2', 'xicara', 'água', ''],
    ['100', 'g', 'kombu', 'fresco'],
  ]);
});

test('parser: informação nutricional vai para os campos próprios', () => {
  const r = parseReceita(`Pizza
Ingredientes
• 200 g de frango
• Calorias: ~350 kcal
• Proteínas: 28g
Modo de preparo
1. Asse.
Informação nutricional (por porção):
• Carboidratos líquidos: 2g
• Sódio: 450mg`, U);
  assert.deepEqual(r.grupos.flatMap((g) => g.itens.map((i) => i.ingrediente)), ['frango']);
  assert.deepEqual(r.passos.flatMap((g) => g.itens.map((p) => p.passo)), ['Asse.']);
  assert.deepEqual(r.nutricao, { porcao: 'por porção', kcal: 350, proteina: 28, carbo_liq: 2 });
  assert.equal(r.obs, 'Sódio: 450mg');
});

test('parser: "nome: quantidade", "opcional:", "Como preparar" e "Dicas"', () => {
  const r = parseReceita(`Carolinas
Ingredientes
• farinha de amêndoas: 1/2 xícara (50g)
• chocolate 70% cacau: 50g
• ovos: 2 unidades
• opcional: 1 pitada de noz-moscada
• opcional para gratinar: 2 colheres de sopa de muçarela ralada
Como preparar
1. Misture tudo.
Dicas:
• Fica melhor no dia seguinte.`, U);
  assert.deepEqual(r.grupos[0].itens.map((i) => [i.qtd, i.unidade, i.ingrediente, i.obs]), [
    ['1/2', 'xicara', 'farinha de amêndoas', '50g'],
    ['50', 'g', 'chocolate 70%', ''],
    ['2', 'un', 'ovo', ''],
    ['1', 'pitada', 'noz-moscada', ''],
    ['2', 'colher_sopa', 'muçarela', 'ralada; para gratinar'],
  ]);
  assert.deepEqual(r.grupos[0].itens.map((i) => !!i.opcional).slice(-2), [true, true]);
  assert.deepEqual(r.passos.flatMap((g) => g.itens.map((p) => p.passo)), ['Misture tudo.']);
  assert.match(r.obs, /Dicas:\nFica melhor no dia seguinte\./);
});

test('parser: colher (sopa), col. chá, colherzinha de café', () => {
  const r = parseReceita(`X
Ingredientes
• 2 colheres (sopa) de óleo de coco
• 1 colher (chá) de essência de baunilha
• 1 col. chá de extrato de baunilha
• 1/2 col sopa de fermento em pó
• 1 colherzinha de café de fermento químico em pó
Modo de preparo
1. Faça`, U);
  assert.deepEqual(r.grupos[0].itens.map((i) => [i.qtd, i.unidade, i.ingrediente, i.obs]), [
    ['2', 'colher_sopa', 'óleo de coco', ''],
    ['1', 'colher_cha', 'essência de baunilha', ''],
    ['1', 'colher_cha', 'extrato de baunilha', ''],
    ['1/2', 'colher_sopa', 'fermento químico', ''],
    ['1', 'colher_cafe', 'fermento químico', ''],
  ]);
});

test('nome limpo: preparo e uso vão para a observação', () => {
  const r = parseReceita(`X
Ingredientes
• 2 dentes de alho picados ou ralados
• 1 colher de chá de páprica doce ou defumada
• 2 colheres de sopa de azeite de oliva para pincelar
• 1 cebola média picada
• 2 colheres de sopa bem cheias de cacau em pó 100%
• 3 ovos grandes
• 200 g de vôngoles sem casca • 40 g de cream cheese
Modo de preparo
1. Faça`, U);
  assert.deepEqual(r.grupos[0].itens.map((i) => [i.ingrediente, i.obs, (i.alternativas ?? []).map((a) => a.ingrediente).join('|')]), [
    ['alho', 'picados ou ralados', ''],
    ['páprica doce', '', 'páprica defumada'],
    ['azeite', 'para pincelar', ''],
    ['cebola', 'média, picada', ''],
    ['cacau em pó', 'bem cheias', ''],
    ['ovo', 'grandes', ''],
    ['vôngole', 'sem casca', ''],
    ['cream cheese', '', ''],
  ]);
  assert.equal(pluralIng('ovo', 3), 'ovos');
  assert.equal(pluralIng('filé de Saint Peter', 2), 'filés de Saint Peter');
  assert.equal(pluralIng('limão', 2), 'limões');
  assert.equal(pluralIng('cebola roxa', 2), 'cebola roxa');
  assert.equal(pluralIng('ovo', 1), 'ovo');
});

test('linha com vários temperos vira uma linha para cada', () => {
  assert.deepEqual(separaTemperos('cebola e alho em pó, sal, pimenta-do-reino'), ['cebola em pó', 'alho em pó', 'sal', 'pimenta-do-reino']);
  assert.deepEqual(separaTemperos('sal e pimenta'), ['sal', 'pimenta-do-reino']);
  assert.equal(separaTemperos('gergelim branco e/ou cebolinha'), null);
  assert.equal(separaTemperos('atum com maionese'), null);
  for (const [n, e] of [['agar agar', 'agar-agar'], ['psyllium em pó', 'psyllium'], ['caldo dashi', 'dashi']]) assert.equal(limpaNome(n).nome, e);
  for (const n of ['monk fruit', 'stévia', 'Truvia', 'outro adoçante low carb']) assert.equal(limpaNome(n).nome, 'adoçante');
  const r = parseReceita(`X
Ingredientes
• 3 colheres de sopa de xilitol
• sal, pimenta e páprica defumada a gosto
Modo de preparo
1. Faça`, U);
  assert.deepEqual(r.grupos[0].itens.map((i) => [i.ingrediente, i.aGosto]), [['adoçante', false], ['sal', true], ['pimenta-do-reino', true], ['páprica defumada', true]]);
});

test('colar receita: etapa sem dois-pontos, "ajustes" nas observações e fecho de conversa fora', () => {
  const r = parseReceita(`Salsicha na air fryer

Passo a passo
\t•\t• Escorra bem.
\t•\t• Corte cada salsicha em 4 pedaços.

Tempo e temperatura
\t•\t• 200 °C

✨ Ajustes opcionais
\t•\t• Não precisa óleo.

Se quiser, te digo como fazer estilo boteco.`, U);
  assert.deepEqual(r.passos.map((p) => [p.nome, p.itens.map((i) => i.passo)]), [['', ['Escorra bem.', 'Corte cada salsicha em 4 pedaços.']], ['Tempo e temperatura', ['200 °C']]]);
  assert.equal(r.obs, 'Ajustes opcionais:\nNão precisa óleo.');
});

test('passo usa o ingrediente do grupo com o mesmo nome da etapa', () => {
  const it = (ingrediente: string, qtd: number) => ({ ingrediente, qtd, unidade: 'colher_cha' }) as never;
  const grupos = [{ nome: 'Carne', itens: [it('alho em pó', 2)] }, { nome: 'Molho', itens: [it('alho em pó', 0.5)] }];
  const ings = ingredientesDe(grupos);
  const curta = (i: { qtd: number }) => String(i.qtd);
  const txt = (g: string) => partesDoPasso('alho {alho em pó}', ings, curta as never, ingsDoGrupo(grupos, g)).map((p) => ('texto' in p ? p.texto : p.qtd)).join('');
  assert.equal(txt('Carne'), 'alho (2)');
  assert.equal(txt('Molho'), 'alho (0.5)');
  assert.equal(txt('Final'), 'alho (2)');
});

test('texto com duas receitas seguidas vira duas; grupos e etapas não separam', () => {
  const duas = separarReceitas(`Camarão (com alho em pó)

Ingredientes:
\t•\t400g de camarão
\t•\t1/4 colher de chá de alho em pó

Modo de preparo:
\t1.\tSeque o camarão (400g).
\t2.\tFinalize, se quiser.



Camarão (versão leve)

Ingredientes:
\t•\t400g de camarão
\t•\t1 dente de alho

Modo de preparo:
\t1.\tSeque o camarão (400g).`);
  assert.equal(duas.length, 2);
  assert.ok(duas[0].startsWith('Camarão (com alho em pó)') && duas[0].endsWith('Finalize, se quiser.'));
  assert.ok(duas[1].startsWith('Camarão (versão leve)'));
  const r2 = parseReceita(duas[1], U);
  assert.equal(r2.nome, 'Camarão');
  assert.equal(r2.passos[0].itens.length, 1);
  // "Ingredientes do recheio" depois do preparo da massa continua sendo a mesma receita
  assert.equal(separarReceitas(`Torta

Ingredientes da massa:
- 2 ovos
Modo de preparo:
1. Bata.

Recheio

Ingredientes do recheio:
- 100 g de queijo
Preparo:
1. Misture.`).length, 1);
  assert.equal(separarReceitas(ROBALO).length, 1);
});

test('alho desidratado é alho em pó', async () => {
  const { limpaNome } = await import('./nomeIng.ts');
  assert.deepEqual(limpaNome('alho desidratado'), { nome: 'alho em pó', obs: [] });
  assert.deepEqual(limpaNome('alho granulado'), { nome: 'alho em pó', obs: [] });
  assert.equal(limpaNome('alho picado').nome, 'alho');
});

test('passo numerado que termina em ":" vira grupo de passos', () => {
  const r = parseReceita(`Almôndegas
Ingredientes:
- 500 g de carne moída
Modo de preparo:
1. Prepare as Almôndegas:
2. Misture a carne moída.
3. Modele as almôndegas.
4. Finalize o Prato:
5. Sirva quente.`, U);
  assert.deepEqual(r.passos.map((g) => [g.nome, g.itens.length]), [['Prepare as Almôndegas', 2], ['Finalize o Prato', 1]]);
});

test('tempo e tabela nutricional saem das observações para os campos', () => {
  const a = extrairDasObs(`Dica boa.
Tempo de preparo: ~20 minutos (preparo) + 25-30 minutos (cozimento)
Calorias: ~450 kcal
Proteínas: ~32g
Gorduras: ~35g
Carboidratos líquidos: ~3g
Pontos Fortes:`);
  assert.equal(a.tempo, '50');
  assert.deepEqual(a.nutricao, { porcao: 'por porção', kcal: 450, proteina: 32, gordura: 35, carbo_liq: 3 });
  assert.equal(a.obs, 'Dica boa.\nPontos Fortes:');

  const b = extrairDasObs(`Valor Nutricional Aproximado (por porção - 1/4 da receita):
Calorias: ~290 kcal
Carboidratos: ~2,5 g
Fibras: 0.5g
Tempo total: 5 min micro-ondas / 8 min air fryer
Tempo na Air Fryer: 180°C por 8-10 minutos.`);
  assert.equal(b.nutricao?.porcao, 'por porção (1/4 da receita)');
  assert.equal(b.nutricao?.carbo, 2.5);
  assert.equal(b.nutricao?.fibra, 0.5);
  assert.equal(b.tempo, '8');
  assert.equal(b.obs, 'Tempo na Air Fryer: 180°C por 8-10 minutos.');

  assert.equal(extrairDasObs('Informação Nutricional Aproximada (por muffin):\nCalorias: ~70-80 kcal').nutricao?.porcao, 'por muffin');
  assert.equal(extrairDasObs('Informação Nutricional Aproximada (por muffin):\nCalorias: ~70-80 kcal').nutricao?.kcal, 75);
  assert.equal(extrairDasObs('Valores Nutricionais Estimados por Porção (baseado em 4 porções):\nCalorias: 1').nutricao?.porcao, 'por porção (baseado em 4 porções)');
  assert.equal(extrairDasObs('Informações Nutricionais (Porção - Aproximadas):\nCalorias: 1').nutricao?.porcao, 'por porção');
  assert.equal(extrairDasObs('Valor Nutricional (sem arroz):\nCalorias: 1').nutricao?.porcao, 'por porção (sem arroz)');
  const c = extrairDasObs('Tempo de preparo: ~20 minutos (preparo) + 3 horas (geladeira)\nCalorias: 1\nCarboidratos: ~2g (Líquidos: 1,5g)');
  assert.equal(c.tempo, '20');
  assert.equal(c.obs, 'Tempo de preparo: ~20 minutos (preparo) + 3 horas (geladeira)');
  assert.equal(c.nutricao?.carbo_liq, 1.5);
  const d = extrairDasObs('Valor Nutricional Estimado (Porção: 1 fatia, considerando 12 fatias no total):\nCalorias\t~75 kcal\nAçúcares\t~0 g');
  assert.deepEqual(d.nutricao, { porcao: 'por 1 fatia, considerando 12 fatias no total', kcal: 75 });
  assert.equal(d.obs, 'Açúcares\t~0 g');
  assert.equal(extrairDasObs('Informação nutricional:\nSódio: baixo').obs, 'Informação nutricional:\nSódio: baixo');
  assert.equal(extrairDasObs('Estimativa Nutricional (para 1 porção):\nCalorias: 1').obs, '');
  assert.equal(extrairDasObs('Você: ~600 kcal\nEle: ~800 kcal').nutricao, null);
});

test('Colar receita: "¼ de colher (chá)", "xícara (chá)", "equivalente a", "pitada pequena" e "Tempo •"', () => {
  const r = parseReceita(`Ketchup
Rendimento • Cerca de 180 ml
Tempo • 15 minutos, mais o tempo de esfriar
Ingredientes
* ½ xícara (chá) de água (120 ml)
* Adoçante culinário equivalente a 2 colheres (chá) de açúcar, conforme a embalagem
* ¼ de colher (chá) de cebola em pó
* 1 pitada pequena de cravo em pó, opcional
Modo de preparo
1. Misture.
2. Apure.

O cravo dá aquele fundinho.`, U);
  assert.deepEqual(r.passos[0].itens.map((p) => p.passo), ['Misture.', 'Apure.']);
  assert.match(r.obs, /O cravo dá aquele fundinho/);
  assert.deepEqual(limpaNome('extrato de tomate sem adição de açúcar'), { nome: 'extrato de tomate', obs: ['sem adição de açúcar'] });
  const its = r.grupos[0].itens.map((i) => [i.qtd, i.unidade, i.ingrediente, i.obs]);
  assert.deepEqual(its[0].slice(1, 3), ['xicara', 'água']);
  assert.deepEqual(its[1], ['', '', 'adoçante', 'equivalente a 2 colheres de chá de açúcar, conforme a embalagem']);
  assert.deepEqual(its[2].slice(0, 3), ['1/4', 'colher_cha', 'cebola em pó']);
  assert.equal(its[3][2], 'cravo em pó');
  assert.match(String(its[3][3]), /pequena/);
  assert.equal(r.tempo, '15');
  assert.equal(r.rendimento, 'Cerca de 180 ml');
  assert.match(r.obs, /mais o tempo de esfriar/);
});

test('"ou" com mais de um ingrediente: colar texto, agrupar e {nome} no passo', () => {
  const it = parseReceita('Molho\n\nIngredientes\n1 cs de mirin (ou 1 cs de saquê seco + 1/4 cc de adoçante)\n2 cc de adoçante\n\nModo de preparo\nMisture.', U).grupos[0].itens;
  assert.deepEqual(it[0].alternativas!.map((a) => [a.ingrediente, a.qtd == null ? null : qtdNum(a.qtd), !!a.junto]), [['saquê', 1, false], ['adoçante', 0.25, true]]);
  assert.equal(ingredientesDe([{ itens: it }]).find((x) => x.ingrediente === 'adoçante'), it[1]); // {adoçante} é o da receita, não o do "ou"
  const a = (ingrediente: string, junto = false) => ({ ingrediente, junto });
  assert.deepEqual(opcoesOu([a('nata'), a(''), a('saquê', true), a('sal', true), a('leite')]).map((xs) => xs.map((x) => x.ingrediente)), [['nata'], ['saquê', 'sal'], ['leite']]);
});
