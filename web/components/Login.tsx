'use client';
/*
 * Entrar. Visitantes: com o Google (cria a conta na primeira vez) — podem favoritar, votar e comentar.
 * A dona: e-mail e senha (conta criada no painel do Supabase; cadastro por e-mail é bloqueado no banco).
 */
import { useState } from 'react';
import Janela from './Janela';
import { supabase } from '@/lib/supabase';

function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export default function Login({ onFechar }: { onFechar: () => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function google() {
    setOcupado(true);
    setErro('');
    const { error } = await supabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (error) {
      setOcupado(false);
      setErro(error.message);
    }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha });
    setOcupado(false);
    if (error) setErro(/invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message);
    else onFechar();
  }

  return (
    <Janela onFechar={onFechar}>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Caderninho</p>
          <h2>Entrar</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <div className="sheet-body">
        <p className="hint">Entre para guardar suas favoritas, votar 👍 👎 e comentar nas receitas.</p>
        <button type="button" className="btn-google" onClick={google} disabled={ocupado}>
          <LogoGoogle /> Entrar com o Google
        </button>
        <p className="hint pequeno">
          Seu nome e sua foto do Google aparecem nos seus comentários. Seu e-mail não aparece para ninguém.
        </p>
        {erro && <p className="erro">{erro}</p>}

        <details className="entrar-dona">
          <summary>Sou a dona do caderno</summary>
          <form onSubmit={entrar}>
            <label className="field">
              E-mail
              <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="field">
              Senha
              <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
            <button className="btn primary" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
          </form>
        </details>
      </div>
    </Janela>
  );
}
