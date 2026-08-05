'use client';

import React, { useEffect, useState } from 'react';
import Layout from '@/components/Layout';
import { api, AuditLog } from '@/utils/api';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [actionFilter, setActionFilter] = useState('');

  const fetchLogs = async () => {
    try {
      const params: Record<string, string> = {};
      if (actionFilter) {
        params.action = actionFilter;
      }
      const data = await api.get('/audit-logs', params);
      setLogs(data);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar logs de auditoria');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  const actionLabels: Record<string, string> = {
    ACCESS_PATIENT_HISTORY: 'Acesso Histórico do Paciente',
    ACCESS_RECORD: 'Acesso Prontuário Individual',
    CREATE_RECORD: 'Registro Novo Prontuário',
    CREATE_ADDENDUM: 'Adicionou Adendo ao Prontuário',
  };

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h2 style={{ fontSize: '28px', fontWeight: '800' }}>Logs de Auditoria de Prontuários</h2>
          <p style={{ color: 'var(--text-secondary)' }}>Rastreabilidade completa de acessos a dados sensíveis de pacientes.</p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card" style={{ padding: '16px 24px', marginBottom: '24px', display: 'flex', gap: '20px', alignItems: 'center' }}>
        <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)' }}>Filtrar Evento:</span>
        <select
          className="input-glass"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          style={{ width: '280px', padding: '10px' }}
        >
          <option value="">Todos os Acessos Clínicos</option>
          <option value="ACCESS_PATIENT_HISTORY">Acesso ao Histórico Completo</option>
          <option value="ACCESS_RECORD">Acesso a Prontuário Específico</option>
          <option value="CREATE_RECORD">Registro de Prontuário</option>
          <option value="CREATE_ADDENDUM">Inserção de Adendo</option>
        </select>
        <button className="btn-secondary" onClick={fetchLogs} style={{ padding: '10px 16px' }}>Atualizar Logs</button>
      </div>

      {/* Logs Table */}
      <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>Carregando logs de auditoria...</div>
        ) : error ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--risk-red)' }}>{error}</div>
        ) : logs.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>Nenhum log registrado para os filtros selecionados.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-glass)', color: 'var(--text-secondary)', fontSize: '13px' }}>
                <th style={{ padding: '16px 24px' }}>Data / Hora</th>
                <th style={{ padding: '16px' }}>Usuário / Profissional</th>
                <th style={{ padding: '16px' }}>Ação Executada</th>
                <th style={{ padding: '16px' }}>IP / Endpoint</th>
                <th style={{ padding: '16px 24px' }}>Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const actionClass =
                  log.action === 'CREATE_RECORD' || log.action === 'CREATE_ADDENDUM'
                    ? 'badge-green'
                    : 'badge-yellow';

                return (
                  <tr key={log.id} style={{ borderBottom: '1px solid var(--border-glass)', fontSize: '13px' }}>
                    <td style={{ padding: '16px 24px', color: 'var(--text-secondary)' }}>
                      {new Date(log.timestamp).toLocaleString('pt-BR')}
                    </td>
                    <td style={{ padding: '16px' }}>
                      <div style={{ fontWeight: '600' }}>{log.userName || 'Sistema / Paciente'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{log.user?.email || 'Acesso externo'} • {log.user?.role || 'PACIENTE'}</div>
                    </td>
                    <td style={{ padding: '16px' }}>
                      <span className={`badge ${actionClass}`} style={{ fontSize: '10px' }}>
                        {actionLabels[log.action] || log.action}
                      </span>
                    </td>
                    <td style={{ padding: '16px', color: 'var(--text-secondary)' }}>
                      <div>{log.endpoint}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>IP: {log.ipAddress || 'Não registrado'}</div>
                    </td>
                    <td style={{ padding: '16px 24px', color: 'var(--text-primary)', fontStyle: 'italic', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.details || ''}>
                      {log.details}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
