'use client';
/*
 * Estado do app inteiro: dados do Supabase, login, filtros da lista e as janelas
 * (formulário e conversões). Fica no layout, então sobrevive à navegação entre páginas.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { carregarDados, carregarMeus, marcarFavorita, marcarMinhaFavorita, meuPerfil, souDona, votar as gravarVoto } from '@/lib/dados';
import { Medidas } from '@/lib/medidas';
import type { Dados, Meus, Receita } from '@/lib/tipos';
import Topo from './Topo';
import FormReceita from './FormReceita';
import Conversoes from './Conversoes';
import Login from './Login';
import Tags from './Tags';
import Categorias from './Categorias';

/**
 * ver: '' = fileiras por categoria; 'todas' = grade. cat: só uma categoria na grade (SEM_CAT = as sem categoria).
 * fav: só os Destaques (a ★ da dona). minhas: só as favoritas de quem está logado.
 */
export type Filtros = { busca: string; tags: string[]; fav: boolean; minhas: boolean; ver: '' | 'todas'; cat: string };
export const SEM_FILTRO: Filtros = { busca: '', tags: [], fav: false, minhas: false, ver: '', cat: '' };
const NADA_MEU: Meus = { favoritas: new Set(), votos: {} };
export const SEM_CAT = '\u0000sem';

type Ctx = {
  dados: Dados | null;
  medidas: Medidas | null;
  erro: string;
  dona: boolean;
  logada: boolean;
  perfil: { id: string; nome: string | null; foto: string | null } | null;
  meus: Meus;
  minhaFavorita: (id: string) => void; // ♥ da pessoa logada (abre o login se não estiver)
  votar: (id: string, valor: 1 | -1) => void; // tocar de novo no mesmo tira o voto
  filtros: Filtros;
  setFiltros: (f: Filtros) => void;
  aplicar: (d: Dados) => void;
  recarregar: () => Promise<void>;
  favoritar: (id: string) => void; // ★ Destaque (só a dona)
  abrirForm: (r: Receita | null) => void;
  abrirConversoes: () => void;
  abrirLogin: () => void;
  abrirTags: () => void;
  abrirCategorias: () => void;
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
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [form, setForm] = useState<{ receita: Receita | null } | null>(null);
  const [conv, setConv] = useState(false);
  const [login, setLogin] = useState(false);
  const [perfil, setPerfil] = useState<Ctx['perfil']>(null);
  const [meus, setMeus] = useState<Meus>(NADA_MEU);
  const [tagsAberta, setTagsAberta] = useState(false);
  const [catsAberta, setCatsAberta] = useState(false);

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
      if (!temSessao) {
        setDona(false);
        setPerfil(null);
        setMeus(NADA_MEU);
        return;
      }
      const [d, p, m] = await Promise.all([souDona().catch(() => false), meuPerfil().catch(() => null), carregarMeus().catch(() => NADA_MEU)]);
      setDona(d);
      setPerfil(p);
      setMeus(m);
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

  const minhaFavorita = useCallback(
    (id: string) => {
      if (!logada) return setLogin(true);
      const on = !meus.favoritas.has(id);
      const trocar = (v: boolean) =>
        setMeus((m) => {
          const f = new Set(m.favoritas);
          if (v) f.add(id);
          else f.delete(id);
          return { ...m, favoritas: f };
        });
      trocar(on);
      marcarMinhaFavorita(id, on).catch((e) => {
        trocar(!on);
        setErro((e as Error).message);
      });
    },
    [logada, meus],
  );

  const votar = useCallback(
    (id: string, valor: 1 | -1) => {
      if (!logada) return setLogin(true);
      const antes = meus.votos[id] ?? 0;
      const novo = antes === valor ? 0 : valor;
      const aplicarVoto = (de: number, para: number) => {
        setMeus((m) => {
          const v = { ...m.votos };
          if (para) v[id] = para as 1 | -1;
          else delete v[id];
          return { ...m, votos: v };
        });
        setDados((d) => {
          if (!d) return d;
          const c = { ...(d.votos[id] ?? { likes: 0, dislikes: 0 }) };
          if (de === 1) c.likes--;
          if (de === -1) c.dislikes--;
          if (para === 1) c.likes++;
          if (para === -1) c.dislikes++;
          return { ...d, votos: { ...d.votos, [id]: c } };
        });
      };
      aplicarVoto(antes, novo); // muda na hora; desfaz se o banco recusar
      gravarVoto(id, novo as 1 | -1 | 0).catch((e) => {
        aplicarVoto(novo, antes);
        setErro((e as Error).message);
      });
    },
    [logada, meus],
  );

  const ctx: Ctx = {
    dados,
    medidas,
    erro,
    dona,
    logada,
    perfil,
    meus,
    minhaFavorita,
    votar,
    filtros,
    setFiltros,
    aplicar: setDados,
    recarregar,
    favoritar,
    abrirForm: (r) => dona && setForm({ receita: r }),
    abrirConversoes: () => dona && setConv(true),
    abrirLogin: () => setLogin(true),
    abrirTags: () => dona && setTagsAberta(true),
    abrirCategorias: () => dona && setCatsAberta(true),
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
      {login && <Login onFechar={() => setLogin(false)} />}
      {tagsAberta && <Tags onFechar={() => setTagsAberta(false)} />}
      {catsAberta && <Categorias onFechar={() => setCatsAberta(false)} />}
    </Contexto.Provider>
  );
}
