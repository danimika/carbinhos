'use client';
/*
 * Estado do app inteiro: dados do Supabase, login, filtros da lista e as janelas
 * (formulário e conversões). Fica no layout, então sobrevive à navegação entre páginas.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  adicionarAoPlano, apagarFeito as apagarFeitoBanco, apagarItemEstoque, carregarAnotacoes, carregarDados, carregarEstoque, gravarAnotacao, tirarAnotacao, carregarFeitos, ESTOQUE_MUDOU, gravarEstoque, movimentosDoFeito, salvarItemEstoque, carregarMeus, carregarPlano, marcarFavorita,
  marcarFeito, marcarMinhaFavorita, meuPerfil, mudarNoPlano, souDona, tirarDoPlano, votar as gravarVoto,
} from '@/lib/dados';
import { hojeISO, type ItemPlano } from '@/lib/compras';
import { chaveIng, Medidas } from '@/lib/medidas';
import { comEscolhas, escolhasGuardadas } from '@/lib/escolha';
import { descontar, devolver, partesDe, totalDe, usoDaReceita, type ItemEstoque, type Motivo, type Mudanca, type Nivel, type Trocas, type Uso } from '@/lib/estoque';
import type { Dados, Feito, Meus, Receita } from '@/lib/tipos';
import Topo from './Topo';
import FormReceita from './FormReceita';
import Conversoes from './Conversoes';
import Substituicoes from './Substituicoes';
import Login from './Login';
import Tags from './Tags';
import Categorias from './Categorias';
import { comAjustes, type Anotacao } from '@/lib/anotacoes';
import BaixaEstoque, { type Gasto } from './BaixaEstoque';

/**
 * ver: '' = fileiras por categoria; 'todas' = grade; 'novas' = grade das mais recentes primeiro. cat: só uma categoria na grade (SEM_CAT = as sem categoria).
 * fav: só os Destaques (a ★ da dona). minhas: só as favoritas de quem está logado.
 */
export type Filtros = { busca: string; tags: string[]; ings: string[]; fav: boolean; minhas: boolean; ver: '' | 'todas' | 'novas'; cat: string; rascunhos: boolean; comRasc: boolean }; // comRasc: receitas e rascunhos juntos (só a dona)
export const SEM_FILTRO: Filtros = { busca: '', tags: [], ings: [], fav: false, minhas: false, ver: '', cat: '', rascunhos: false, comRasc: false };
const NADA_MEU: Meus = { favoritas: new Set(), votos: {} };
export const SEM_CAT = '\u0000sem';

// sem login, o planejamento fica só neste aparelho
const CHAVE_PLANO = 'carbinhos:plano';
function planoLocal(): ItemPlano[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_PLANO) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function guardarPlanoLocal(p: ItemPlano[]) {
  try {
    if (p.length) localStorage.setItem(CHAVE_PLANO, JSON.stringify(p));
    else localStorage.removeItem(CHAVE_PLANO);
  } catch {}
}

const CHAVE_TROCAS = 'carbinhos:trocas';
function trocasLocais(): Trocas {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_TROCAS) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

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
  anterior: string | null; // página de onde veio, dentro do app (para o botão de voltar)
  recarregar: () => Promise<void>;
  favoritar: (id: string) => void; // ★ Destaque (só a dona)
  abrirForm: (r: Receita | null) => void;
  abrirConversoes: (ingrediente?: string) => void; // com ingrediente: vai direto no peso que falta dele
  abrirSubstituicoes: () => void;
  abrirLogin: () => void;
  abrirTags: () => void;
  abrirCategorias: () => void;
  sair: () => void;
  // planejamento (todo mundo) e histórico (só logado)
  plano: ItemPlano[];
  planejar: (receita: string, fator: number, dia: string | null) => void;
  mudarPlano: (id: string, m: { fator?: number; dia?: string | null }) => void;
  tirarPlano: (id: string) => void;
  feitos: Feito[];
  fiz: (receita: string, fator: number, dia?: string, doPlano?: string, naReceita?: Trocas) => void; // doPlano: sai do planejamento
  apagarFeito: (id: string) => void; // o que ele tirou do estoque volta
  // estoque (por enquanto só a dona)
  estoque: ItemEstoque[];
  mexerEstoque: (id: string, motivo: Motivo, conta: (i: ItemEstoque) => ItemEstoque) => Promise<boolean>;
  salvarEstoque: (i: ItemEstoque) => Promise<void>;
  tirarEstoque: (id: string) => void;
  // anotações pessoais (por enquanto só a dona): `dados` já vem com as quantidades dela; `original` é a do caderno
  original: (id: string) => Receita | undefined;
  anotacoes: Anotacao[];
  anotar: (n: Anotacao) => Promise<void>;
  desanotar: (id: string) => Promise<void>;
  trocas: Trocas; // o que costuma usar no lugar (ex.: adoçante -> Truvia); guardado no aparelho
  lembrarTroca: (pedido: string, usa: string | null) => void;
};

const Contexto = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useApp fora do Provedor');
  return c;
}

export default function Provedor({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // caminho das páginas abertas no app: voltar tira a última, abrir outra empilha
  const caminho = usePathname();
  const [pilha, setPilha] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- acompanha a navegação
    setPilha((p) => (p[p.length - 1] === caminho ? p : p[p.length - 2] === caminho ? p.slice(0, -1) : [...p, caminho]));
  }, [caminho]);
  const [banco, setDados] = useState<Dados | null>(null); // como está no caderno
  const [anotacoes, setAnotacoes] = useState<Anotacao[]>([]);
  // o que as telas usam: as receitas já com as quantidades de quem anotou (lista de compras e estoque acompanham)
  const dados = useMemo(() => {
    if (!banco || !anotacoes.some((n) => n.qtd != null)) return banco;
    const com = new Set(anotacoes.map((n) => n.receita));
    return { ...banco, receitas: banco.receitas.map((r) => (com.has(r.id) ? comAjustes(r, anotacoes) : r)) };
  }, [banco, anotacoes]);
  const [erro, setErro] = useState('');
  const [logada, setLogada] = useState(false);
  const [dona, setDona] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const [form, setForm] = useState<{ receita: Receita | null } | null>(null);
  const [conv, setConv] = useState<{ ing?: string } | null>(null);
  const [subs, setSubs] = useState(false);
  const [login, setLogin] = useState(false);
  const [perfil, setPerfil] = useState<Ctx['perfil']>(null);
  const [meus, setMeus] = useState<Meus>(NADA_MEU);
  const [tagsAberta, setTagsAberta] = useState(false);
  const [catsAberta, setCatsAberta] = useState(false);
  const [plano, setPlano] = useState<ItemPlano[]>([]);
  const [feitos, setFeitos] = useState<Feito[]>([]);
  const [estoque, setEstoque] = useState<ItemEstoque[]>([]);
  const [trocas, setTrocas] = useState<Trocas>({});
  const [baixa, setBaixa] = useState<{ receita: string; fator: number; dia?: string; doPlano?: string; usos: Uso[]; temperos: string[] } | null>(null);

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

  // No tablet/celular o web app fica aberto em segundo plano por dias: ao voltar pra tela,
  // busca as receitas de novo (sem "Carregando…") se já faz mais de 30 s da última vez.
  useEffect(() => {
    let ultima = Date.now();
    const voltar = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 30_000) return;
      ultima = Date.now();
      carregarDados().then(setDados).catch(() => {});
      carregarEstoque().then(setEstoque).catch(() => {}); // sem login ou sem ser a dona, vem vazio
    };
    document.addEventListener('visibilitychange', voltar);
    window.addEventListener('pageshow', voltar);
    return () => {
      document.removeEventListener('visibilitychange', voltar);
      window.removeEventListener('pageshow', voltar);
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
        setFeitos([]);
        setEstoque([]);
        setAnotacoes([]);
        setPlano(planoLocal());
        return;
      }
      // o que foi planejado sem login vai para a conta
      const local = planoLocal();
      if (local.length) {
        try {
          await adicionarAoPlano(local);
          guardarPlanoLocal([]);
        } catch {}
      }
      const [d, p, m, pl, f] = await Promise.all([
        souDona().catch(() => false),
        meuPerfil().catch(() => null),
        carregarMeus().catch(() => NADA_MEU),
        carregarPlano().catch(() => [] as ItemPlano[]),
        carregarFeitos().catch(() => [] as Feito[]),
      ]);
      setDona(d);
      setPerfil(p);
      setMeus(m);
      setPlano(pl);
      setFeitos(f);
      setTrocas(trocasLocais());
      setEstoque(d ? await carregarEstoque().catch(() => []) : []);
      setAnotacoes(d ? await carregarAnotacoes().catch(() => []) : []);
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

  // ---- planejamento: na hora na tela; com login grava no banco (e desfaz se falhar) ----
  const mudarPlanoLocal = useCallback((f: (p: ItemPlano[]) => ItemPlano[]) => {
    setPlano((p) => {
      const n = f(p);
      guardarPlanoLocal(n);
      return n;
    });
  }, []);

  const planejar = useCallback(
    (receita: string, fator: number, dia: string | null) => {
      if (!logada) return mudarPlanoLocal((p) => [...p, { id: 'l' + Date.now() + Math.random().toString(36).slice(2, 6), receita, fator, dia }]);
      adicionarAoPlano([{ receita, fator, dia }])
        .then((novos) => setPlano((p) => [...p, ...novos]))
        .catch((e) => setErro((e as Error).message));
    },
    [logada, mudarPlanoLocal],
  );

  const mudarPlano = useCallback(
    (id: string, m: { fator?: number; dia?: string | null }) => {
      const antes = plano;
      const aplicarM = (p: ItemPlano[]) => p.map((x) => (x.id === id ? { ...x, ...m } : x));
      if (!logada) return mudarPlanoLocal(aplicarM);
      setPlano(aplicarM);
      mudarNoPlano(id, m).catch((e) => {
        setPlano(antes);
        setErro((e as Error).message);
      });
    },
    [logada, plano, mudarPlanoLocal],
  );

  const tirarPlano = useCallback(
    (id: string) => {
      const antes = plano;
      if (!logada) return mudarPlanoLocal((p) => p.filter((x) => x.id !== id));
      setPlano((p) => p.filter((x) => x.id !== id));
      tirarDoPlano(id).catch((e) => {
        setPlano(antes);
        setErro((e as Error).message);
      });
    },
    [logada, plano, mudarPlanoLocal],
  );

  // ---- estoque: se outro aparelho mexeu antes, busca de novo e refaz a conta ----
  const aplicarNoEstoque = useCallback(
    async (conta: (atual: ItemEstoque[]) => Mudanca[], feito?: string, apagarF?: string) => {
      let atual = estoque;
      for (let vez = 0; ; vez++) {
        const ms = conta(atual);
        try {
          if (ms.length || apagarF) await gravarEstoque(ms, feito, apagarF);
          const novos = new Map(ms.map((m) => [m.item.id, { ...m.item, versao: m.item.versao + 1 }]));
          setEstoque(atual.map((i) => novos.get(i.id) ?? i));
          return;
        } catch (e) {
          if (!(e as Error).message.includes(ESTOQUE_MUDOU)) throw e;
          if (vez) throw new Error('O estoque mudou em outro aparelho. Tente de novo.');
          atual = await carregarEstoque();
          setEstoque(atual);
        }
      }
    },
    [estoque],
  );

  const mexerEstoque = useCallback(
    async (id: string, motivo: Motivo, conta: (i: ItemEstoque) => ItemEstoque) => {
      try {
        await aplicarNoEstoque((l) =>
          l.filter((i) => i.id === id).map((i) => {
            const item = conta(i);
            return { item, motivo, qtd: totalDe(item) - totalDe(i), abertaAntes: i.abertaEm };
          }),
        );
        setErro('');
        return true;
      } catch (e) {
        setErro((e as Error).message);
        return false;
      }
    },
    [aplicarNoEstoque],
  );

  const salvarEstoque = useCallback(async (i: ItemEstoque) => {
    try {
      await salvarItemEstoque(i);
    } catch (e) {
      if (!(e as Error).message.includes(ESTOQUE_MUDOU)) throw e;
      setEstoque(await carregarEstoque());
      throw new Error('Este item mudou em outro aparelho. Feche e abra de novo para ver como está.');
    }
    setEstoque(await carregarEstoque());
  }, []);

  const tirarEstoque = useCallback((id: string) => {
    apagarItemEstoque(id)
      .then(() => setEstoque((l) => l.filter((i) => i.id !== id)))
      .catch((e) => setErro((e as Error).message));
  }, []);

  const registrarFeito = useCallback(
    (receita: string, fator: number, dia?: string, doPlano?: string, gasto: Gasto[] = [], niveis: Record<string, Nivel> = {}) => {
      const d = dia || hojeISO();
      // marcado pela receita (sem dizer qual prato do plano): usa o prato planejado dessa receita
      // para o dia em que foi feito, em vez de deixar ele sobrando
      if (!doPlano) doPlano = plano.find((x) => x.receita === receita && x.dia === d)?.id;
      marcarFeito(receita, fator, d)
        .then((f) => {
          setFeitos((l) => [f, ...l].sort((a, b) => b.dia.localeCompare(a.dia)));
          if (doPlano) tirarPlano(doPlano);
          const marcados = Object.entries(niveis);
          if (!gasto.length && !marcados.length) return;
          return aplicarNoEstoque(
              (l) => [
                ...marcados.flatMap(([id, nivel]) => l.filter((i) => i.id === id).map((i) => ({ item: { ...i, nivel }, motivo: 'ajuste' as const, qtd: 0, abertaAntes: null }))),
                ...gasto.flatMap((g) => {
                  const i = l.find((x) => x.id === g.id);
                  if (!i) return [];
                  const r = descontar(i, g.qtd, d, g.abrir);
                  return r.usado > 0 ? [{ item: r.item, motivo: 'fiz' as const, qtd: -r.usado, abertaAntes: i.abertaEm, abertas: r.abertas, abertaTamAntes: i.resto > 0 ? (i.abertaTam ?? i.tamanho) : null }] : [];
                }),
              ],
              f.id,
            ).catch((e) => {
              throw new Error('O prato foi marcado, mas o estoque não mudou: ' + (e as Error).message);
            });
        })
        .catch((e) => setErro((e as Error).message));
    },
    [plano, tirarPlano, aplicarNoEstoque],
  );

  const anotar = useCallback(async (n: Anotacao) => {
    const nova = await gravarAnotacao(n);
    setAnotacoes((l) => [...l.filter((x) => x.id !== nova.id), nova]);
  }, []);
  const desanotar = useCallback(async (id: string) => {
    await tirarAnotacao(id);
    setAnotacoes((l) => l.filter((x) => x.id !== id));
  }, []);

  const lembrarTroca = useCallback((pedido: string, usa: string | null) => {
    const t = { ...trocasLocais() };
    if (usa) t[chaveIng(pedido)] = chaveIng(usa);
    else delete t[chaveIng(pedido)];
    setTrocas(t);
    try {
      localStorage.setItem(CHAVE_TROCAS, JSON.stringify(t));
    } catch {}
  }, []);

  // se a receita usa algo do estoque, antes mostra quanto tem e quanto vai sobrar
  const fiz = useCallback(
    (receita: string, fator: number, dia?: string, doPlano?: string, naReceita?: Trocas) => {
      if (!logada) return setLogin(true);
      const r = dados?.receitas.find((x) => x.id === receita);
      const usos = r && medidas && estoque.length ? usoDaReceita(comEscolhas(r, escolhasGuardadas(receita)), fator, dados!.receitas, estoque, medidas, dados!.substituicoes, naReceita, trocas) : [];
      const temperos = usos.filter((u) => u.soTempero && !u.opcional).flatMap((u) => partesDe(u.opcoes.find((o) => o.estoque === u.escolhida)).map((p) => p.estoque));
      const contados = usos.filter((u) => !u.soTempero);
      if (contados.length || temperos.length) setBaixa({ receita, fator, dia, doPlano, usos: contados, temperos });
      else registrarFeito(receita, fator, dia, doPlano);
    },
    [logada, dados, medidas, estoque, trocas, registrarFeito],
  );

  const apagarFeito = useCallback((id: string) => {
    const desfazer = async () => {
      const movs = estoque.length ? await movimentosDoFeito(id) : [];
      if (!movs.length) return apagarFeitoBanco(id);
      await aplicarNoEstoque(
        (l) =>
          movs.flatMap((m) => {
            const i = l.find((x) => x.id === m.estoque);
            return i ? [{ item: devolver(i, m), motivo: 'desfez' as const, qtd: m.qtd, abertaAntes: i.abertaEm }] : [];
          }),
        undefined,
        id,
      );
    };
    desfazer()
      .then(() => setFeitos((l) => l.filter((x) => x.id !== id)))
      .catch((e) => setErro((e as Error).message));
  }, [estoque, aplicarNoEstoque]);

  const ctx: Ctx = {
    anterior: pilha.length > 1 ? pilha[pilha.length - 2] : null,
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
    // o formulário mexe no caderno: sempre a receita original, nunca a que está com os ajustes da pessoa
    abrirForm: (r) => dona && setForm({ receita: (r && banco?.receitas.find((x) => x.id === r.id)) ?? r }),
    original: (id) => banco?.receitas.find((x) => x.id === id),
    anotacoes,
    anotar,
    desanotar,
    abrirConversoes: (ing) => dona && setConv({ ing }),
    abrirSubstituicoes: () => dona && setSubs(true),
    abrirLogin: () => setLogin(true),
    abrirTags: () => dona && setTagsAberta(true),
    abrirCategorias: () => dona && setCatsAberta(true),
    sair: () => {
      supabase().auth.signOut();
    },
    plano,
    planejar,
    mudarPlano,
    tirarPlano,
    feitos,
    fiz,
    apagarFeito,
    estoque,
    mexerEstoque,
    salvarEstoque,
    tirarEstoque,
    trocas,
    lembrarTroca,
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
      {conv && <Conversoes foco={conv.ing} onFechar={() => setConv(null)} />}
      {subs && <Substituicoes onFechar={() => setSubs(false)} />}
      {login && <Login onFechar={() => setLogin(false)} />}
      {baixa && (
        <BaixaEstoque
          nome={dados?.receitas.find((r) => r.id === baixa.receita)?.nome ?? ''}
          fator={baixa.fator}
          usos={baixa.usos}
          temperos={baixa.temperos}
          onConfirmar={(gasto, niveis) => {
            registrarFeito(baixa.receita, baixa.fator, baixa.dia, baixa.doPlano, gasto, niveis);
            setBaixa(null);
          }}
          onFechar={() => setBaixa(null)}
        />
      )}
      {tagsAberta && <Tags onFechar={() => setTagsAberta(false)} />}
      {catsAberta && <Categorias onFechar={() => setCatsAberta(false)} />}
    </Contexto.Provider>
  );
}
