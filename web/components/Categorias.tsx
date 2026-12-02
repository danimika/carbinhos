'use client';
/*
 * Janela de categorias (só a dona): criar, renomear, mudar a ordem (arrastando pela alça ⠿) e apagar.
 * A ordem aqui é a ordem das fileiras na página inicial. Renomear troca nas receitas;
 * apagar deixa as receitas dela em "Sem categoria".
 */
import { useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Janela from './Janela';
import Lixeira from './Lixeira';
import { useApp } from './Provedor';
import { apagarCategoria, carregarDados, criarCategoria, ordenarCategorias, renomearCategoria } from '@/lib/dados';

/** Uma linha que se arrasta pela alça ⠿ (mouse, toque ou teclado). */
function Arrastavel({ id, children }: { id: string; children: (alca: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      className={'cat-linha arrastavel' + (isDragging ? ' arrastando' : '')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children(
        <button
          type="button"
          className="alca"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label="Arrastar para mudar a ordem"
          title="Arraste para mudar a ordem"
        >
          ⠿
        </button>,
      )}
    </div>
  );
}

export default function Categorias({ onFechar }: { onFechar: () => void }) {
  const { dados, aplicar } = useApp();
  const [nova, setNova] = useState('');
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [ordemNova, setOrdemNova] = useState<string[] | null>(null); // mostra a nova ordem enquanto grava
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!dados) return null;

  const lista = ordemNova ?? dados.categorias.map((c) => c.nome);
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
      setOrdemNova(null);
    }
  }

  function soltar({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const l = arrayMove(lista, lista.indexOf(String(active.id)), lista.indexOf(String(over.id)));
    setOrdemNova(l);
    rodar(() => ordenarCategorias(l));
  }

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Organização</p>
          <h2>Categorias</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">
          ×
        </button>
      </div>
      <div className="sheet-body">
        <p className="hint">
          Cada receita fica em uma categoria; a página inicial mostra uma fileira por categoria, nesta ordem (arraste pela alça ⠿ para mudar).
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
            <button className="btn primary tiny" disabled={ocupado}>
              Criar
            </button>
          </div>
          {msg && <span className="erro">{msg}</span>}
        </form>

        {lista.length === 0 && <p className="hint">Nenhuma categoria ainda.</p>}
        <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={soltar}>
          <SortableContext items={lista} strategy={verticalListSortingStrategy}>
            {lista.map((c) => {
              const ed = nomes[c] ?? c;
              const mudou = ed.trim() !== c && !!ed.trim();
              const n = uso(c);
              return (
                <Arrastavel id={c} key={c}>
                  {(alca) => (
                    <>
                      {alca}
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
                        disabled={ocupado}
                        rotulo="Apagar categoria"
                        titulo={`Apagar a categoria “${c}”?`}
                        mensagem={
                          n
                            ? `${n === 1 ? 'A receita dela vai' : 'As ' + n + ' receitas dela vão'} para “Sem categoria”. Nenhuma receita é apagada.`
                            : 'Nenhuma receita está nela.'
                        }
                        onApagar={() => rodar(() => apagarCategoria(c))}
                      />
                    </>
                  )}
                </Arrastavel>
              );
            })}
          </SortableContext>
        </DndContext>
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>
    </Janela>
  );
}
