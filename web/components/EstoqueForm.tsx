'use client';
/* Janela para cadastrar ou editar um item do estoque. */
import { useState } from 'react';
import Janela from './Janela';
import Lixeira from './Lixeira';
import Combo, { opcoesDe } from './Combo';
import { useApp } from './Provedor';
import { hojeISO } from '@/lib/compras';
import { chaveIng, qtdNum, qtdTexto } from '@/lib/medidas';
import { embalagemDe, EMBALAGENS, type ItemEstoque, type TipoEstoque } from '@/lib/estoque';

const TIPOS: { v: TipoEstoque; t: string; dica: string }[] = [
  { v: 'embalagem', t: 'Embalagens', dica: 'Separa as fechadas da aberta. Bom para creme de leite, requeijão, farinha.' },
  { v: 'total', t: 'Peso ou unidades', dica: 'Um total só. Bom para carnes, ovos, queijo.' },
  { v: 'nivel', t: 'Só tenho ou acabou', dica: 'Sem quantidade, e o “Fiz” não desconta. Bom para temperos, sal, azeite.' },
];
const UNIDADES = [{ v: 'g', t: 'g' }, { v: 'ml', t: 'ml' }, { v: 'un', t: 'unidades' }];

export default function EstoqueForm({ item, onFechar }: { item: ItemEstoque | null; onFechar: () => void }) {
  const { dados, estoque, salvarEstoque, tirarEstoque } = useApp();
  const [ing, setIng] = useState(item?.ingrediente ?? '');
  const [tipo, setTipo] = useState<TipoEstoque>(item?.tipo ?? 'embalagem');
  const [emb, setEmb] = useState(item?.embalagem ?? 'caixinha');
  const [un, setUn] = useState(item?.unidade ?? 'g');
  const [tam, setTam] = useState(item?.tipo === 'embalagem' ? qtdTexto(item.tamanho) : '');
  const [fech, setFech] = useState(item?.tipo === 'embalagem' ? String(item.fechadas) : '1');
  const [resto, setResto] = useState(item && item.tipo !== 'nivel' && item.resto ? qtdTexto(item.resto) : '');
  const [dias, setDias] = useState(String(item?.avisoDias ?? 4));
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
    const t = qtdNum(tam);
    const f = qtdNum(fech.trim() || '0');
    const d = qtdNum(dias);
    if (tipo !== 'nivel' && (r == null || r < 0)) return setMsg('Confira a quantidade.');
    if (tipo === 'embalagem') {
      if (t == null || t <= 0) return setMsg(`Diga quanto vem em cada ${e.um}.`);
      if (f == null || f < 0 || !Number.isInteger(f)) return setMsg(`Confira quantas ${e.varios} fechadas.`.replace('quantas', e.fem ? 'quantas' : 'quantos').replace('fechadas', e.fem ? 'fechadas' : 'fechados'));
      if (r! >= t) return setMsg(`O que sobrou tem que ser menos que ${tam}. Se está cheia, conte como fechada.`);
      if (d == null || d < 1 || d > 365 || !Number.isInteger(d)) return setMsg('O aviso precisa ser de 1 a 365 dias.');
    }
    const aberta = tipo === 'embalagem' && r! > 0;
    setOcupado(true);
    setMsg('');
    try {
      await salvarEstoque({
        id: item?.id ?? '', versao: item?.versao ?? 1, ingrediente: nome, tipo, unidade: un, embalagem: emb,
        tamanho: tipo === 'embalagem' ? t! : 1, fechadas: tipo === 'embalagem' ? f! : 0, resto: tipo === 'nivel' ? 0 : r!,
        abertaEm: aberta ? (item?.abertaEm ?? hojeISO()) : null, vistoEm: aberta ? (item?.vistoEm ?? null) : null,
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
                <label>Quanto vem
                  <input inputMode="decimal" value={tam} onChange={(ev) => setTam(ev.target.value)} placeholder="200" />
                </label>
                <label>Medida
                  <select value={un} onChange={(ev) => setUn(ev.target.value)}>{UNIDADES.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}</select>
                </label>
              </div>
              <div className="est-linha">
                <label>{e.fem ? 'Fechadas' : 'Fechados'}
                  <input inputMode="numeric" value={fech} onChange={(ev) => setFech(ev.target.value)} />
                </label>
                <label>Sobrou na aberta
                  <input inputMode="decimal" value={resto} onChange={(ev) => setResto(ev.target.value)} placeholder="0" />
                </label>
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
