'use client';
/*
 * Grupos com itens que dá para arrastar (pela alça ⠿) para mudar a ordem ou levar para outro grupo.
 * Usado nos ingredientes e no modo de preparo do formulário. Funciona com mouse, toque e teclado.
 */
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export type G<T> = { k: number; nome: string; itens: T[] };

type Props<T extends { k: number }> = {
  grupos: G<T>[];
  onMudar: (f: (gs: G<T>[]) => G<T>[]) => void;
  /** Caixa do grupo; `lista` é onde os itens (e o espaço para soltar) aparecem. */
  grupo: (g: G<T>, lista: React.ReactNode) => React.ReactNode;
  /** Um item; `alca` é o botão ⠿ que se arrasta. */
  item: (it: T, g: G<T>, alca: React.ReactNode) => React.ReactNode;
};

const idGrupo = (k: number) => 'g' + k;

export default function GruposArrastaveis<T extends { k: number }>({ grupos, onMudar, grupo, item }: Props<T>) {
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const acharGrupo = (id: UniqueIdentifier) =>
    typeof id === 'string' && id.startsWith('g')
      ? grupos.find((g) => idGrupo(g.k) === id)
      : grupos.find((g) => g.itens.some((i) => i.k === id));

  // passando por cima de outro grupo: o item muda de grupo já durante o arraste
  function aoPassar({ active, over }: DragOverEvent) {
    if (!over) return;
    const de = acharGrupo(active.id);
    const para = acharGrupo(over.id);
    if (!de || !para || de.k === para.k) return;
    onMudar((gs) => {
      const a = gs.find((g) => g.k === de.k);
      const b = gs.find((g) => g.k === para.k);
      const it = a?.itens.find((i) => i.k === active.id);
      if (!a || !b || !it) return gs;
      const iOver = b.itens.findIndex((i) => i.k === over.id);
      const pos = iOver < 0 ? b.itens.length : iOver;
      return gs.map((g) =>
        g.k === a.k
          ? { ...g, itens: g.itens.filter((i) => i.k !== active.id) }
          : g.k === b.k
            ? { ...g, itens: [...b.itens.slice(0, pos), it, ...b.itens.slice(pos)] }
            : g,
      );
    });
  }

  // soltou dentro do mesmo grupo: só muda a ordem
  function aoSoltar({ active, over }: DragEndEvent) {
    if (!over) return;
    const g = acharGrupo(active.id);
    const go = acharGrupo(over.id);
    if (!g || !go || g.k !== go.k) return;
    const de = g.itens.findIndex((i) => i.k === active.id);
    const para = g.itens.findIndex((i) => i.k === over.id);
    if (de >= 0 && para >= 0 && de !== para) {
      onMudar((gs) => gs.map((x) => (x.k === g.k ? { ...x, itens: arrayMove(x.itens, de, para) } : x)));
    }
  }

  return (
    <DndContext sensors={sensores} collisionDetection={closestCorners} onDragOver={aoPassar} onDragEnd={aoSoltar}>
      {grupos.map((g) => (
        <SortableContext key={g.k} id={idGrupo(g.k)} items={g.itens.map((i) => i.k)} strategy={verticalListSortingStrategy}>
          {grupo(
            g,
            <AreaSoltar id={idGrupo(g.k)} vazia={!g.itens.length}>
              {g.itens.map((it) => (
                <Linha key={it.k} id={it.k}>
                  {(alca) => item(it, g, alca)}
                </Linha>
              ))}
            </AreaSoltar>,
          )}
        </SortableContext>
      ))}
    </DndContext>
  );
}

function AreaSoltar({ id, vazia, children }: { id: string; vazia: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={'itens' + (vazia ? ' vazia' : '') + (isOver ? ' sobre' : '')}>
      {vazia ? <p className="hint solte">Arraste itens para cá</p> : children}
    </div>
  );
}

function Linha({ id, children }: { id: number; children: (alca: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const alca = (
    <button type="button" className="alca" ref={setActivatorNodeRef} {...attributes} {...listeners} title="Arraste para mover" aria-label="Arrastar">
      ⠿
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      className={'arrastavel' + (isDragging ? ' arrastando' : '')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children(alca)}
    </div>
  );
}
