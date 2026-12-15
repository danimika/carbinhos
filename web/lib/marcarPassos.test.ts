import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marcarIngredientes } from './marcarPassos.ts';

const I = (ingrediente: string, qtd: unknown, grupo = '') => ({ ingrediente, qtd: qtd as never, grupo });

test('marca a primeira menção, com plural, nome curto e jeito de preparar', () => {
  const ings = [I('farinha de amêndoas', 1.5), I('farinha de coco', 1), I('fermento químico', 1), I('sal', null), I('ovo', 2), I('creme de leite', 0.25), I('manteiga', 3), I('adoçante', 0.875), I('extrato de baunilha', 1)];
  const r = marcarIngredientes(
    [
      { grupo: '', passo: 'Em uma tigela, misture a farinha de amêndoas, a farinha de coco (se usar), o fermento e o sal. Reserve.' },
      { grupo: '', passo: 'Em outra tigela, bata os ovos, o creme de leite, a manteiga derretida, o adoçante e a baunilha.' },
      { grupo: '', passo: 'Junte a farinha de amêndoas reservada (se necessário, mais 1 colher de sopa de creme de leite).' },
    ],
    ings,
  );
  assert.equal(r[0], 'Em uma tigela, misture a farinha de amêndoas {farinha de amêndoas}, a farinha de coco {farinha de coco} (se usar), o fermento {fermento químico} e o sal. Reserve.');
  assert.equal(r[1], 'Em outra tigela, bata os ovos {ovo}, o creme de leite {creme de leite}, a manteiga derretida {manteiga}, o adoçante {adoçante} e a baunilha {extrato de baunilha}.');
  assert.equal(r[2], 'Junte a farinha de amêndoas reservada (se necessário, mais 1 colher de sopa de creme de leite).');
});

test('não repete o que já está marcado nem mexe em quantidade escrita', () => {
  const r = marcarIngredientes(
    [
      { grupo: '', passo: 'Misture a geleia {geleia diet de morango} com a água.' },
      { grupo: '', passo: 'Junte a geleia e a manteiga (3 cs). Acrescente 2 colheres de sopa de água.' },
    ],
    [I('geleia diet de morango', 100), I('água', 50), I('manteiga', 3)],
  );
  assert.equal(r[0], 'Misture a geleia {geleia diet de morango} com a água {água}.');
  assert.equal(r[1], 'Junte a geleia e a manteiga (3 cs). Acrescente 2 colheres de sopa de água.');
});

test('nome repetido em dois grupos só marca no passo do grupo certo', () => {
  const ings = [I('adoçante', 4, 'Massa'), I('adoçante', 2, 'Crumble'), I('canela', 0.25, 'Crumble')];
  const r = marcarIngredientes(
    [
      { grupo: 'Crumble', passo: 'Misture o adoçante e a canela.' },
      { grupo: '', passo: 'Bata o adoçante com os ovos.' },
    ],
    ings,
  );
  assert.equal(r[0], 'Misture o adoçante {adoçante} e a canela {canela}.');
  assert.equal(r[1], 'Bata o adoçante com os ovos.');
});

test('o nome vai até o fim no texto e não marca o que já tem quantidade adiante', () => {
  const r = marcarIngredientes(
    [
      { grupo: '', passo: 'Polvilhe o psyllium husk sobre o frango. Bata o ovo inteiro e o adoçante até dissolver.' },
      { grupo: '', passo: 'Misture farinha de amêndoas fina (80 g), pistache sem sal moído fino (30 g) e sal (⅛ cc).' },
    ],
    [I('psyllium', 1), I('frango', 500), I('ovo', 1), I('adoçante', 2), I('farinha de amêndoas', 80), I('pistache', 30), I('sal', 0.125)],
  );
  assert.equal(r[0], 'Polvilhe o psyllium husk {psyllium} sobre o frango {frango}. Bata o ovo inteiro {ovo} e o adoçante {adoçante} até dissolver.');
  assert.equal(r[1], 'Misture farinha de amêndoas fina (80 g), pistache sem sal moído fino (30 g) e sal (⅛ cc).');
});
