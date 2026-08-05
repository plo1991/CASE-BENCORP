'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import JitsiVideo from '@/components/JitsiVideo';
import { api, Consultation } from '@/utils/api';

export default function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = use(params);

  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Form states - Triage
  const [risk, setRisk] = useState<'VERDE' | 'AMARELO' | 'VERMELHO'>('VERDE');
  const [complaint, setComplaint] = useState('');
  const [bp, setBp] = useState('');
  const [temp, setTemp] = useState('');
  const [hr, setHr] = useState('');
  const [ox, setOx] = useState('');

  // Form states - Medical Record
  const [summary, setSummary] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [prescription, setPrescription] = useState('');
  const [isRecordSaved, setIsRecordSaved] = useState(false);

  // Patient link state
  const [patientToken, setPatientToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const fetchConsultation = async () => {
    try {
      const data = await api.get(`/consultations/${id}`);
      setConsultation(data);
      
      // Seed forms with current consultation data
      setRisk(data.riskClassification);
      setComplaint(data.complaint || '');
      setBp(data.bloodPressure || '');
      setTemp(data.temperature ? data.temperature.toString() : '');
      setHr(data.heartRate ? data.heartRate.toString() : '');
      setOx(data.oxygenSaturation ? data.oxygenSaturation.toString() : '');

      if (data.patientToken) {
        setPatientToken(data.patientToken);
        setTokenExpiresAt(data.patientTokenExpiresAt);
      }

      // Check if medical record is already saved for this consultation
      if (data.medicalRecord) {
        setSummary(data.medicalRecord.summary);
        setDiagnosis(data.medicalRecord.diagnosis);
        setPrescription(data.medicalRecord.prescription || '');
        setIsRecordSaved(true);
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar detalhes da sala');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const userData = localStorage.getItem('bencorp_user');
    if (userData) {
      const u = JSON.parse(userData);
      setCurrentUser(u);
      if (u.role === 'ADMIN') {
        alert('Administradores não têm acesso às salas clínicas de teleatendimento.');
        router.push('/dashboard');
        return;
      }
    } else {
      router.push('/login');
      return;
    }

    fetchConsultation();
  }, [id, router]);

  // Action: Nurse refers to doctor
  const handleReferToDoctor = async () => {
    if (!complaint) {
      alert('Preencha a queixa principal.');
      return;
    }
    try {
      await api.post(`/consultations/${id}/refer`, {
        riskClassification: risk,
        complaint,
        bloodPressure: bp || undefined,
        temperature: temp ? parseFloat(temp) : undefined,
        heartRate: hr ? parseInt(hr, 10) : undefined,
        oxygenSaturation: ox ? parseInt(ox, 10) : undefined,
      });
      alert('Paciente encaminhado para a fila médica.');
      router.push('/dashboard');
    } catch (err: any) {
      alert(err.message || 'Erro ao encaminhar paciente');
    }
  };

  // Action: Save Medical Record
  const handleSaveMedicalRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary || !diagnosis) {
      alert('Resumo clínico e Diagnóstico são obrigatórios.');
      return;
    }
    try {
      await api.post('/medical-records', {
        consultationId: id,
        summary,
        diagnosis,
        prescription: prescription || undefined,
      });
      setIsRecordSaved(true);
      alert('Prontuário clínico salvo com sucesso.');
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar prontuário');
    }
  };

  // Action: Finish consultation
  const handleFinishConsultation = async () => {
    // If user is a Doctor, enforce saving the medical record first
    if (currentUser?.role === 'MEDICO' && !isRecordSaved) {
      alert('Você precisa preencher e SALVAR o prontuário do paciente antes de finalizar o atendimento.');
      return;
    }

    try {
      await api.post(`/consultations/${id}/finish`);
      alert('Atendimento finalizado com sucesso.');
      router.push('/dashboard');
    } catch (err: any) {
      alert(err.message || 'Erro ao finalizar atendimento');
    }
  };

  // Action: Cancel consultation (only if not finalized)
  const handleCancelConsultation = async () => {
    if (confirm('Tem certeza que deseja cancelar este atendimento? O paciente será removido.')) {
      try {
        await api.post(`/consultations/${id}/cancel`);
        router.push('/dashboard');
      } catch (err: any) {
        alert(err.message || 'Erro ao cancelar atendimento');
      }
    }
  };

  // Action: Renew Patient room token (extends Jitsi and patient link TTL)
  const handleRenewToken = async () => {
    try {
      const data = await api.post(`/consultations/${id}/renew-token`);
      setPatientToken(data.patientToken);
      setTokenExpiresAt(data.expiresAt);
      alert('Token de acesso do paciente renovado por mais 15 minutos.');
    } catch (err: any) {
      alert(err.message || 'Erro ao renovar token');
    }
  };

  const getPatientLink = () => {
    if (!patientToken) return '';
    return `${window.location.origin}/patient/room?token=${patientToken}`;
  };

  const copyPatientLink = () => {
    navigator.clipboard.writeText(getPatientLink());
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#6366f1' }}>
        <div className="pulse" style={{ fontSize: '18px', fontWeight: 'bold' }}>Conectando à sala clínica...</div>
      </div>
    );
  }

  if (error || !consultation) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#ef4444', flexDirection: 'column' }}>
        <h2>Erro de Acesso</h2>
        <p>{error || 'Atendimento indisponível.'}</p>
        <button className="btn-secondary" style={{ marginTop: '20px' }} onClick={() => router.push('/dashboard')}>Voltar ao Dashboard</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', height: '100vh', backgroundColor: '#090d16' }}>
      
      {/* Left: Video Area */}
      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', height: '100vh' }}>
        
        {/* Header bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pulse" style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--risk-green)' }}></span>
              <h2 style={{ fontSize: '20px', fontWeight: '700' }}>Chamada com {consultation.patient.name}</h2>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>ID do Atendimento: {consultation.id}</p>
          </div>
          <button className="btn-secondary" style={{ padding: '8px 16px', fontSize: '12px' }} onClick={() => router.push('/dashboard')}>
            Voltar
          </button>
        </div>

        {/* Video iframe box */}
        <div style={{ flex: 1 }}>
          <JitsiVideo roomName={consultation.roomName} participantName={currentUser?.name || 'Profissional'} />
        </div>

        {/* Patient Link / Token renew area */}
        <div className="glass" style={{ padding: '16px', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>Link de Acesso Único do Paciente</span>
            <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }} onClick={handleRenewToken}>
              Renovar Token (15min)
            </button>
          </div>
          {patientToken ? (
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                readOnly
                className="input-glass"
                style={{ fontSize: '12px', color: 'var(--text-muted)' }}
                value={getPatientLink()}
              />
              <button className="btn-primary" style={{ padding: '10px 16px', fontSize: '12px', whiteSpace: 'nowrap' }} onClick={copyPatientLink}>
                {linkCopied ? 'Copiado!' : 'Copiar Link'}
              </button>
            </div>
          ) : (
            <div style={{ fontSize: '13px', color: 'var(--risk-red)', fontWeight: '600' }}>Nenhum token ativo no momento. Renove para emitir.</div>
          )}
          {tokenExpiresAt && (
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Expirará em: {new Date(tokenExpiresAt).toLocaleTimeString('pt-BR')}</span>
          )}
        </div>
      </div>

      {/* Right: Clinical Forms Panel */}
      <div style={{ borderLeft: '1px solid var(--border-glass)', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', height: '100vh', overflowY: 'auto' }}>
        
        {/* Patient Info Card */}
        <div className="glass-card" style={{ padding: '16px', border: '1px solid var(--border-glass)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '12px', color: 'var(--primary)' }}>Prontuário de {consultation.patient.name}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
            <div><strong style={{ color: 'var(--text-secondary)' }}>CPF:</strong> {consultation.patient.cpf}</div>
            <div><strong style={{ color: 'var(--text-secondary)' }}>Nascimento:</strong> {new Date(consultation.patient.birthDate).toLocaleDateString('pt-BR')}</div>
            <div><strong style={{ color: 'var(--text-secondary)' }}>Telefone:</strong> {consultation.patient.phone}</div>
            <div><strong style={{ color: 'var(--text-secondary)' }}>E-mail:</strong> {consultation.patient.email}</div>
          </div>
        </div>

        {/* Form Container */}
        {currentUser?.role === 'ENFERMEIRO' ? (
          /* ENFERMEIRO - TRIAGEM FORM */
          <div className="glass-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: '700' }}>Formulário de Triagem</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Registre a queixa e os sinais vitais do paciente.</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Classificação de Risco</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setRisk('VERMELHO')}
                    className={`btn-secondary ${risk === 'VERMELHO' ? 'risk-active-red' : ''}`}
                    style={{ flex: 1, padding: '10px', fontSize: '12px', borderColor: 'var(--risk-red)', color: risk === 'VERMELHO' ? '#fff' : 'var(--risk-red)' }}
                  >
                    Emergência
                  </button>
                  <button
                    type="button"
                    onClick={() => setRisk('AMARELO')}
                    className={`btn-secondary ${risk === 'AMARELO' ? 'risk-active-yellow' : ''}`}
                    style={{ flex: 1, padding: '10px', fontSize: '12px', borderColor: 'var(--risk-yellow)', color: risk === 'AMARELO' ? '#fff' : 'var(--risk-yellow)' }}
                  >
                    Urgente
                  </button>
                  <button
                    type="button"
                    onClick={() => setRisk('VERDE')}
                    className={`btn-secondary ${risk === 'VERDE' ? 'risk-active-green' : ''}`}
                    style={{ flex: 1, padding: '10px', fontSize: '12px', borderColor: 'var(--risk-green)', color: risk === 'VERDE' ? '#fff' : 'var(--risk-green)' }}
                  >
                    Pouco Urgente
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Queixa Principal</label>
                <textarea
                  className="input-glass"
                  rows={4}
                  style={{ resize: 'none' }}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Pressão Arterial</label>
                  <input type="text" className="input-glass" placeholder="120/80" value={bp} onChange={(e) => setBp(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Temperatura (°C)</label>
                  <input type="number" step="0.1" className="input-glass" placeholder="36.5" value={temp} onChange={(e) => setTemp(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Freq. Cardíaca (BPM)</label>
                  <input type="number" className="input-glass" placeholder="80" value={hr} onChange={(e) => setHr(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Saturação O2 (%)</label>
                  <input type="number" className="input-glass" placeholder="98" value={ox} onChange={(e) => setOx(e.target.value)} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: 'auto' }}>
              <button className="btn-primary" onClick={handleReferToDoctor}>
                Encaminhar para Médico
              </button>
              <button className="btn-secondary" style={{ color: 'var(--risk-red)', borderColor: 'rgba(239,68,68,0.2)' }} onClick={handleCancelConsultation}>
                Cancelar Atendimento
              </button>
            </div>
          </div>
        ) : (
          /* MEDICO - FULL MEDICAL RECORD */
          <div className="glass-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: '700' }}>Registro Clínico</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Preencha as informações da consulta médica.</p>
            </div>

            {/* Read-Only Triage Info */}
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: '700', fontSize: '12px', color: 'var(--primary)', textTransform: 'uppercase' }}>Informações de Triagem</div>
              <div><strong style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Queixa:</strong> <span style={{ fontSize: '13px' }}>{consultation.complaint}</span></div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', fontSize: '11px', marginTop: '6px' }}>
                <div><strong>PA:</strong> {consultation.bloodPressure || '-'}</div>
                <div><strong>Temp:</strong> {consultation.temperature ? `${consultation.temperature}°C` : '-'}</div>
                <div><strong>FC:</strong> {consultation.heartRate ? `${consultation.heartRate} bpm` : '-'}</div>
                <div><strong>SatO2:</strong> {consultation.oxygenSaturation ? `${consultation.oxygenSaturation}%` : '-'}</div>
              </div>
            </div>

            <form onSubmit={handleSaveMedicalRecord} style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Resumo Clínico / Exame Físico</label>
                <textarea
                  className="input-glass"
                  rows={4}
                  style={{ resize: 'none' }}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  disabled={isRecordSaved}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Diagnóstico (CID-10 / Hipótese Diagnóstica)</label>
                <input
                  type="text"
                  className="input-glass"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  disabled={isRecordSaved}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px', fontWeight: '600' }}>Prescrição Médica (Opcional)</label>
                <textarea
                  className="input-glass"
                  rows={3}
                  style={{ resize: 'none' }}
                  value={prescription}
                  onChange={(e) => setPrescription(e.target.value)}
                  disabled={isRecordSaved}
                />
              </div>

              {!isRecordSaved ? (
                <button type="submit" className="btn-primary" style={{ marginTop: '10px' }}>
                  Salvar Prontuário Clínico
                </button>
              ) : (
                <div className="badge-green" style={{ textTransform: 'none', padding: '10px', fontSize: '13px', display: 'flex', justifyContent: 'center', gap: '6px' }}>
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  Prontuário Registrado
                </div>
              )}
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-glass)', paddingTop: '20px' }}>
              <button
                className="btn-primary"
                style={{ backgroundColor: 'var(--secondary)' }}
                onClick={handleFinishConsultation}
              >
                Finalizar Atendimento
              </button>
              <button className="btn-secondary" style={{ color: 'var(--risk-red)', borderColor: 'rgba(239,68,68,0.2)' }} onClick={handleCancelConsultation}>
                Cancelar Atendimento
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Internal Custom Styles */}
      <style jsx>{`
        .risk-active-red { background-color: var(--risk-red) !important; color: #fff !important; }
        .risk-active-yellow { background-color: var(--risk-yellow) !important; color: #fff !important; }
        .risk-active-green { background-color: var(--risk-green) !important; color: #fff !important; }
      `}</style>
    </div>
  );
}
