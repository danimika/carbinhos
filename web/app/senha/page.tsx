'use client';
/* Página do link "Esqueci a senha": o Supabase abre a sessão pelo link e aqui se define a senha nova. */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function NovaSenha() {
  const router = useRouter();
  const [temSessao, setTemSessao] = useState<boolean | null>(null);
  const [senha, setSenha] = useState('');
  const [repete, setRepete] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setTemSessao(!!data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setTemSessao(!!s));
    return () => data.subscription.unsubscribe();
  }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (senha.length < 8) return setErro('Use pelo menos 8 caracteres.');
    if (senha !== repete) return setErro('As duas senhas não são iguais.');
    setOcupado(true);
    setErro('');
    const { error } = await supabase().auth.updateUser({ password: senha });
    setOcupado(false);
    if (error) setErro(error.message);
    else {
      setPronto(true);
      setTimeout(() => router.push('/'), 1500);
    }
  }

  if (temSessao === null) return <p className="carregando">Carregando…</p>;
  if (!temSessao)
    return (
      <div className="vazio">
        Este link expirou ou já foi usado. Peça outro em “Entrar” → “Esqueci a senha / criar senha”.
      </div>
    );

  return (
    <form className="det" onSubmit={salvar} style={{ maxWidth: 420 }}>
      <h2>Nova senha</h2>
      {pronto ? (
        <p className="hint" style={{ marginTop: 12 }}>Senha salva! Voltando para as receitas…</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
          <label className="field">
            Senha nova
            <input type="password" autoComplete="new-password" required autoFocus value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
          <label className="field">
            Repita a senha
            <input type="password" autoComplete="new-password" required value={repete} onChange={(e) => setRepete(e.target.value)} />
          </label>
          {erro && <span className="erro">{erro}</span>}
          <div>
            <button className="btn primary" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar senha'}</button>
          </div>
        </div>
      )}
    </form>
  );
}
