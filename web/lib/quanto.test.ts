import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import type { ItemEstoque } from './estoque.ts';
import { faltaPeso, medidaDe, paraQuantas, porTipo, quantoTem, usosDoEstoque } from './quanto.ts';
import type { Conversao, Item, Receita, Substituicao, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null], ['xicara', 'xícara', 240, null], ['ml', 'ml', 1, null], ['un', 'unidade', null, null], ['fatia', 'fatia', null, null], ['pitada', 'pitada', null, null], ['g', 'g', null, 1]]
  .map(([codigo, nome, ml, gramas]) => ({ codigo, nome, ml, gramas, abrev: null }) as Unidade);
const M = new Medidas(U, []);
const est = (ingrediente: string, resto: number, x: Partial<ItemEstoque> = {}): ItemEstoque => ({
  id: ingrediente, ingrediente, tipo: 'total', unidade: 'g', embalagem: 'pacote', tamanho: 1, fechadas: 0, outros: [], abertaTam: null, resto,
  abertaEm: null, vistoEm: null, avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho', versao: 1, ...x,
});
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false });
let n = 0;
const rec = (itens: Item[], categoria = ''): Receita => ({
  id: 'r' + ++n, nome: 'R' + n, rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria, favorita: false, rascunho: false, nutricao: null, grupos: [{ nome: '', itens }], passos: [],
});

test('a medida atende 4 de cada 5 receitas e a exagerada não manda', () => {
  const rs = [2, 1, 2, 3, 12].map((q) => rec([it(q, 'un', 'ovos')]));
  const u = (resto: number) => { const i = est('ovo', resto, { unidade: 'un' }); return [i, usosDoEstoque(rs, [i], M).get('ovo')!] as const; };
  assert.equal(medidaDe(u(8)[1].usos), 3);
  assert.deepEqual([8, 6, 5, 3, 2, 0].map((q) => quantoTem(...u(q))), ['bastante', 'bastante', 'medio', 'medio', 'pouco', null]);
  const t = (q: number) => { const [i, x] = u(q); return paraQuantas(i, x.usos); };
  assert.deepEqual([99, 8, 3, 2, 0.5].map(t), ['dá para mais de 20 receitas', 'dá para umas 2 receitas', 'dá para 1 receita', 'só dá para 3 das 5 receitas que usam', 'não dá para nenhuma das 5 receitas que usam']);
});

test('doces e salgadas separadas', () => {
  const i = est('creme de leite', 400);
  const rs = [rec([it(50, 'g', 'creme de leite')], 'Doces'), rec([it(50, 'g', 'creme de leite')], 'Doces'), rec([it(200, 'g', 'creme de leite')], 'Molhos')];
  assert.deepEqual(porTipo(i, usosDoEstoque(rs, [i], M).get(i.id)!.usos).map((x) => [x.tipo, x.receitas, x.medida, x.vezes]), [['Doces', 2, '50 g', 8], ['Salgadas e outras', 1, '200 g', 2]]);
});

test('soma a mesma receita, usa a de costume no lugar do genérico e não muda quando acaba', () => {
  const S = [{ id: 1, ingrediente: 'adoçante', qtd: 1, unidade: 'g', ingrediente_equiv: 'monk fruit', qtd_equiv: 1, unidade_equiv: 'g', obs: null, so_ida: false }] as Substituicao[];
  const e = [est('monk fruit', 0), est('manteiga', 0)];
  const u = usosDoEstoque([rec([it(30, 'g', 'adoçante'), it(20, 'g', 'adoçante'), it(10, 'g', 'manteiga')])], e, M, S);
  assert.deepEqual([u.get('monk fruit')!.usos[0].q, u.get('manteiga')!.usos[0].q], [50, 10]);
});

test('falta o peso: uma pergunta por tipo de medida, estoque primeiro, e some ao cadastrar', () => {
  const coco = est('farinha de coco', 200), bacon = est('bacon', 250), limao = est('limão', 3, { unidade: 'un' });
  const rs = [
    rec([it(2, 'colher_sopa', 'farinha de coco'), it(3, 'fatia', 'bacon'), it(1, 'pitada', 'bacon')]), rec([it(1, 'colher_sopa', 'farinha de coco'), it(30, 'ml', 'limão')]),
    rec([it(1, 'xicara', 'farinha de coco'), it(1, 'xicara', 'psyllium')]), rec([it(20, 'g', 'farinha de coco')]),
  ];
  const e = [coco, bacon, limao];
  const u = usosDoEstoque(rs, e, M);
  assert.equal(quantoTem(coco, u.get(coco.id)), null); // na maioria falta o peso: não chuta
  const f = faltaPeso(rs, e, u, M);
  assert.deepEqual(f.doEstoque.map((x) => [x.ingrediente, x.de, x.para, x.receitas]), [['farinha de coco', 'colher_sopa', 'g', 3], ['bacon', 'fatia', 'g', 1], ['limão', 'un', 'ml', 1]]);
  assert.deepEqual(f.outros.map((x) => [x.ingrediente, x.de, x.para]), [['psyllium', 'xicara', 'g']]);
  const M2 = new Medidas(U, [{ id: 1, ingrediente: 'farinha de coco', qtd: 1, unidade: 'colher_sopa', qtd_equiv: 8, unidade_equiv: 'g' } as Conversao]);
  const u2 = usosDoEstoque(rs, e, M2).get(coco.id)!;
  assert.deepEqual([u2.usos.map((x) => x.q), u2.sem, quantoTem(coco, u2)], [[8, 16, 20, 128], {}, 'medio']);
});
