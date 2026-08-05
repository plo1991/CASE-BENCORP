'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import JitsiVideo from '@/components/JitsiVideo';
import { api } from '@/utils/api';

function PatientRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roomDetails, setRoomDetails] = useState<{ roomName: string; patientName: string; consultationId: string } | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Token de acesso ausente ou inválido.');
      setLoading(false);
      return;
    }

    const verifyAccess = async () => {
      try {
        const details = await api.get('/consultations/patient-access', { token });
        setRoomDetails(details);
      } catch (err: any) {
        setError(err.message || 'Link expirado ou inválido.');
      } finally {
        setLoading(false);
      }
    };

    verifyAccess();

    // Check status periodically (every 10 seconds) to detect if doctor finalized the meeting
    const interval = setInterval(async () => {
      try {
        await api.get('/consultations/patient-access', { token });
      } catch (err: any) {
        // If it fails (e.g. 403 or 404 because doctor finished and invalidated token)
        clearInterval(interval);
        setRoomDetails(null);
        setError('A consulta foi finalizada pelo profissional de saúde.');
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [token]);

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#6366f1' }}>
        <div className="pulse" style={{ fontSize: '18px', fontWeight: 'bold' }}>Conectando à consulta...</div>
      </div>
    );
  }

  if (error || !roomDetails) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#ef4444', flexDirection: 'column', padding: '24px', textAlign: 'center' }}>
        <div className="glass-card" style={{ maxWidth: '480px', padding: '40px' }}>
          <svg width="64" height="64" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" style={{ color: 'var(--risk-red)', margin: '0 auto 24px auto' }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
          <h2 style={{ fontSize: '22px', fontWeight: '800', color: '#fff', marginBottom: '12px' }}>Acesso Negado ou Expirado</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.6' }}>
            {error || 'Esta sala de teleatendimento não está mais ativa.'}
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '16px' }}>
            Se você ainda precisa de atendimento, por favor, entre em contato com o suporte ou aguarde um novo link do seu profissional de saúde.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: '#090d16', padding: '24px' }}>
      {/* Header bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="pulse" style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--secondary)' }}></span>
            <h2 style={{ fontSize: '20px', fontWeight: '800' }}>Consulta Virtual BenCorp</h2>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Paciente: {roomDetails.patientName}</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <span className="badge badge-green" style={{ alignSelf: 'center', padding: '6px 12px' }}>Sala Ativa</span>
        </div>
      </div>

      {/* Video Call Wrapper */}
      <div style={{ flex: 1 }}>
        <JitsiVideo roomName={roomDetails.roomName} participantName={roomDetails.patientName} />
      </div>
    </div>
  );
}

export default function PatientRoomPage() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#090d16', color: '#6366f1' }}>
        <div className="pulse" style={{ fontSize: '18px', fontWeight: 'bold' }}>Carregando sala de teleconsulta...</div>
      </div>
    }>
      <PatientRoomContent />
    </Suspense>
  );
}
