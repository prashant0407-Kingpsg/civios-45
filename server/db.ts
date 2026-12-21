import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const defaultDbPath = path.resolve(process.cwd(), 'data', 'civicos.db');
const dbPath = process.env.DATABASE_PATH ? path.resolve(process.env.DATABASE_PATH) : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen' CHECK(role IN ('citizen', 'officer', 'admin')),
      phone TEXT,
      zone TEXT NOT NULL DEFAULT 'Zone 1',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS government_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      estimated_time TEXT NOT NULL,
      fee_amount INTEGER NOT NULL DEFAULT 0,
      required_documents_json TEXT NOT NULL,
      eligibility_rules_json TEXT NOT NULL,
      department TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      service_id INTEGER NOT NULL REFERENCES government_services(id) ON DELETE RESTRICT,
      applicant_name TEXT NOT NULL,
      applicant_email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      zone TEXT NOT NULL DEFAULT 'Zone 1',
      form_data_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted', 'Document Verification', 'Processing', 'Approval', 'Delivered', 'Rejected')),
      step_index INTEGER NOT NULL DEFAULT 1,
      assigned_officer TEXT NOT NULL DEFAULT 'Central Processing Desk',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS application_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      doc_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      department TEXT NOT NULL,
      service_name TEXT NOT NULL,
      counter_number TEXT NOT NULL,
      estimated_wait_mins INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Waiting' CHECK(status IN ('Waiting', 'Serving', 'Completed', 'Cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      zone TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high', 'critical')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
      resolution_note TEXT,
      filed_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS government_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('On Track', 'Delayed', 'Critical', 'Completed')),
      budget_m REAL NOT NULL,
      spent_m REAL NOT NULL,
      progress_pct INTEGER NOT NULL CHECK(progress_pct >= 0 AND progress_pct <= 100),
      expected_end TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      zone TEXT NOT NULL,
      summary TEXT NOT NULL,
      contractor TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS project_budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES government_projects(id) ON DELETE CASCADE,
      month_label TEXT NOT NULL,
      month_order INTEGER NOT NULL,
      allocated_cr REAL NOT NULL,
      spent_cr REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES government_projects(id) ON DELETE CASCADE,
      milestone_name TEXT NOT NULL,
      completion_pct INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Completed', 'In Progress', 'Delayed', 'Pending')),
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_proof_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES government_projects(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      guest_session_id TEXT,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      last_interaction_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      tool_calls_json TEXT,
      pending_action_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      zone TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
      probability_pct INTEGER NOT NULL,
      timeframe TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS analytics_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      metric_key TEXT NOT NULL,
      metric_label TEXT NOT NULL,
      month_label TEXT,
      month_order INTEGER DEFAULT 0,
      category TEXT,
      value_a REAL NOT NULL DEFAULT 0,
      value_b REAL NOT NULL DEFAULT 0,
      value_c REAL NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedIfEmpty();
}

function seedIfEmpty(): void {
  const serviceCount = (db.prepare('SELECT COUNT(*) as count FROM government_services').get() as { count: number }).count;
  if (serviceCount === 0) {
    const insertService = db.prepare(`
      INSERT INTO government_services
      (slug, name, category, description, estimated_time, fee_amount, required_documents_json, eligibility_rules_json, department)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const services = [
      [
        'birth-certificate',
        'Birth Certificate',
        'Civil Registration',
        'Apply for a new birth certificate or request a duplicate official copy.',
        '3-5 days',
        50,
        JSON.stringify([
          'Hospital birth summary or discharge slip',
          'Parents Aadhaar card or government photo ID',
          'Address proof of parents',
          'Marriage certificate (if available)',
        ]),
        JSON.stringify({
          summary: 'Available to parents, legal guardians, or adult applicants born within municipal limits.',
          criteria: ['Birth occurred within civic jurisdiction', 'Valid parent or applicant identity proof required', 'Delayed registration over 1 year requires magistrate affidavit'],
        }),
        'Civil Registration',
      ],
      [
        'property-tax',
        'Property Tax Payment',
        'Municipal Finance',
        'Pay your annual municipal property tax online with instant receipt generation.',
        'Instant',
        0,
        JSON.stringify([
          'Property Assessment Number / PID',
          'Previous tax payment receipt (optional)',
          'Owner identity proof for first-time registration',
        ]),
        JSON.stringify({
          summary: 'Open to all residential, commercial, and institutional property owners.',
          criteria: ['Valid Property ID registered with Municipal Revenue', 'No court stay on assessment record'],
        }),
        'Revenue',
      ],
      [
        'water-connection',
        'Water Connection',
        'Utilities',
        'Apply for a new domestic or commercial water connection or transfer existing supply.',
        '7-10 days',
        500,
        JSON.stringify([
          'Ownership proof or registered lease agreement',
          'Latest property tax receipt',
          'Site layout sketch showing inlet point',
          'Applicant Aadhaar card / photo ID',
        ]),
        JSON.stringify({
          summary: 'Property must lie within municipal water distribution network boundaries.',
          criteria: ['Cleared property tax dues', 'Plumbing layout compliant with civic bylaws'],
        }),
        'Water Resources',
      ],
      [
        'business-license',
        'Business License',
        'Commerce',
        'Register a new commercial establishment or renew an existing trade license.',
        '10-15 days',
        1200,
        JSON.stringify([
          'Commercial lease or property ownership deed',
          'PAN card and photo ID of proprietor or directors',
          'Fire safety NOC (for premises over 500 sq ft)',
          'Premises floor plan',
        ]),
        JSON.stringify({
          summary: 'Required for shops, offices, workshops, and food establishments operating inside city limits.',
          criteria: ['Premises zoned for commercial use', 'Applicant age 18 years or older'],
        }),
        'Commerce & Trade',
      ],
      [
        'marriage-certificate',
        'Marriage Certificate',
        'Civil Registration',
        'Register your marriage officially and receive a digitally signed certificate.',
        '5-7 days',
        100,
        JSON.stringify([
          'Age proof of both spouses (Birth Certificate / SSC mark sheet)',
          'Address proof of both spouses',
          'Joint passport-size photographs and wedding photo',
          'Two adult witnesses with photo ID',
        ]),
        JSON.stringify({
          summary: 'Marriage solemnized under civil jurisdiction with consenting adults meeting statutory age.',
          criteria: ['Bride 18+ years and Groom 21+ years', 'Two witnesses present during verification'],
        }),
        'Civil Registration',
      ],
      [
        'ration-card',
        'Ration Card',
        'Food & Civil Supplies',
        'Apply for a new family ration card, update members, or request address changes.',
        '15-20 days',
        25,
        JSON.stringify([
          'Aadhaar cards of all family members',
          'Residence proof (electricity bill or rent agreement)',
          'Annual household income certificate',
          'Passport photo of head of family',
        ]),
        JSON.stringify({
          summary: 'Issued per household based on residency and income classification.',
          criteria: ['No duplicate ration card in another state', 'Resident of the civic jurisdiction'],
        }),
        'Food & Supplies',
      ],
      [
        'death-certificate',
        'Death Certificate',
        'Civil Registration',
        'Register a death and obtain verified digital death certificates for legal claims.',
        '3-5 days',
        50,
        JSON.stringify([
          'Hospital death summary or medical cause certificate',
          'Deceased identity and address proof',
          'Applicant photo ID and relationship proof',
        ]),
        JSON.stringify({
          summary: 'Available to immediate family members or authorized legal representatives.',
          criteria: ['Report within 21 days for standard fee', 'Crematorium or burial ground slip required'],
        }),
        'Civil Registration',
      ],
      [
        'income-certificate',
        'Income Certificate',
        'Revenue Services',
        'Official annual family income verification for scholarships and welfare schemes.',
        '5-7 days',
        30,
        JSON.stringify([
          'Salary slips, ITR, or self-declaration affidavit',
          'Aadhaar card and Ration card copy',
          'Address proof',
        ]),
        JSON.stringify({
          summary: 'Citizens needing verified annual family income for government schemes or education.',
          criteria: ['Valid residence within district', 'Verifiable household income source'],
        }),
        'Revenue',
      ],
      [
        'caste-certificate',
        'Caste Certificate',
        'Social Welfare',
        'Apply for verified community / caste certificate for reservation and welfare benefits.',
        '10-15 days',
        30,
        JSON.stringify([
          'School leaving certificate showing category',
          'Father or relative caste certificate copy',
          'Aadhaar card and residence proof',
          'Self-declaration affidavit',
        ]),
        JSON.stringify({
          summary: 'Issued to eligible citizens domiciled in the state under notified community lists.',
          criteria: ['State domicile proof required', 'Ancestral or school record supporting claim'],
        }),
        'Social Welfare',
      ],
      [
        'residence-certificate',
        'Residence Certificate',
        'Revenue Services',
        'Obtain an official domicile and continuous residence certificate.',
        '5-7 days',
        30,
        JSON.stringify([
          'Continuous address proof for past 3 years',
          'Aadhaar card or Voter ID',
          'Utility bills or rent agreement',
        ]),
        JSON.stringify({
          summary: 'Citizens residing continuously within municipal or district boundaries.',
          criteria: ['Minimum 3 years verifiable stay for domicile variant', 'Valid identity proof'],
        }),
        'Revenue',
      ],
    ];

    for (const s of services) {
      insertService.run(...s);
    }
  }

  const projectCount = (db.prepare('SELECT COUNT(*) as count FROM government_projects').get() as { count: number }).count;
  if (projectCount === 0) {
    const insertProject = db.prepare(`
      INSERT INTO government_projects
      (name, department, status, budget_m, spent_m, progress_pct, expected_end, latitude, longitude, zone, summary, contractor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededProjects = [
      [
        'Highway Extension Project - NH47',
        'Infrastructure',
        'On Track',
        15.0,
        8.5,
        57,
        '2025-06-30',
        28.6139,
        77.2090,
        'Zone 2',
        'Six-lane corridor expansion with automated tolling, LED drainage culverts, and pedestrian overbridges.',
        'Bharat Civic Infra Ltd.',
      ],
      [
        'Water Treatment Plant Upgrade',
        'Water Resources',
        'Delayed',
        8.5,
        5.2,
        42,
        '2024-12-31',
        28.7495,
        77.1180,
        'Zone 7',
        'Modernization of filtration membranes and automated chlorine dosing to raise capacity by 40 MLD.',
        'HydroTech Municipal Works',
      ],
      [
        'Smart Street Lighting Initiative',
        'Urban Development',
        'On Track',
        3.2,
        2.8,
        88,
        '2024-08-30',
        28.4595,
        77.0266,
        'Zone 4',
        'Deployment of 4,200 motion-dimming solar LED poles integrated with automated outage monitoring.',
        'LumenGrid Civic Systems',
      ],
      [
        'Public Health Center Construction',
        'Healthcare',
        'Critical',
        12.0,
        4.8,
        28,
        '2025-01-31',
        28.5355,
        77.3910,
        'Zone 5',
        'New 120-bed primary & maternal healthcare facility with diagnostic lab and emergency ambulance bay.',
        'MedBuild Public Consortium',
      ],
      [
        'Solar Rooftop Schools Program',
        'Education',
        'On Track',
        5.4,
        3.9,
        72,
        '2025-04-15',
        28.6692,
        77.2315,
        'Zone 1',
        'Grid-tied solar panels and smart classroom backups across 34 municipal secondary schools.',
        'SunPeak Renewables',
      ],
      [
        'Stormwater Drainage Rehabilitation',
        'Sanitation',
        'Delayed',
        6.8,
        3.4,
        46,
        '2025-03-20',
        28.5921,
        77.0460,
        'Zone 3',
        'Desilting and reinforced concrete box drains targeting chronic monsoon waterlogging points.',
        'EcoDrain Engineering Co.',
      ],
    ];

    const insertBudget = db.prepare(`
      INSERT INTO project_budgets (project_id, month_label, month_order, allocated_cr, spent_cr)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertMilestone = db.prepare(`
      INSERT INTO project_progress (project_id, milestone_name, completion_pct, status)
      VALUES (?, ?, ?, ?)
    `);

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    const baseAllocated = [45, 52, 48, 61, 55, 68];
    const baseSpent = [38, 48, 45, 56, 52, 61];

    seededProjects.forEach((p, idx) => {
      const result = insertProject.run(...p);
      const projectId = Number(result.lastInsertRowid);

      months.forEach((m, mi) => {
        const share = idx === 0 ? 0.28 : idx === 1 ? 0.17 : idx === 2 ? 0.08 : idx === 3 ? 0.21 : idx === 4 ? 0.12 : 0.14;
        const variance = ((idx + mi) % 3) * 0.6;
        insertBudget.run(
          projectId,
          m,
          mi + 1,
          Number((baseAllocated[mi] * share + variance).toFixed(2)),
          Number((baseSpent[mi] * share + variance * 0.7).toFixed(2))
        );
      });

      const pct = Number(p[5]);
      insertMilestone.run(projectId, 'Site Survey & Approvals', Math.min(100, pct + 40), pct >= 20 ? 'Completed' : 'In Progress');
      insertMilestone.run(projectId, 'Foundation & Procurement', pct >= 55 ? 100 : pct + 15, pct >= 55 ? 'Completed' : p[2] === 'Critical' ? 'Delayed' : 'In Progress');
      insertMilestone.run(projectId, 'Core Execution Phase', pct, p[2] === 'On Track' ? 'In Progress' : 'Delayed');
      insertMilestone.run(projectId, 'Inspection & Handover', pct >= 85 ? pct - 20 : 0, pct >= 85 ? 'In Progress' : 'Pending');
    });
  }

  const appCount = (db.prepare('SELECT COUNT(*) as count FROM applications').get() as { count: number }).count;
  if (appCount === 0) {
    const birthService = db.prepare("SELECT id FROM government_services WHERE slug = 'birth-certificate'").get() as { id: number } | undefined;
    const incomeService = db.prepare("SELECT id FROM government_services WHERE slug = 'income-certificate'").get() as { id: number } | undefined;
    if (birthService) {
      db.prepare(`
        INSERT INTO applications
        (ref_code, service_id, applicant_name, applicant_email, phone, address, zone, status, step_index, assigned_officer, submitted_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'CIV-2026-1001',
        birthService.id,
        'Aarav Kulkarni',
        'aarav.sample@civicos.gov',
        '9800000101',
        'Sector 14, Civic Enclave',
        'Zone 2',
        'Processing',
        3,
        'Civil Registrar Desk B',
        '2026-06-01 09:30:00',
        '2026-06-03 14:15:00'
      );
    }
    if (incomeService) {
      db.prepare(`
        INSERT INTO applications
        (ref_code, service_id, applicant_name, applicant_email, phone, address, zone, status, step_index, assigned_officer, submitted_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'CIV-2026-1002',
        incomeService.id,
        'Priya Deshmukh',
        'priya.sample@civicos.gov',
        '9800000102',
        'Block C, Model Town',
        'Zone 1',
        'Delivered',
        5,
        'Revenue Officer Ward 4',
        '2026-05-18 10:15:00',
        '2026-05-24 16:40:00'
      );
    }
  }

  const complaintCount = (db.prepare('SELECT COUNT(*) as count FROM complaints').get() as { count: number }).count;
  if (complaintCount === 0) {
    const insertComplaint = db.prepare(`
      INSERT INTO complaints (ref_code, category, zone, location, description, priority, status, filed_at, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const zones = ['Zone 1', 'Zone 2', 'Zone 3', 'Zone 4', 'Zone 5', 'Zone 6', 'Zone 7', 'Zone 8'];
    const zoneTargets = [23, 45, 78, 52, 91, 18, 82, 39];
    const categories = [
      { name: 'Water Supply', weight: 0.28 },
      { name: 'Roads & Traffic', weight: 0.22 },
      { name: 'Healthcare', weight: 0.14 },
      { name: 'Sanitation', weight: 0.19 },
      { name: 'Street Lighting', weight: 0.17 },
    ];
    const months = [
      { label: '01', countFactor: 0.14 },
      { label: '02', countFactor: 0.16 },
      { label: '03', countFactor: 0.15 },
      { label: '04', countFactor: 0.18 },
      { label: '05', countFactor: 0.20 },
      { label: '06', countFactor: 0.17 },
    ];

    let seq = 1;
    const tx = () => {
      zones.forEach((zone, zIdx) => {
        const total = zoneTargets[zIdx];
        for (let i = 0; i < total; i++) {
          const catPick = (i + zIdx * 3) % 100;
          let acc = 0;
          let category = categories[0].name;
          for (const c of categories) {
            acc += c.weight * 100;
            if (catPick < acc) {
              category = c.name;
              break;
            }
          }
          const monthBucket = months[(i + zIdx) % months.length];
          const day = String(((i * 3) % 27) + 1).padStart(2, '0');
          const filedAt = `2026-${monthBucket.label}-${day} 10:00:00`;
          const isResolved = (i % 10) < 9; // ~90% resolution rate
          const status = isResolved ? 'Resolved' : (i % 2 === 0 ? 'In Progress' : 'Open');
          const priority = zone === 'Zone 5' || zone === 'Zone 7' ? (i % 3 === 0 ? 'critical' : 'high') : (i % 4 === 0 ? 'high' : 'medium');
          const resolvedAt = isResolved ? `2026-${monthBucket.label}-${String(Math.min(28, Number(day) + 1)).padStart(2, '0')} 16:30:00` : null;

          insertComplaint.run(
            `CMP-2026-${String(seq).padStart(4, '0')}`,
            category,
            zone,
            `${zone}, Sector ${(i % 12) + 1}`,
            `${category} maintenance request logged via citizen portal in ${zone}.`,
            priority,
            status,
            filedAt,
            resolvedAt
          );
          seq++;
        }
      });
    };

    db.exec('BEGIN TRANSACTION;');
    try {
      tx();
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  const predCount = (db.prepare('SELECT COUNT(*) as count FROM ai_predictions').get() as { count: number }).count;
  if (predCount === 0) {
    const insertPred = db.prepare(`
      INSERT INTO ai_predictions (title, category, zone, severity, probability_pct, timeframe, recommendation, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')
    `);

    insertPred.run(
      'Water Crisis Risk - Zone 7',
      'Water Supply',
      'Zone 7',
      'HIGH',
      87,
      'Next 2 weeks',
      'Deploy additional tankers and expedite pipeline repairs near Outer North distribution main.'
    );
    insertPred.run(
      'Traffic Congestion - Central District',
      'Roads & Traffic',
      'Zone 2',
      'MEDIUM',
      73,
      'Next 5 days',
      'Implement temporary traffic diversion and increase peak-hour public bus frequency.'
    );
    insertPred.run(
      'Healthcare Resource Shortage',
      'Healthcare',
      'Zone 5',
      'MEDIUM',
      68,
      'Next month',
      'Increase nursing staff rotation and pre-position maternal & diagnostic medical supplies.'
    );
  }

  const analyticsCount = (db.prepare('SELECT COUNT(*) as count FROM analytics_data').get() as { count: number }).count;
  if (analyticsCount === 0) {
    const insertAnalytics = db.prepare(`
      INSERT INTO analytics_data (metric_key, metric_label, month_label, month_order, category, value_a, value_b, value_c)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const resources = [
      ['resource_allocation', 'Infrastructure', 45, 60, 53],
      ['resource_allocation', 'Healthcare', 38, 42, 40],
      ['resource_allocation', 'Education', 53, 48, 51],
      ['resource_allocation', 'Sanitation', 31, 38, 36],
    ];
    for (const r of resources) {
      insertAnalytics.run('resource_allocation', String(r[1]), null, 0, String(r[1]), Number(r[2]), Number(r[3]), Number(r[4]));
    }
  }
}

export function getPublicUserById(id: number) {
  return db
    .prepare('SELECT id, name, email, role, phone, zone, created_at FROM users WHERE id = ?')
    .get(id) as
    | { id: number; name: string; email: string; role: 'citizen' | 'officer' | 'admin'; phone: string | null; zone: string; created_at: string }
    | undefined;
}
