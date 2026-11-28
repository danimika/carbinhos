'use client';
/* Login por link no e-mail (Supabase). Só quem está na tabela "donos" consegue editar. */
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function Entrar() {
  const [aberto, setAberto] = useState(false);
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState<'' | 'enviando' | 'enviado'>('');
  const [erro, setErro] = useState('');

  if (!aberto)
    return (
      <button className="login" onClick={() => setAberto(true)}>
        Entrar para editar
      </button>
    );

  if (estado === 'enviado')
    return <span>Pronto! Abra o link que chegou em {email}.</span>;

  return (
    <form
      className="linha"
      onSubmit={async (e) => {
        e.preventDefault();
        setEstado('enviando');
        setErro('');
        // shouldCreateUser: false — só quem já está em Authentication > Users recebe o link (ninguém se cadastra)
        const { error } = await supabase().auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + window.location.pathname },
        });
        if (error) {
          setErro(/signups not allowed|not found|otp_disabled/i.test(error.message) ? 'Este e-mail não tem acesso.' : error.message);
          setEstado('');
        } else setEstado('enviado');
      }}
    >
      <input
        type="email"
        required
        autoFocus
        placeholder="seu e-mail"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        style={{ border: '1px solid var(--line)', borderRadius: 12, padding: '7px 10px', background: 'var(--raise)' }}
      />
      <button className="btn ghost tiny" disabled={estado === 'enviando'}>
        {estado === 'enviando' ? 'Enviando…' : 'Enviar link'}
      </button>
      <button type="button" className="login" onClick={() => setAberto(false)}>
        Cancelar
      </button>
      {erro && <span className="erro">{erro}</span>}
    </form>
  );
}
