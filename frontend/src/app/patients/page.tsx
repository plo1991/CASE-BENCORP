'use client';

import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Layout from '@/components/Layout';
import { api, Patient, Consultation, MedicalRecord, MedicalRecordAddendum } from '@/utils/api';

const maskCPF = (value: string) => {
  return value
    .replace(/\D/g, '')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    .slice(0, 14);
};

const formatSearchInput = (val: string) => {
  const trimmed = val.trimStart();
  if (trimmed.length > 0 && /^\d/.test(trimmed)) {
    return maskCPF(val);
  }
  return val;
};

function PatientsContent() {
  const searchParams = useSearchParams();
  const cpfParam = searchParams.get('cpf');

  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // New Addendum state
  const [activeRecordIdForAddendum, setActiveRecordIdForAddendum] = useState<string | null>(null);
  const [addendumContent, setAddendumContent] = useState('');
  const [submittingAddendum, setSubmittingAddendum] = useState(false);

  const fetchPatients = useCallback(async (query = '') => {
    try {
      const data = await api.get('/patients', { search: query });
      setPatients(data);
      if (cpfParam && data.length > 0) {
        // If CPF param is provided, select that patient
        const match = data.find((p: Patient) => p.cpf === cpfParam);
        if (match) {
          handleSelectPatient(match.id);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar lista de pacientes');
    } finally {
      setLoading(false);
    }
  }, [cpfParam]);

  useEffect(() => {
    const userData = localStorage.getItem('bencorp_user');
    if (userData) {
      setCurrentUser(JSON.parse(userData));
    }
    fetchPatients(search);
  }, [fetchPatients, search]);

  const handleSelectPatient = async (id: string) => {
    try {
      const data = await api.get(`/patients/${id}`);
      setSelectedPatient(data);
      setActiveRecordIdForAddendum(null);
    } catch (err: any) {
      alert(err.message || 'Erro ao carregar prontuário clínico.');
    }
  };

  const handleAddAddendumSubmit = async (e: React.FormEvent, recordId: string) => {
    e.preventDefault();
    if (!addendumContent) return;

    setSubmittingAddendum(true);
    try {
      const newAddendum = await api.post(`/medical-records/${recordId}/addenda`, {
        content: addendumContent,
      });

      // Update local state by injecting new addendum
      setSelectedPatient((prev: any) => {
        if (!prev) return prev;
        const updatedConsultations = prev.consultations.map((c: any) => {
          if (c.medicalRecord && c.medicalRecord.id === recordId) {
            return {
              ...c,
              medicalRecord: {
                ...c.medicalRecord,
                addenda: [...c.medicalRecord.addenda, newAddendum],
              },
            };
          }
          return c;
        });
        return {
          ...prev,
          consultations: updatedConsultations,
        };
      });

      setAddendumContent('');
      setActiveRecordIdForAddendum(null);
      alert('Adendo adicionado com sucesso!');
    } catch (err: any) {
      alert(err.message || 'Erro ao registrar adendo.');
    } finally {
      setSubmittingAddendum(false);
    }
  };

  return (
    <Layout>
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '30px', minHeight: '80vh' }}>
        
        {/* Left: Patient List sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h2 style={{ fontSize: '24px', fontWeight: '800' }}>Pacientes</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Pesquise por nome ou CPF.</p>
          </div>

          <div style={{ position: 'relative' }}>
            <input
              type="text"
              className="input-glass"
              placeholder="Buscar por nome/CPF..."
              value={search}
              onChange={(e) => setSearch(formatSearchInput(e.target.value))}
            />
          </div>

          <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', maxHeight: '60vh', display: 'flex', flexDirection: 'column' }}>
            {loading ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>Carregando...</div>
            ) : patients.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>Nenhum paciente cadastrado.</div>
            ) : (
              patients.map((p) => {
                const isSelected = selectedPatient?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPatient(p.id)}
                    style={{
                      padding: '16px',
                      borderBottom: '1px solid var(--border-glass)',
                      cursor: 'pointer',
                      backgroundColor: isSelected ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                      borderColor: isSelected ? 'rgba(99, 102, 241, 0.3)' : 'var(--border-glass)',
                      transition: 'var(--transition)'
                    }}
                    className="patient-list-item"
                  >
                    <div style={{ fontWeight: '700', color: isSelected ? '#fff' : 'inherit' }}>{p.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>CPF: {p.cpf}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Patient Details / Clinical History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {selectedPatient ? (
            <>
              {/* Profile Card */}
              <div className="glass-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
                  <div>
                    <h2 style={{ fontSize: '24px', fontWeight: '800' }}>{selectedPatient.name}</h2>
                    <p style={{ color: 'var(--text-secondary)' }}>Ficha Cadastral e Prontuário</p>
                  </div>
                  <span className="badge badge-green" style={{ fontSize: '10px' }}>CPF: {selectedPatient.cpf}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', fontSize: '14px', borderTop: '1px solid var(--border-glass)', paddingTop: '20px' }}>
                  <div><strong style={{ color: 'var(--text-secondary)' }}>Data de Nascimento:</strong> {new Date(selectedPatient.birthDate).toLocaleDateString('pt-BR')}</div>
                  <div><strong style={{ color: 'var(--text-secondary)' }}>Telefone:</strong> {selectedPatient.phone}</div>
                  <div><strong style={{ color: 'var(--text-secondary)' }}>E-mail:</strong> {selectedPatient.email}</div>
                  <div><strong style={{ color: 'var(--text-secondary)' }}>Cadastrado em:</strong> {new Date(selectedPatient.createdAt).toLocaleDateString('pt-BR')}</div>
                </div>
              </div>

              {/* Clinical History */}
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '16px', color: 'var(--primary)' }}>Histórico Clínico e Consultas</h3>
                
                {currentUser?.role === 'ADMIN' ? (
                  <div className="glass-card" style={{ padding: '24px', textAlign: 'center', borderColor: 'var(--risk-yellow)' }}>
                    <svg width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ color: 'var(--risk-yellow)', margin: '0 auto 12px auto' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <h4 style={{ fontWeight: '700' }}>Dados Clínicos Restritos</h4>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px' }}>Conforme as diretrizes de segurança, administradores não possuem autorização para visualizar prontuários médicos.</p>
                  </div>
                ) : !selectedPatient.consultations || selectedPatient.consultations.length === 0 ? (
                  <div className="glass-card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>Nenhuma consulta clínica anterior.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {selectedPatient.consultations.map((c: Consultation) => (
                      <div key={c.id} className="glass-card" style={{ padding: '24px', borderLeft: `4px solid ${c.riskClassification === 'VERMELHO' ? 'var(--risk-red)' : c.riskClassification === 'AMARELO' ? 'var(--risk-yellow)' : 'var(--risk-green)'}` }}>
                        
                        {/* Consultation Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '12px' }}>
                          <div>
                            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Consulta em {new Date(c.queueEntryTime).toLocaleDateString('pt-BR')} às {new Date(c.queueEntryTime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                            <div style={{ fontSize: '14px', fontWeight: '700', marginTop: '4px' }}>Profissional: {c.professional?.name || 'Não assinalado'} ({c.professional?.role})</div>
                          </div>
                          <span className={`badge ${c.status === 'FINALIZADO' ? 'badge-green' : 'badge-yellow'}`}>{c.status}</span>
                        </div>

                        {/* Vital Signs / Triage */}
                        <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(255,255,255,0.01)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
                          <span style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: '700', textTransform: 'uppercase' }}>Triagem de Enfermagem</span>
                          <p style={{ fontSize: '13px' }}><strong style={{ color: 'var(--text-secondary)' }}>Queixa principal:</strong> {c.complaint}</p>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', fontSize: '11px', marginTop: '4px' }}>
                            <div><strong>Pressão:</strong> {c.bloodPressure || '-'}</div>
                            <div><strong>Temp:</strong> {c.temperature ? `${c.temperature}°C` : '-'}</div>
                            <div><strong>FC:</strong> {c.heartRate ? `${c.heartRate} bpm` : '-'}</div>
                            <div><strong>SatO2:</strong> {c.oxygenSaturation ? `${c.oxygenSaturation}%` : '-'}</div>
                          </div>
                        </div>

                        {/* Medical Record */}
                        {c.medicalRecord ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: '12px', color: 'var(--secondary)', fontWeight: '700', textTransform: 'uppercase' }}>Diagnóstico e Evolução Médica (Imutável)</span>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Assinado por {c.medicalRecord.author.name}</span>
                            </div>
                            <p style={{ fontSize: '13px' }}><strong style={{ color: 'var(--text-secondary)' }}>Resumo Clínico:</strong> {c.medicalRecord.summary}</p>
                            <p style={{ fontSize: '13px' }}><strong style={{ color: 'var(--text-secondary)' }}>Diagnóstico (CID):</strong> {c.medicalRecord.diagnosis}</p>
                            {c.medicalRecord.prescription && (
                              <div style={{ marginTop: '6px', padding: '10px', background: 'rgba(16, 185, 129, 0.05)', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.1)', fontSize: '13px' }}>
                                <strong style={{ color: '#34d399' }}>Prescrição:</strong>
                                <pre style={{ fontFamily: 'inherit', margin: '4px 0 0 0', whiteSpace: 'pre-wrap' }}>{c.medicalRecord.prescription}</pre>
                              </div>
                            )}

                            {/* Addenda List */}
                            {c.medicalRecord.addenda && c.medicalRecord.addenda.length > 0 && (
                              <div style={{ marginTop: '16px', borderTop: '1px dotted var(--border-glass)', paddingTop: '12px' }}>
                                <span style={{ fontSize: '12px', color: 'var(--risk-yellow)', fontWeight: '700', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>Adendos / Retificações ao Prontuário</span>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {c.medicalRecord.addenda.map((addendum: MedicalRecordAddendum) => (
                                    <div key={addendum.id} style={{ background: 'rgba(245, 158, 11, 0.03)', border: '1px solid rgba(245,158,11,0.1)', borderRadius: '6px', padding: '10px', fontSize: '12px' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                        <span>Autor: {addendum.author.name} ({addendum.author.role})</span>
                                        <span>{new Date(addendum.createdAt).toLocaleString('pt-BR')}</span>
                                      </div>
                                      <p style={{ color: 'var(--text-primary)', fontStyle: 'italic' }}>&quot;{addendum.content}&quot;</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Add Addendum Action */}
                            {activeRecordIdForAddendum === c.medicalRecord.id ? (
                              <form onSubmit={(e) => handleAddAddendumSubmit(e, c.medicalRecord!.id)} style={{ marginTop: '16px', borderTop: '1px solid var(--border-glass)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>Descreva a retificação ou adendo:</label>
                                <textarea
                                  className="input-glass"
                                  rows={2}
                                  value={addendumContent}
                                  onChange={(e) => setAddendumContent(e.target.value)}
                                  placeholder="Digite observações de correção..."
                                  required
                                  disabled={submittingAddendum}
                                />
                                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                  <button type="button" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => setActiveRecordIdForAddendum(null)}>Cancelar</button>
                                  <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} disabled={submittingAddendum}>
                                    {submittingAddendum ? 'Salvando...' : 'Salvar Adendo'}
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                                <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: '11px', color: 'var(--risk-yellow)', borderColor: 'rgba(245,158,11,0.2)' }} onClick={() => setActiveRecordIdForAddendum(c.medicalRecord!.id)}>
                                  + Inserir Adendo / Retificação
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontStyle: 'italic' }}>Esta consulta não possui prontuário clínico associado.</div>
                        )}

                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: '400px', color: 'var(--text-secondary)' }}>
              Selecione um paciente na lista para visualizar seu prontuário clínico.
            </div>
          )}
        </div>

      </div>

      <style jsx>{`
        .patient-list-item:hover {
          background-color: rgba(255, 255, 255, 0.02);
        }
      `}</style>
    </Layout>
  );
}

export default function PatientsPage() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#6366f1' }}>
        <div className="pulse" style={{ fontSize: '18px', fontWeight: 'bold' }}>Carregando dados dos pacientes...</div>
      </div>
    }>
      <PatientsContent />
    </Suspense>
  );
}
