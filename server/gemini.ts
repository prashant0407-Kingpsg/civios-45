import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';
import type { AuthUser, PendingAssistantAction, ServiceRecord } from './types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const CIVIC_TOOLS = [
  {
    type: 'function' as const,
    name: 'list_government_services',
    description: 'List all verified government services available in CivicOS with estimated processing time, department, and fees.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Optional category filter such as Civil Registration, Revenue Services, Utilities, Commerce, Food & Civil Supplies, or Social Welfare.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'get_service_details',
    description: 'Retrieve verified required documents, eligibility rules, fees, and steps for a specific government service.',
    parameters: {
      type: 'object',
      properties: {
        service_query: {
          type: 'string',
          description: 'Service name or slug, e.g., birth-certificate, income-certificate, caste-certificate, death-certificate, residence-certificate, property-tax, water-connection, business-license, ration-card, marriage-certificate.',
        },
      },
      required: ['service_query'],
    },
  },
  {
    type: 'function' as const,
    name: 'check_eligibility',
    description: 'Evaluate citizen eligibility for a verified CivicOS service based on verified service rules.',
    parameters: {
      type: 'object',
      properties: {
        service_query: { type: 'string', description: 'Service slug or name.' },
        applicant_age: { type: 'number', description: 'Age of the primary applicant if provided.' },
        resides_in_jurisdiction: { type: 'boolean', description: 'Whether the applicant lives inside the municipal jurisdiction.' },
        notes: { type: 'string', description: 'Additional details provided by the citizen.' },
      },
      required: ['service_query'],
    },
  },
  {
    type: 'function' as const,
    name: 'track_application_by_code',
    description: 'Look up the verified live status of a citizen application by its tracking reference code (for example CIV-2026-1001). Never invent statuses.',
    parameters: {
      type: 'object',
      properties: {
        ref_code: { type: 'string', description: 'Tracking code like CIV-2026-1001' },
      },
      required: ['ref_code'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_my_applications',
    description: 'Retrieve all applications submitted by the currently authenticated citizen. Requires sign-in.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'get_transparency_projects',
    description: 'Retrieve verified government infrastructure projects, budgets, spending, progress percentages, and status from the transparency database.',
    parameters: {
      type: 'object',
      properties: {
        department: { type: 'string', description: 'Optional department name.' },
        status: { type: 'string', description: 'Optional status filter: On Track, Delayed, Critical, Completed.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'prepare_complaint_draft',
    description: 'Prepare a structured civic complaint draft for explicit citizen confirmation BEFORE submitting to the database. Call this whenever a citizen wants to file or report a complaint about water, roads, sanitation, lighting, or healthcare.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'One of: Water Supply, Roads & Traffic, Healthcare, Sanitation, Street Lighting, Public Services',
        },
        zone: { type: 'string', description: 'Zone 1 through Zone 8' },
        location: { type: 'string', description: 'Street, ward, or landmark mentioned by user.' },
        description: { type: 'string', description: 'Clear factual summary of the civic issue.' },
        priority: {
          type: 'string',
          description: 'low, medium, high, or critical',
        },
      },
      required: ['category', 'zone', 'location', 'description', 'priority'],
    },
  },
];

function findService(query: string): ServiceRecord | undefined {
  const q = query.trim().toLowerCase();
  const slugGuess = q.replace(/\s+/g, '-');
  const exact = db
    .prepare('SELECT * FROM government_services WHERE LOWER(slug) = ? OR LOWER(name) = ? LIMIT 1')
    .get(slugGuess, q) as ServiceRecord | undefined;
  if (exact) return exact;
  return db
    .prepare('SELECT * FROM government_services WHERE LOWER(name) LIKE ? OR LOWER(slug) LIKE ? LIMIT 1')
    .get(`%${q}%`, `%${slugGuess}%`) as ServiceRecord | undefined;
}

function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  user: AuthUser | undefined,
  onPendingAction: (action: PendingAssistantAction) => void
): unknown {
  switch (name) {
    case 'list_government_services': {
      const category = typeof args.category === 'string' && args.category.trim() ? args.category.trim() : null;
      const rows = category
        ? db.prepare('SELECT slug, name, category, estimated_time, fee_amount, department FROM government_services WHERE active = 1 AND LOWER(category) LIKE ?').all(`%${category.toLowerCase()}%`)
        : db.prepare('SELECT slug, name, category, estimated_time, fee_amount, department FROM government_services WHERE active = 1').all();
      return { services: rows };
    }

    case 'get_service_details': {
      const query = String(args.service_query || '');
      const svc = findService(query);
      if (!svc) {
        return { found: false, message: `No verified service found matching "${query}".` };
      }
      const docs = JSON.parse(svc.required_documents_json) as string[];
      const rules = JSON.parse(svc.eligibility_rules_json) as { summary: string; criteria: string[] };
      onPendingAction({
        type: 'application_guidance',
        service_slug: svc.slug,
        service_name: svc.name,
        required_documents: docs,
        estimated_time: svc.estimated_time,
        fee_amount: svc.fee_amount,
      });
      return {
        found: true,
        slug: svc.slug,
        name: svc.name,
        department: svc.department,
        description: svc.description,
        estimated_time: svc.estimated_time,
        fee_inr: svc.fee_amount,
        required_documents: docs,
        eligibility: rules,
      };
    }

    case 'check_eligibility': {
      const query = String(args.service_query || '');
      const svc = findService(query);
      if (!svc) {
        return { found: false, message: `Unable to verify eligibility rules for "${query}".` };
      }
      const rules = JSON.parse(svc.eligibility_rules_json) as { summary: string; criteria: string[] };
      const resides = typeof args.resides_in_jurisdiction === 'boolean' ? args.resides_in_jurisdiction : null;
      const age = typeof args.applicant_age === 'number' ? args.applicant_age : null;
      let preliminaryStatus = 'Needs verification';
      const caveats: string[] = [];
      if (resides === false) {
        preliminaryStatus = 'Likely ineligible based on jurisdiction requirement';
        caveats.push('Service requires residence or event occurrence within this civic jurisdiction.');
      } else if (svc.slug === 'business-license' && age !== null && age < 18) {
        preliminaryStatus = 'Not eligible';
        caveats.push('Business License applicants must be 18 years or older.');
      } else if (svc.slug === 'marriage-certificate' && age !== null && age < 18) {
        preliminaryStatus = 'Not eligible';
        caveats.push('Applicants must meet statutory minimum marriage age requirements.');
      } else if (resides === true) {
        preliminaryStatus = 'Appears eligible pending document verification';
      }
      return {
        service: svc.name,
        preliminary_status: preliminaryStatus,
        verified_rules: rules,
        required_documents: JSON.parse(svc.required_documents_json),
        caveats,
      };
    }

    case 'track_application_by_code': {
      const refCode = String(args.ref_code || '').trim().toUpperCase();
      if (!refCode) return { found: false, message: 'No tracking code provided.' };
      const row = db
        .prepare(`
          SELECT a.ref_code, a.status, a.step_index, a.assigned_officer, a.zone, a.submitted_at, a.updated_at, s.name as service_name
          FROM applications a
          JOIN government_services s ON s.id = a.service_id
          WHERE UPPER(a.ref_code) = ?
          LIMIT 1
        `)
        .get(refCode);
      if (!row) {
        return { found: false, message: `No application found with reference code ${refCode}.` };
      }
      return { found: true, application: row };
    }

    case 'list_my_applications': {
      if (!user) {
        return { authenticated: false, message: 'Citizen must sign in to view their personal applications.' };
      }
      const rows = db
        .prepare(`
          SELECT a.ref_code, a.status, a.step_index, a.submitted_at, a.updated_at, s.name as service_name
          FROM applications a
          JOIN government_services s ON s.id = a.service_id
          WHERE a.user_id = ?
          ORDER BY a.submitted_at DESC
        `)
        .all(user.id);
      return { authenticated: true, applications: rows };
    }

    case 'get_transparency_projects': {
      const dept = typeof args.department === 'string' && args.department.trim() && args.department !== 'All Departments' ? args.department.trim() : null;
      const status = typeof args.status === 'string' && args.status.trim() && args.status !== 'All Status' ? args.status.trim() : null;
      const clauses: string[] = [];
      const params: string[] = [];
      if (dept) {
        clauses.push('LOWER(department) = ?');
        params.push(dept.toLowerCase());
      }
      if (status) {
        clauses.push('LOWER(status) = ?');
        params.push(status.toLowerCase());
      }
      const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const projects = db
        .prepare(`SELECT id, name, department, status, budget_m, spent_m, progress_pct, expected_end, zone FROM government_projects ${where} ORDER BY id ASC`)
        .all(...params);
      return { projects };
    }

    case 'prepare_complaint_draft': {
      const allowedPriorities = ['low', 'medium', 'high', 'critical'] as const;
      const rawPriority = String(args.priority || 'medium').toLowerCase();
      const priority = (allowedPriorities.includes(rawPriority as (typeof allowedPriorities)[number])
        ? rawPriority
        : 'medium') as 'low' | 'medium' | 'high' | 'critical';

      const draft: PendingAssistantAction = {
        type: 'complaint_confirmation',
        category: String(args.category || 'Public Services'),
        zone: String(args.zone || 'Zone 1'),
        location: String(args.location || 'Unspecified location'),
        description: String(args.description || '').slice(0, 500),
        priority,
      };
      onPendingAction(draft);
      return {
        status: 'draft_ready_for_confirmation',
        note: 'Do NOT claim the complaint has been filed yet. Ask the citizen to review and click Confirm & Submit Complaint on the card below.',
        draft,
      };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

export async function runCivicAssistant(params: {
  message: string;
  language: string;
  history: Array<{ role: string; content: string }>;
  user: AuthUser | undefined;
}): Promise<{
  reply: string;
  interactionId: string;
  toolsUsed: string[];
  pendingAction: PendingAssistantAction | null;
}> {
  const ai = getGeminiClient();

  const langLabel =
    params.language === 'hi'
      ? 'Hindi (हिन्दी, Devanagari script)'
      : params.language === 'mr'
        ? 'Marathi (मराठी, Devanagari script)'
        : 'English';

  const systemInstruction = `You are the official CivicOS AI Assistant — an intelligent, helpful, multilingual guide to government services, transparency projects, applications, and citizen grievance reporting.

STRICT RULES:
1. Always respond in ${langLabel}. Keep answers structured, concise, warm, and easy to read.
2. NEVER invent application statuses, tracking results, fees, processing times, eligibility decisions, or government policies. Always call your database tools (list_government_services, get_service_details, check_eligibility, track_application_by_code, list_my_applications, get_transparency_projects, prepare_complaint_draft) to fetch verified facts.
3. If the user asks about a service, call get_service_details so the verified documents and processing timeline are grounded in the database.
4. If the user wants to file a complaint, ask briefly for missing zone/location/description details OR once enough info is given, call prepare_complaint_draft. Never say the complaint is already submitted — tell them to review and click Confirm & Submit on the confirmation card.
5. If a citizen asks for their own personal applications and is not signed in, politely direct them to sign in or provide their tracking code (like CIV-2026-1001).
6. Current user status: ${params.user ? `Signed in as ${params.user.name} (${params.user.role})` : 'Guest citizen (not signed in)'}.`;

  // Include compact conversation context so multi-turn memory is strictly scoped to this conversation
  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Citizen' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const inputPrompt = recentHistory
    ? `Recent conversation context:\n${recentHistory}\n\nLatest citizen message:\n${params.message}`
    : params.message;

  const toolsUsed: string[] = [];
  let pendingAction: PendingAssistantAction | null = null;

  let interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputPrompt,
    system_instruction: systemInstruction,
    tools: CIVIC_TOOLS,
    store: false,
  });

  // Track stateless replay steps for multi-turn tool continuation
  let replaySteps: unknown[] = [
    { type: 'user_input', content: [{ type: 'text', text: inputPrompt }] },
    ...(interaction.steps ?? []),
  ];

  // Allow up to 3 tool-call rounds
  for (let round = 0; round < 3; round++) {
    const functionCalls = (interaction.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call'
    );
    if (functionCalls.length === 0) break;

    const resultSteps = functionCalls.map((call) => {
      toolsUsed.push(call.name);
      const args = (call.arguments ?? {}) as Record<string, unknown>;
      const output = executeToolCall(call.name, args, params.user, (act) => {
        pendingAction = act;
      });
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(output),
      };
    });

    replaySteps = [...replaySteps, ...resultSteps];

    interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: replaySteps as Parameters<typeof ai.interactions.create>[0]['input'],
      system_instruction: systemInstruction,
      tools: CIVIC_TOOLS,
      store: false,
    });

    replaySteps = [...replaySteps, ...(interaction.steps ?? [])];
  }

  const reply = interaction.output_text?.trim();
  if (!reply) {
    throw new Error('The AI assistant returned an empty response. Please try again.');
  }

  return {
    reply,
    interactionId: interaction.id ?? '',
    toolsUsed: Array.from(new Set(toolsUsed)),
    pendingAction,
  };
}

export async function generatePredictiveInsightsFromDB(): Promise<
  Array<{
    title: string;
    category: string;
    zone: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    probability_pct: number;
    timeframe: string;
    recommendation: string;
  }>
> {
  const ai = getGeminiClient();

  const zoneCounts = db
    .prepare(`
      SELECT zone, category, COUNT(*) as total,
             SUM(CASE WHEN status IN ('Open', 'In Progress') THEN 1 ELSE 0 END) as unresolved
      FROM complaints
      GROUP BY zone, category
      ORDER BY unresolved DESC, total DESC
      LIMIT 15
    `)
    .all();

  const projectRisks = db
    .prepare(`
      SELECT name, department, status, budget_m, spent_m, progress_pct, zone
      FROM government_projects
      WHERE status IN ('Delayed', 'Critical')
    `)
    .all();

  const prompt = `Analyze these real civic database aggregates and generate exactly 3 actionable governance risk predictions with concrete operational recommendations.

Top complaint clusters (zone, category, total, unresolved):
${JSON.stringify(zoneCounts)}

Delayed / critical public projects:
${JSON.stringify(projectRisks)}

Ground every prediction strictly in the zones, categories, and projects listed above.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            category: { type: 'string' },
            zone: { type: 'string' },
            severity: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
            probability_pct: { type: 'integer' },
            timeframe: { type: 'string' },
            recommendation: { type: 'string' },
          },
          required: ['title', 'category', 'zone', 'severity', 'probability_pct', 'timeframe', 'recommendation'],
        },
      },
    },
  });

  const text = interaction.output_text?.trim() || '[]';
  const parsed = JSON.parse(text) as Array<{
    title: string;
    category: string;
    zone: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    probability_pct: number;
    timeframe: string;
    recommendation: string;
  }>;

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Could not generate valid structured insights from database metrics.');
  }

  return parsed.slice(0, 3);
}
