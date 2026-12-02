'use client';
/* Janela de conversões: "manteiga, 1 colher de sopa = 13 g" liga volume, peso e unidades. */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe, type Opcao } from './Combo';
import { useApp } from './Provedor';
import { apagarConversao, carregarDados, salvarConversao } from '@/lib/dados';
import { norm } from '@/lib/texto';

export default function Conversoes({ onFechar }: { onFechar: () => void }) {
  const { dados, medidas: M, aplicar } = useApp();
  const [ing, setIng] = useState('');
  const [q1, setQ1] = useState('1');
  const [u1, setU1] = useState('colher_sopa');
  const [q2, setQ2] = useState('');
  const [u2, setU2] = useState('g');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirma, setConfirma] = useState<number | null>(null);
  if (!dados || !M) return null;

  const opsUnidade: Opcao[] = dados.unidades.map((u) => ({ v: u.codigo, t: u.nome }));
  const lista = [...dados.conversoes].sort((a, b) => norm(a.ingrediente).localeCompare(norm(b.ingrediente)));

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
          <p className="eyebrow">Medidas</p>
          <h2>Conversões</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <p className="hint">
          Quanto uma medida vale em outra, por ingrediente (ex.: manteiga, 1 colher de sopa = 13 g). Com isso, na receita dá para ver o
          ingrediente em peso, volume ou unidades. Sem ingrediente, vale para todos.
        </p>
        <div className="nova-conv">
          <div className="field">
            Ingrediente
            <Combo opcoes={opcoesDe(dados.ingredientes)} valor={ing} onChange={setIng} criar dica="vazio = vale para todos" />
          </div>
          <div className="conv-linha">
            <input value={q1} onChange={(e) => setQ1(e.target.value)} placeholder="qtd" inputMode="decimal" />
            <Combo opcoes={opsUnidade} valor={u1} onChange={setU1} criar dica="unidade" />
            <span className="igual">=</span>
            <input value={q2} onChange={(e) => setQ2(e.target.value)} placeholder="qtd" inputMode="decimal" />
            <Combo opcoes={opsUnidade} valor={u2} onChange={setU2} criar dica="unidade" />
          </div>
          <div className="linha">
            <button
              type="button"
              className="btn primary tiny"
              disabled={ocupado}
              onClick={() => {
                if (!q1.trim() || !q2.trim()) return setMsg('Preencha as duas quantidades.');
                rodar(async () => {
                  await salvarConversao({ ingrediente: ing, qtd: q1, unidade: u1, qtd_equiv: q2, unidade_equiv: u2 });
                  setIng('');
                  setQ2('');
                });
              }}
            >
              {ocupado ? 'Salvando…' : 'Adicionar'}
            </button>
            {msg && <span className="erro">{msg}</span>}
          </div>
        </div>
        {lista.length ? (
          <ul className="convs">
            {lista.map((c) => {
              const ex = M.exemploConv(c);
              return (
                <li key={c.id}>
                  <span>
                    <b>{c.ingrediente || 'qualquer ingrediente'}</b> · {M.textoConv(c)}
                    {ex && <span className="obs"> ({ex})</span>}
                  </span>
                  <Lixeira
                    armado={confirma === c.id}
                    disabled={ocupado}
                    rotulo="Apagar conversão"
                    confirmar="Toque de novo para apagar"
                    onClick={() => {
                      if (confirma !== c.id) {
                        setConfirma(c.id);
                        setTimeout(() => setConfirma((x) => (x === c.id ? null : x)), 4000);
                        return;
                      }
                      rodar(() => apagarConversao(c.id));
                    }}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="vazio">Nenhuma conversão ainda.</p>
        )}
      </div>
      <div className="sheet-foot">
        <div className="dir">
          <button type="button" className="btn ghost" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </Janela>
  );
}
