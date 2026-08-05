'use client';

import React, { useEffect, useRef, useState } from 'react';

interface JitsiVideoProps {
  roomName: string;
  participantName: string;
}

export default function JitsiVideo({ roomName, participantName }: JitsiVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    // 1. Check if script is already loaded
    if (window.JitsiMeetExternalAPI) {
      setLoaded(true);
      return;
    }

    // 2. Load Jitsi script dynamically
    const script = document.createElement('script');
    script.src = 'https://meet.jit.si/external_api.js';
    script.async = true;
    script.onload = () => setLoaded(true);
    script.onerror = () => setError(true);
    document.body.appendChild(script);

    return () => {
      // Clean up script if desired, though usually keeping it is fine
    };
  }, []);

  useEffect(() => {
    if (!loaded || !containerRef.current) return;

    let apiInstance: any = null;

    try {
      apiInstance = new window.JitsiMeetExternalAPI('meet.jit.si', {
        roomName,
        parentNode: containerRef.current,
        width: '100%',
        height: '100%',
        userInfo: {
          displayName: participantName,
        },
        configOverwrite: {
          startWithAudioMuted: false,
          startWithVideoMuted: false,
          disableDeepLinking: true,
          prejoinPageEnabled: false, // Skip prejoin page for seamless entry
        },
        interfaceConfigOverwrite: {
          TOOLBAR_BUTTONS: [
            'microphone', 'camera', 'closedcaptions', 'desktop', 'embedmeeting', 'fullscreen',
            'fodeviceselection', 'hangup', 'profile', 'chat', 'recording',
            'livestreaming', 'etherpad', 'sharedvideo', 'settings', 'raisehand',
            'videoquality', 'filmstrip', 'invite', 'feedback', 'stats', 'shortcuts',
            'tileview', 'videobackgroundblur', 'download', 'help', 'mute-everyone',
            'security'
          ],
        }
      });
    } catch (e) {
      console.error('Failed to initialize Jitsi:', e);
      setError(true);
    }

    return () => {
      if (apiInstance) {
        apiInstance.dispose();
      }
    };
  }, [loaded, roomName, participantName]);

  if (error) {
    return (
      <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b', borderRadius: 'var(--radius-lg)', color: '#ef4444', padding: '20px', textAlign: 'center' }}>
        <div>
          <svg width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" style={{ margin: '0 auto 16px auto' }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h3>Erro ao carregar videochamada</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '8px' }}>Por favor, verifique sua conexão ou tente novamente mais tarde.</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', borderRadius: 'var(--radius-lg)', background: '#090d16', border: '1px solid var(--border-glass)' }}>
      {!loaded && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', zIndex: 10 }}>
          <div className="pulse" style={{ fontWeight: '600' }}>Iniciando câmera e conexões...</div>
        </div>
      )}
      <div id="jitsi-container" ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

// Global declaration for Jitsi
declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}
