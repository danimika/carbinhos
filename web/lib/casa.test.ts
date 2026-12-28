import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import type { ItemEstoque } from './estoque.ts';
import { casaDe, naCozinha, nomeNoEstoque, textoCasa } from './casa.ts';
import type { Conversao, Item, Receita, Substituicao, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null], ['ml', 'ml', 1, null], ['un', 'unidade', null, null], ['g', 'g', null, 1]].map(([codigo, nome, ml, gramas]) => ({ codigo, nome, ml, gramas, abrev: null }) as Unidade);
const M = new Medidas(U, [{ id: 1, ingrediente: 'limão', qtd: 1, unidade: 'un', qtd_equiv: 30, unidade_equiv: 'ml' } as Conversao]);
const est = (ingrediente: string, resto: number, x: Partial<ItemEstoque> = {}): ItemEstoque => ({
  id: ingrediente, ingrediente, tipo: 'total', unidade: 'g', embalagem: 'pacote', tamanho: 1, fechadas: 0, outros: [], abertaTam: null, resto,
  abertaEm: null, vistoEm: null, avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho', versao: 1, ...x,
});
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, x: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...x });
const rec = (itens: Item[], id = 'r'): Receita => ({ id, nome: id, rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null, grupos: [{ nome: '', itens }], passos: [] });
const ver = (r: Receita, e: ItemEstoque[], ing: string, fator = 1, subs: Substituicao[] = [], doce = false) => {
  const c = casaDe(naCozinha(r, fator, [r], e, M, subs), ing);
  return c && textoCasa(c, doce).filter(Boolean).join(' · ');
};

test('falta, dá justo, sobra; muda com a porção e em doce não manda abusar', () => {
  const r = rec([it(200, 'g', 'nata')]);
  const e = [est('nata', 390)];
  assert.deepEqual([0.5, 1, 1.5, 2, 3].map((f) => ver(r, e, 'nata', f)), ['Pode abusar · tem 390 g', 'Pode abusar · tem 390 g', 'Dá, sem exagerar · tem 390 g', 'Dá, sem exagerar · tem 390 g', 'Faltam 210 g · tem 390 g']);
  assert.equal(ver(r, e, 'nata', 1, [], true), 'Tem de sobra · tem 390 g');
  assert.equal(ver(r, [est('nata', 0)], 'nata'), 'Acabou');
});

test('soma o que aparece duas vezes; o opcional só pesa na linha dele', () => {
  const r = rec([it(100, 'g', 'queijo'), it(100, 'g', 'queijo'), it(50, 'g', 'nata'), it(500, 'g', 'bacon', { opcional: true })]);
  assert.equal(ver(r, [est('queijo', 150)], 'queijo'), 'Faltam 50 g · tem 150 g, a receita toda usa 200 g');
  const n = naCozinha(r, 1, [r], [est('bacon', 100)], M);
  assert.deepEqual([n.por.get('bacon')!.situacao, n.por.get('bacon')!.opcional], ['falta', true]);
  assert.deepEqual(n.fora.map((x) => x.nome), ['queijo', 'nata']);
});

test('gema sai do ovo, suco sai do limão, sal não conta e sem conversão só diz quanto tem', () => {
  const r = rec([it(3, 'un', 'gemas'), it(60, 'ml', 'suco de limão'), it(null, '', 'sal', { aGosto: true }), it(2, 'colher_sopa', 'farinha')]);
  const e = [est('ovo', 12, { unidade: 'un' }), est('limão', 2, { unidade: 'un' }), est('farinha', 500)];
  assert.equal(ver(r, e, 'gemas'), 'Pode abusar · tem 12 unidades');
  assert.equal(ver(r, e, 'suco de limão'), 'Dá, sem exagerar · tem 2 unidades');
  assert.equal(ver(r, e, 'farinha'), 'Tem 500 g');
  const n = naCozinha(r, 1, [r], e, M);
  assert.deepEqual([n.por.get('farinha')!.semPeso, n.fora], [true, []]);
});

test('não chega, mas outro que tem em casa resolve; e a escolha do ⓘ manda', () => {
  const S = [{ id: 1, ingrediente: 'nata', qtd: 1, unidade: 'g', ingrediente_equiv: 'creme de leite', qtd_equiv: 1, unidade_equiv: 'g', obs: null, so_ida: false }] as Substituicao[];
  const r = rec([it(200, 'g', 'nata')]);
  const e = [est('nata', 50), est('creme de leite', 800)];
  assert.equal(ver(r, e, 'nata', 1, S), 'Faltam 150 g · tem 50 g; dá para usar creme de leite');
  assert.equal(naCozinha(r, 1, [r], e, M, S, { nata: 'creme de leite' }).por.get('nata')!.item.ingrediente, 'creme de leite');
  assert.deepEqual(naCozinha(r, 1, [r], [e[0]], M, S, { nata: 'creme de leite' }).fora, [{ nome: 'creme de leite', opcional: false, contar: 'g' }]);
});

test('não está no estoque, mas tem o tempero que faz as vezes', () => {
  const S = [{ id: 1, ingrediente: 'alho', qtd: 1, unidade: 'un', ingrediente_equiv: 'alho em pó', qtd_equiv: 1, unidade_equiv: 'g', obs: null, so_ida: false }] as Substituicao[];
  const r = rec([it(3, 'un', 'alho')]);
  assert.deepEqual(naCozinha(r, 1, [r], [est('alho em pó', 0, { tipo: 'nivel' })], M, S).fora, [{ nome: 'alho', opcional: false, contar: 'un', tem: 'alho em pó' }]);
});

test('fora do estoque: sugere como contar e com que nome cadastrar', () => {
  const r = rec([it(2, '', 'tomate'), it(30, 'ml', 'suco de limão'), it(30, 'ml', 'azeite'), it(1, 'colher_sopa', 'nata'), it('', '', 'orégano', { aGosto: true })]);
  assert.deepEqual(naCozinha(r, 1, [r], [], M).fora.map((x) => x.contar), ['un', 'un', 'ml', 'g', 'nivel']);
  assert.deepEqual(['suco de limão', 'nata', 'gema'].map((n) => nomeNoEstoque(n, ['limão', 'nata'])), ['limão', 'nata', 'gema']);
});

test('"ou" com dois juntos: mostra os dois, e vale o pior', () => {
  const r = rec([it(2, 'colher_sopa', 'mirin', { alternativas: [it(2, 'colher_sopa', 'saquê seco'), it(5, 'g', 'adoçante', { junto: true })] }), it(10, 'g', 'adoçante')]);
  const e = [est('saquê seco', 500, { unidade: 'ml' }), est('adoçante', 100)];
  assert.equal(ver(r, e, 'mirin'), 'Dá para usar · saquê seco: tem 500 ml; adoçante: tem 100 g');
  assert.equal(ver(r, e, 'adoçante'), 'Pode abusar · tem 100 g, a receita toda usa 15 g');
  assert.equal(ver(r, [e[0], est('adoçante', 8)], 'mirin'), 'Não chega · saquê seco: tem 500 ml; adoçante: faltam 7 g');
  assert.deepEqual(naCozinha(r, 1, [r], [e[0]], M).fora.map((x) => x.nome), ['mirin', 'adoçante']);
});
