'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Layout from '@/components/Layout';
import { api, Consultation, Patient } from '@/utils/api';

// Helper functions for Masking and Validations
const maskCPF = (value: string) => {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    .slice(0, 14);
};

const maskPhone = (value: string) => {
  const clean = value.replace(/\D/g, '');
  if (clean.length <= 10) {
    return clean
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d{1,4})$/, '$1-$2')
      .slice(0, 14);
  } else {
    return clean
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{5})(\d{1,4})$/, '$1-$2')
      .slice(0, 15);
  }
};

const maskBirthDate = (value: string) => {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{2})(\d)/, '$1/$2')
    .replace(/(\d{2})(\d)/, '$1/$2')
    .slice(0, 10);
};

const validateCPF = (cpf: string): boolean => {
  const cleanCpf = cpf.replace(/\D/g, '');
  if (cleanCpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cleanCpf)) return false;

  let sum = 0;
  let remainder;

  for (let i = 1; i <= 9; i++) {
    sum += parseInt(cleanCpf.substring(i - 1, i), 10) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(cleanCpf.substring(9, 10), 10)) return false;

  sum = 0;
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(cleanCpf.substring(i - 1, i), 10) * (12 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(cleanCpf.substring(10, 11), 10)) return false;

  return true;
};

const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validateBirthDate = (dateStr: string): boolean => {
  if (dateStr.length !== 10) return false;
  const parts = dateStr.split('/');
  if (parts.length !== 3) return false;

  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // 0-indexed month
  const year = parseInt(parts[2], 10);

  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return false;
  }

  if (date > new Date()) return false;
  if (year < 1900) return false;

  return true;
};

const convertToIsoDate = (dateStr: string) => {
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    const day = parts[0];
    const month = parts[1];
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  return dateStr;
};

const formatSearchInput = (val: string) => {
  const trimmed = val.trimStart();
  if (trimmed.length > 0 && /^\d/.test(trimmed)) {
    return maskCPF(val);
  }
  return val;
};

export default function DashboardPage() {
  const router = useRouter();
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Filters state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('AGUARDANDO,EM_ANDAMENTO');
  const [periodFilter, setPeriodFilter] = useState('today');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const [searchedPatients, setSearchedPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  // Form states for new patient / queue entry
  const [isNewPatient, setIsNewPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState('');
  const [newPatientCpf, setNewPatientCpf] = useState('');
  const [newPatientPhone, setNewPatientPhone] = useState('');
  const [newPatientEmail, setNewPatientEmail] = useState('');
  const [newPatientBirthDate, setNewPatientBirthDate] = useState('');

  // Queue entry details
  const [risk, setRisk] = useState<'VERDE' | 'AMARELO' | 'VERMELHO'>('VERDE');
  const [complaint, setComplaint] = useState('');
  const [bp, setBp] = useState('');
  const [temp, setTemp] = useState('');
  const [hr, setHr] = useState('');
  const [ox, setOx] = useState('');

  const fetchQueue = useCallback(async () => {
    try {
      const activeStatus = statusFilter.split(',');
      const fetched = await api.get('/consultations', {
        nameOrCpf: search,
        period: periodFilter,
      });

      // Client side filtering for multiple status filters if needed
      const filtered = fetched.filter((item: Consultation) => 
        activeStatus.includes(item.status)
      );

      setConsultations(filtered);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar fila');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, periodFilter]);

  // Load user
  useEffect(() => {
    const userData = localStorage.getItem('bencorp_user');
    if (userData) {
      setCurrentUser(JSON.parse(userData));
    }
    fetchQueue();
  }, [fetchQueue]);

  // SSE setup for real-time queue synchronization
  useEffect(() => {
    const sseUrl = 'http://localhost:4000/api/queue/stream';
    const eventSource = new EventSource(sseUrl);

    eventSource.addEventListener('queue_update', () => {
      fetchQueue();
    });

    eventSource.onerror = (e) => {
      console.log('SSE connection lost. Reconnecting...');
    };

    return () => {
      eventSource.close();
    };
  }, [fetchQueue]);

  // Search Patient handler inside Modal
  const handleSearchPatient = async () => {
    if (!patientSearch) return;
    try {
      const patients = await api.get('/patients', { search: patientSearch });
      setSearchedPatients(patients);
    } catch (err) {
      console.error(err);
    }
  };

  // Submit new queue entry (with existing or new patient)
  const handleCreateQueueEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let patientId = selectedPatient?.id;

      // 1. If new patient, register patient first
      if (isNewPatient) {
        if (!validateCPF(newPatientCpf)) {
          alert('CPF inválido. Por favor, insira um CPF válido no formato 000.000.000-00.');
          return;
        }
        if (!validateEmail(newPatientEmail)) {
          alert('E-mail inválido. Por favor, insira um e-mail válido.');
          return;
        }
        if (!validateBirthDate(newPatientBirthDate)) {
          alert('Data de Nascimento inválida. Insira uma data no passado no formato DD/MM/AAAA.');
          return;
        }

        const patient = await api.post('/patients', {
          name: newPatientName,
          cpf: newPatientCpf,
          phone: newPatientPhone,
          email: newPatientEmail,
          birthDate: convertToIsoDate(newPatientBirthDate),
        });
        patientId = patient.id;
      }

      if (!patientId) {
        alert('Selecione ou cadastre um paciente.');
        return;
      }

      // 2. Register queue entry
      await api.post('/consultations', {
        patientId,
        riskClassification: risk,
        complaint,
        bloodPressure: bp || undefined,
        temperature: temp ? parseFloat(temp) : undefined,
        heartRate: hr ? parseInt(hr, 10) : undefined,
        oxygenSaturation: ox ? parseInt(ox, 10) : undefined,
      });

      // Reset states
      setIsModalOpen(false);
      setSelectedPatient(null);
      setSearchedPatients([]);
      setPatientSearch('');
      setIsNewPatient(false);
      setComplaint('');
      setBp('');
      setTemp('');
      setHr('');
      setOx('');
      setNewPatientName('');
      setNewPatientCpf('');
      setNewPatientPhone('');
      setNewPatientEmail('');
      setNewPatientBirthDate('');

      fetchQueue();
    } catch (err: any) {
      alert(err.message || 'Erro ao inserir na fila');
    }
  };

  // Action: Iniciar Atendimento (starts the state transition)
  const handleStartConsultation = async (id: string) => {
    try {
      const consultation = await api.post(`/consultations/${id}/start`);
      router.push(`/room/${consultation.id}`);
    } catch (err: any) {
      alert(err.message || 'Não foi possível iniciar o atendimento.');
    }
  };

  // Helper: wait time formatter
  const formatWaitTime = (entryTime: string) => {
    const diffMs = Date.now() - new Date(entryTime).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${diffMins} min`;
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return `${hrs}h ${mins}min`;
  };

  return (
    <Layout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h2 style={{ fontSize: '28px', fontWeight: '800' }}>Fila de Pronto Atendimento</h2>
          <p style={{ color: 'var(--text-secondary)' }}>Acompanhe em tempo real os pacientes aguardando triagem ou teleconsulta.</p>
        </div>
        {currentUser?.role !== 'ADMIN' && (
          <button className="btn-primary" onClick={() => setIsModalOpen(true)}>
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Novo Atendimento
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="glass-card" style={{ padding: '16px 24px', marginBottom: '24px', display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <input
            type="text"
            className="input-glass"
            placeholder="Buscar por nome ou CPF..."
            value={search}
            onChange={(e) => setSearch(formatSearchInput(e.target.value))}
          />
        </div>

        {/* Status Filter */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            className={`btn-secondary ${statusFilter === 'AGUARDANDO,EM_ANDAMENTO' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter('AGUARDANDO,EM_ANDAMENTO')}
            style={{ fontSize: '13px', padding: '8px 16px' }}
          >
            Ativos
          </button>
          <button
            className={`btn-secondary ${statusFilter === 'FINALIZADO' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter('FINALIZADO')}
            style={{ fontSize: '13px', padding: '8px 16px' }}
          >
            Finalizados
          </button>
          <button
            className={`btn-secondary ${statusFilter === 'CANCELADO' ? 'active-filter' : ''}`}
            onClick={() => setStatusFilter('CANCELADO')}
            style={{ fontSize: '13px', padding: '8px 16px' }}
          >
            Cancelados
          </button>
        </div>

        {/* Period Filter */}
        <select
          className="input-glass"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          style={{ width: '160px', padding: '10px' }}
        >
          <option value="today">Hoje</option>
          <option value="yesterday">Ontem</option>
          <option value="last_week">Última Semana</option>
          <option value="all">Todo Período</option>
        </select>

        <button className="btn-secondary" onClick={fetchQueue} style={{ padding: '10px 16px' }}>
          Filtrar
        </button>
      </div>

      {/* Queue Table */}
      <div className="glass-card" style={{ padding: 0, overflowX: 'auto', border: '1px solid var(--border-glass)' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-secondary)' }}>Carregando fila de atendimento...</div>
        ) : consultations.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-secondary)' }}>Nenhum atendimento encontrado.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-glass)', color: 'var(--text-secondary)', fontSize: '13px' }}>
                <th style={{ padding: '16px 24px' }}>Paciente</th>
                <th style={{ padding: '16px' }}>Classificação</th>
                <th style={{ padding: '16px' }}>Status</th>
                <th style={{ padding: '16px' }}>Entrada</th>
                <th style={{ padding: '16px' }}>Tempo de Espera</th>
                <th style={{ padding: '16px' }}>Encaminhado</th>
                <th style={{ padding: '16px 24px', textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {consultations.map((item) => {
                const badgeColor =
                  item.riskClassification === 'VERMELHO'
                    ? 'badge-red'
                    : item.riskClassification === 'AMARELO'
                    ? 'badge-yellow'
                    : 'badge-green';

                const statusColor =
                  item.status === 'AGUARDANDO'
                    ? 'status-waiting'
                    : item.status === 'EM_ANDAMENTO'
                    ? 'status-active'
                    : item.status === 'FINALIZADO'
                    ? 'status-finished'
                    : 'status-cancelled';

                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border-glass)', transition: 'var(--transition)' }} className="table-row">
                    <td style={{ padding: '16px 24px' }}>
                      <div style={{ fontWeight: '600' }}>{item.patient.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>CPF: {item.patient.cpf} • {item.patient.phone}</div>
                    </td>
                    <td style={{ padding: '16px' }}>
                      <span className={`badge ${badgeColor}`}>{item.riskClassification}</span>
                    </td>
                    <td style={{ padding: '16px' }}>
                      <span className={`status-dot ${statusColor}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '500' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'currentColor' }}></span>
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '16px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                      {new Date(item.queueEntryTime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '16px', fontSize: '14px', fontWeight: '600' }}>
                      {item.status === 'AGUARDANDO' ? formatWaitTime(item.queueEntryTime) : '-'}
                    </td>
                    <td style={{ padding: '16px' }}>
                      {item.doctorReferral ? (
                        <span className="badge badge-yellow" style={{ fontSize: '10px' }}>Sim</span>
                      ) : (
                        <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Não</span>
                      )}
                    </td>
                    <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                      {item.status === 'AGUARDANDO' && currentUser?.role !== 'ADMIN' && (
                        <button
                          className="btn-primary"
                          style={{ padding: '8px 16px', fontSize: '12px', minWidth: '150px' }}
                          onClick={() => handleStartConsultation(item.id)}
                        >
                          Iniciar Atendimento
                        </button>
                      )}
                      {item.status === 'EM_ANDAMENTO' && (
                        <button
                          className="btn-secondary"
                          style={{ padding: '8px 16px', fontSize: '12px', borderColor: 'var(--primary)', color: 'var(--primary)' }}
                          onClick={() => router.push(`/room/${item.id}`)}
                        >
                          Entrar na Sala
                        </button>
                      )}
                      {item.status === 'FINALIZADO' && currentUser?.role !== 'ADMIN' && (
                        <button
                          className="btn-secondary"
                          style={{ padding: '8px 16px', fontSize: '12px' }}
                          onClick={() => router.push(`/patients?cpf=${item.patient.cpf}`)}
                        >
                          Ver Prontuário
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal: New Atendimento */}
      {isModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '20px', fontWeight: '700' }}>Cadastrar Novo Atendimento</h3>
              <button onClick={() => setIsModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateQueueEntry} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Step 1: Patient Search / Select */}
              {!selectedPatient && !isNewPatient ? (
                <div>
                  <label style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>Buscar Paciente por CPF ou Nome</label>
                  <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      className="input-glass"
                      placeholder="Digite nome ou CPF..."
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(formatSearchInput(e.target.value))}
                    />
                    <button type="button" className="btn-secondary" onClick={handleSearchPatient}>Buscar</button>
                  </div>

                  {searchedPatients.length > 0 && (
                    <div style={{ border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                      {searchedPatients.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => setSelectedPatient(p)}
                          style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-glass)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}
                          className="patient-search-item"
                        >
                          <div>
                            <div style={{ fontWeight: '600' }}>{p.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>CPF: {p.cpf}</div>
                          </div>
                          <span style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: '600', alignSelf: 'center' }}>Selecionar</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ textAlign: 'center', marginTop: '16px' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Paciente não cadastrado? </span>
                    <button type="button" onClick={() => setIsNewPatient(true)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontWeight: '600', textDecoration: 'underline', cursor: 'pointer' }}>
                      Cadastrar Novo Paciente
                    </button>
                  </div>
                </div>
              ) : selectedPatient ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(99, 102, 241, 0.1)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: '700', textTransform: 'uppercase' }}>Paciente Selecionado</div>
                    <div style={{ fontWeight: '700', fontSize: '16px' }}>{selectedPatient.name}</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>CPF: {selectedPatient.cpf} • Nascimento: {new Date(selectedPatient.birthDate).toLocaleDateString('pt-BR')}</div>
                  </div>
                  <button type="button" onClick={() => setSelectedPatient(null)} style={{ background: 'transparent', border: 'none', color: 'var(--risk-red)', fontWeight: '600', cursor: 'pointer', alignSelf: 'center' }}>Remover</button>
                </div>
              ) : (
                // New Patient Form
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <h4 style={{ fontWeight: '600', color: 'var(--primary)' }}>Dados do Paciente</h4>
                    <button type="button" onClick={() => setIsNewPatient(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', textDecoration: 'underline', cursor: 'pointer' }}>Voltar para busca</button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Nome Completo</label>
                      <input type="text" className="input-glass" value={newPatientName} onChange={(e) => setNewPatientName(e.target.value)} required />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>CPF</label>
                      <input type="text" className="input-glass" placeholder="000.000.000-00" value={newPatientCpf} onChange={(e) => setNewPatientCpf(maskCPF(e.target.value))} required />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Telefone</label>
                      <input type="text" className="input-glass" placeholder="(11) 99999-9999" value={newPatientPhone} onChange={(e) => setNewPatientPhone(maskPhone(e.target.value))} required />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>E-mail</label>
                      <input type="email" className="input-glass" placeholder="exemplo@bencorp.com" value={newPatientEmail} onChange={(e) => setNewPatientEmail(e.target.value)} required />
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Data de Nascimento</label>
                      <input type="text" className="input-glass" placeholder="DD/MM/AAAA" value={newPatientBirthDate} onChange={(e) => setNewPatientBirthDate(maskBirthDate(e.target.value))} required />
                    </div>
                  </div>
                </div>
              )}

              {/* Triage / Queue Details */}
              <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: '20px' }}>
                <h4 style={{ fontWeight: '600', marginBottom: '16px', color: 'var(--primary)' }}>Triagem e Sinais Vitais</h4>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Classificação de Risco</label>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => setRisk('VERMELHO')}
                        className={`btn-secondary ${risk === 'VERMELHO' ? 'risk-active-red' : ''}`}
                        style={{ flex: 1, padding: '12px', borderColor: 'var(--risk-red)', color: risk === 'VERMELHO' ? '#fff' : 'var(--risk-red)' }}
                      >
                        Emergência (Vermelho)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRisk('AMARELO')}
                        className={`btn-secondary ${risk === 'AMARELO' ? 'risk-active-yellow' : ''}`}
                        style={{ flex: 1, padding: '12px', borderColor: 'var(--risk-yellow)', color: risk === 'AMARELO' ? '#fff' : 'var(--risk-yellow)' }}
                      >
                        Urgência (Amarelo)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRisk('VERDE')}
                        className={`btn-secondary ${risk === 'VERDE' ? 'risk-active-green' : ''}`}
                        style={{ flex: 1, padding: '12px', borderColor: 'var(--risk-green)', color: risk === 'VERDE' ? '#fff' : 'var(--risk-green)' }}
                      >
                        Pouco Urgente (Verde)
                      </button>
                    </div>
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Queixa Principal</label>
                    <textarea
                      className="input-glass"
                      rows={3}
                      style={{ resize: 'none' }}
                      value={complaint}
                      onChange={(e) => setComplaint(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Pressão Arterial</label>
                    <input type="text" className="input-glass" placeholder="e.g. 120/80" value={bp} onChange={(e) => setBp(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Temperatura (°C)</label>
                    <input type="number" step="0.1" className="input-glass" placeholder="e.g. 36.5" value={temp} onChange={(e) => setTemp(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Frequência Cardíaca (BPM)</label>
                    <input type="number" className="input-glass" placeholder="e.g. 80" value={hr} onChange={(e) => setHr(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Saturação de O2 (%)</label>
                    <input type="number" className="input-glass" placeholder="e.g. 98" value={ox} onChange={(e) => setOx(e.target.value)} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancelar</button>
                <button type="submit" className="btn-primary">Adicionar à Fila</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Styles inside component */}
      <style jsx>{`
        .active-filter {
          background-color: var(--primary) !important;
          color: #fff !important;
          border-color: var(--primary) !important;
        }
        .table-row:hover {
          background-color: rgba(255, 255, 255, 0.02);
        }
        .status-dot.status-waiting { color: #f59e0b; }
        .status-dot.status-active { color: #10b981; }
        .status-dot.status-finished { color: #6366f1; }
        .status-dot.status-cancelled { color: #64748b; }

        .risk-active-red { background-color: var(--risk-red) !important; color: #fff !important; }
        .risk-active-yellow { background-color: var(--risk-yellow) !important; color: #fff !important; }
        .risk-active-green { background-color: var(--risk-green) !important; color: #fff !important; }
        
        .patient-search-item:hover {
          background-color: rgba(255, 255, 255, 0.03);
        }
      `}</style>
    </Layout>
  );
}
