/* Prayagi Print - demo store.
 * Phase 1: saara data browser ke localStorage me. Phase 2 me yahi shape Supabase
 * tables (shops, jobs, items, settings, users) se aayega, isliye fields wahi rakhe hain.
 */
const KEY = 'prayagi.demo.v1';
const PRINT_AGENT_DELAY_MS = 7000; // demo: approve ke baad itne me print ho jata hai

const listeners = new Set();
let state = null;

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((fn) => fn(state)); }
function save() { localStorage.setItem(KEY, JSON.stringify(state)); emit(); }

const mins = (n) => n * 60000;
const pad4 = (n) => String(n).padStart(4, '0');

function seedSettings() {
  return {
    shopName: 'Prayagi Store & Services',
    slug: 'prayagi-store',
    address: 'Sangam Road, Barna, Naini, Prayagraj',
    hours: 'Somvar se Shanivar, 9:30 AM se 2 PM aur 4:30 PM se 8 PM. Ravivar band.',
    upiId: '9235939809@okbizaxis',
    rateBW: 10,
    rateColour: 20,
    rateDuplex: 12,
    minCharge: 0,
    maxFiles: 3,
    maxMB: 25,
    noActionMinutes: 60,
    undoMinutes: 10,
    reprintWindowMinutes: 0,
    agentToken: 'agt_live_7f3c9a2e5b41',
    staff: [
      { email: 'deepak@prayagi.in', name: 'Deepak (owner)', role: 'owner' },
      { email: 'priya@prayagi.in', name: 'Priya (counter)', role: 'staff' },
    ],
  };
}

function item(name, size, pages, detected, colour, copies) {
  return {
    name,
    size,
    pages,
    kind: name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image',
    detected,
    detectSource: 'Auto-detect',
    settings: { colour: !!colour, copies: copies || 1, fitPage: false },
  };
}

function seedJobs() {
  const now = Date.now();
  const mk = (o) => ({
    id: o.id,
    token: o.token,
    printId: 'P-2026-' + o.token,
    status: o.status,
    createdAt: now - mins(o.age),
    expiresAt: now - mins(o.age) + mins(60),
    approvedAt: o.approvedAge != null ? now - mins(o.approvedAge) : null,
    printedAt: o.printedAge != null ? now - mins(o.printedAge) : null,
    rejectedAt: o.rejectedAge != null ? now - mins(o.rejectedAge) : null,
    rejectReason: o.rejectReason || null,
    undoUntil: o.undoAge != null ? now - mins(o.undoAge) + mins(10) : null,
    filesDeletedAt: o.deletedAge != null ? now - mins(o.deletedAge) : null,
    items: o.items,
  });

  return [
    mk({
      id: 'job-0042', token: '0042', status: 'waiting', age: 6,
      items: [
        item('aadhaar-front.pdf', 184320, 1, 'Aadhaar card', false, 2),
        item('aadhaar-back.pdf', 176128, 1, 'Aadhaar card', false, 2),
      ],
    }),
    mk({
      id: 'job-0043', token: '0043', status: 'waiting', age: 13,
      items: [item('marksheet-2026.pdf', 812032, 3, 'Marksheet', false, 1)],
    }),
    mk({
      id: 'job-0044', token: '0044', status: 'printing', age: 21, approvedAge: 0,
      items: [
        item('resume-final.pdf', 246784, 2, 'Resume', false, 1),
        item('photo.jpg', 98304, 1, 'Photo', true, 4),
      ],
    }),
    mk({
      id: 'job-0045', token: '0045', status: 'printed', age: 46, approvedAge: 40, printedAge: 39, deletedAge: 39,
      items: [item('rent-agreement.pdf', 1048576, 6, 'Agreement', false, 1)],
    }),
    mk({
      id: 'job-0046', token: '0046', status: 'printed', age: 78, approvedAge: 71, printedAge: 70, deletedAge: 70,
      items: [item('pan-card.pdf', 143360, 1, 'PAN card', false, 3)],
    }),
    mk({
      id: 'job-0047', token: '0047', status: 'rejected', age: 52, rejectedAge: 44,
      rejectReason: 'File padhne layak nahi hai', undoAge: 44,
      items: [item('scan-blank.pdf', 20480, 2, 'Document', false, 1)],
    }),
    mk({
      id: 'job-0048', token: '0048', status: 'expired', age: 130, deletedAge: 70,
      items: [item('form-copy.pdf', 92160, 1, 'Form', false, 1)],
    }),
  ];
}

function seedHistory() {
  // pichhle 6 din ke totals (aaj ka number jobs se live nikalta hai)
  const out = [];
  const amounts = [540, 720, 480, 910, 630, 860];
  const jobs = [9, 12, 8, 15, 11, 14];
  const pages = [52, 68, 45, 88, 61, 82];
  for (let i = 6; i >= 1; i--) {
    const d = new Date(Date.now() - i * 86400000);
    out.push({
      date: d.toISOString().slice(0, 10),
      jobs: jobs[6 - i],
      pages: pages[6 - i],
      amount: amounts[6 - i],
    });
  }
  return out;
}

export function init() {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try { state = JSON.parse(raw); } catch (e) { state = null; }
  }
  if (!state) {
    state = {
      settings: seedSettings(),
      jobs: seedJobs(),
      history: seedHistory(),
      seq: 48,
      session: null,
    };
    save();
  }
  return state;
}

export function get() { return state; }
export function settings() { return state.settings; }
export function jobs() { return state.jobs; }

export function money(n) {
  const v = Math.round(n * 100) / 100;
  return '\u20b9' + (Number.isInteger(v) ? v.toLocaleString('en-IN') : v.toFixed(2));
}

export function priceItem(it, s = state.settings) {
  const rate = it.settings.colour ? s.rateColour : s.rateBW;
  return it.pages * it.settings.copies * rate;
}

export function jobAmount(job, s = state.settings) {
  return job.items.reduce((sum, it) => sum + priceItem(it, s), 0);
}

export function jobPages(job) {
  return job.items.reduce((n, it) => n + it.pages * it.settings.copies, 0);
}

export const STATUS = {
  waiting: { label: 'Approve ka intezaar', chip: 'chip-warn' },
  held: { label: 'Hold par hai', chip: '' },
  reupload: { label: 'Re-upload chahiye', chip: 'chip-info' },
  printing: { label: 'Print ho raha hai', chip: 'chip-info' },
  printed: { label: 'Print ho gaya', chip: 'chip-ok' },
  rejected: { label: 'Reject ho gaya', chip: 'chip-bad' },
  expired: { label: 'Token expire', chip: 'chip-bad' },
};

export function findJob(idOrToken) {
  return state.jobs.find((j) => j.id === idOrToken || j.token === idOrToken) || null;
}

export function queuePosition(job) {
  if (job.status !== 'waiting' && job.status !== 'held') return null;
  const ahead = state.jobs.filter(
    (j) => (j.status === 'waiting' || j.status === 'held') && j.createdAt < job.createdAt
  ).length;
  return ahead + 1;
}

export function createJob(items) {
  state.seq += 1;
  const token = pad4(state.seq);
  const now = Date.now();
  const job = {
    id: 'job-' + token,
    token,
    printId: 'P-2026-' + token,
    status: 'waiting',
    createdAt: now,
    expiresAt: now + mins(state.settings.noActionMinutes),
    approvedAt: null,
    printedAt: null,
    rejectedAt: null,
    rejectReason: null,
    undoUntil: null,
    filesDeletedAt: null,
    items,
  };
  state.jobs.unshift(job);
  save();
  return job;
}

export function approve(id) {
  const job = findJob(id);
  if (!job || !['waiting', 'held', 'reupload'].includes(job.status)) return false;
  job.status = 'printing';
  job.approvedAt = Date.now();
  save();
  return true;
}

export function hold(id) {
  const job = findJob(id);
  if (!job || job.status !== 'waiting') return false;
  job.status = 'held';
  save();
  return true;
}

export function resume(id) {
  const job = findJob(id);
  if (!job || job.status !== 'held') return false;
  job.status = 'waiting';
  save();
  return true;
}

export function askReupload(id) {
  const job = findJob(id);
  if (!job || !['waiting', 'held'].includes(job.status)) return false;
  job.status = 'reupload';
  save();
  return true;
}

export function reject(id, reason) {
  const job = findJob(id);
  if (!job || ['printed', 'expired'].includes(job.status)) return false;
  job.status = 'rejected';
  job.rejectedAt = Date.now();
  job.rejectReason = reason;
  job.undoUntil = Date.now() + mins(state.settings.undoMinutes);
  save();
  return true;
}

export function undoReject(id) {
  const job = findJob(id);
  if (!job || job.status !== 'rejected' || !job.undoUntil) return false;
  job.status = 'waiting';
  job.rejectedAt = null;
  job.rejectReason = null;
  job.undoUntil = null;
  job.expiresAt = Date.now() + mins(15);
  save();
  return true;
}

export function reprint(id) {
  const job = findJob(id);
  if (!job || job.status !== 'printed') return false;
  job.status = 'printing';
  job.approvedAt = Date.now();
  save();
  return true;
}

export function updateSettings(patch) {
  Object.assign(state.settings, patch);
  save();
}

export function addStaff(email, role, name) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return { ok: false, error: 'Email theek nahi lag raha.' };
  if (state.settings.staff.some((s) => s.email === e)) return { ok: false, error: 'Ye email pehle se juda hai.' };
  state.settings.staff.push({ email: e, name: name || e.split('@')[0], role: role || 'staff' });
  save();
  return { ok: true };
}

export function removeStaff(email) {
  const s = state.settings.staff.find((x) => x.email === email);
  if (!s || s.role === 'owner') return { ok: false, error: 'Owner account hata nahi sakte.' };
  state.settings.staff = state.settings.staff.filter((x) => x.email !== email);
  save();
  return { ok: true };
}

export function regenerateAgentToken() {
  const rand = Array.from({ length: 12 }, () => 'abcdef0123456789'[Math.floor(Math.random() * 16)]).join('');
  state.settings.agentToken = 'agt_live_' + rand;
  save();
  return state.settings.agentToken;
}

export function login(email, password) {
  const e = String(email || '').trim().toLowerCase();
  const known = { 'deepak@prayagi.in': 'prayagi123', 'priya@prayagi.in': 'print123' };
  const user = state.settings.staff.find((s) => s.email === e);
  if (!user) return { ok: false, error: 'Is email ka account nahi hai.' };
  if (known[e] !== password) return { ok: false, error: 'Password galat hai.' };
  state.session = { email: user.email, name: user.name, role: user.role, at: Date.now() };
  save();
  return { ok: true };
}

export function logout() { state.session = null; save(); }

export function todayStats() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const t = state.jobs.filter((j) => j.createdAt >= start.getTime() && j.status !== 'expired');
  const amount = t.filter((j) => ['printing', 'printed'].includes(j.status))
    .reduce((s, j) => s + jobAmount(j), 0);
  return {
    jobs: t.length,
    pages: t.reduce((s, j) => s + jobPages(j), 0),
    amount,
    queue: state.jobs.filter((j) => ['waiting', 'held', 'reupload'].includes(j.status)).length,
  };
}

export function last7() {
  const days = state.history.slice(-6).map((h) => ({ ...h }));
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const today = state.jobs.filter((j) => j.createdAt >= start.getTime() && j.status !== 'expired');
  days.push({
    date: new Date().toISOString().slice(0, 10),
    jobs: today.length,
    pages: today.reduce((s, j) => s + jobPages(j), 0),
    amount: today.filter((j) => ['printing', 'printed'].includes(j.status)).reduce((s, j) => s + jobAmount(j), 0),
  });
  return days;
}

export function tick() {
  const now = Date.now();
  let changed = false;
  for (const job of state.jobs) {
    if (['waiting', 'held', 'reupload'].includes(job.status) && now > job.expiresAt) {
      job.status = 'expired';
      job.filesDeletedAt = now;
      changed = true;
    }
    if (job.status === 'printing' && job.approvedAt && now > job.approvedAt + PRINT_AGENT_DELAY_MS) {
      job.status = 'printed';
      job.printedAt = now;
      job.filesDeletedAt = now; // print hote hi file delete
      changed = true;
    }
    if (job.status === 'rejected' && job.undoUntil && now > job.undoUntil) {
      job.undoUntil = null;
      job.filesDeletedAt = job.filesDeletedAt || now;
      changed = true;
    }
  }
  if (changed) save();
  return changed;
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  state = null;
  init();
  emit();
}
