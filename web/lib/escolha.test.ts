import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import { comEscolhas, escolher, escolhida, passoEscolhido, somasDe, type Escolhas } from './escolha.ts';
import type { Grupo, Item, Receita, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null, 'cs'], ['colher_cha', 'colher de chá', 5, null, 'cc'], ['g', 'g', null, 1, 'g']].map(([codigo, nome, ml, gramas, abrev]) => ({ codigo, nome, ml, gramas, abrev }) as Unidade);
const M = new Medidas(U, []);
const V = { modo: 'original', fator: 1, alt: {} };
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, x: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...x });

const gengibre = it(0.5, 'colher_sopa', 'gengibre ralado', { alternativas: [it(0.25, 'colher_cha', 'gengibre em pó'), it(0.5, 'colher_sopa', 'água', { junto: true })] });
const mirin = it(0.5, 'colher_sopa', 'mirin', { alternativas: [it(1, 'colher_sopa', 'sake seco'), it(0.25, 'colher_cha', 'adoçante', { junto: true })] });
const [shoyu, adocante, agua] = [it(2, 'colher_sopa', 'shoyu'), it(0.5, 'colher_cha', 'adoçante'), it(1, 'colher_sopa', 'água')];
const G: Grupo<Item>[] = [{ nome: '', itens: [gengibre, mirin, shoyu, adocante, agua] }];
const passo = (t: string, e: Escolhas = {}, g = G) => {
  const qual = (x: Item) => escolhida(x, e) ?? 0;
  const r = passoEscolhido(t, g, '', qual, somasDe(g, qual, M), (x) => M.qtdCurta(x, V));
  return (r.fora ? '[fora] ' : '') + r.partes.map((p) => ('texto' in p ? p.texto : p.qtd)).join('');
};
const po = escolher(gengibre, 1, {});
const sake = escolher(mirin, 1, {});

test('preparo: mostra só o escolhido e soma o que se repete', () => {
  const t = 'Misture o gengibre {gengibre}, o mirin {mirin}, o shoyu {shoyu}, o adoçante {adoçante} e a água {água}.';
  assert.equal(passo(t), 'Misture o gengibre (½ cs), o mirin (½ cs), o shoyu (2 cs), o adoçante (½ cc) e a água (1 cs).');
  assert.equal(passo(t, { ...po, ...sake }), 'Misture gengibre em pó (¼ cc), sake seco (1 cs), o shoyu (2 cs), o adoçante (¾ cc) e a água (1½ cs).');
  assert.equal(passo('Misture 2 vezes. Mirin {mirin} por cima', sake), 'Misture 2 vezes. Sake seco (1 cs) por cima');
  assert.equal(passo('Junte metade do mirin {mirin}.', sake), 'Junte metade de sake seco (1 cs).');
  assert.equal(passo('Junte o tempero {mirin}.', sake), 'Junte o tempero (1 cs de sake seco).');
});

test('preparo escrito com o "ou" vira um só; "se usar" da outra opção fica de fora', () => {
  const t = 'Junte o mirin {mirin} ou o sake seco {sake seco} e mexa.';
  assert.equal(passo(t), 'Junte o mirin (½ cs) e mexa.');
  assert.equal(passo(t, sake), 'Junte sake seco (1 cs) e mexa.');
  assert.equal(passo('Se usar gengibre em pó {gengibre em pó}, espere 5 minutos.'), '[fora] Se usar gengibre em pó (¼ cc), espere 5 minutos.');
  assert.equal(passo('Se usar gengibre em pó {gengibre em pó}, espere 5 minutos.', po), 'Se usar gengibre em pó (¼ cc), espere 5 minutos.');
  assert.equal(passo('Se usar gengibre ralado {gengibre ralado}, esprema.', po), '[fora] Se usar gengibre ralado (½ cs), esprema.');
  assert.equal(passo('Aqueça a panela.'), 'Aqueça a panela.');
});

test('sem outra linha do mesmo ingrediente no grupo, o que vai junto aparece no próprio passo', () => {
  const g = [{ nome: 'Molho', itens: [mirin] }, { nome: 'Massa', itens: [adocante] }];
  assert.equal(passo('Junte o mirin {mirin}.', sake, g), 'Junte sake seco (1 cs) + adoçante (¼ cc).');
  assert.equal(passo('Bata o adoçante {adoçante}.', sake, g), 'Bata o adoçante (½ cc).');
});

test('para o estoque vai só o escolhido; o que não escolheu continua com o "ou"', () => {
  const r = { grupos: G, passos: [] } as unknown as Receita;
  assert.equal(comEscolhas(r, {}), r);
  const nomes = (e: Escolhas) => comEscolhas(r, e).grupos[0].itens.map((x) => x.ingrediente + (x.alternativas ? '*' : ''));
  assert.deepEqual(nomes(sake), ['gengibre ralado*', 'sake seco', 'adoçante', 'shoyu', 'adoçante', 'água']);
  assert.deepEqual(nomes(escolher(mirin, 0, {})), ['gengibre ralado*', 'mirin', 'shoyu', 'adoçante', 'água']);
  assert.equal(escolhida(mirin, { mirin: 'opção apagada' }), null);
});

test('"ou" com o mesmo nome (salsinha seca ou fresca): dá para escolher as duas', () => {
  const base = { qtd: '', unidade: '', ingrediente: 'salsinha', aGosto: true };
  const it = { ...base, obs: 'seca', alternativas: [{ ...base, obs: 'fresca' }] };
  assert.equal(escolhida(it, escolher(it, 1, {})), 1);
  assert.equal(escolhida(it, escolher(it, 0, {})), 0);
});
