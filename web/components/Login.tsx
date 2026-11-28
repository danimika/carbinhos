'use client';
/*
 * Login com e-mail e senha (como no Verticais). Não existe cadastro: o usuário é criado no
 * Supabase (Authentication > Users) e o cadastro novo fica desligado lá.
 * "Esqueci a senha" manda um link para criar/trocar a senha na página /senha.
 */
import { useState } from 'react';
import Janela from './Janela';
import { supabase } from '@/lib/supabase';

export default function Login({ onFechar }: { onFechar: () => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha });
    setOcupado(false);
    if (error) setErro(/invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message);
    else onFechar();
  }

  async function esqueci() {
    if (!email.trim()) {
      setErro('Digite seu e-mail primeiro.');
      return;
    }
    setOcupado(true);
    setErro('');
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + '/senha',
    });
    setOcupado(false);
    // mesma resposta para e-mail com ou sem acesso (não revela quem é usuário)
    if (error && /rate limit/i.test(error.message)) setErro('Muitos e-mails em pouco tempo. Tente de novo daqui a uma hora.');
    else if (error && !/not found|user/i.test(error.message)) setErro(error.message);
    else setAviso('Se este e-mail tiver acesso, chega um link para criar uma senha nova.');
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
          <button type="button" className="addlink" onClick={esqueci} disabled={ocupado}>
            Esqueci a senha / criar senha
          </button>
          {aviso && <p className="hint">{aviso}</p>}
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
