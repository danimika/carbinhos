'use client';
/*
 * Login com e-mail e senha (como no Verticais). Não existe cadastro: o usuário é criado no
 * Supabase (Authentication > Users) e o cadastro novo fica desligado lá.
 * Senha esquecida: trocar no painel do Supabase (Authentication > Users).
 */
import { useState } from 'react';
import Janela from './Janela';
import { supabase } from '@/lib/supabase';

export default function Login({ onFechar }: { onFechar: () => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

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
      <form onSubmit={entrar} style={{ display: 'contents' }}>
        <div className="sheet-head">
          <div>
            <p className="eyebrow">Caderninho</p>
            <h2>Entrar</h2>
          </div>
          <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
        </div>
        <div className="sheet-body">
          <label className="field">
            E-mail
            <input type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Senha
            <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
        </div>
        <div className="sheet-foot">
          <div className="dir">
            {erro && <span className="erro">{erro}</span>}
            <button type="button" className="btn ghost" onClick={onFechar}>Cancelar</button>
            <button className="btn primary" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
          </div>
        </div>
      </form>
    </Janela>
  );
}
