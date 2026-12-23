'use client';
/* Janela para cadastrar ou editar um item do estoque. */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe } from './Combo';
import { useApp } from './Provedor';
import { hojeISO } from '@/lib/compras';
import { chaveIng, qtdNum, qtdTexto } from '@/lib/medidas';
import { embalagemDe, EMBALAGENS, lotesDe, mais, type ItemEstoque, type Lote, type TipoEstoque } from '@/lib/estoque';

const TIPOS: { v: TipoEstoque; t: string; dica: string }[] = [
  { v: 'embalagem', t: 'Embalagens', dica: 'Separa as fechadas da aberta. Bom para creme de leite, requeijão, farinha.' },
  { v: 'total', t: 'Peso ou unidades', dica: 'Um total só. Bom para carnes, ovos, queijo.' },
  { v: 'nivel', t: 'Só tenho ou acabou', dica: 'Sem quantidade, e o “Fiz” não desconta. Bom para temperos, sal, azeite.' },
];
const UNIDADES = [{ v: 'g', t: 'g' }, { v: 'ml', t: 'ml' }, { v: 'un', t: 'unidades' }];

export default function EstoqueForm({ item, nome = '', onFechar }: { item: ItemEstoque | null; nome?: string; onFechar: () => void }) {
  const { dados, estoque, salvarEstoque, tirarEstoque } = useApp();
  const [ing, setIng] = useState(item?.ingrediente ?? nome);
  const [tipo, setTipo] = useState<TipoEstoque>(item?.tipo ?? 'embalagem');
  const [emb, setEmb] = useState(item?.embalagem ?? 'caixinha');
  const [un, setUn] = useState(item?.unidade ?? 'g');
  // uma linha por tamanho; os que já acabaram ficam guardados à parte (só servem de sugestão no "Comprei")
  const [tams, setTams] = useState(() => {
    if (item?.tipo !== 'embalagem') return [{ tam: '', fech: '1' }];
    const ls = lotesDe(item).filter((l) => l.fechadas > 0 || l.tamanho === (item.resto > 0 ? (item.abertaTam ?? item.tamanho) : item.tamanho));
    return ls.map((l) => ({ tam: qtdTexto(l.tamanho), fech: String(l.fechadas) }));
  });
  const [abertaTam, setAbertaTam] = useState(item?.tipo === 'embalagem' ? qtdTexto(item.abertaTam ?? item.tamanho) : ''); // texto do tamanho da aberta
  const mudarTam = (n: number, m: { tam?: string; fech?: string }) => {
    if (m.tam != null && tams.findIndex((x) => x.tam === abertaTam) === n) setAbertaTam(m.tam); // corrigiu o tamanho: a aberta acompanha
    setTams(tams.map((x, k) => (k === n ? { ...x, ...m } : x)));
  };
  const [resto, setResto] = useState(item && item.tipo !== 'nivel' && item.resto ? qtdTexto(item.resto) : '');
  const [dias, setDias] = useState(String(item?.avisoDias ?? 4));
  const [perecivel, setPerecivel] = useState(!!item?.duraDias);
  const [dura, setDura] = useState(String(item?.duraDias ?? 3));
  const [ate, setAte] = useState(item ? (item.usarAte ?? '') : mais(hojeISO(), 3));
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!dados) return null;
  const e = embalagemDe(emb);

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const nome = ing.trim();
    if (!nome) return setMsg('Escolha o ingrediente.');
    if (estoque.some((x) => x.id !== item?.id && chaveIng(x.ingrediente) === chaveIng(nome))) return setMsg('Este ingrediente já está no estoque.');
    const r = resto.trim() ? qtdNum(resto) : 0;
    const lotes = tams.map((x) => ({ tamanho: qtdNum(x.tam), fechadas: qtdNum(x.fech.trim() || '0') }));
    const daAberta = tams.length > 1 ? qtdNum(abertaTam) : lotes[0].tamanho;
    const d = qtdNum(dias);
    if (tipo !== 'nivel' && (r == null || r < 0)) return setMsg('Confira a quantidade.');
    if (tipo === 'embalagem') {
      if (lotes.some((l) => l.tamanho == null || l.tamanho <= 0)) return setMsg(`Diga quanto vem em cada ${e.um}.`);
      if (new Set(lotes.map((l) => l.tamanho)).size < lotes.length) return setMsg('Há dois tamanhos iguais: junte numa linha só.');
      if (lotes.some((l) => l.fechadas == null || l.fechadas < 0 || !Number.isInteger(l.fechadas))) return setMsg(e.fem ? `Confira quantas ${e.varios} fechadas.` : `Confira quantos ${e.varios} fechados.`);
      if (r! > 0 && !lotes.some((l) => l.tamanho === daAberta)) return setMsg(`Diga de que tamanho é ${e.fem ? 'a aberta' : 'o aberto'}.`);
      if (r! > 0 && r! >= daAberta!) return setMsg(`O que sobrou tem que ser menos que ${qtdTexto(daAberta!)}. Se está cheia, conte como fechada.`);
      if (d == null || d < 1 || d > 365 || !Number.isInteger(d)) return setMsg('O aviso precisa ser de 1 a 365 dias.');
    }
    const aberta = tipo === 'embalagem' && r! > 0;
    const nDura = perecivel && tipo !== 'nivel' ? qtdNum(dura) : null;
    if (perecivel && tipo !== 'nivel' && (nDura == null || nDura < 1 || nDura > 60 || !Number.isInteger(nDura))) return setMsg('Diga em quantos dias costuma estragar, de 1 a 60.');
    // o tamanho sugerido no "Comprei" continua o da última compra, se ainda está na lista
    const certos = lotes as Lote[];
    const principal = certos.find((l) => l.tamanho === item?.tamanho) ?? certos[0];
    const lembrados = item?.tipo === 'embalagem' && item.unidade === un ? item.outros.filter((l) => !l.fechadas && !certos.some((x) => x.tamanho === l.tamanho)) : [];
    setOcupado(true);
    setMsg('');
    try {
      await salvarEstoque({
        id: item?.id ?? '', versao: item?.versao ?? 1, ingrediente: nome, tipo, unidade: un, embalagem: emb,
        tamanho: tipo === 'embalagem' ? principal.tamanho : 1, fechadas: tipo === 'embalagem' ? principal.fechadas : 0,
        outros: tipo === 'embalagem' ? [...certos.filter((l) => l !== principal), ...lembrados] : [], abertaTam: aberta ? daAberta : null, resto: tipo === 'nivel' ? 0 : r!,
        abertaEm: aberta ? (item?.abertaEm ?? hojeISO()) : null, vistoEm: aberta ? (item?.vistoEm ?? null) : null,
        duraDias: nDura, usarAte: nDura && ate ? ate : null,
        avisoDias: tipo === 'embalagem' ? d! : (item?.avisoDias ?? 4), nivel: item?.nivel ?? 'tenho',
      });
      onFechar();
    } catch (er) {
      setMsg((er as Error).message);
      setOcupado(false);
    }
  }

  return (
    <Janela onFechar={onFechar}>
      <form className="est-form" onSubmit={salvar}>
        <div className="sheet-head">
          <div>
            <p className="eyebrow">Estoque</p>
            <h2>{item ? 'Editar item' : 'Cadastrar item'}</h2>
          </div>
          <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
        </div>
        <div className="sheet-body">
          <div className="campo-plano">
            <span className="rot">Ingrediente</span>
            <Combo opcoes={opcoesDe(dados.ingredientes)} valor={ing} onChange={setIng} criar dica="Como aparece nas receitas" />
          </div>
          <div className="campo-plano">
            <span className="rot">Como contar</span>
            <div className="chips">
              {TIPOS.map((x) => (
                <button key={x.v} type="button" className={'chip' + (tipo === x.v ? ' on' : '')} aria-pressed={tipo === x.v} onClick={() => setTipo(x.v)}>{x.t}</button>
              ))}
            </div>
            <p className="hint">{TIPOS.find((x) => x.v === tipo)!.dica}</p>
          </div>
          {tipo === 'embalagem' && (
            <>
              <div className="est-linha">
                <label>Embalagem
                  <select value={emb} onChange={(ev) => setEmb(ev.target.value)}>{EMBALAGENS.map((x) => <option key={x.v} value={x.v}>{x.um}</option>)}</select>
                </label>
                <label>Medida
                  <select value={un} onChange={(ev) => setUn(ev.target.value)}>{UNIDADES.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}</select>
                </label>
              </div>
              {tams.map((x, n) => (
                <div key={n} className="est-linha est-tam">
                  <label>Quanto vem
                    <input inputMode="decimal" value={x.tam} onChange={(ev) => mudarTam(n, { tam: ev.target.value })} placeholder="200" />
                  </label>
                  <label>{e.fem ? 'Fechadas' : 'Fechados'}
                    <input inputMode="numeric" value={x.fech} onChange={(ev) => mudarTam(n, { fech: ev.target.value })} />
                  </label>
                  {tams.length > 1 && <button type="button" className="icon-x" onClick={() => { const ls = tams.filter((_, k) => k !== n); setTams(ls); if (x.tam === abertaTam) setAbertaTam(ls[0].tam); }} aria-label={`Tirar o tamanho ${x.tam}`} title="Tirar este tamanho">×</button>}
                </div>
              ))}
              <button type="button" className="link-alt inline est-mais" onClick={() => { if (tams.length === 1) setAbertaTam(tams[0].tam); setTams([...tams, { tam: '', fech: '1' }]); }}>+ outro tamanho</button>
              <div className="est-linha">
                <label>Sobrou na aberta
                  <input inputMode="decimal" value={resto} onChange={(ev) => setResto(ev.target.value)} placeholder="0" />
                </label>
                {tams.length > 1 && (
                  <label>{e.fem ? 'A aberta é de' : 'O aberto é de'}
                    <select value={abertaTam} onChange={(ev) => setAbertaTam(ev.target.value)}>{tams.filter((x) => x.tam).map((x, n) => <option key={n} value={x.tam}>{x.tam} {un === 'un' ? 'unid.' : un}</option>)}</select>
                  </label>
                )}
                <label>Avisar após (dias)
                  <input inputMode="numeric" value={dias} onChange={(ev) => setDias(ev.target.value)} />
                </label>
              </div>
            </>
          )}
          {tipo === 'total' && (
            <div className="est-linha">
              <label>Quanto tem
                <input inputMode="decimal" value={resto} onChange={(ev) => setResto(ev.target.value)} placeholder="0" />
              </label>
              <label>Medida
                <select value={un} onChange={(ev) => setUn(ev.target.value)}>{UNIDADES.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}</select>
              </label>
            </div>
          )}
          {tipo !== 'nivel' && (
            <div className="campo-plano">
              <label className="est-perece">
                <input type="checkbox" checked={perecivel} onChange={(ev) => {
                  setPerecivel(ev.target.checked);
                  if (ev.target.checked && !item?.duraDias) setAte(mais(hojeISO(), Number(dura) || 3));
                }} />
                Estraga rápido (carne, fruta, verdura)
              </label>
              {perecivel && (
                <>
                  <div className="est-linha">
                    <label>Dura (dias)
                      <input inputMode="numeric" value={dura} onChange={(ev) => {
                        setDura(ev.target.value);
                        const n = qtdNum(ev.target.value);
                        if (n && n > 0 && n <= 60 && ate) setAte(mais(hojeISO(), Math.round(n)));
                      }} />
                    </label>
                    <label className="est-ate">Usar até
                      <input type="date" value={ate} onChange={(ev) => setAte(ev.target.value)} />
                    </label>
                  </div>
                  <p className="hint">Aparece em “Usar logo”. Se congelou, apague o dia: ele sai de lá.</p>
                </>
              )}
            </div>
          )}
          {msg && <p className="est-erro" role="alert">{msg}</p>}
        </div>
        <div className="sheet-foot">
          {item && <Lixeira rotulo="Tirar do estoque" titulo="Parar de acompanhar?" mensagem={`${item.ingrediente} sai do estoque. As receitas não mudam.`} onApagar={() => { tirarEstoque(item.id); onFechar(); }} />}
          <div className="dir">
            <button type="button" className="btn ghost" onClick={onFechar}>Cancelar</button>
            <button className="btn primary" disabled={ocupado}>Salvar</button>
          </div>
        </div>
      </form>
    </Janela>
  );
}
