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

export interface OverviewStats {
  projectsTracked: number;
  complaintsResolved: number;
  complaintsTotal: number;
  resolutionRate: number;
  activeServices: number;
  aiInteractions: number;
  applicationsSubmitted: number;
}

export interface MapPin {
  id: number;
  name: string;
  department: string;
  status: 'On Track' | 'Delayed' | 'Critical' | 'Completed';
  budget_m: number;
  spent_m: number;
  progress_pct: number;
  latitude: number;
  longitude: number;
  zone: string;
}

export interface ProjectItem extends MapPin {
  expected_end: string;
  summary: string;
  contractor: string;
  updated_at: string;
  proof_count: number;
}

export interface ProjectAlert {
  id: string;
  projectId: number;
  title: string;
  message: string;
  severity: 'critical' | 'high' | 'medium';
}

export interface BudgetPoint {
  month: string;
  allocated: number;
  spent: number;
}

export interface ProjectMilestone {
  id: number;
  milestone_name: string;
  completion_pct: number;
  status: string;
  recorded_at: string;
}

export interface ProofDocument {
  id: number;
  project_id: number;
  title: string;
  note: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by: string;
  fileUrl: string;
}

export interface GovernmentService {
  id: number;
  slug: string;
  name: string;
  category: string;
  description: string;
  estimated_time: string;
  fee_amount: number;
  department: string;
  required_documents: string[];
  eligibility_rules: {
    summary: string;
    criteria: string[];
  };
}

export interface ApplicationStep {
  step: number;
  title: string;
  state: 'Done' | 'Active' | 'Pending' | 'Rejected';
  detail: string;
}

export interface TrackedApplication {
  id?: number;
  ref_code: string;
  service_name: string;
  department?: string;
  estimated_time?: string;
  status: string;
  step_index: number;
  assigned_officer: string;
  zone: string;
  submitted_at: string;
  updated_at: string;
  applicant_name?: string;
  steps: ApplicationStep[];
}

export interface ServiceToken {
  id: number;
  token_code: string;
  department: string;
  service_name: string;
  counter_number: string;
  estimated_wait_mins: number;
  status: string;
  created_at: string;
}

export interface ComplaintItem {
  id: number;
  ref_code: string;
  category: string;
  zone: string;
  location: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: string;
  resolution_note: string | null;
  filed_at: string;
  resolved_at: string | null;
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

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  language: string;
  toolsUsed?: string[];
  pendingAction?: PendingAssistantAction | null;
  created_at: string;
}

export interface ChatConversation {
  id: number;
  title: string;
  language: string;
  created_at: string;
  updated_at: string;
}

export interface AiPrediction {
  id: number;
  title: string;
  category: string;
  zone: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  probability_pct: number;
  timeframe: string;
  recommendation: string;
  status: string;
  created_at: string;
}

export interface IntelligencePayload {
  kpis: {
    activeDataSources: number;
    predictionsMade: number;
    problemHotspots: number;
    insightsGenerated: number;
    totalComplaints: number;
    resolutionEfficiency: number;
    delayedProjectsCount: number;
  };
  predictions: AiPrediction[];
  complaintTrends: Array<{ month: string; filed: number; resolved: number }>;
  issueCategories: Array<{ name: string; value: number }>;
  resourceAllocation: Array<{ sector: string; current: number; predictedNeed: number; aiRecommended: number }>;
  heatmap: Array<{ zone: string; issues: number; unresolved: number; riskLevel: 'Low' | 'Medium' | 'High' | 'Critical' }>;
  decisionSummary: {
    highPriorityActions: string[];
    budgetOptimization: string[];
    predictedOutcomes: string[];
  };
}
