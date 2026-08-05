'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/utils/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // If token exists, direct to dashboard
    const token = localStorage.getItem('bencorp_token');
    if (token) {
      router.push('/dashboard');
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await api.post('/auth/login', { email, password });
      localStorage.setItem('bencorp_token', response.token);
      localStorage.setItem('bencorp_user', JSON.stringify(response.user));
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Erro ao efetuar login');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'radial-gradient(ellipse at bottom, #1e1b4b 0%, #090d16 100%)',
      padding: '20px'
    }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '400px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, var(--primary) 0%, #4f46e5 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px auto',
            boxShadow: '0 8px 24px rgba(99, 102, 241, 0.4)'
          }}>
            <span style={{ fontSize: '28px', fontWeight: 'bold', color: '#fff' }}>B</span>
          </div>
          <h2 style={{ fontSize: '24px', fontWeight: '800', letterSpacing: '-0.5px', marginBottom: '6px' }}>BenCorp</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Pronto Atendimento Digital</p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="badge-red" style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            fontSize: '13px',
            fontWeight: '500',
            textTransform: 'none',
            marginBottom: '20px',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <label style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>E-mail</label>
            <input
              type="email"
              className="input-glass"
              placeholder="exemplo@bencorp.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div>
            <label style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>Senha</label>
            <input
              type="password"
              className="input-glass"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', marginTop: '8px', padding: '14px' }}
            disabled={loading}
          >
            {loading ? 'Entrando...' : 'Entrar no Sistema'}
          </button>
        </form>

        {/* Divider / Instructions */}
        <div style={{ marginTop: '24px', borderTop: '1px solid var(--border-glass)', paddingTop: '16px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
          <p style={{ marginBottom: '8px', fontWeight: '600' }}>Contas para teste:</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', textAlign: 'left', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px' }}>
            <div><strong style={{ color: 'var(--text-secondary)' }}>Admin:</strong> admin@bencorp.com / password123</div>
            <div><strong style={{ color: 'var(--text-secondary)' }}>Enfermeiro:</strong> enfermeiro@bencorp.com / password123</div>
            <div><strong style={{ color: 'var(--text-secondary)' }}>Médico:</strong> medico@bencorp.com / password123</div>
          </div>
        </div>
      </div>
    </div>
  );
}
