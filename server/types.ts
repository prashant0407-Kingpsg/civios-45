export type UserRole = 'citizen' | 'officer' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  zone: string;
  created_at: string;
}

export interface ServiceRecord {
  id: number;
  slug: string;
  name: string;
  category: string;
  description: string;
  estimated_time: string;
  fee_amount: number;
  required_documents_json: string;
  eligibility_rules_json: string;
  department: string;
  active: number;
}

export interface ProjectRecord {
  id: number;
  name: string;
  department: string;
  status: string;
  budget_m: number;
  spent_m: number;
  progress_pct: number;
  expected_end: string;
  latitude: number;
  longitude: number;
  zone: string;
  summary: string;
  contractor: string;
  updated_at: string;
}

export interface PendingComplaintDraft {
  type: 'complaint_confirmation';
  category: string;
  zone: string;
  location: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface PendingApplicationDraft {
  type: 'application_guidance';
  service_slug: string;
  service_name: string;
  required_documents: string[];
  estimated_time: string;
  fee_amount: number;
}

export type PendingAssistantAction = PendingComplaintDraft | PendingApplicationDraft;
