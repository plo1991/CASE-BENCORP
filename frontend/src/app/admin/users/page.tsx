'use client';

import React, { useEffect, useState } from 'react';
import Layout from '@/components/Layout';
import { api, User } from '@/utils/api';

export default function UsersAdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form states for creating user
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'ENFERMEIRO' | 'MEDICO'>('ENFERMEIRO');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchUsers = async () => {
    try {
      const data = await api.get('/users');
      setUsers(data);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar lista de usuários');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await api.post('/users', { name, email, password, role });
      alert('Usuário cadastrado com sucesso!');
      // Reset form
      setName('');
      setEmail('');
      setPassword('');
      setRole('ENFERMEIRO');
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Erro ao criar usuário');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: 'ADMIN' | 'ENFERMEIRO' | 'MEDICO') => {
    try {
      await api.patch(`/users/${userId}/role`, { role: newRole });
      alert('Cargo alterado com sucesso!');
      fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Erro ao alterar cargo');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (confirm('Tem certeza de que deseja excluir este usuário?')) {
      try {
        await api.delete(`/users/${userId}`);
        alert('Usuário excluído com sucesso!');
        fetchUsers();
      } catch (err: any) {
        alert(err.message || 'Erro ao excluir usuário');
      }
    }
  };

  return (
    <Layout>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '30px' }}>
        
        {/* Left: Create User Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h2 style={{ fontSize: '24px', fontWeight: '800' }}>Cadastrar Profissional</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Crie novos acessos para a plataforma clínica.</p>
          </div>

          <form onSubmit={handleCreateUser} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Nome Completo</label>
              <input type="text" className="input-glass" placeholder="Nome Completo" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>E-mail</label>
              <input type="email" className="input-glass" placeholder="exemplo@bencorp.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Senha Temporária</label>
              <input type="password" className="input-glass" placeholder="Mínimo 6 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Perfil / Cargo</label>
              <select className="input-glass" value={role} onChange={(e) => setRole(e.target.value as any)} style={{ padding: '10px' }}>
                <option value="ENFERMEIRO">Enfermeiro(a)</option>
                <option value="MEDICO">Médico(a)</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </div>

            <button type="submit" className="btn-primary" style={{ marginTop: '10px' }} disabled={isSubmitting}>
              {isSubmitting ? 'Cadastrando...' : 'Cadastrar Usuário'}
            </button>
          </form>
        </div>

        {/* Right: Users List Table */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h2 style={{ fontSize: '24px', fontWeight: '800' }}>Profissionais Cadastrados</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Gerencie as permissões e contas do time.</p>
          </div>

          <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>Carregando profissionais...</div>
            ) : error ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--risk-red)' }}>{error}</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-glass)', color: 'var(--text-secondary)', fontSize: '13px' }}>
                    <th style={{ padding: '16px' }}>Nome / E-mail</th>
                    <th style={{ padding: '16px' }}>Perfil</th>
                    <th style={{ padding: '16px', textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                      <td style={{ padding: '16px' }}>
                        <div style={{ fontWeight: '600' }}>{u.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{u.email}</div>
                      </td>
                      <td style={{ padding: '16px' }}>
                        <select
                          className="input-glass"
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as any)}
                          style={{ padding: '6px 12px', fontSize: '12px', width: '140px' }}
                        >
                          <option value="ENFERMEIRO">Enfermeiro(a)</option>
                          <option value="MEDICO">Médico(a)</option>
                          <option value="ADMIN">Administrador</option>
                        </select>
                      </td>
                      <td style={{ padding: '16px', textAlign: 'right' }}>
                        <button
                          className="btn-secondary"
                          style={{ padding: '6px 12px', fontSize: '11px', color: 'var(--risk-red)', borderColor: 'rgba(239,68,68,0.2)' }}
                          onClick={() => handleDeleteUser(u.id)}
                        >
                          Excluir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>
    </Layout>
  );
}
