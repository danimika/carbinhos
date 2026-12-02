'use client';
/*
 * Janela de tags (só a dona): criar, renomear, mudar o grupo e apagar.
 * Renomear troca a tag em todas as receitas; apagar tira a tag delas.
 * O "grupo" separa as tags em linhas nos filtros (ex.: Ocasião, Restrição).
 */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import { useApp } from './Provedor';
import { apagarTag, carregarDados, salvarTag } from '@/lib/dados';
import { norm } from '@/lib/texto';
import type { Tag } from '@/lib/tipos';

type Edicao = { tag: string; tipo: string; en: string };
const deTag = (t: Tag): Edicao => ({ tag: t.tag, tipo: t.tipo ?? '', en: t.en ?? '' });

export default function Tags({ onFechar }: { onFechar: () => void }) {
  const { dados, aplicar } = useApp();
  const [nova, setNova] = useState<Edicao>({ tag: '', tipo: '', en: '' });
  const [edicoes, setEdicoes] = useState<Record<string, Edicao>>({});
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirma, setConfirma] = useState<string | null>(null);
  if (!dados) return null;

  const uso = (t: string) => dados.receitas.filter((r) => r.tags.some((x) => norm(x) === norm(t))).length;
  const lista = [...dados.tags].sort((a, b) => (a.tipo ?? '').localeCompare(b.tipo ?? '') || a.tag.localeCompare(b.tag, 'pt-BR'));
  const grupos = [...new Set(dados.tags.map((t) => t.tipo).filter(Boolean))] as string[];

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

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Organização</p>
          <h2>Tags</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <p className="hint">
          Renomear troca a tag em todas as receitas; apagar tira a tag delas. O grupo separa as tags em linhas nos filtros
          (ex.: Ocasião, Restrição). Tags sem receita não aparecem nos filtros.
        </p>
        <datalist id="grupos-tags">
          {grupos.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>

        <form
          className="nova-conv"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nova.tag.trim()) return setMsg('Dê um nome para a tag.');
            rodar(async () => {
              await salvarTag('', nova);
              setNova({ tag: '', tipo: '', en: '' });
            });
          }}
        >
          <div className="tag-linha" style={{ borderTop: 0, padding: 0 }}>
            <input placeholder="nova tag" value={nova.tag} onChange={(e) => setNova({ ...nova, tag: e.target.value })} />
            <input placeholder="grupo (opcional)" list="grupos-tags" value={nova.tipo} onChange={(e) => setNova({ ...nova, tipo: e.target.value })} />
            <input placeholder="em inglês (opcional)" value={nova.en} onChange={(e) => setNova({ ...nova, en: e.target.value })} />
            <button className="btn primary tiny" disabled={ocupado}>Criar</button>
          </div>
          {msg && <span className="erro">{msg}</span>}
        </form>

        <div>
          <div className="tag-linha tag-cab">
            <span>Tag</span>
            <span>Grupo</span>
            <span>Inglês</span>
            <span />
            <span />
          </div>
          {lista.map((t) => {
            const ed = edicoes[t.tag] ?? deTag(t);
            const mudou = JSON.stringify(ed) !== JSON.stringify(deTag(t));
            const n = uso(t.tag);
            const editar = (campo: Partial<Edicao>) => setEdicoes({ ...edicoes, [t.tag]: { ...ed, ...campo } });
            return (
              <div className="tag-linha" key={t.tag}>
                <input value={ed.tag} onChange={(e) => editar({ tag: e.target.value })} aria-label="Tag" />
                <input value={ed.tipo} list="grupos-tags" placeholder="—" onChange={(e) => editar({ tipo: e.target.value })} aria-label="Grupo" />
                <input value={ed.en} placeholder="—" onChange={(e) => editar({ en: e.target.value })} aria-label="Inglês" />
                {mudou ? (
                  <button
                    type="button"
                    className="btn ghost tiny"
                    disabled={ocupado}
                    onClick={() =>
                      rodar(async () => {
                        await salvarTag(t.tag, ed);
                        setEdicoes((e) => {
                          const c = { ...e };
                          delete c[t.tag];
                          return c;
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
                  armado={confirma === t.tag}
                  disabled={ocupado}
                  rotulo="Apagar tag"
                  confirmar={n ? `Toque de novo para tirar “${t.tag}” de ${n} receita${n > 1 ? 's' : ''}` : `Toque de novo para apagar “${t.tag}”`}
                  onClick={() => {
                    if (confirma !== t.tag) {
                      setConfirma(t.tag);
                      setTimeout(() => setConfirma((x) => (x === t.tag ? null : x)), 4000);
                      return;
                    }
                    rodar(() => apagarTag(t.tag));
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </Janela>
  );
}
