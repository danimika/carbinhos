import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import { listaDeCompras, exportarTexto, inicioSemana, nomeSemana, somarDias } from './compras.ts';
import type { Conversao, Item, Receita, Unidade } from './tipos.ts';

const U: Unidade[] = [
  ['xicara', 'xícara', 240, 'xíc.', null], ['colher_sopa', 'colher de sopa', 15, 'cs', null],
  ['colher_cha', 'colher de chá', 5, 'cc', null], ['ml', 'ml', 1, 'ml', null], ['un', 'unidade', null, 'unid.', null],
  ['g', 'g', null, 'g', 1], ['kg', 'kg', null, 'kg', 1000], ['dente', 'dente', null, 'dente', null],
].map(([codigo, nome, ml, abrev, gramas]) => ({ codigo, nome, ml, abrev, gramas }) as Unidade);
const C: Conversao[] = [{ id: 1, ingrediente: 'manteiga', qtd: 1, unidade: 'colher_sopa', qtd_equiv: 13, unidade_equiv: 'g', obs: null }];
const M = new Medidas(U, C);

const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, extra: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...extra });
const rec = (id: string, itens: Item[]): Receita => ({
  id, nome: id[0].toUpperCase() + id.slice(1), rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null,
  grupos: [{ nome: '', itens }], passos: [],
});

const strogo = rec('strogonoff', [
  it(200, 'g', 'Creme de leite'), it(500, 'g', 'carne'), it(1, 'un', 'cebola'), it(2, 'colher_sopa', 'manteiga'),
  it(null, '', 'sal', { aGosto: true }), it('2-3', 'dente', 'alho'),
]);
const arroz = rec('arroz', [it(300, 'g', 'couve-flor'), it(1, 'colher_sopa', 'manteiga')]);
const lula = rec('lula', [
  it(100, 'g', 'creme de leite'), it(2, 'un', 'cebolas'), it(26, 'g', 'manteiga'), it(1, 'xicara', 'arroz de couve-flor', { receita: 'arroz' }),
  it(null, '', 'Sal', { aGosto: true }), it(1, 'un', 'limão', { alternativas: [it(1, 'un', 'lima')] }),
]);
const todas = [strogo, arroz, lula];

test('lista de compras soma iguais, multiplica e abre a receita ligada', () => {
  const l = listaDeCompras([{ receita: strogo, fator: 2 }, { receita: lula, fator: 1 }], todas, M);
  const q = (nome: string) => l.linhas.find((x) => x.nome.toLowerCase() === nome)?.qtd;
  assert.equal(q('creme de leite'), '500 g'); // 2×200 + 100
  assert.equal(q('carne'), '1 kg'); // 2×500 g
  assert.equal(q('cebola'), '4'); // 2×1 + 2 "cebolas"
  // manteiga: 2×2 cs (=52 g) + 26 g + 1 cs do arroz (13 g) => 91 g (peso tem preferência)
  assert.equal(q('manteiga'), '91 g');
  assert.equal(q('couve-flor'), '300 g'); // veio do arroz ligado
  assert.equal(q('arroz de couve-flor'), undefined); // trocado pelos ingredientes dele
  assert.equal(q('alho'), '2-3 dente (×2)');
  assert.deepEqual(l.linhas.find((x) => x.nome === 'limão')?.alternativas, ['lima']);
  assert.deepEqual(l.aGosto.map((x) => x.nome), ['sal']);
  assert.equal(l.linhas.find((x) => x.nome === 'couve-flor')?.origens[0].receita, 'Lula › Arroz');
});

test('unidades que não se convertem ficam lado a lado', () => {
  const a = rec('a', [it(1, 'xicara', 'farinha de amêndoas')]);
  const b = rec('b', [it(50, 'g', 'farinha de amendoas')]);
  const l = listaDeCompras([{ receita: a, fator: 1 }, { receita: b, fator: 1 }], [a, b], M);
  assert.equal(l.linhas[0].qtd, '50 g + 1 xícara');
});

test('exportar sem os itens marcados como já tenho', () => {
  const lista = listaDeCompras([{ receita: strogo, fator: 1 }], todas, M);
  const e = { titulo: 'Lista de compras', pratos: [{ nome: 'Strogonoff', fator: 2, dia: '2026-12-08' }], lista, tenho: new Set(['carne']) };
  const txt = exportarTexto(e);
  assert.match(txt, /☐ Creme de leite — 200 g/);
  assert.doesNotMatch(txt, /carne/);
  assert.match(txt, /• Strogonoff ×2 \(ter, 8 dez\)/);
  assert.match(txt, /☐ sal/);
});

test('semana começa na segunda', () => {
  assert.equal(inicioSemana('2026-12-07'), '2026-12-07'); // segunda
  assert.equal(inicioSemana('2026-12-13'), '2026-12-07'); // domingo
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(nomeSemana('2026-12-07'), '7 a 13 dez');
  assert.equal(nomeSemana('2026-12-28'), '28 dez a 3 jan');
});

test('ml fica em ml; colheres viram a medida mais prática', () => {
  const a = rec('a', [it(100, 'ml', 'creme de leite de caixinha'), it(3, 'colher_cha', 'orégano')]);
  const l = listaDeCompras([{ receita: a, fator: 3 }], [a], M);
  assert.equal(l.linhas.find((x) => x.nome.startsWith('creme'))?.qtd, '300 ml');
  assert.equal(l.linhas.find((x) => x.nome === 'orégano')?.qtd, '3 colheres de sopa'); // 9 cc
});
