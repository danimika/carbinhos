'use client';
/* Janela de substituições: "1 dente de alho = ½ colher de chá de alho em pó" liga ingredientes diferentes. */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe, type Opcao } from './Combo';
import { useApp } from './Provedor';
import { Icone } from './Icone';
import { apagarSubstituicao, carregarDados, salvarSubstituicao, type SubstituicaoDigitada } from '@/lib/dados';
import { fmt, paraCampo } from '@/lib/medidas';
import { norm } from '@/lib/texto';
import type { Substituicao } from '@/lib/tipos';

export default function Substituicoes({ onFechar }: { onFechar: () => void }) {
  const { dados, medidas: M, aplicar } = useApp();
  const [editando, setEditando] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!dados || !M) return null;

  const lista = [...dados.substituicoes].sort((a, b) => norm(a.ingrediente).localeCompare(norm(b.ingrediente)));
  const lado = (q: number, u: string, i: string) => `${fmt(q)} ${M.nomeU(u, q)} ${i}`.replace(/\s+/g, ' ');
  const texto = (s: Substituicao) => `${lado(s.qtd, s.unidade, s.ingrediente)} ${s.so_ida ? 'pode ser' : '='} ${lado(s.qtd_equiv, s.unidade_equiv, s.ingrediente_equiv)}`;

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
        <CamposSubstituicao rotulo="Adicionar" ocupado={ocupado} erro={editando == null ? msg : ''} onSalvar={(n) => { setEditando(null); return rodar(() => salvarSubstituicao(n)); }} />
        {lista.length ? (
          <ul className="convs">
            {lista.map((s) =>
              editando === s.id ? (
                <li key={s.id} className="editando">
                  <CamposSubstituicao
                    inicial={{ ingrediente: s.ingrediente, qtd: paraCampo(s.qtd), unidade: s.unidade, ingrediente_equiv: s.ingrediente_equiv, qtd_equiv: paraCampo(s.qtd_equiv), unidade_equiv: s.unidade_equiv, obs: s.obs ?? '', so_ida: !!s.so_ida }}
                    rotulo="Salvar" ocupado={ocupado} erro={msg}
                    onCancelar={() => { setEditando(null); setMsg(''); }}
                    onSalvar={async (n) => {
                      const ok = await rodar(() => salvarSubstituicao(n, s.id));
                      if (ok) setEditando(null);
                      return ok;
                    }}
                  />
                </li>
              ) : (
                <li key={s.id}>
                  <span>
                    {s.obs ? texto(s).replace(/ (=|pode ser) /, (m) => ' (' + s.obs + ')' + m) : texto(s)}
                  </span>
                  <span className="conv-acoes">
                    <button type="button" className="lixeira" disabled={ocupado} onClick={() => { setMsg(''); setEditando(s.id); }} title="Editar substituição" aria-label={`Editar substituição: ${texto(s)}`}>
                      <Icone nome="editar" tam={18} />
                    </button>
                    <Lixeira
                      disabled={ocupado}
                      rotulo="Apagar substituição"
                      titulo="Apagar esta substituição?"
                      mensagem={texto(s)}
                      onApagar={() => rodar(() => apagarSubstituicao(s.id))}
                    />
                  </span>
                </li>
              ),
            )}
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

/** Os campos de uma substituição: os mesmos para criar e para editar. */
function CamposSubstituicao({ inicial, rotulo, ocupado, erro, onSalvar, onCancelar }: {
  inicial?: SubstituicaoDigitada; rotulo: string; ocupado: boolean; erro: string; onSalvar: (s: SubstituicaoDigitada) => Promise<boolean>; onCancelar?: () => void;
}) {
  const { dados } = useApp();
  const [s, setS] = useState<SubstituicaoDigitada>(inicial ?? { ingrediente: '', qtd: '1', unidade: 'colher_cha', ingrediente_equiv: '', qtd_equiv: '', unidade_equiv: 'colher_cha', obs: '', so_ida: false });
  const mudar = (m: Partial<SubstituicaoDigitada>) => setS({ ...s, ...m });
  const opsUnidade: Opcao[] = dados!.unidades.map((u) => ({ v: u.codigo, t: u.nome }));
  const opsIng = opcoesDe(dados!.ingredientes);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if ((await onSalvar(s)) && !inicial) setS({ ...s, ingrediente_equiv: '', qtd_equiv: '', obs: '' });
  }

  return (
    <form className="nova-conv" onSubmit={salvar}>
      <div className="conv-linha sub-linha">
        <input value={s.qtd} onChange={(e) => mudar({ qtd: e.target.value })} placeholder="qtd" inputMode="decimal" aria-label="Quantidade" />
        <Combo opcoes={opsUnidade} valor={s.unidade} onChange={(v) => mudar({ unidade: v })} dica="unidade" />
        <Combo opcoes={opsIng} valor={s.ingrediente} onChange={(v) => mudar({ ingrediente: v })} criar dica="ingrediente" />
      </div>
      <span className="igual">{s.so_ida ? 'pode ser' : '='}</span>
      <div className="conv-linha sub-linha">
        <input value={s.qtd_equiv} onChange={(e) => mudar({ qtd_equiv: e.target.value })} placeholder="qtd" inputMode="decimal" aria-label="Quantidade no lugar" autoFocus={!!inicial} onFocus={(e) => inicial && e.target.select()} />
        <Combo opcoes={opsUnidade} valor={s.unidade_equiv} onChange={(v) => mudar({ unidade_equiv: v })} dica="unidade" />
        <Combo opcoes={opsIng} valor={s.ingrediente_equiv} onChange={(v) => mudar({ ingrediente_equiv: v })} criar dica="no lugar, use…" />
      </div>
      <input value={s.obs} onChange={(e) => mudar({ obs: e.target.value })} placeholder="sobre o primeiro ingrediente, opcional (ex.: fresco, ralado)" aria-label="Sobre o primeiro ingrediente" />
      <label className="so-ida">
        <input type="checkbox" checked={s.so_ida} onChange={(e) => mudar({ so_ida: e.target.checked })} />
        <span>Só num sentido: o primeiro é genérico e o segundo serve como ele (gordura pode ser manteiga, mas manteiga não vira gordura)</span>
      </label>
      <div className="linha">
        <button className="btn primary tiny" disabled={ocupado}>{ocupado ? 'Salvando…' : rotulo}</button>
        {onCancelar && <button type="button" className="btn ghost tiny" disabled={ocupado} onClick={onCancelar}>Cancelar</button>}
        {erro && <span className="erro" role="alert">{erro}</span>}
      </div>
    </form>
  );
}
