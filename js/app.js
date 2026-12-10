import * as S from './store.js';

/* ---------- helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');

function kb(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}
function clock(ts) {
  const d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function countdown(ts) {
  const left = Math.max(0, ts - Date.now());
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  if (m >= 60) return Math.floor(m / 60) + ' ghante ' + (m % 60) + ' minute';
  return m + ':' + pad2(s);
}
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'abhi';
  if (m < 60) return m + ' minute pehle';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' ghante pehle';
  return Math.floor(h / 24) + ' din pehle';
}

let toastTimer = null;
function toast(msg) {
  document.querySelectorAll('.toast').forEach((n) => n.remove());
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = msg;
  document.body.appendChild(div);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => div.remove(), 2800);
}

/* ---------- draft (customer ke chune hue files) ---------- */
let draft = { items: [] };

function draftTotal() {
  return draft.items.reduce((sum, it) => sum + S.priceItem(it), 0);
}
function draftPages() {
  return draft.items.reduce((n, it) => n + it.pages * it.settings.copies, 0);
}

const DETECT = [
  [/aadhaar|aadhar|adhar/i, 'Aadhaar card'],
  [/\bpan\b|pan-card/i, 'PAN card'],
  [/marksheet|result|memo/i, 'Marksheet'],
  [/resume|cv|bio-?data/i, 'Resume'],
  [/rent|agreement|contract/i, 'Agreement'],
  [/ticket|train|irctc/i, 'Ticket'],
  [/voter|epic/i, 'Voter card'],
  [/photo|img|image|selfie/i, 'Photo'],
  [/form|application/i, 'Form'],
];

async function pageCount(file) {
  if (file.type !== 'application/pdf') return 1;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const text = new TextDecoder('latin1').decode(buf);
    const countMatches = [...text.matchAll(/\/Count\s+(\d+)/g)].map((m) => Number(m[1]));
    const typePages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
    const best = Math.max(typePages, ...(countMatches.length ? countMatches : [0]));
    return Math.min(Math.max(best, 1), 200);
  } catch (e) {
    return 1;
  }
}

async function addFiles(fileList) {
  const s = S.settings();
  const files = [...fileList];
  const room = s.maxFiles - draft.items.length;
  if (room <= 0) { toast('Ek baar me ' + s.maxFiles + ' file tak hi bhej sakte hain.'); return; }
  const accepted = [];
  for (const f of files.slice(0, room)) {
    if (f.size > s.maxMB * 1024 * 1024) { toast(f.name + ' ' + s.maxMB + ' MB se badi hai.'); continue; }
    const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    const isImg = /^image\//.test(f.type);
    if (!isPdf && !isImg) { toast(f.name + ' PDF ya photo honi chahiye.'); continue; }
    const pages = await pageCount(f);
    const hit = DETECT.find(([re]) => re.test(f.name));
    accepted.push({
      name: f.name,
      size: f.size,
      pages,
      kind: isPdf ? 'pdf' : 'image',
      detected: hit ? hit[1] : 'Document',
      detectSource: hit ? 'Naam se pehchana' : 'Page count se',
      preview: isImg ? URL.createObjectURL(f) : null,
      settings: { colour: false, copies: 1, fitPage: false },
    });
  }
  if (files.length > room) toast('Sirf ' + room + ' file jodi gayi, limit ' + s.maxFiles + ' hai.');
  draft.items.push(...accepted);
  render();
}

/* ---------- router ---------- */
function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);
  return { hash, parts };
}

function go(path) {
  location.hash = path;
}

/* ---------- customer views ---------- */
function viewLanding() {
  const s = S.settings();
  return `
  <div class="wrap">
    <header class="shop-head">
      <h1 class="shop-name">${esc(s.shopName)}</h1>
      <p class="shop-sub">${esc(s.address)}</p>
      <p class="shop-sub">${esc(s.hours)}</p>
    </header>

    <div class="card card-pad">
      <div class="row-between">
        <h2 style="font-size:16px">Print ka rate</h2>
        <span class="chip">Counter par pay</span>
      </div>
      <div class="rate-list">
        <div class="rate-row"><span>B&amp;W print, ek taraf</span><span class="price">${S.money(s.rateBW)} / page</span></div>
        <div class="rate-row"><span>Colour print</span><span class="price">${S.money(s.rateColour)} / page</span></div>
      </div>
      <p class="hint">Rate dukaan ke owner set karte hain. Aapko page count ke hisaab se amount dikhega.</p>
    </div>

    <div class="card card-pad" style="margin-top:12px">
      <h2 style="font-size:16px">Kaise chalta hai</h2>
      <ol class="steps">
        <li class="step"><span class="step-n">1</span><div><div class="bold">Document bhejein</div><div class="small muted">PDF ya photo. Ek baar me ${s.maxFiles} file tak, ${s.maxMB} MB tak.</div></div></li>
        <li class="step"><span class="step-n">2</span><div><div class="bold">Token milega</div><div class="small muted">Token number aur print ID turant milta hai. Queue me aapki baari dikhti hai.</div></div></li>
        <li class="step"><span class="step-n">3</span><div><div class="bold">Counter par pay karke print lein</div><div class="small muted">Staff print se pehle document dekh kar approve karega. Uske baad hi print nikalta hai.</div></div></li>
      </ol>
    </div>

    <button class="btn btn-block" style="margin-top:16px" data-act="pick">Document bhejein</button>

    <div class="card card-pad" style="margin-top:12px">
      <h3 style="font-size:15px">Aapki privacy</h3>
      <p class="small muted" style="margin-top:6px">File print hote hi delete ho jati hai. Document ka text kahin save nahi hota. Naam, phone ya address nahi maanga jata. 60 minute tak koi approve na kare to token khud band ho jata hai aur file delete ho jati hai.</p>
    </div>

    <div class="card card-pad" style="margin-top:12px">
      <h3 style="font-size:15px">Token check karein</h3>
      <form data-form="token-check" class="row" style="margin-top:10px">
        <input class="input input-mono" name="token" placeholder="Jaise 0042" inputmode="numeric" maxlength="6" aria-label="Token number">
        <button class="btn btn-sm" type="submit" style="height:44px">Dekhein</button>
      </form>
    </div>

    <p class="small muted" style="text-align:center;margin-top:18px">
      <a href="#/staff">Staff login</a>
    </p>
  </div>`;
}

function viewUpload() {
  const s = S.settings();
  const items = draft.items;
  return `
  <div class="wrap">
    <a href="#/s/${esc(s.slug)}" class="small">&larr; Rate list</a>
    <h1 style="font-size:22px;margin:10px 0 4px">Document bhejein</h1>
    <p class="small muted">PDF ya photo chunein. Page count khud gin liya jayega.</p>

    <input type="file" id="file-input" multiple accept="application/pdf,image/*" hidden>

    <div class="drop" data-act="pick" style="margin-top:14px">
      <div class="drop-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
      </div>
      <div class="bold">File chunein</div>
      <div class="small muted" style="margin-top:4px">PDF, JPG ya PNG. ${s.maxFiles} file tak, ${s.maxMB} MB tak.</div>
    </div>

    <div class="stack" style="margin-top:14px">
      ${items.length === 0 ? '' : items.map(fileCard).join('')}
    </div>

    ${items.length ? `<p class="tiny muted" style="margin-top:12px">Colour aur copies aap set kar sakte hain. Amount page count se khud banta hai.</p>` : ''}
  </div>
  ${items.length ? `
  <div class="action-bar"><div class="action-bar-inner">
    <div class="total-box">
      <div class="label">${draftPages()} page, ${items.length} file</div>
      <div class="amt">${S.money(draftTotal())}</div>
    </div>
    <button class="btn" style="flex:1" data-act="to-review">Aage badhein</button>
  </div></div>` : ''}`;
}

function fileCard(it, i) {
  const amount = S.priceItem(it);
  return `
  <div class="file-card">
    <div class="file-top">
      <div class="thumb">${it.preview ? `<img src="${it.preview}" alt="">` : (it.kind === 'pdf' ? 'PDF' : 'IMG')}</div>
      <div style="min-width:0;flex:1">
        <div class="file-name">${esc(it.name)}</div>
        <div class="file-meta">${it.pages} page &middot; ${kb(it.size)}</div>
        <div style="margin-top:6px"><span class="chip">${esc(it.detected)}</span> <span class="tiny muted">${esc(it.detectSource)}</span></div>
      </div>
      <button class="file-x" data-act="remove-file" data-i="${i}" aria-label="File hatayein">&times;</button>
    </div>
    <div class="controls">
      <div class="seg" role="group" aria-label="Colour ya B&amp;W">
        <button data-act="colour" data-i="${i}" data-v="bw" aria-pressed="${!it.settings.colour}">B&amp;W</button>
        <button data-act="colour" data-i="${i}" data-v="colour" aria-pressed="${it.settings.colour}">Colour</button>
      </div>
      <div class="stepper">
        <button data-act="copies" data-i="${i}" data-d="-1" aria-label="Copies kam">&minus;</button>
        <span class="val">${it.settings.copies}</span>
        <button data-act="copies" data-i="${i}" data-d="1" aria-label="Copies zyada">+</button>
      </div>
      <label class="toggle">
        <input type="checkbox" data-act="fit" data-i="${i}" ${it.settings.fitPage ? 'checked' : ''}>
        1 page me fit
      </label>
      <div class="file-amount" style="margin-left:auto">${S.money(amount)}</div>
    </div>
  </div>`;
}

function viewReview() {
  const s = S.settings();
  const total = draftTotal();
  const uri = 'upi://pay?pa=' + encodeURIComponent(s.upiId) + '&pn=' + encodeURIComponent(s.shopName) + '&am=' + total + '.00&cu=INR&tn=' + encodeURIComponent('Print token');
  return `
  <div class="wrap">
    <a href="#/s/${esc(s.slug)}/upload" class="small">&larr; File badlein</a>
    <h1 style="font-size:22px;margin:10px 0 4px">Hisaab dekh lein</h1>
    <p class="small muted">Counter par pay karna hai. Online payment nahi hai.</p>

    <div class="card card-pad" style="margin-top:14px">
      ${draft.items.map((it) => `
        <div class="rate-row">
          <span class="small">${esc(it.name)}<br><span class="tiny muted">${it.pages} page &times; ${it.settings.copies} copy &times; ${S.money(it.settings.colour ? s.rateColour : s.rateBW)} (${it.settings.colour ? 'colour' : 'B&W'})</span></span>
          <span class="price">${S.money(S.priceItem(it))}</span>
        </div>`).join('')}
      <div class="row-between" style="padding-top:14px">
        <div><div class="label">Total</div><div class="tiny muted">${draftPages()} page print honge</div></div>
        <div style="font-size:26px;font-weight:700" class="num">${S.money(total)}</div>
      </div>
    </div>

    <div class="card card-pad" style="margin-top:12px">
      <h3 style="font-size:15px">Counter par pay karein</h3>
      <div class="qr-box" style="margin-top:12px">
        <canvas id="upi-qr" width="148" height="148"></canvas>
        <div>
          <div class="small bold">UPI se ya cash</div>
          <div class="tiny muted" style="margin-top:4px">QR me ${S.money(total)} bhara hua hai. Scan karke pay kar dein, ya counter par cash dein.</div>
        </div>
      </div>
      <div class="row" style="margin-top:12px;gap:8px">
        <span class="label" style="flex:0 0 auto">UPI ID</span>
        <span class="mono upi">${esc(s.upiId)}</span>
      </div>
      <hr class="hr">
      <p class="small muted">Print tabhi hoga jab staff aapka document dekh kar approve karega. Approve hone ke baad print nikalta hai, phir file delete ho jati hai.</p>
    </div>

    <p class="tiny muted" style="margin-top:12px">Token banne ke ${s.noActionMinutes} minute tak approve na ho to token khud band ho jayega aur file delete ho jayegi.</p>
  </div>
  <div class="action-bar"><div class="action-bar-inner">
    <div class="total-box"><div class="label">Total</div><div class="amt">${S.money(total)}</div></div>
    <button class="btn" style="flex:1" data-act="create-token">Token banayein</button>
  </div></div>`;
}

function viewToken(token) {
  const s = S.settings();
  const job = S.findJob(token);
  if (!job) {
    return `<div class="wrap"><div class="card card-pad empty">Is token ka koi record nahi mila. Token expire ho gaya ho sakta hai.<div style="margin-top:14px"><a class="btn btn-sm btn-ghost" href="#/s/${esc(s.slug)}">Rate list par jayein</a></div></div></div>`;
  }
  const st = S.STATUS[job.status];
  const qpos = S.queuePosition(job);
  const steps = [
    { t: 'Token bana', s: 'File mil gayi, hisaab tay ho gaya', done: true, at: clock(job.createdAt) },
    { t: 'Staff ne approve kiya', s: job.approvedAt ? 'Approve ho gaya' : 'Counter par document dikhne ka intezaar', done: !!job.approvedAt, now: !job.approvedAt && job.status !== 'expired' && job.status !== 'rejected', at: job.approvedAt ? clock(job.approvedAt) : '' },
    { t: 'Print ho gaya', s: job.printedAt ? 'Counter se le lein' : 'Approve ke baad', done: !!job.printedAt, at: job.printedAt ? clock(job.printedAt) : '' },
    { t: 'File delete', s: job.filesDeletedAt ? 'Aapki file delete ho gayi' : 'Print ke turant baad', done: !!job.filesDeletedAt, at: job.filesDeletedAt ? clock(job.filesDeletedAt) : '' },
  ];
  return `
  <div class="wrap">
    <div class="card">
      <div class="token-hero">
        <div class="token-label">Aapka token</div>
        <div class="token-big">${esc(job.token)}</div>
        <div class="printid">${esc(job.printId)}</div>
        <div style="margin-top:12px"><span class="chip ${st.chip}"><span class="dot ${['waiting', 'printing'].includes(job.status) ? 'dot-live' : ''}"></span>${st.label}</span></div>
      </div>
      <div style="border-top:1px solid var(--line-2);padding:14px 18px" class="row-between">
        <div><div class="label">Queue</div><div class="bold" style="margin-top:3px">${qpos ? 'Aapki baari: ' + qpos : 'Queue se nikal gaya'}</div></div>
        <div style="text-align:right"><div class="label">Amount</div><div class="bold num" style="margin-top:3px">${S.money(S.jobAmount(job))}</div></div>
      </div>
      ${['waiting', 'held', 'reupload'].includes(job.status) ? `
      <div class="banner banner-warn" style="margin:0 14px 14px;border-radius:10px">
        <span class="dot"></span>
        <div>Token <span class="mono bold" data-exp="${job.expiresAt}">${countdown(job.expiresAt)}</span> me band ho jayega</div>
      </div>` : ''}
    </div>

    <div class="card card-pad" style="margin-top:12px">
      <h3 style="font-size:15px;margin-bottom:10px">Kahan tak pahuncha</h3>
      <ul class="timeline">
        ${steps.map((x) => `
          <li class="tl-item ${x.done ? 'tl-done' : ''} ${x.now ? 'tl-now' : ''}">
            <span class="tl-dot"></span>
            <div><div class="tl-t">${x.t}</div><div class="tl-s">${esc(x.s)}${x.at ? ' &middot; ' + x.at : ''}</div></div>
          </li>`).join('')}
      </ul>
      ${job.status === 'rejected' ? `<div class="banner banner-bad" style="margin-top:8px">Reject hua: ${esc(job.rejectReason || 'wajah nahi likhi')}. Counter par baat karein.</div>` : ''}
      ${job.status === 'expired' ? `<div class="banner banner-bad" style="margin-top:8px">Token band ho gaya. File delete ho gayi. Dobara bhej dein.</div>` : ''}
    </div>

    <div class="card card-pad" style="margin-top:12px">
      <h3 style="font-size:15px">Files</h3>
      ${job.items.map((it) => `<div class="job-file"><div style="flex:1"><div class="bold">${esc(it.name)}</div><div class="tiny muted">${it.pages} page &middot; ${it.settings.copies} copy &middot; ${it.settings.colour ? 'Colour' : 'B&amp;W'}${it.settings.fitPage ? ' &middot; 1 page me fit' : ''}</div></div></div>`).join('')}
      <p class="tiny muted" style="margin-top:10px">${job.filesDeletedAt ? 'Ye files delete ho chuki hain.' : 'Print hone ke baad ye files delete ho jayengi.'}</p>
    </div>

    <div class="row" style="margin-top:14px">
      <a class="btn btn-ghost btn-sm" href="#/s/${esc(s.slug)}" style="flex:1">Rate list</a>
      <a class="btn btn-sm" href="#/s/${esc(s.slug)}/upload" style="flex:1">Naya document</a>
    </div>
  </div>`;
}

/* ---------- staff ---------- */
let staffTab = 'all';
let selectedJobId = null;

function appbar(active) {
  const s = S.settings();
  const ses = S.get().session;
  return `
  <div class="appbar"><div class="appbar-inner">
    <div class="brand">${esc(s.shopName)}<small>Print desk</small></div>
    <nav class="nav">
      <a href="#/staff" class="${active === 'staff' ? 'on' : ''}">Dashboard</a>
      ${ses && ses.role === 'owner' ? `
      <a href="#/owner/settings" class="${active === 'settings' ? 'on' : ''}">Settings</a>
      <a href="#/owner/totals" class="${active === 'totals' ? 'on' : ''}">Totals</a>` : ''}
    </nav>
    <div style="margin-left:auto" class="row">
      <span class="small muted">${ses ? esc(ses.name) : ''}</span>
      <button class="btn btn-ghost btn-sm" data-act="logout">Logout</button>
    </div>
  </div></div>`;
}

function viewStaffLogin() {
  return `
  <div class="login-wrap">
    <div class="card card-pad">
      <h1 style="font-size:20px">Staff login</h1>
      <p class="small muted" style="margin-top:6px">Customer ko login ki zarurat nahi. Sirf owner aur counter staff.</p>
      <form data-form="login" style="margin-top:16px" class="stack">
        <label class="field"><span class="label">Email</span><input class="input" name="email" type="email" autocomplete="username" value="priya@prayagi.in"></label>
        <label class="field"><span class="label">Password</span><input class="input" name="password" type="password" autocomplete="current-password" value="print123"></label>
        <div class="banner banner-warn tiny">Demo login: priya@prayagi.in / print123 (staff), deepak@prayagi.in / prayagi123 (owner).</div>
        <button class="btn btn-block" type="submit">Login karein</button>
        <div class="small muted" style="text-align:center"><a href="#/s/prayagi-store">Customer page</a></div>
      </form>
    </div>
  </div>`;
}

const TABS = [
  { id: 'all', label: 'Sab' },
  { id: 'waiting', label: 'Intezaar' },
  { id: 'held', label: 'Hold' },
  { id: 'printing', label: 'Printing' },
  { id: 'printed', label: 'Ho gaya' },
  { id: 'rejected', label: 'Reject' },
  { id: 'expired', label: 'Expire' },
];

const RANK = { waiting: 0, reupload: 1, held: 1, printing: 2, printed: 3, rejected: 4, expired: 5 };

function queueJobs() {
  const sortQueue = (list) => list.slice().sort((a, b) => {
    if (RANK[a.status] !== RANK[b.status]) return RANK[a.status] - RANK[b.status];
    return RANK[a.status] <= 1 ? a.createdAt - b.createdAt : b.createdAt - a.createdAt;
  });
  if (staffTab === 'all') return sortQueue(S.jobs().filter((j) => j.status !== 'expired'));
  if (staffTab === 'waiting') return sortQueue(S.jobs().filter((j) => ['waiting', 'reupload', 'held'].includes(j.status)));
  return sortQueue(S.jobs().filter((j) => j.status === staffTab));
}

function viewStaff() {
  const s = S.settings();
  const stats = S.todayStats();
  const ses = S.get().session;
  const isOwner = ses && ses.role === 'owner';
  const list = queueJobs();
  if (!selectedJobId || !list.some((j) => j.id === selectedJobId)) {
    selectedJobId = list.length ? list[0].id : null;
  }
  const job = selectedJobId ? S.findJob(selectedJobId) : null;
  return `
  ${appbar('staff')}
  <div class="wrap-wide">
    <div class="stats">
      <div class="stat"><div class="label">Aaj ke jobs</div><div class="v">${stats.jobs}</div></div>
      <div class="stat"><div class="label">Aaj ke pages</div><div class="v">${stats.pages}</div></div>
      ${isOwner
        ? `<div class="stat"><div class="label">Aaj ka amount</div><div class="v">${S.money(stats.amount)}</div></div>`
        : `<div class="stat"><div class="label">Aaj print hue</div><div class="v">${S.jobs().filter((j) => j.status === 'printed').length}</div></div>`}
      <div class="stat"><div class="label">Queue me</div><div class="v">${stats.queue}</div></div>
    </div>

    <div class="tabs">
      ${TABS.map((t) => {
        const n = t.id === 'all' ? S.jobs().filter((j) => j.status !== 'expired').length : S.jobs().filter((j) => (t.id === 'waiting' ? ['waiting', 'reupload', 'held'].includes(j.status) : j.status === t.id)).length;
        return `<button class="tab" data-act="tab" data-tab="${t.id}" aria-selected="${staffTab === t.id}">${t.label}${n ? ' (' + n + ')' : ''}</button>`;
      }).join('')}
    </div>

    <div class="split">
      <div class="queue">
        ${list.length === 0 ? '<div class="card empty">Is list me kuch nahi hai.</div>' : list.map((j) => {
          const st = S.STATUS[j.status];
          return `
          <button class="q-item" data-act="select-job" data-id="${j.id}" aria-current="${j.id === selectedJobId}">
            <div class="q-token">${j.token}</div>
            <div class="q-meta">
              <div class="l1">${j.items.length} file &middot; ${S.jobPages(j)} page</div>
              <div class="l2">${clock(j.createdAt)} &middot; <span class="${j.status === 'waiting' ? 'bold' : ''}">${st.label}</span></div>
            </div>
            <div class="q-amt"><div class="a">${S.money(S.jobAmount(j))}</div><div class="s">${ago(j.createdAt)}</div></div>
          </button>`;
        }).join('')}
      </div>
      <div>${job ? jobDetail(job) : '<div class="card empty">Queue se koi job chunein.</div>'}</div>
    </div>
  </div>
  ${rejectModal()}`;
}

function jobDetail(job) {
  const s = S.settings();
  const st = S.STATUS[job.status];
  const canAct = ['waiting', 'held', 'reupload'].includes(job.status);
  const reprintAllowed = job.status === 'printed' && s.reprintWindowMinutes > 0;
  return `
  <div class="card card-pad">
    <div class="detail-head">
      <div>
        <div class="detail-token">${job.token}</div>
        <div class="printid" style="margin-top:6px">${job.printId}</div>
      </div>
      <div style="margin-left:auto;text-align:right">
        <span class="chip ${st.chip}">${st.label}</span>
        <div class="tiny muted" style="margin-top:6px">${clock(job.createdAt)} &middot; ${ago(job.createdAt)}</div>
      </div>
    </div>

    ${job.status === 'rejected' && job.undoUntil ? `
    <div class="banner banner-bad" style="margin-top:14px">
      <div>Reject ho gaya: ${esc(job.rejectReason || '')}. Galti se reject hua?</div>
      <button class="btn btn-sm btn-ghost" style="margin-left:auto" data-act="undo-reject" data-id="${job.id}"><span>Undo (<span data-undo="${job.undoUntil}">${countdown(job.undoUntil)}</span>)</span></button>
    </div>` : ''}

    ${job.status === 'waiting' ? `
    <div class="banner banner-warn" style="margin-top:14px">
      <span class="dot dot-live"></span>
      <div>Approve ka intezaar. Token <span class="bold mono" data-exp="${job.expiresAt}">${countdown(job.expiresAt)}</span> me khud band ho jayega aur file delete ho jayegi.</div>
    </div>` : ''}

    <dl class="dl">
      <dt>Files</dt><dd>${job.items.length}</dd>
      <dt>Pages</dt><dd>${S.jobPages(job)}</dd>
      <dt>Amount</dt><dd class="bold">${S.money(S.jobAmount(job))}</dd>
      <dt>Customer</dt><dd class="muted">Koi naam ya number nahi liya gaya</dd>
      <dt>Files delete</dt><dd>${job.filesDeletedAt
        ? 'Ho gayi, ' + clock(job.filesDeletedAt)
        : (job.status === 'rejected' && job.undoUntil
          ? 'Undo window ke baad (' + countdown(job.undoUntil) + ')'
          : 'Print ke baad turant')}</dd>
    </dl>

    <div style="border-top:1px solid var(--line-2);padding-top:6px">
      ${job.items.map((it) => `
        <div class="job-file">
          <div style="flex:1;min-width:0">
            <div class="bold">${esc(it.name)}</div>
            <div class="tiny muted">${it.pages} page &middot; ${it.settings.copies} copy &middot; ${it.settings.colour ? 'Colour' : 'B&amp;W'}${it.settings.fitPage ? ' &middot; 1 page me fit' : ''} &middot; ${kb(it.size)}</div>
          </div>
          <div class="mono small">${S.money(S.priceItem(it))}</div>
        </div>`).join('')}
    </div>

    <div class="acts">
      ${canAct ? `
        <button class="btn btn-ok" data-act="approve" data-id="${job.id}">Approve aur print</button>
        ${job.status === 'held'
          ? `<button class="btn btn-ghost" data-act="resume" data-id="${job.id}">Resume</button>`
          : `<button class="btn btn-ghost" data-act="hold" data-id="${job.id}">Hold</button>`}
        <button class="btn btn-ghost" data-act="reupload" data-id="${job.id}">Re-upload maangein</button>
        <button class="btn btn-bad" data-act="reject-open" data-id="${job.id}">Reject</button>
      ` : ''}
      ${job.status === 'printing' ? `<div class="banner banner-ok" style="width:100%"><span class="dot dot-live"></span><div>Print agent ko job chali gayi. Print hone par file khud delete ho jayegi.</div></div>` : ''}
      ${job.status === 'printed' ? `
        <button class="btn btn-ghost" data-act="reprint" data-id="${job.id}" ${reprintAllowed ? '' : 'disabled'}>Dobara print</button>
        <span class="small muted" style="align-self:center">${reprintAllowed ? 'Reprint window ' + s.reprintWindowMinutes + ' minute' : 'Reprint window band hai (Settings me on karein)'}</span>` : ''}
    </div>
  </div>`;
}

function rejectModal() {
  if (!rejectTargetId) return '';
  return `
  <div class="modal-bg" data-act="modal-close">
    <div class="modal" data-stop="1">
      <h3 style="font-size:17px">Reject karne ki wajah</h3>
      <p class="small muted" style="margin:6px 0 14px">Customer ko yahi wajah dikhegi. 10 minute tak undo kar sakte hain.</p>
      <form data-form="reject">
        ${['File padhne layak nahi hai', 'Blank page aa rahi hai', 'Galat document bheja hai', 'Colour me print nahi ho sakta'].map((r, i) => `
          <label class="radio-row"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}
        <div class="row" style="margin-top:14px">
          <button type="button" class="btn btn-ghost" style="flex:1" data-act="modal-close">Wapas</button>
          <button type="submit" class="btn" style="flex:1;background:var(--bad)">Reject karein</button>
        </div>
      </form>
    </div>
  </div>`;
}

let rejectTargetId = null;

/* ---------- owner ---------- */
function viewSettings() {
  const s = S.settings();
  return `
  ${appbar('settings')}
  <div class="wrap-wide">
    <h1 style="font-size:20px">Dukaan ki settings</h1>
    <p class="small muted" style="margin-top:4px">Customer ko rate yahin se dikhta hai. Customer rate badal nahi sakta.</p>

    <div class="grid2" style="margin-top:18px">
      <div class="card card-pad">
        <div class="section-title">Rate card</div>
        <form data-form="rates" class="stack">
          <div class="form-grid">
            <label class="field"><span class="label">B&amp;W, per page</span><input class="input num" type="number" min="1" step="1" name="rateBW" value="${s.rateBW}"></label>
            <label class="field"><span class="label">Colour, per page</span><input class="input num" type="number" min="1" step="1" name="rateColour" value="${s.rateColour}"></label>
            <label class="field"><span class="label">Minimum charge</span><input class="input num" type="number" min="0" step="1" name="minCharge" value="${s.minCharge}"></label>
          </div>
          <button class="btn btn-sm" type="submit">Rate save karein</button>
          <p class="hint">Amount = page &times; copies &times; rate. Server par banta hai, customer badal nahi sakta.</p>
        </form>
      </div>

      <div class="card card-pad">
        <div class="section-title">Payment aur dukaan</div>
        <form data-form="shop" class="stack">
          <label class="field"><span class="label">Dukaan ka naam</span><input class="input" name="shopName" value="${esc(s.shopName)}"></label>
          <label class="field"><span class="label">UPI id (counter QR ke liye)</span><input class="input input-mono" name="upiId" value="${esc(s.upiId)}"></label>
          <label class="field"><span class="label">Customer link</span><input class="input input-mono" value="/s/${esc(s.slug)}" readonly></label>
          <button class="btn btn-sm" type="submit">Save karein</button>
          <p class="hint">Online payment nahi hai. Customer counter par UPI ya cash deta hai.</p>
        </form>
      </div>

      <div class="card card-pad">
        <div class="section-title">Timers aur limits</div>
        <form data-form="timers" class="stack">
          <div class="form-grid">
            <label class="field"><span class="label">Bina action, delete (minute)</span><input class="input num" type="number" min="5" step="5" name="noActionMinutes" value="${s.noActionMinutes}"></label>
            <label class="field"><span class="label">Reject undo (minute)</span><input class="input num" type="number" min="0" step="1" name="undoMinutes" value="${s.undoMinutes}"></label>
            <label class="field"><span class="label">Reprint window (minute)</span><input class="input num" type="number" min="0" step="1" name="reprintWindowMinutes" value="${s.reprintWindowMinutes}"></label>
            <label class="field"><span class="label">Ek baar me file</span><input class="input num" type="number" min="1" max="10" step="1" name="maxFiles" value="${s.maxFiles}"></label>
            <label class="field"><span class="label">File size limit (MB)</span><input class="input num" type="number" min="1" max="50" step="1" name="maxMB" value="${s.maxMB}"></label>
          </div>
          <button class="btn btn-sm" type="submit">Timers save karein</button>
          <p class="hint">Reprint window 0 hai to print ke baad file turant delete, dobara print nahi.</p>
        </form>
      </div>

      <div class="card card-pad">
        <div class="section-title">Print agent</div>
        <p class="small muted">Dukaan ke PC par chalne wala agent isi token se job leta hai.</p>
        <div class="row" style="margin-top:10px">
          <input class="input input-mono" value="${esc(s.agentToken)}" readonly aria-label="Print agent token">
          <button class="btn btn-sm btn-ghost" data-act="copy-token">Copy</button>
        </div>
        <button class="btn btn-sm btn-ghost" style="margin-top:10px" data-act="regen-token">Naya token banayein</button>
        <p class="hint">Naya token banane par purana agent turant band ho jata hai.</p>

        <div class="section-title" style="margin-top:20px">Staff accounts</div>
        <table class="tbl">
          <thead><tr><th>Email</th><th>Role</th><th></th></tr></thead>
          <tbody>
            ${s.staff.map((u) => `<tr><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td style="text-align:right">${u.role === 'owner' ? '' : `<button class="btn btn-sm btn-bad" data-act="remove-staff" data-email="${esc(u.email)}">Hataayein</button>`}</td></tr>`).join('')}
          </tbody>
        </table>
        <form data-form="add-staff" class="row" style="margin-top:10px">
          <input class="input" name="email" type="email" placeholder="naya staff email">
          <button class="btn btn-sm" type="submit">Jodein</button>
        </form>
      </div>
    </div>

    <div class="card card-pad" style="margin-top:16px">
      <div class="section-title">Demo data</div>
      <p class="small muted">Phase 1 me data browser me hai. Reset karne par shuru wale demo jobs wapas aa jate hain.</p>
      <button class="btn btn-sm btn-bad" style="margin-top:10px" data-act="reset-demo">Demo reset karein</button>
    </div>
  </div>`;
}

function viewTotals() {
  const days = S.last7();
  const max = Math.max(...days.map((d) => d.amount), 1);
  const stats = S.todayStats();
  const jobs = S.jobs().slice().sort((a, b) => b.createdAt - a.createdAt);
  return `
  ${appbar('totals')}
  <div class="wrap-wide">
    <h1 style="font-size:20px">Aaj ka hisaab</h1>
    <div class="stats">
      <div class="stat"><div class="label">Jobs</div><div class="v">${stats.jobs}</div></div>
      <div class="stat"><div class="label">Pages</div><div class="v">${stats.pages}</div></div>
      <div class="stat"><div class="label">Amount</div><div class="v">${S.money(stats.amount)}</div></div>
      <div class="stat"><div class="label">Queue me</div><div class="v">${stats.queue}</div></div>
    </div>

    <div class="grid2">
      <div class="card card-pad">
        <div class="section-title">Pichhle 7 din</div>
        <div class="bar-chart">
          ${days.map((d) => `
            <div class="bar">
              <div class="v">${S.money(d.amount)}</div>
              <div class="b" style="height:${Math.max(6, Math.round((d.amount / max) * 92))}px"></div>
              <div class="l">${new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="card card-pad">
        <div class="section-title">Token list</div>
        <table class="tbl">
          <thead><tr><th>Token</th><th>Time</th><th>Status</th><th style="text-align:right">Amount</th></tr></thead>
          <tbody>
            ${jobs.map((j) => `<tr><td class="mono">${j.token}</td><td>${clock(j.createdAt)}</td><td>${S.STATUS[j.status].label}</td><td style="text-align:right">${S.money(S.jobAmount(j))}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
}

/* ---------- render ---------- */
function currentView() {
  const { parts } = route();
  const ses = S.get().session;

  if (parts[0] === 's') {
    if (parts[2] === 'upload') return viewUpload();
    if (parts[2] === 'review') return viewReview();
    return viewLanding();
  }
  if (parts[0] === 't') return viewToken(parts[1]);
  if (parts[0] === 'staff') return ses ? viewStaff() : viewStaffLogin();
  if (parts[0] === 'owner') {
    if (!ses) return viewStaffLogin();
    if (ses.role !== 'owner') {
      // staff ko settings aur totals nahi milte, URL se bhi nahi
      location.hash = '/staff';
      return viewStaff();
    }
    return parts[1] === 'totals' ? viewTotals() : viewSettings();
  }
  return viewLanding();
}

function render() {
  const app = document.getElementById('app');
  app.innerHTML = currentView();
  if (route().parts[0] === 's' && route().parts[2] === 'review') drawQr();
  if (route().parts[0] === 's' && !route().parts[2]) {
    const input = app.querySelector('input[name="token"]');
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  }
  updateCounters();
}

function drawQr() {
  const canvas = document.getElementById('upi-qr');
  if (!canvas || !window.QRCode) return;
  const s = S.settings();
  const uri = 'upi://pay?pa=' + encodeURIComponent(s.upiId) + '&pn=' + encodeURIComponent(s.shopName) + '&am=' + draftTotal() + '.00&cu=INR&tn=' + encodeURIComponent('Print token');
  window.QRCode.toCanvas(canvas, uri, { width: 148, margin: 1, color: { dark: '#15171b', light: '#ffffff' } }, () => {});
}

function updateCounters() {
  document.querySelectorAll('[data-exp]').forEach((n) => { n.textContent = countdown(Number(n.dataset.exp)); });
  document.querySelectorAll('[data-undo]').forEach((n) => { n.textContent = countdown(Number(n.dataset.undo)); });
}

/* ---------- events ---------- */
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-stop]')) return;
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  const i = Number(t.dataset.i);
  const id = t.dataset.id;

  if (act === 'pick') {
    const inp = document.getElementById('file-input');
    if (inp) inp.click();
    else go('/s/' + S.settings().slug + '/upload');
    return;
  }
  if (act === 'remove-file') { draft.items.splice(i, 1); render(); return; }
  if (act === 'colour') { draft.items[i].settings.colour = t.dataset.v === 'colour'; render(); return; }
  if (act === 'copies') {
    const it = draft.items[i];
    it.settings.copies = Math.min(20, Math.max(1, it.settings.copies + Number(t.dataset.d)));
    render();
    return;
  }
  if (act === 'to-review') { if (!draft.items.length) { toast('Pehle file chunein.'); return; } go('/s/' + S.settings().slug + '/review'); return; }
  if (act === 'create-token') {
    if (!draft.items.length) { toast('Koi file nahi hai.'); go('/s/' + S.settings().slug + '/upload'); return; }
    const job = S.createJob(draft.items);
    draft = { items: [] };
    go('/t/' + job.token);
    toast('Token ' + job.token + ' ban gaya. Counter par pay karein.');
    return;
  }
  if (act === 'select-job') { selectedJobId = id; render(); return; }
  if (act === 'tab') { staffTab = t.dataset.tab; render(); return; }
  if (act === 'approve') { S.approve(id); toast('Job printer ko bhej diya. Print hone par file delete ho jayegi.'); render(); return; }
  if (act === 'hold') { S.hold(id); toast('Hold par rakh diya.'); render(); return; }
  if (act === 'resume') { S.resume(id); toast('Queue me wapas.'); render(); return; }
  if (act === 'reupload') { S.askReupload(id); toast('Customer se naya file maanga gaya.'); render(); return; }
  if (act === 'reject-open') { rejectTargetId = id; render(); return; }
  if (act === 'modal-close') { rejectTargetId = null; render(); return; }
  if (act === 'undo-reject') { S.undoReject(id); toast('Reject undo ho gaya. Job wapas queue me hai.'); render(); return; }
  if (act === 'reprint') { S.reprint(id); toast('Dobara print ke liye bhej diya.'); render(); return; }
  if (act === 'copy-token') {
    const v = S.settings().agentToken;
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('Token copy ho gaya.'), () => toast('Copy nahi hua.'));
    else toast('Copy support nahi hai.');
    return;
  }
  if (act === 'regen-token') { S.regenerateAgentToken(); toast('Naya token ban gaya. Purana agent band.'); render(); return; }
  if (act === 'remove-staff') {
    const r = S.removeStaff(t.dataset.email);
    toast(r.ok ? 'Account hata diya.' : r.error);
    render();
    return;
  }
  if (act === 'reset-demo') { S.resetDemo(); draft = { items: [] }; selectedJobId = null; go('/s/' + S.settings().slug); toast('Demo reset ho gaya.'); render(); return; }
  if (act === 'logout') { S.logout(); go('/staff'); render(); return; }
});

document.addEventListener('change', (e) => {
  const inp = e.target;
  if (inp.id === 'file-input') { addFiles(inp.files); inp.value = ''; return; }
  if (inp.dataset.act === 'fit') { draft.items[Number(inp.dataset.i)].settings.fitPage = inp.checked; render(); }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  const data = Object.fromEntries(new FormData(form).entries());

  if (kind === 'token-check') {
    const tok = String(data.token || '').trim().replace(/^0+(?=\d)/, '');
    const job = S.jobs().find((j) => j.token === String(data.token || '').trim() || j.token === tok.padStart(4, '0'));
    if (!job) { toast('Is token ka record nahi mila.'); return; }
    go('/t/' + job.token);
    return;
  }
  if (kind === 'login') {
    const r = S.login(data.email, data.password);
    if (!r.ok) { toast(r.error); return; }
    go('/staff');
    render();
    toast('Login ho gaya.');
    return;
  }
  if (kind === 'reject') {
    S.reject(rejectTargetId, data.reason);
    rejectTargetId = null;
    toast('Reject ho gaya. 10 minute tak undo kar sakte hain.');
    render();
    return;
  }
  if (kind === 'rates') {
    const patch = {};
    for (const k of ['rateBW', 'rateColour', 'minCharge']) {
      const v = Number(data[k]);
      if (!Number.isFinite(v) || v < 0 || (k !== 'minCharge' && v <= 0)) { toast('Rate sahi number me daalein.'); return; }
      patch[k] = v;
    }
    S.updateSettings(patch);
    toast('Rate card save ho gaya. Naye jobs par lagega.');
    render();
    return;
  }
  if (kind === 'shop') {
    if (!String(data.shopName || '').trim()) { toast('Dukaan ka naam khali nahi ho sakta.'); return; }
    if (!/^[\w.\-]{2,}@[a-z]{2,}$/i.test(String(data.upiId || '').trim())) { toast('UPI id theek nahi lag rahi.'); return; }
    S.updateSettings({ shopName: String(data.shopName).trim(), upiId: String(data.upiId).trim() });
    toast('Save ho gaya.');
    render();
    return;
  }
  if (kind === 'timers') {
    const patch = {};
    const rules = { noActionMinutes: [5, 240], undoMinutes: [0, 60], reprintWindowMinutes: [0, 240], maxFiles: [1, 10], maxMB: [1, 50] };
    for (const [k, [min, max]] of Object.entries(rules)) {
      const v = Number(data[k]);
      if (!Number.isFinite(v) || v < min || v > max) { toast('Timer ' + min + ' se ' + max + ' ke beech rakhein.'); return; }
      patch[k] = v;
    }
    S.updateSettings(patch);
    toast('Timers save ho gaye.');
    render();
    return;
  }
  if (kind === 'add-staff') {
    const r = S.addStaff(data.email, 'staff');
    toast(r.ok ? 'Staff account jud gaya.' : r.error);
    render();
    return;
  }
});

/* ---------- boot ---------- */
S.init();
window.addEventListener('hashchange', () => { render(); });
render();

setInterval(() => {
  const changed = S.tick();
  const active = document.activeElement;
  const typing = active && /INPUT|TEXTAREA|SELECT/.test(active.tagName);
  if (typing) return;
  const p = route().parts;
  const live = p[0] === 't' || p[0] === 'staff' || (p[0] === 'owner' && p[1] === 'totals');
  if (changed || live) render();
}, 1000);
