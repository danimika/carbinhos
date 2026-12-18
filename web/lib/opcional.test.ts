import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separarOpcional } from './opcional.ts';

test('tira a palavra e o separador', () => {
  assert.deepEqual(separarOpcional('opcional'), { obs: '', opcional: true });
  assert.deepEqual(separarOpcional('Opcional'), { obs: '', opcional: true });
  assert.deepEqual(separarOpcional('opcional, só pra cor'), { obs: 'só pra cor', opcional: true });
  assert.deepEqual(separarOpcional('ralada; opcional'), { obs: 'ralada', opcional: true });
  assert.deepEqual(separarOpcional('torrado; opcional'), { obs: 'torrado', opcional: true });
  assert.deepEqual(separarOpcional('para receitas doces, opcional'), { obs: 'para receitas doces', opcional: true });
  assert.deepEqual(separarOpcional('opcional para dar cor'), { obs: 'para dar cor', opcional: true });
  assert.deepEqual(separarOpcional('ralada; opcional; fina'), { obs: 'ralada; fina', opcional: true });
  assert.deepEqual(separarOpcional('fatiados; champignon em conserva – opcional'), { obs: 'fatiados; champignon em conserva', opcional: true });
  assert.deepEqual(separarOpcional('opcional, mas combina MUITO'), { obs: 'combina MUITO', opcional: true });
});
test('deixa como está quando não é a marcação', () => {
  assert.deepEqual(separarOpcional('não é opcional'), { obs: 'não é opcional', opcional: false });
  assert.deepEqual(separarOpcional('picada'), { obs: 'picada', opcional: false });
});
