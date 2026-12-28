import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casarNotas, comAjustes, ehIgual, type Anotacao } from './anotacoes.ts';
import type { Item, Receita } from './tipos.ts';

const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, x: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...x });
const rec = (itens: Item[], passos: string[], x: Partial<Receita> = {}): Receita => ({
  id: 'r', nome: 'r', rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null,
  grupos: [{ nome: 'Massa', itens }], passos: [{ nome: '', itens: passos.map((passo) => ({ passo })) }], ...x,
});
const nota = (x: Partial<Anotacao>): Anotacao => ({ id: '1', receita: 'r', tipo: 'ingrediente', grupo: 'Massa', ref: '', ordem: 0, qtd: null, unidade: '', texto: '', ...x });

test('ajuste troca a quantidade, inclusive "a gosto" e o "ou" igual; a receita original não muda', () => {
  const r = rec([it(1, 'cs', 'azeite', { alternativas: [it(1, 'cs', 'manteiga'), it(2, 'cs', 'banha')] }), it(null, '', 'sal', { aGosto: true }), it(2, 'un', 'ovo')], []);
  const m = comAjustes(r, [nota({ ref: 'azeite', qtd: 2, unidade: 'cs' }), nota({ ref: 'sal', ordem: 1, qtd: 0.5, unidade: 'cc' })]);
  assert.deepEqual(m.grupos[0].itens.map((x) => [x.qtd, x.unidade, x.aGosto]), [[2, 'cs', false], [0.5, 'cc', false], [2, 'un', false]]);
  assert.deepEqual(m.grupos[0].itens[0].alternativas!.map((x) => x.qtd), [2, 2]);
  assert.equal(r.grupos[0].itens[0].qtd, 1);
  assert.equal(comAjustes(r, [nota({ ref: 'ovo', texto: 'grandes' })]), r);
  assert.equal(comAjustes(r, [nota({ receita: 'outra', ref: 'ovo', qtd: 9 })]), r);
});

test('a anotação acha o lugar depois de editar a receita', () => {
  const passo = 'Asse em forno preaquecido a 180 °C por 20 minutos, até dourar.';
  const ns = [nota({ id: 'a', ref: 'ovo', ordem: 0 }), nota({ id: 'b', tipo: 'passo', grupo: '', ref: passo, ordem: 0 }), nota({ id: 'c', ref: 'leite' }), nota({ id: 'd', tipo: 'passo', grupo: '', ref: 'Desligue e sirva quente.', ordem: 5 })];
  // ovo mudou de grupo e de lugar; o passo mudou de lugar e de texto; leite saiu
  const r = rec([it(1, 'g', 'sal'), it(2, 'un', 'ovos')], ['Misture tudo.', 'Asse em forno preaquecido a 200 °C por 25 minutos, até dourar bem.'], {});
  r.grupos[0].nome = 'Base';
  const c = casarNotas(r, ns);
  assert.deepEqual([c.ing.get('0:1')?.id, c.passo.get('0:1')?.id, c.passo.size, c.soltas.map((x) => x.id)], ['a', 'b', 1, ['c', 'd']]);
});

test('o mesmo ingrediente em dois grupos: cada um com a sua', () => {
  const r = rec([it(1, 'g', 'sal')], [], { grupos: [{ nome: 'Massa', itens: [it(1, 'g', 'sal')] }, { nome: 'Molho', itens: [it(1, 'g', 'sal')] }] });
  const c = casarNotas(r, [nota({ id: 'm', grupo: 'Molho', ref: 'sal' })]);
  assert.deepEqual([...c.ing.keys()], ['1:0']);
});

test('quantidade igual à da receita não é ajuste', () => {
  assert.equal(ehIgual(it('1/2', 'cc', 'sal'), 0.5, 'cc'), true);
  assert.equal(ehIgual(it(3, '', 'ovo'), 3, 'un'), true);
  assert.equal(ehIgual(it(1, 'cc', 'sal', { aGosto: true }), 1, 'cc'), false);
});
