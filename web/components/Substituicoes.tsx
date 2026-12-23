'use client';
/* Janela de substituições: "1 dente de alho = ½ colher de chá de alho em pó" liga ingredientes diferentes. */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe, type Opcao } from './Combo';
import { useApp } from './Provedor';
import { apagarSubstituicao, carregarDados, salvarSubstituicao } from '@/lib/dados';
import { fmt } from '@/lib/medidas';
import { norm } from '@/lib/texto';
import type { Substituicao } from '@/lib/tipos';

export default function Substituicoes({ onFechar }: { onFechar: () => void }) {
  const { dados, medidas: M, aplicar } = useApp();
  const [ing, setIng] = useState('');
  const [q1, setQ1] = useState('1');
  const [u1, setU1] = useState('colher_cha');
  const [ing2, setIng2] = useState('');
  const [q2, setQ2] = useState('');
  const [u2, setU2] = useState('colher_cha');
  const [obs, setObs] = useState('');
  const [soIda, setSoIda] = useState(false);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!dados || !M) return null;

  const opsUnidade: Opcao[] = dados.unidades.map((u) => ({ v: u.codigo, t: u.nome }));
  const opsIng = opcoesDe(dados.ingredientes);
  const lista = [...dados.substituicoes].sort((a, b) => norm(a.ingrediente).localeCompare(norm(b.ingrediente)));
  const lado = (q: number, u: string, i: string) => `${fmt(q)} ${M.nomeU(u, q)} ${i}`.replace(/\s+/g, ' ');
  const texto = (s: Substituicao) => `${lado(s.qtd, s.unidade, s.ingrediente)} ${s.so_ida ? 'pode ser' : '='} ${lado(s.qtd_equiv, s.unidade_equiv, s.ingrediente_equiv)}`;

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
          <p className="eyebrow">Ingredientes</p>
          <h2>Substituições</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <p className="hint">
          Quanto de um ingrediente vai no lugar de outro (ex.: 1 dente de alho = ½ colher de chá de alho em pó). Vale nos dois sentidos, e na receita
          aparece um <b>ⓘ</b> ao lado do ingrediente com as opções já na quantidade certa.
        </p>
        <div className="nova-conv">
          <div className="conv-linha sub-linha">
            <input value={q1} onChange={(e) => setQ1(e.target.value)} placeholder="qtd" inputMode="decimal" />
            <Combo opcoes={opsUnidade} valor={u1} onChange={setU1} dica="unidade" />
            <Combo opcoes={opsIng} valor={ing} onChange={setIng} criar dica="ingrediente" />
          </div>
          <span className="igual">{soIda ? 'pode ser' : '='}</span>
          <div className="conv-linha sub-linha">
            <input value={q2} onChange={(e) => setQ2(e.target.value)} placeholder="qtd" inputMode="decimal" />
            <Combo opcoes={opsUnidade} valor={u2} onChange={setU2} dica="unidade" />
            <Combo opcoes={opsIng} valor={ing2} onChange={setIng2} criar dica="no lugar, use…" />
          </div>
          <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="sobre o primeiro ingrediente, opcional (ex.: fresco, ralado)" />
          <label className="so-ida">
            <input type="checkbox" checked={soIda} onChange={(e) => setSoIda(e.target.checked)} />
            <span>Só num sentido: o primeiro é genérico e o segundo serve como ele (gordura pode ser manteiga, mas manteiga não vira gordura)</span>
          </label>
          <div className="linha">
            <button
              type="button"
              className="btn primary tiny"
              disabled={ocupado}
              onClick={() =>
                rodar(async () => {
                  await salvarSubstituicao({ ingrediente: ing, qtd: q1, unidade: u1, ingrediente_equiv: ing2, qtd_equiv: q2, unidade_equiv: u2, obs, so_ida: soIda });
                  setIng2('');
                  setQ2('');
                  setObs('');
                })
              }
            >
              {ocupado ? 'Salvando…' : 'Adicionar'}
            </button>
            {msg && <span className="erro">{msg}</span>}
          </div>
        </div>
        {lista.length ? (
          <ul className="convs">
            {lista.map((s) => (
              <li key={s.id}>
                <span>
                  {s.obs ? texto(s).replace(/ (=|pode ser) /, (m) => ' (' + s.obs + ')' + m) : texto(s)}
                </span>
                <Lixeira
                  disabled={ocupado}
                  rotulo="Apagar substituição"
                  titulo="Apagar esta substituição?"
                  mensagem={texto(s)}
                  onApagar={() => rodar(() => apagarSubstituicao(s.id))}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="vazio">Nenhuma substituição ainda.</p>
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
