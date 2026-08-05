const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'ENFERMEIRO' | 'MEDICO';
}

export interface Patient {
  id: string;
  name: string;
  cpf: string;
  phone: string;
  email: string;
  birthDate: string;
}

export interface MedicalRecordAddendum {
  id: string;
  content: string;
  createdAt: string;
  author: {
    name: string;
    role: string;
  };
}

export interface MedicalRecord {
  id: string;
  consultationId: string;
  patientId: string;
  summary: string;
  diagnosis: string;
  prescription?: string;
  createdAt: string;
  updatedAt: string;
  author: {
    name: string;
    role: string;
  };
  addenda: MedicalRecordAddendum[];
}

export interface Consultation {
  id: string;
  patientId: string;
  patient: Patient;
  professionalId?: string;
  professional?: {
    id: string;
    name: string;
    role: string;
  };
  status: 'AGUARDANDO' | 'EM_ANDAMENTO' | 'FINALIZADO' | 'CANCELADO';
  riskClassification: 'VERDE' | 'AMARELO' | 'VERMELHO';
  complaint: string;
  bloodPressure?: string;
  temperature?: number;
  heartRate?: number;
  oxygenSaturation?: number;
  queueEntryTime: string;
  startTime?: string;
  endTime?: string;
  roomName: string;
  patientToken?: string;
  patientTokenExpiresAt?: string;
  doctorReferral: boolean;
  medicalRecord?: MedicalRecord;
}

export interface AuditLog {
  id: string;
  userId?: string;
  userName?: string;
  patientId?: string;
  action: string;
  endpoint: string;
  ipAddress?: string;
  details?: string;
  timestamp: string;
  user?: {
    name: string;
    email: string;
    role: string;
  };
}

class ApiService {
  private getHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('bencorp_token') : null;
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private async handleResponse(res: Response) {
    if (res.status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('bencorp_token');
        localStorage.removeItem('bencorp_user');
        // Avoid infinite redirects on login page
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login';
        }
      }
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Sessão expirada. Faça login novamente.');
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const error = new Error(errData.message || 'Erro na requisição');
      (error as any).statusCode = res.status;
      throw error;
    }

    return res.json();
  }

  async get<T = any>(endpoint: string, params?: Record<string, string>): Promise<T> {
    let url = `${BASE_URL}${endpoint}`;
    if (params) {
      const query = new URLSearchParams(params).toString();
      url += `?${query}`;
    }
    const res = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    return this.handleResponse(res);
  }

  async post<T = any>(endpoint: string, body?: any): Promise<T> {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    return this.handleResponse(res);
  }

  async patch<T = any>(endpoint: string, body?: any): Promise<T> {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse(res);
  }

  async delete<T = any>(endpoint: string): Promise<T> {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse(res);
  }
}

export const api = new ApiService();
