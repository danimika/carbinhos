'use client';
/*
 * Estado do app inteiro: dados do Supabase, login, filtros da lista e as janelas
 * (formulário e conversões). Fica no layout, então sobrevive à navegação entre páginas.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { carregarDados, marcarFavorita, souDona } from '@/lib/dados';
import { Medidas } from '@/lib/medidas';
import type { Dados, Receita } from '@/lib/tipos';
import Topo from './Topo';
import FormReceita from './FormReceita';
import Conversoes from './Conversoes';
import Entrar from './Entrar';

export type Filtros = { busca: string; tags: string[]; cat: string; fav: boolean };

type Ctx = {
  dados: Dados | null;
  medidas: Medidas | null;
  erro: string;
  dona: boolean;
  logada: boolean;
  filtros: Filtros;
  setFiltros: (f: Filtros) => void;
  aplicar: (d: Dados) => void;
  recarregar: () => Promise<void>;
  favoritar: (id: string) => void;
  abrirForm: (r: Receita | null) => void;
  abrirConversoes: () => void;
  sair: () => void;
};

const Contexto = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useApp fora do Provedor');
  return c;
}

export default function Provedor({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [logada, setLogada] = useState(false);
  const [dona, setDona] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>({ busca: '', tags: [], cat: '', fav: false });
  const [form, setForm] = useState<{ receita: Receita | null } | null>(null);
  const [conv, setConv] = useState(false);

  const recarregar = useCallback(async () => {
    try {
      setDados(await carregarDados());
      setErro('');
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    carregarDados()
      .then((d) => vivo && setDados(d))
      .catch((e) => vivo && setErro((e as Error).message));
    return () => {
      vivo = false;
    };
  }, []);

  // login: o link do e-mail volta com o token na URL e o supabase-js guarda a sessão sozinho
  useEffect(() => {
    let sb;
    try {
      sb = supabase();
    } catch {
      return;
    }
    const atualizar = async (temSessao: boolean) => {
      setLogada(temSessao);
      setDona(temSessao ? await souDona() : false);
    };
    sb.auth.getSession().then(({ data }) => atualizar(!!data.session));
    const { data } = sb.auth.onAuthStateChange((evento, sessao) => {
      atualizar(!!sessao);
      if (evento === 'SIGNED_IN' && /access_token|code=/.test(window.location.hash + window.location.search)) {
        router.replace(window.location.pathname);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  const medidas = useMemo(() => (dados ? new Medidas(dados.unidades, dados.conversoes) : null), [dados]);

  const favoritar = useCallback(
    (id: string) => {
      if (!dados || !dona) return;
      const r = dados.receitas.find((x) => x.id === id);
      if (!r) return;
      const novo = !r.favorita;
      const trocar = (v: boolean) =>
        setDados((d) => d && { ...d, receitas: d.receitas.map((x) => (x.id === id ? { ...x, favorita: v } : x)) });
      trocar(novo); // muda na hora; desfaz se o banco recusar
      marcarFavorita(id, novo).catch((e) => {
        trocar(!novo);
        setErro((e as Error).message);
      });
    },
    [dados, dona],
  );

  const ctx: Ctx = {
    dados,
    medidas,
    erro,
    dona,
    logada,
    filtros,
    setFiltros,
    aplicar: setDados,
    recarregar,
    favoritar,
    abrirForm: (r) => dona && setForm({ receita: r }),
    abrirConversoes: () => dona && setConv(true),
    sair: () => {
      supabase().auth.signOut();
    },
  };

  return (
    <Contexto.Provider value={ctx}>
      <Topo />
      <main className="wrap" id="app">
        {erro && <p className="erro-geral">{erro}</p>}
        {children}
      </main>
      <footer className="wrap rodape">
        {logada ? (
          <>
            <span>{dona ? 'Você está editando.' : 'Esta conta só pode ver as receitas.'}</span>
            <button className="login" onClick={ctx.sair}>Sair</button>
          </>
        ) : (
          <Entrar />
        )}
      </footer>
      {form && (
        <FormReceita
          receita={form.receita}
          onFechar={() => setForm(null)}
          onSalvou={(d, id) => {
            setDados(d);
            setForm(null);
            router.push(id ? '/r/' + id : '/');
          }}
        />
      )}
      {conv && <Conversoes onFechar={() => setConv(false)} />}
    </Contexto.Provider>
  );
}
