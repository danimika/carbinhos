import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import { substitutos } from './substituicoes.ts';
import type { Item, Substituicao, Unidade } from './tipos.ts';

const U: Unidade[] = [
  ['xicara', 'xícara', 240, 'xíc.', null], ['colher_sopa', 'colher de sopa', 15, 'cs', null],
  ['colher_cha', 'colher de chá', 5, 'cc', null], ['un', 'unidade', null, 'unid.', null],
  ['dente', 'dente', null, 'dente', null], ['g', 'g', null, 'g', 1],
].map(([codigo, nome, ml, abrev, gramas]) => ({ codigo, nome, ml, abrev, gramas }) as Unidade);
const M = new Medidas(U, []);
const S = (id: number, a: string, q: number, u: string, b: string, q2: number, u2: string): Substituicao =>
  ({ id, ingrediente: a, qtd: q, unidade: u, ingrediente_equiv: b, qtd_equiv: q2, unidade_equiv: u2, obs: null });
const SUBS = [
  S(1, 'adoçante', 1, 'colher_cha', 'monk fruit com eritritol 1:1', 1, 'colher_cha'),
  S(2, 'adoçante', 1, 'colher_cha', 'Truvia Original', 0.375, 'colher_cha'),
  S(3, 'alho', 1, 'dente', 'alho em pó', 0.125, 'colher_cha'),
];
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false });
const r3 = (n: number | null) => (n == null ? null : Math.round(n * 1000) / 1000);
const curto = (l: ReturnType<typeof substitutos>['lista']) => l.map((x) => [x.ingrediente, r3(x.q), x.unidade]);

test('adoçante vira monk fruit e Truvia, com porção e outra unidade', () => {
  assert.deepEqual(curto(substitutos(it(10, 'colher_cha', 'adoçante'), 1, SUBS, M).lista), [
    ['monk fruit com eritritol 1:1', 10, 'colher_cha'], ['Truvia Original', 3.75, 'colher_cha'],
  ]);
  // ¼ xícara = 12 cc; porção × 2
  assert.deepEqual(curto(substitutos(it(0.25, 'xicara', 'adoçante'), 2, SUBS, M).lista)[1], ['Truvia Original', 9, 'colher_cha']);
});

test('encadeia: Truvia -> adoçante -> monk fruit', () => {
  assert.deepEqual(curto(substitutos(it(0.75, 'colher_cha', 'Truvia Original'), 1, SUBS, M).lista), [
    ['adoçante', 2, 'colher_cha'], ['monk fruit com eritritol 1:1', 2, 'colher_cha'],
  ]);
});

test('alho em pó é o lado específico; alho picado casa com alho', () => {
  assert.deepEqual(curto(substitutos(it(0.25, 'colher_cha', 'alho em pó'), 1, SUBS, M).lista), [['alho', 2, 'dente']]);
  assert.deepEqual(curto(substitutos(it(3, 'dente', 'alho picado'), 1, SUBS, M).lista), [['alho em pó', 0.375, 'colher_cha']]);
});

test('sem quantidade mostra a proporção; sem caminho de unidade não mostra', () => {
  const r = substitutos(it(null, '', 'alho'), 1, SUBS, M);
  assert.equal(r.base?.ing, 'alho');
  assert.deepEqual(curto(r.lista), [['alho em pó', 0.125, 'colher_cha']]);
  assert.deepEqual(substitutos(it(10, 'g', 'alho'), 1, SUBS, M).lista, []);
  assert.deepEqual(substitutos(it(1, 'un', 'cebola'), 1, SUBS, M).lista, []);
});

const GORD = [
  ...['azeite', 'manteiga', 'gordura de bacon'].map((n, i) => ({ ...S(20 + i, 'gordura', 1, 'colher_sopa', n, 1, 'colher_sopa'), so_ida: true })),
  S(30, 'azeite', 1, 'colher_sopa', 'óleo de abacate', 1, 'colher_sopa'),
];
test('genérico vale num sentido só: gordura pode ser manteiga, manteiga não vira gordura nem azeite', () => {
  const l = substitutos(it(2, 'colher_sopa', 'gordura'), 1, GORD, M).lista;
  assert.deepEqual(curto(l), [['azeite', 2, 'colher_sopa'], ['manteiga', 2, 'colher_sopa'], ['gordura de bacon', 2, 'colher_sopa'], ['óleo de abacate', 2, 'colher_sopa']]);
  assert.ok(l.every((x) => x.serve && x.igual));
  assert.deepEqual(substitutos(it(2, 'colher_sopa', 'manteiga'), 1, GORD, M).lista, []);
  assert.deepEqual(substitutos(it(2, 'colher_sopa', 'gordura de bacon'), 1, GORD, M).lista, []);
  assert.deepEqual(curto(substitutos(it(1, 'colher_sopa', 'azeite'), 1, GORD, M).lista), [['óleo de abacate', 1, 'colher_sopa']]);
});
