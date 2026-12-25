import { z } from 'zod';
import { db } from './db.ts';
import type { AuthUser, PendingAssistantAction, ServiceRecord } from './types.ts';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
// llama-3.3-70b-versatile was shut down for free/developer tiers on 2026-08-16.
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const CALL_TIMEOUT_MS = 15_000;
const TOTAL_BUDGET_MS = 30_000;

export function getGroqModel(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

/** Error whose message is safe to show to citizens. */
export class AssistantError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Removes anything that looks like a Groq key before it reaches a log. */
function redact(text: unknown): string {
  return String(text ?? '').replace(/gsk_[A-Za-z0-9]+/g, 'gsk_[redacted]');
}

function errorForStatus(status: number): AssistantError {
  const fail = (text: string, httpStatus = 502) => new AssistantError(`${text} (Groq error ${status})`, httpStatus);
  if (status === 401) return fail("The AI service rejected the server's API key. The site administrator needs to update GROQ_API_KEY.", 503);
  if (status === 403) return fail('The AI service denied access. The site administrator needs to check the Groq account and model permissions.', 503);
  if (status === 404) return fail('The configured AI model was not found. The site administrator needs to check GROQ_MODEL.', 503);
  if (status === 429) return fail('The AI assistant has reached its usage limit. Please wait a minute and try again.', 429);
  if (status >= 500) return fail('The AI provider is having a problem. Please try again shortly.');
  return fail('The AI provider rejected the request.');
}

/** Logs at startup whether Groq accepts the key and offers the model. */
export async function checkGroqAccess(): Promise<void> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error('[groq] startup check: GROQ_API_KEY is not set');
    return;
  }
  if (!apiKey.startsWith('gsk_')) {
    console.error('[groq] startup check: GROQ_API_KEY does not start with "gsk_". Check for quotes or a pasted variable name.');
  }
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    const data: any = await res.json().catch(() => null);
    if (!res.ok) {
      console.error(`[groq] startup check: HTTP ${res.status} ${redact(data?.error?.code)} ${redact(data?.error?.message)}`);
      return;
    }
    const model = getGroqModel();
    const available = data?.data?.some((m: { id: string }) => m.id === model);
    console.log(`[groq] startup check: key accepted, model ${model} ${available ? 'available' : 'NOT in this account\'s model list'}`);
  } catch (err) {
    console.error(`[groq] startup check: could not reach Groq (${err instanceof Error ? err.name : 'unknown'})`);
  }
}

type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
type GroqMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

async function callGroq(
  body: Record<string, unknown>,
  deadline: number
): Promise<{ id: string; content: string | null; toolCalls: ToolCall[] }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new AssistantError('AI assistant is not configured yet. Please try again later.', 503);
  const model = getGroqModel();

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    let res: Response;
    let data: any;
    try {
      res = await fetch(GROQ_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_completion_tokens: 2000,
          ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
          ...body,
        }),
        signal: AbortSignal.timeout(Math.min(CALL_TIMEOUT_MS, remaining)),
      });
      data = await res.json().catch(() => null);
    } catch (err) {
      const name = err instanceof Error ? err.name : 'unknown';
      const cause = (err as { cause?: { code?: string } })?.cause?.code ?? '';
      console.error(`[groq] request failed: ${name} ${cause}`);
      if (name === 'TimeoutError') {
        throw new AssistantError('The AI service took too long to respond. Please try again.', 504);
      }
      throw new AssistantError('The server could not connect to the AI provider. Please try again.', 502);
    }

    if (res.ok) {
      const message = data?.choices?.[0]?.message;
      if (!message) throw new AssistantError('The AI service returned an invalid response. Please try again.', 502);
      return { id: String(data.id ?? ''), content: message.content ?? null, toolCalls: message.tool_calls ?? [] };
    }

    console.error(`[groq] HTTP ${res.status} model=${model}: ${redact(data?.error?.code)} ${redact(data?.error?.message)}`);
    const retryAfterMs = Number(res.headers.get('retry-after') ?? 1) * 1000;
    const retryable = res.status === 429 || res.status >= 500;
    if (attempt === 0 && retryable && retryAfterMs <= 5000 && Date.now() + retryAfterMs < deadline) {
      await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
      continue;
    }
    throw errorForStatus(res.status);
  }
  throw new AssistantError('The AI service took too long to respond. Please try again.', 504);
}

const TOOL_DEFS = [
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

const CIVIC_TOOLS = TOOL_DEFS.map(({ type, ...fn }) => ({ type, function: fn }));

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
      } else if (svc.slug === 'marriage-certificate' && age !== null && age < 21) {
        caveats.push('The minimum age is 18 for the bride and 21 for the groom.');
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

const TRACKING_CODE = /\bCIV-\d{4}-[0-9A-Z]{4,8}\b/i;

const TRACK_TEXT = {
  en: { title: 'Application', service: 'Service', status: 'Current status', step: 'Step', officer: 'Assigned to', submitted: 'Submitted', updated: 'Last updated', missing: 'No application was found with tracking code', check: 'Please check the code and try again.' },
  hi: { title: 'आवेदन', service: 'सेवा', status: 'वर्तमान स्थिति', step: 'चरण', officer: 'ज़िम्मेदार अधिकारी/डेस्क', submitted: 'जमा करने की तारीख', updated: 'अंतिम अपडेट', missing: 'इस ट्रैकिंग कोड से कोई आवेदन नहीं मिला:', check: 'कृपया कोड जाँचकर दोबारा प्रयास करें।' },
  mr: { title: 'अर्ज', service: 'सेवा', status: 'सध्याची स्थिती', step: 'टप्पा', officer: 'जबाबदार अधिकारी/कक्ष', submitted: 'सादर केल्याची तारीख', updated: 'शेवटचे अद्यतन', missing: 'या ट्रॅकिंग कोडचा कोणताही अर्ज सापडला नाही:', check: 'कृपया कोड तपासून पुन्हा प्रयत्न करा.' },
};

const STATUS_TEXT: Record<string, { hi: string; mr: string }> = {
  Submitted: { hi: 'जमा किया गया', mr: 'सादर केले' },
  'Document Verification': { hi: 'दस्तावेज़ सत्यापन', mr: 'कागदपत्र पडताळणी' },
  Processing: { hi: 'प्रक्रिया जारी', mr: 'प्रक्रिया सुरू' },
  Approval: { hi: 'अनुमोदन', mr: 'मंजुरी' },
  Delivered: { hi: 'वितरित', mr: 'वितरित' },
  Rejected: { hi: 'अस्वीकृत', mr: 'नामंजूर' },
};

/** Application statuses are written from the database row, never by the model. */
function formatTrackingReply(refCode: string, language: string, user: AuthUser | undefined): string {
  const lang = language === 'hi' || language === 'mr' ? language : 'en';
  const t = TRACK_TEXT[lang];
  const result = executeToolCall('track_application_by_code', { ref_code: refCode }, user, () => {}) as {
    found: boolean;
    application?: { ref_code: string; status: string; step_index: number; assigned_officer: string; submitted_at: string; updated_at: string; service_name: string };
  };
  const app = result.application;
  if (!app) return `${t.missing} **${refCode.toUpperCase()}**. ${t.check}`;
  const status = lang === 'en' ? app.status : `${STATUS_TEXT[app.status]?.[lang] ?? app.status} (${app.status})`;
  return [
    `**${t.title} ${app.ref_code}**`,
    `- ${t.service}: ${app.service_name}`,
    `- ${t.status}: **${status}**`,
    `- ${t.step}: ${app.step_index}/5`,
    `- ${t.officer}: ${app.assigned_officer}`,
    `- ${t.submitted}: ${app.submitted_at.slice(0, 10)}`,
    `- ${t.updated}: ${app.updated_at.slice(0, 10)}`,
  ].join('\n');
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
  // A tracking code is answered straight from the database: no AI call, so it
  // cannot be invented and still works if Groq is down or rate limited.
  const code = params.message.match(TRACKING_CODE)?.[0];
  if (code) {
    return {
      reply: formatTrackingReply(code, params.language, params.user),
      interactionId: '',
      toolsUsed: ['track_application_by_code'],
      pendingAction: null,
    };
  }

  const langLabel =
    params.language === 'hi'
      ? 'Hindi (हिन्दी, Devanagari script)'
      : params.language === 'mr'
        ? 'Marathi (मराठी, Devanagari script)'
        : 'English';

  const systemInstruction = `You are the CivicOS AI Assistant, a multilingual guide to government services, transparency projects, applications, and citizen grievance reporting.

STRICT RULES:
1. Always respond in ${langLabel}. Be concise, warm and easy to read. Use short paragraphs, "- " bullets and **bold** only; no tables or headings.
2. NEVER invent application statuses, fees, processing times, eligibility decisions, or government policies. Use the tools for these facts. If the database does not have it, say so.
3. If the user asks about a service (including property tax or bill payment), call get_service_details.
4. To file a complaint, ask for missing zone/location/description, then call prepare_complaint_draft. Never say it is submitted: the citizen must click Confirm & Submit on the card.
5. To track an application, ask for the tracking code (like CIV-2026-1001). For personal applications, the citizen must sign in.
6. Current user: ${params.user ? `signed in as ${params.user.name} (${params.user.role})` : 'guest (not signed in)'}.`;

  const messages: GroqMessage[] = [
    { role: 'system', content: systemInstruction },
    // Short history keeps requests within Groq token limits
    ...params.history.slice(-6).map((m): GroqMessage => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content.slice(0, 1000),
    })),
    { role: 'user', content: params.message },
  ];

  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const toolsUsed: string[] = [];
  let pendingAction: PendingAssistantAction | null = null;

  for (let round = 0; round < 4; round++) {
    const result = await callGroq({ messages, tools: CIVIC_TOOLS, tool_choice: 'auto' }, deadline);

    if (result.toolCalls.length === 0) {
      const reply = result.content?.trim();
      if (!reply) break;
      return { reply, interactionId: result.id, toolsUsed: Array.from(new Set(toolsUsed)), pendingAction };
    }

    messages.push({ role: 'assistant', content: result.content, tool_calls: result.toolCalls });
    for (const call of result.toolCalls) {
      const name = call.function.name;
      toolsUsed.push(name);
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || '{}') ?? {};
      } catch {
        // malformed arguments: the tool reports what is missing
      }
      if (name === 'track_application_by_code' && args.ref_code) {
        return {
          reply: formatTrackingReply(String(args.ref_code).slice(0, 30), params.language, params.user),
          interactionId: result.id,
          toolsUsed: Array.from(new Set(toolsUsed)),
          pendingAction: null,
        };
      }
      const output = executeToolCall(name, args, params.user, (act) => {
        pendingAction = act;
      });
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(output) });
    }
  }

  throw new AssistantError('The AI assistant could not complete that answer. Please rephrase and try again.', 502);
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

Ground every prediction strictly in the zones, categories, and projects listed above.
Return only JSON: {"predictions":[{"title":string,"category":string,"zone":string,"severity":"LOW"|"MEDIUM"|"HIGH"|"CRITICAL","probability_pct":integer 0-100,"timeframe":string,"recommendation":string}]}`;

  const result = await callGroq(
    { messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' } },
    Date.now() + TOTAL_BUDGET_MS
  );

  const predictionSchema = z.object({
    predictions: z
      .array(
        z.object({
          title: z.string().min(1),
          category: z.string().min(1),
          zone: z.string().min(1),
          severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
          probability_pct: z.number().int().min(0).max(100),
          timeframe: z.string().min(1),
          recommendation: z.string().min(1),
        })
      )
      .min(1),
  });

  try {
    return predictionSchema.parse(JSON.parse(result.content ?? '')).predictions.slice(0, 3) as Awaited<
      ReturnType<typeof generatePredictiveInsightsFromDB>
    >;
  } catch {
    throw new AssistantError('Could not generate valid insights. Please try again.', 502);
  }
}
