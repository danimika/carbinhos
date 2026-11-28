'use client';
/*
 * Select em que dá pra digitar (igual ao do Verticais): filtra enquanto digita, Enter escolhe,
 * e com `criar` aceita um valor novo ("+ Criar ..."). Com `multi`, os valores viram etiquetas.
 */
import { useRef, useState } from 'react';
import { norm } from '@/lib/texto';

export type Opcao = { v: string; t: string };

type Base = { opcoes: Opcao[]; criar?: boolean; dica?: string; className?: string };
type Props = Base &
  ({ multi?: false; valor: string; onChange: (v: string) => void } | { multi: true; valor: string[]; onChange: (v: string[]) => void });

export function opcoesDe(lista: string[]): Opcao[] {
  return lista.map((x) => ({ v: x, t: x }));
}

export default function Combo(props: Props) {
  const { opcoes, multi, criar, dica, className } = props;
  const vals = props.multi ? props.valor : props.valor ? [props.valor] : [];
  const onChange = (v: string | string[]) => (props.onChange as (x: string | string[]) => void)(v);
  const rotulo = (v: string) => opcoes.find((o) => o.v === v)?.t ?? v;
  const [texto, setTexto] = useState<string | null>(null); // null = mostrando o valor escolhido
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const inp = useRef<HTMLInputElement>(null);

  const mostrado = texto ?? (multi ? '' : vals[0] ? rotulo(vals[0]) : '');

  const itens = (() => {
    const cru = (texto ?? '').trim();
    const t = norm(cru);
    const ja = multi ? vals.map(norm) : [];
    const ops = opcoes
      .filter((o) => !ja.includes(norm(o.v)) && (!t || norm(o.t).includes(t)))
      .sort((a, b) => {
        const p = (o: Opcao) => (norm(o.t) === t ? 0 : norm(o.t).startsWith(t) ? 1 : 2);
        return p(a) - p(b);
      })
      .slice(0, 60)
      .map((o) => ({ ...o, novo: false }));
    const existe = opcoes.some((o) => norm(o.t) === t) || ja.includes(t);
    if (criar && t && !existe) {
      const novo = { v: cru, t: cru, novo: true };
      if (ops.some((o) => norm(o.t).startsWith(t))) ops.push(novo);
      else ops.unshift(novo);
    }
    return ops;
  })();

  /** Valor que vale para o texto digitado (opção existente, valor novo, ou nada). */
  function resolver(cru: string): string {
    const t = norm(cru);
    if (!t) return '';
    const o = opcoes.find((x) => norm(x.t) === t || norm(x.v) === t);
    return o ? o.v : criar ? cru.trim() : '';
  }

  function escolher(o: Opcao, fechar = false) {
    if (multi) {
      if (!vals.map(norm).includes(norm(o.v))) onChange([...vals, o.v]);
      setTexto('');
      setAtivo(-1);
      if (fechar) setAberta(false);
    } else {
      onChange(o.v);
      setTexto(null);
      setAberta(false);
    }
  }

  function sair() {
    setAberta(false);
    setAtivo(-1);
    const cru = (texto ?? '').trim();
    if (multi) {
      if (cru && criar) escolher({ v: cru, t: cru }, true);
      setTexto(null);
    } else if (texto != null) {
      onChange(resolver(cru));
      setTexto(null);
    }
  }

  function tecla(e: React.KeyboardEvent<HTMLInputElement>) {
    const cru = (texto ?? '').trim();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAberta(true);
      setAtivo((a) => Math.min(itens.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAtivo((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (aberta && itens[ativo]) escolher(itens[ativo]);
      else if (multi && cru && criar) escolher({ v: cru, t: cru });
      else if (!multi) sair();
    } else if (e.key === 'Escape') {
      if (aberta) {
        e.preventDefault();
        e.stopPropagation();
        setAberta(false);
      }
    } else if (e.key === 'Tab' && aberta && ativo >= 0 && itens[ativo] && cru) {
      escolher(itens[ativo], true);
    } else if (e.key === 'Backspace' && multi && !cru && vals.length) {
      onChange(vals.slice(0, -1));
    } else if (e.key === ',' && multi) {
      e.preventDefault();
      if (cru) escolher({ v: cru, t: cru });
    }
  }

  const tem = multi ? vals.length > 0 : !!mostrado;

  return (
    <div className={'combo' + (tem ? ' tem' : '') + (className ? ' ' + className : '')}>
      <div className="cb-caixa">
        {multi &&
          vals.map((v, i) => (
            <span className="cb-chip" key={v + i}>
              {rotulo(v)}
              <b
                title="Tirar"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(vals.filter((_, j) => j !== i));
                }}
              >
                ×
              </b>
            </span>
          ))}
        <input
          ref={inp}
          className="cb-in"
          autoComplete="off"
          placeholder={dica}
          value={mostrado}
          title={mostrado || undefined}
          onFocus={() => {
            setAberta(true);
            setAtivo(-1);
          }}
          onChange={(e) => {
            setTexto(e.target.value);
            setAberta(true);
            setAtivo(0);
            // já avisa o formulário a cada letra: assim "Salvar" pega o valor mesmo sem sair do campo
            if (!multi) onChange(resolver(e.target.value));
          }}
          onKeyDown={tecla}
          onBlur={sair}
        />
        <button
          type="button"
          className="cb-x"
          tabIndex={-1}
          title="Limpar"
          onMouseDown={(e) => {
            e.preventDefault();
            onChange(multi ? [] : '');
            setTexto(multi ? '' : null);
            inp.current?.focus();
          }}
        >
          ×
        </button>
        <span
          className="cb-seta"
          onMouseDown={(e) => {
            e.preventDefault();
            if (document.activeElement === inp.current && aberta) setAberta(false);
            else {
              inp.current?.focus();
              setAberta(true);
            }
          }}
        >
          ▾
        </span>
      </div>
      {aberta && (
        <div className="cb-lista" onMouseDown={(e) => e.preventDefault()}>
          {itens.length ? (
            itens.map((o, i) => (
              <div key={o.v + i} className={'cb-op' + (i === ativo ? ' on' : '')} onClick={() => escolher(o)}>
                {o.novo ? `+ Criar “${o.t}”` : o.t}
              </div>
            ))
          ) : (
            <div className="cb-vazio">Nada encontrado</div>
          )}
        </div>
      )}
    </div>
  );
}
