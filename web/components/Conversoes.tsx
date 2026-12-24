'use client';
/* Janela de conversões: "manteiga, 1 colher de sopa = 13 g" liga volume, peso e unidades. */
import { useState } from 'react';
import FaltaPeso from './FaltaPeso';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe, type Opcao } from './Combo';
import { useApp } from './Provedor';
import { Icone } from './Icone';
import { apagarConversao, carregarDados, editarConversao, salvarConversao, type ConversaoDigitada } from '@/lib/dados';
import { qtdNum } from '@/lib/medidas';
import { norm } from '@/lib/texto';

export default function Conversoes({ foco, onFechar }: { foco?: string; onFechar: () => void }) {
  const { dados, medidas: M, aplicar } = useApp();
  const [editando, setEditando] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!dados || !M) return null;

  const lista = [...dados.conversoes].sort((a, b) => norm(a.ingrediente).localeCompare(norm(b.ingrediente)));

  async function rodar(f: () => Promise<void>): Promise<boolean> {
    setOcupado(true);
    setMsg('');
    try {
      await f();
      aplicar(await carregarDados());
      return true;
    } catch (e) {
      setMsg((e as Error).message);
      return false;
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
        <FaltaPeso foco={foco} />
        <CamposConversao rotulo="Adicionar" ocupado={ocupado} erro={editando == null ? msg : ''} onSalvar={(c) => { setEditando(null); return rodar(() => salvarConversao(c)); }} />
        {lista.length ? (
          <ul className="convs">
            {lista.map((c) => {
              const ex = M.exemploConv(c);
              if (editando === c.id)
                return (
                  <li key={c.id} className="editando">
                    <CamposConversao
                      inicial={{ ingrediente: c.ingrediente, qtd: paraCampo(c.qtd), unidade: c.unidade, qtd_equiv: paraCampo(c.qtd_equiv), unidade_equiv: c.unidade_equiv }}
                      rotulo="Salvar" ocupado={ocupado} erro={msg}
                      onCancelar={() => { setEditando(null); setMsg(''); }}
                      onSalvar={async (n) => {
                        const ok = await rodar(() => editarConversao(c.id, n));
                        if (ok) setEditando(null);
                        return ok;
                      }}
                    />
                  </li>
                );
              return (
                <li key={c.id}>
                  <span>
                    <b>{c.ingrediente || 'qualquer ingrediente'}</b> · {M.textoConv(c)}
                    {ex && <span className="obs"> ({ex})</span>}
                  </span>
                  <span className="conv-acoes">
                    <button type="button" className="lixeira" disabled={ocupado} onClick={() => { setMsg(''); setEditando(c.id); }} title="Editar conversão" aria-label={`Editar conversão: ${c.ingrediente || 'qualquer ingrediente'}, ${M.textoConv(c)}`}>
                      <Icone nome="editar" tam={18} />
                    </button>
                    <Lixeira
                      disabled={ocupado}
                      rotulo="Apagar conversão"
                      titulo="Apagar esta conversão?"
                      mensagem={`${c.ingrediente || 'qualquer ingrediente'} · ${M.textoConv(c)}`}
                      onApagar={() => rodar(() => apagarConversao(c.id))}
                    />
                  </span>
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

/** Número como se digita: "0,5", "13" (nada de "½", para dar para mexer). */
const paraCampo = (q: number) => String(q).replace('.', ',');

/** Os campos de uma conversão: os mesmos para criar e para editar. */
function CamposConversao({ inicial, rotulo, ocupado, erro, onSalvar, onCancelar }: {
  inicial?: ConversaoDigitada; rotulo: string; ocupado: boolean; erro: string; onSalvar: (c: ConversaoDigitada) => Promise<boolean>; onCancelar?: () => void;
}) {
  const { dados } = useApp();
  const [c, setC] = useState<ConversaoDigitada>(inicial ?? { ingrediente: '', qtd: '1', unidade: 'colher_sopa', qtd_equiv: '', unidade_equiv: 'g' });
  const [falta, setFalta] = useState('');
  const mudar = (m: Partial<ConversaoDigitada>) => { setFalta(''); setC({ ...c, ...m }); };
  const opsUnidade: Opcao[] = dados!.unidades.map((u) => ({ v: u.codigo, t: u.nome }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!((qtdNum(c.qtd) ?? 0) > 0) || !((qtdNum(c.qtd_equiv) ?? 0) > 0)) return setFalta('Preencha as duas quantidades com números.');
    if ((await onSalvar(c)) && !inicial) setC({ ...c, ingrediente: '', qtd_equiv: '' });
  }

  return (
    <form className="nova-conv" onSubmit={salvar}>
      <div className="field">
        Ingrediente
        <Combo opcoes={opcoesDe(dados!.ingredientes)} valor={c.ingrediente} onChange={(v) => mudar({ ingrediente: v })} criar dica="vazio = vale para todos" />
      </div>
      <div className="conv-linha">
        <input value={c.qtd} onChange={(e) => mudar({ qtd: e.target.value })} placeholder="qtd" inputMode="decimal" aria-label="Quantidade" />
        <Combo opcoes={opsUnidade} valor={c.unidade} onChange={(v) => mudar({ unidade: v })} criar={!inicial} dica="unidade" />
        <span className="igual">=</span>
        <input value={c.qtd_equiv} onChange={(e) => mudar({ qtd_equiv: e.target.value })} placeholder="qtd" inputMode="decimal" aria-label="Equivale a" autoFocus={!!inicial} onFocus={(e) => inicial && e.target.select()} />
        <Combo opcoes={opsUnidade} valor={c.unidade_equiv} onChange={(v) => mudar({ unidade_equiv: v })} criar={!inicial} dica="unidade" />
      </div>
      <div className="linha">
        <button className="btn primary tiny" disabled={ocupado}>{ocupado ? 'Salvando…' : rotulo}</button>
        {onCancelar && <button type="button" className="btn ghost tiny" disabled={ocupado} onClick={onCancelar}>Cancelar</button>}
        {(falta || erro) && <span className="erro" role="alert">{falta || erro}</span>}
      </div>
    </form>
  );
}
