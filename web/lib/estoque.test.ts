import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import { darBaixa, descontar, devolver, precisaVer, qtdEstoque, textoEstoque, totalDe, usoDaReceita, type ItemEstoque } from './estoque.ts';
import type { Item, Receita, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null], ['ml', 'ml', 1, null], ['un', 'unidade', null, null], ['g', 'g', null, 1], ['kg', 'kg', null, 1000], ['caixinha', 'caixinha', null, null]]
  .map(([codigo, nome, ml, gramas]) => ({ codigo, nome, ml, gramas, abrev: null }) as Unidade);
const M = new Medidas(U, []);
const est = (x: Partial<ItemEstoque>): ItemEstoque => ({
  id: '1', ingrediente: 'creme de leite', tipo: 'embalagem', unidade: 'ml', embalagem: 'caixinha', tamanho: 200, fechadas: 4, resto: 0,
  abertaEm: null, vistoEm: null, avisoDias: 4, nivel: 'tenho', versao: 1, ...x,
});
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, extra: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...extra });
const rec = (id: string, itens: Item[]): Receita => ({
  id, nome: id, rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null, grupos: [{ nome: '', itens }], passos: [],
});

test('30 ml de 4 caixinhas: abre uma e sobram 170 ml; no dia seguinte sai da aberta', () => {
  const a = descontar(est({}), 30, '2026-12-20').item;
  assert.deepEqual([a.fechadas, a.resto, a.abertaEm], [3, 170, '2026-12-20']);
  const b = descontar(a, 50, '2026-12-21').item;
  assert.deepEqual([b.fechadas, b.resto, b.abertaEm], [3, 120, '2026-12-20']);
  assert.equal(textoEstoque(b), '3 caixinhas fechadas + 1 aberta');
});

test('gasta a aberta inteira, embalagens exatas e mais do que tem', () => {
  const a = descontar(est({ fechadas: 1, resto: 170, abertaEm: '2026-12-20' }), 170, '2026-12-21').item;
  assert.deepEqual([a.fechadas, a.resto, a.abertaEm], [1, 0, null]);
  const b = descontar(est({}), 400, '2026-12-21').item;
  assert.deepEqual([b.fechadas, b.resto], [2, 0]);
  const c = descontar(est({ fechadas: 1 }), 250, '2026-12-21');
  assert.deepEqual([c.item.fechadas, c.item.resto, c.usado, c.falta], [0, 0, 200, 50]);
  const d = descontar(est({ fechadas: 2, resto: 20, abertaEm: '2026-12-01' }), 50, '2026-12-21').item;
  assert.deepEqual([d.fechadas, d.resto, d.abertaEm], [1, 170, '2026-12-21']); // abriu outra: a data é a da nova
});

test('desfazer devolve e volta a ser fechada quando completa', () => {
  const i = est({});
  assert.deepEqual(devolver(descontar(i, 30, '2026-12-20').item, 30, null), i);
  const j = est({ fechadas: 2, resto: 20, abertaEm: '2026-12-01' });
  assert.deepEqual(devolver(descontar(j, 50, '2026-12-21').item, 50, '2026-12-01'), j);
});

test('acabou / joguei fora: some só a aberta; aviso depois dos dias e do "ainda tenho"', () => {
  const i = est({ fechadas: 3, resto: 170, abertaEm: '2026-12-20' });
  const b = darBaixa(i);
  assert.deepEqual([b.item.fechadas, b.item.resto, b.usado, totalDe(b.item)], [3, 0, 170, 600]);
  assert.equal(precisaVer(i, '2026-12-23'), false);
  assert.equal(precisaVer(i, '2026-12-24'), true);
  assert.equal(precisaVer({ ...i, vistoEm: '2026-12-24' }, '2026-12-25'), false);
});

test('por peso: só o total', () => {
  const i = est({ tipo: 'total', unidade: 'g', fechadas: 0, resto: 1000 });
  assert.equal(descontar(i, 600, '2026-12-21').item.resto, 400);
  assert.equal(qtdEstoque(1500, 'g'), '1½ kg');
  assert.equal(devolver(i, 200, null).resto, 1200);
});

test('uso da receita: multiplica, soma, converte e entra na receita ligada', () => {
  const base = rec('base', [it(100, 'ml', 'creme de leite')]);
  const r = rec('r', [it(2, 'colher_sopa', 'creme de leite'), it(1, 'caixinha', 'creme de leite'), it(null, '', 'base', { receita: 'base' }), it(50, 'ml', 'creme de leite fresco')]);
  const u = usoDaReceita(r, 2, [r, base], [est({})], M);
  assert.equal(u.length, 1); // "fresco" é outro ingrediente
  assert.equal(u[0].qtd, 60 + 400 + 200);
});

test('uso: alternativa em estoque, sem conversão, opcional e tempero', () => {
  const nata = est({ id: '2', ingrediente: 'nata', embalagem: 'pote', unidade: 'g', tamanho: 300 });
  const r = rec('r', [
    it(100, 'ml', 'creme de leite', { alternativas: [it(80, 'g', 'nata')] }),
    it(2, 'colher_sopa', 'requeijão'), it(1, 'un', 'ovo', { opcional: true }), it(1, 'colher_sopa', 'orégano'),
  ]);
  const u = usoDaReceita(r, 1, [r], [
    est({ fechadas: 0 }), nata, est({ id: '3', ingrediente: 'requeijão', unidade: 'g' }),
    est({ id: '4', ingrediente: 'ovos', tipo: 'total', unidade: 'un', resto: 12 }), est({ id: '5', ingrediente: 'orégano', tipo: 'nivel' }),
  ], M);
  assert.deepEqual(u.map((x) => [x.estoque, x.qtd, x.opcional]), [['2', 80, false], ['3', null, false], ['4', 1, true]]);
  assert.equal(u[0].noLugarDe, 'creme de leite');
});
