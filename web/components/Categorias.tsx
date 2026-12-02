'use client';
/*
 * Janela de categorias (só a dona): criar, renomear, mudar a ordem e apagar.
 * A ordem aqui é a ordem das fileiras na página inicial. Renomear troca nas receitas;
 * apagar deixa as receitas dela em "Sem categoria".
 */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import { useApp } from './Provedor';
import { apagarCategoria, carregarDados, criarCategoria, ordenarCategorias, renomearCategoria } from '@/lib/dados';

export default function Categorias({ onFechar }: { onFechar: () => void }) {
  const { dados, aplicar } = useApp();
  const [nova, setNova] = useState('');
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirma, setConfirma] = useState<string | null>(null);
  if (!dados) return null;

  const lista = dados.categorias.map((c) => c.nome);
  const uso = (c: string) => dados.receitas.filter((r) => r.categoria === c).length;
  const semCat = dados.receitas.filter((r) => !r.categoria).length;

  async function rodar(f: () => Promise<void>) {
    setOcupado(true);
    setMsg('');
    try {
      await f();
      aplicar(await carregarDados());
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const mover = (i: number, d: number) => {
    const l = [...lista];
    [l[i], l[i + d]] = [l[i + d], l[i]];
    rodar(() => ordenarCategorias(l));
  };

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Organização</p>
          <h2>Categorias</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <p className="hint">
          Cada receita fica em uma categoria; a página inicial mostra uma fileira por categoria, nesta ordem (use ↑ ↓).
          Renomear troca nas receitas; apagar deixa as receitas dela em “Sem categoria”.
          {semCat > 0 && ` Hoje ${semCat === 1 ? '1 receita está' : semCat + ' receitas estão'} sem categoria.`}
        </p>

        <form
          className="nova-conv"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nova.trim()) return setMsg('Dê um nome para a categoria.');
            rodar(async () => {
              await criarCategoria(nova, lista.length + 1);
              setNova('');
            });
          }}
        >
          <div className="cat-linha" style={{ borderTop: 0, padding: 0 }}>
            <input placeholder="nova categoria (ex.: Peixes e frutos do mar)" value={nova} onChange={(e) => setNova(e.target.value)} />
            <button className="btn primary tiny" disabled={ocupado}>Criar</button>
          </div>
          {msg && <span className="erro">{msg}</span>}
        </form>

        {lista.length === 0 && <p className="hint">Nenhuma categoria ainda.</p>}
        {lista.map((c, i) => {
          const ed = nomes[c] ?? c;
          const mudou = ed.trim() !== c && !!ed.trim();
          const n = uso(c);
          return (
            <div className="cat-linha" key={c}>
              <span className="cat-ordem">
                <button type="button" className="mini" disabled={ocupado || i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
                <button type="button" className="mini" disabled={ocupado || i === lista.length - 1} onClick={() => mover(i, 1)} aria-label="Descer">↓</button>
              </span>
              <input value={ed} onChange={(e) => setNomes({ ...nomes, [c]: e.target.value })} aria-label="Categoria" />
              {mudou ? (
                <button
                  type="button"
                  className="btn ghost tiny"
                  disabled={ocupado}
                  onClick={() =>
                    rodar(async () => {
                      await renomearCategoria(c, ed);
                      setNomes((x) => {
                        const y = { ...x };
                        delete y[c];
                        return y;
                      });
                    })
                  }
                >
                  Salvar
                </button>
              ) : (
                <span className="uso">{n === 0 ? 'sem receita' : n === 1 ? '1 receita' : n + ' receitas'}</span>
              )}
              <Lixeira
                armado={confirma === c}
                disabled={ocupado}
                rotulo="Apagar categoria"
                confirmar={`Toque de novo para apagar “${c}”`}
                onClick={() => {
                  if (confirma !== c) {
                    setConfirma(c);
                    setTimeout(() => setConfirma((x) => (x === c ? null : x)), 4000);
                    return;
                  }
                  rodar(() => apagarCategoria(c));
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </Janela>
  );
}
