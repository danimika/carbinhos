import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import type { ItemEstoque } from './estoque.ts';
import { ehFresco, sugerir } from './sugestoes.ts';
import type { Item, Receita, Substituicao, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null], ['colher_cha', 'colher de chá', 5, null], ['ml', 'ml', 1, null], ['un', 'unidade', null, null], ['g', 'g', null, 1], ['fatia', 'fatia', null, null], ['caixinha', 'caixinha', null, null]]
  .map(([codigo, nome, ml, gramas]) => ({ codigo, nome, ml, gramas, abrev: null }) as Unidade);
const M = new Medidas(U, []);
const est = (ingrediente: string, x: Partial<ItemEstoque> = {}): ItemEstoque => ({
  id: ingrediente, ingrediente, tipo: 'total', unidade: 'g', embalagem: 'caixinha', tamanho: 200, fechadas: 0, outros: [], abertaTam: null, resto: 1000,
  abertaEm: null, vistoEm: null, avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho', versao: 1, ...x,
});
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, extra: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...extra });
const rec = (id: string, itens: Item[]): Receita => ({
  id, nome: id, rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null, grupos: [{ nome: '', itens }], passos: [],
});
const HOJE = '2026-12-22';
const ver = (rs: Receita[], e: ItemEstoque[], subs: Substituicao[] = []) => sugerir(rs, rs, e, M, subs, HOJE);

test('strogonoff com tudo menos a carne vem antes do que falta despensa', () => {
  const creme = est('creme de leite', { tipo: 'embalagem', fechadas: 7, resto: 0 });
  const s = ver([
    rec('bolo', [it(1, 'caixinha', 'creme de leite'), it(100, 'g', 'cacau em pó'), it(1, 'un', 'fava')]),
    rec('strogonoff', [it(400, 'g', 'tiras de filé mignon'), it(1, 'caixinha', 'creme de leite'), it(1, 'colher_cha', 'sal'), it(null, '', 'salsinha', { aGosto: true })]),
    rec('longe', [it(1, 'caixinha', 'creme de leite'), ...['a1', 'b1', 'c1', 'd1'].map((n) => it(1, 'g', n))]),
    rec('nada', [it(400, 'g', 'patinho moído')]),
  ], [creme]);
  assert.deepEqual(s.map((x) => [x.receita.id, x.grupo]), [['strogonoff', 'fresco'], ['bolo', 'pouco'], ['longe', 'longe']]);
  assert.deepEqual(s[0].fresco.map((f) => [f.nome, f.qtd]), [['tiras de filé mignon', '400 g']]);
  assert.deepEqual(s[0].dispensa, ['salsinha']);
  assert.deepEqual(s[1].outros.map((f) => f.nome), ['cacau em pó', 'fava']);
});

test('o que vence amanhã puxa a receita para a frente; quantidade que não chega conta como falta', () => {
  const s = ver([
    rec('omelete', [it(2, 'un', 'ovo')]),
    rec('cordon', [it(300, 'g', 'presunto'), it(2, 'un', 'ovo')]),
    rec('muito', [it(20, 'un', 'ovo')]),
  ], [est('ovo', { unidade: 'un', resto: 12 }), est('presunto', { resto: 520, duraDias: 4, usarAte: '2026-12-23' })]);
  assert.deepEqual(s.map((x) => [x.receita.id, x.grupo]), [['cordon', 'agora'], ['omelete', 'agora'], ['muito', 'pouco']]);
  assert.deepEqual(s[0].logo, [{ nome: 'presunto', dias: 1 }]);
  assert.equal(s[2].outros[0].qtd, '8 unidades');
});

test('substituição, outro nome do mesmo produto e medida que não converte', () => {
  const subs = [{ id: 1, ingrediente: 'adoçante', qtd: 1, unidade: 'colher_cha', ingrediente_equiv: 'monk fruit', qtd_equiv: 5, unidade_equiv: 'g', obs: null }];
  const [s] = ver([rec('torta', [it(2, 'colher_cha', 'adoçante'), it(1, 'colher_sopa', 'suco de limão'), it(6, 'fatia', 'bacon'), it(1, 'un', 'gema'), it(1, 'g', 'chia', { opcional: true })])],
    [est('monk fruit'), est('limão', { unidade: 'un', resto: 3 }), est('bacon'), est('ovo', { unidade: 'un' })], subs);
  assert.equal(s.grupo, 'agora');
  assert.deepEqual(s.trocas, ['monk fruit no lugar de adoçante']);
  assert.deepEqual([...s.confere].sort(), ['bacon', 'limão (para suco de limão)']); // a gema sai do ovo, sem dúvida
  assert.deepEqual(s.dispensa, ['chia']);
});

test('o que é fresco', () => {
  for (const n of ['patinho moído', 'morangos', 'filé de truta', 'cebola', 'salsinha', 'linguiça calabresa com erva-doce']) assert.ok(ehFresco(n), n);
  for (const n of ['alho em pó', 'leite de coco', 'carne-seca', 'geleia de morango', 'caldo de carne', 'creme de leite fresco', 'peixinho', 'bacon', 'macarrão de konjac']) assert.ok(!ehFresco(n), n);
  assert.ok(ehFresco('presunto', est('presunto', { duraDias: 4 })));
});

test('tem o que a receita pede: não troca por outro, mesmo sem saber converter; pimenta só falta se acabou', () => {
  const r = [rec('gratinado', [it(10, 'fatia', 'bacon', { alternativas: [it(100, 'g', 'presunto')] }), it(1, 'colher_cha', 'pimenta-do-reino')])];
  const e = [est('bacon'), est('presunto')];
  const [s] = ver(r, e);
  assert.deepEqual([s.grupo, s.confere, s.trocas], ['agora', ['bacon'], []]);
  assert.deepEqual(ver(r, [e[1]])[0].trocas, ['presunto no lugar de bacon']);
  assert.deepEqual(ver(r, [...e, est('pimenta-do-reino', { tipo: 'nivel', nivel: 'acabou' })])[0].outros.map((f) => f.nome), ['pimenta-do-reino']);
});
