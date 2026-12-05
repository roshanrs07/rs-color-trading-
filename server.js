const express = require('express');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@rsv.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@12345';
const SESSION_SECRET = process.env.SESSION_SECRET || 'rs-color-v2-secret-key';

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
  })
);

// In-memory store for initial build & testing
const users = {
  [ADMIN_EMAIL.toLowerCase()]: {
    name: 'Admin',
    email: ADMIN_EMAIL.toLowerCase(),
    password: ADMIN_PASSWORD,
    role: 'admin',
    balance: 10000,
    transactions: [],
  },
};

const transactions = [];
let nextTxId = 1;
let forcedNextResult = null;
let currentPeriod = 1001;
let roundStartTime = Date.now();
const ROUND_SECONDS = 30;
const history = [];

function getRemainingSeconds() {
  const elapsed = Math.floor((Date.now() - roundStartTime) / 1000);
  if (elapsed >= ROUND_SECONDS) {
    settleRound();
    return ROUND_SECONDS;
  }
  return ROUND_SECONDS - elapsed;
}

function getColorForNumber(num) {
  if (num === 0) return 'Violet + Red';
  if (num === 5) return 'Violet + Green';
  if (num % 2 === 0) return 'Red';
  return 'Green';
}

function settleRound() {
  const outcomeNum =
    forcedNextResult !== null ? forcedNextResult : Math.floor(Math.random() * 10);
  const outcomeColor = getColorForNumber(outcomeNum);
  history.unshift({
    period: currentPeriod,
    number: outcomeNum,
    color: outcomeColor,
    settledAt: new Date().toLocaleTimeString(),
  });
  if (history.length > 15) history.pop();

  forcedNextResult = null;
  currentPeriod += 1;
  roundStartTime = Date.now();
}

function addTransaction(user, type, amount, note, status = 'Approved') {
  const tx = {
    id: nextTxId++,
    userEmail: user.email,
    userName: user.name,
    type,
    amount: Number(amount),
    note,
    status,
    createdAt: new Date().toLocaleString(),
  };
  transactions.unshift(tx);
  user.transactions.unshift(tx);
  return tx;
}

function requireAuth(req, res, next) {
  if (!req.session.userEmail || !users[req.session.userEmail]) {
    return res.redirect('/login');
  }
  req.user = users[req.session.userEmail];
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).send('Admin access only');
  }
  next();
}

function pageShell(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - RS Color V2</title>
  <style>
    body { font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 20px; }
    .container { max-width: 920px; margin: 0 auto; }
    .card { background: #1e293b; border-radius: 10px; padding: 18px; margin-bottom: 16px; border: 1px solid #334155; }
    h1, h2, h3 { margin-top: 0; }
    input, select, button { padding: 10px 12px; border-radius: 6px; border: 1px solid #475569; margin: 4px 0; font-size: 14px; }
    input, select { background: #0f172a; color: #f8fafc; }
    button { background: #2563eb; color: #fff; border: none; cursor: pointer; font-weight: bold; }
    button:hover { background: #1d4ed8; }
    .btn-green { background: #16a34a; }
    .btn-red { background: #dc2626; }
    .btn-violet { background: #7c3aed; }
    .row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px; }
    th, td { border-bottom: 1px solid #334155; padding: 8px; text-align: left; }
    a { color: #60a5fa; text-decoration: none; }
    .badge { padding: 3px 8px; border-radius: 999px; font-size: 12px; background: #334155; }
  </style>
</head>
<body>
  <div class="container">${bodyHtml}</div>
</body>
</html>`;
}

app.get('/', (req, res) => {
  if (req.session.userEmail && users[req.session.userEmail]) {
    return res.redirect('/dashboard');
  }
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  res.send(
    pageShell(
      'Login / Register',
      `
      <div class="card">
        <h1>RS Color V2</h1>
        <p>Login karein ya naya account banayein.</p>
      </div>
      <div class="row" style="align-items: stretch;">
        <div class="card" style="flex:1; min-width:260px;">
          <h2>Login</h2>
          <form method="POST" action="/login">
            <div><input type="email" name="email" placeholder="Email" required style="width:95%" /></div>
            <div><input type="password" name="password" placeholder="Password" required style="width:95%" /></div>
            <button type="submit">Login</button>
          </form>
        </div>
        <div class="card" style="flex:1; min-width:260px;">
          <h2>New Account</h2>
          <form method="POST" action="/register">
            <div><input type="text" name="name" placeholder="Your Name" required style="width:95%" /></div>
            <div><input type="email" name="email" placeholder="Email" required style="width:95%" /></div>
            <div><input type="password" name="password" placeholder="Password" required style="width:95%" /></div>
            <button type="submit" class="btn-green">Register (₹500 Test Balance)</button>
          </form>
        </div>
      </div>
      `
    )
  );
});

app.post('/register', (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = (req.body.password || '').trim();

  if (!name || !email || !password) {
    return res.send(pageShell('Error', '<div class="card">Sab fields bharna zaroori hai. <a href="/login">Wapas jayein</a></div>'));
  }
  if (users[email]) {
    return res.send(pageShell('Error', '<div class="card">Ye email pehle se registered hai. <a href="/login">Login karein</a></div>'));
  }

  users[email] = {
    name,
    email,
    password,
    role: 'user',
    balance: 500,
    transactions: [],
  };
  addTransaction(users[email], 'Welcome Bonus', 500, 'Initial test wallet balance');
  req.session.userEmail = email;
  res.redirect('/dashboard');
});

app.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = (req.body.password || '').trim();
  const user = users[email];

  if (!user || user.password !== password) {
    return res.send(pageShell('Login Failed', '<div class="card">Galat email ya password. <a href="/login">Dobara try karein</a></div>'));
  }

  req.session.userEmail = email;
  res.redirect('/dashboard');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

app.get('/dashboard', requireAuth, (req, res) => {
  const remaining = getRemainingSeconds();
  const user = req.user;

  const txRows = user.transactions
    .slice(0, 10)
    .map(
      (t) =>
        `<tr><td>#${t.id}</td><td>${t.type}</td><td>₹${t.amount}</td><td><span class="badge">${t.status}</span></td><td>${t.note}</td><td>${t.createdAt}</td></tr>`
    )
    .join('');

  const histRows = history
    .map(
      (h) =>
        `<tr><td>${h.period}</td><td><b>${h.number}</b></td><td>${h.color}</td><td>${h.settledAt}</td></tr>`
    )
    .join('');

  res.send(
    pageShell(
      'Dashboard',
      `
      <div class="card row">
        <div>
          <h2>Namaste, ${user.name}</h2>
          <small>${user.email} (${user.role})</small>
        </div>
        <div class="row">
          ${user.role === 'admin' ? '<a href="/admin"><button type="button">Admin Panel</button></a>' : ''}
          <form method="POST" action="/logout" style="margin:0;"><button type="submit" class="btn-red">Logout</button></form>
        </div>
      </div>

      <div class="card">
        <h3>Wallet Balance: ₹${user.balance.toFixed(2)}</h3>
        <div class="row" style="align-items: flex-start;">
          <form method="POST" action="/wallet/deposit">
            <strong>Deposit Request</strong><br />
            <input type="number" name="amount" min="10" placeholder="Amount (₹)" required />
            <input type="text" name="note" placeholder="UTR / Reference note" />
            <button type="submit" class="btn-green">Request Deposit</button>
          </form>
          <form method="POST" action="/wallet/withdraw">
            <strong>Withdraw Request</strong><br />
            <input type="number" name="amount" min="10" placeholder="Amount (₹)" required />
            <input type="text" name="note" placeholder="UPI ID / Bank note" required />
            <button type="submit" class="btn-red">Request Withdraw</button>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="row">
          <h3>Live Round: #${currentPeriod}</h3>
          <div><strong>Time Left: <span id="timer">${remaining}</span>s</strong></div>
        </div>
        <p>Select Color ya Number aur Amount daalein:</p>
        <form method="POST" action="/round/place">
          <select name="pickType">
            <option value="Green">Color: Green</option>
            <option value="Red">Color: Red</option>
            <option value="Violet">Color: Violet</option>
            <option value="0">Number: 0</option>
            <option value="1">Number: 1</option>
            <option value="2">Number: 2</option>
            <option value="3">Number: 3</option>
            <option value="4">Number: 4</option>
            <option value="5">Number: 5</option>
            <option value="6">Number: 6</option>
            <option value="7">Number: 7</option>
            <option value="8">Number: 8</option>
            <option value="9">Number: 9</option>
          </select>
          <input type="number" name="amount" min="10" max="${user.balance}" placeholder="Amount (₹)" required />
          <button type="submit" class="btn-violet">Place Entry</button>
        </form>
      </div>

      <div class="card">
        <h3>Recent Results</h3>
        <table>
          <thead><tr><th>Period</th><th>Number</th><th>Color</th><th>Time</th></tr></thead>
          <tbody>${histRows || '<tr><td colspan="4">Abhi koi result settle nahi hua.</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card">
        <h3>My Wallet & Entry History</h3>
        <table>
          <thead><tr><th>ID</th><th>Type</th><th>Amount</th><th>Status</th><th>Details</th><th>Date</th></tr></thead>
          <tbody>${txRows || '<tr><td colspan="6">Koi transaction nahi hai.</td></tr>'}</tbody>
        </table>
      </div>

      <script>
        let sec = ${remaining};
        setInterval(() => {
          sec = sec > 1 ? sec - 1 : ${ROUND_SECONDS};
          const el = document.getElementById('timer');
          if (el) el.textContent = sec;
        }, 1000);
      </script>
      `
    )
  );
});

app.post('/wallet/deposit', requireAuth, (req, res) => {
  const amount = Number(req.body.amount);
  const note = (req.body.note || 'Deposit request').trim();
  if (!amount || amount <= 0) return res.redirect('/dashboard');

  addTransaction(req.user, 'Deposit Request', amount, note, 'Pending');
  res.redirect('/dashboard');
});

app.post('/wallet/withdraw', requireAuth, (req, res) => {
  const amount = Number(req.body.amount);
  const note = (req.body.note || '').trim();
  if (!amount || amount <= 0 || amount > req.user.balance) {
    return res.send(pageShell('Invalid Withdraw', '<div class="card">Insufficient balance ya galat amount. <a href="/dashboard">Wapas jayein</a></div>'));
  }

  req.user.balance -= amount;
  addTransaction(req.user, 'Withdraw Request', amount, note, 'Pending');
  res.redirect('/dashboard');
});

app.post('/round/place', requireAuth, (req, res) => {
  const pickType = (req.body.pickType || '').trim();
  const amount = Number(req.body.amount);
  if (!pickType || !amount || amount <= 0 || amount > req.user.balance) {
    return res.send(pageShell('Invalid Entry', '<div class="card">Balance check karein ya sahi amount daalein. <a href="/dashboard">Wapas jayein</a></div>'));
  }

  req.user.balance -= amount;
  addTransaction(req.user, 'Round Entry', amount, `Period #${currentPeriod} -> ${pickType}`, 'Recorded');
  res.redirect('/dashboard');
});

app.get('/admin', requireAuth, requireAdmin, (req, res) => {
  const pendingRows = transactions
    .filter((t) => t.status === 'Pending')
    .map(
      (t) => `
      <tr>
        <td>#${t.id}</td>
        <td>${t.userName} (${t.userEmail})</td>
        <td>${t.type}</td>
        <td>₹${t.amount}</td>
        <td>${t.note}</td>
        <td>
          <form method="POST" action="/admin/tx/${t.id}/approve" style="display:inline;"><button type="submit" class="btn-green">Approve</button></form>
          <form method="POST" action="/admin/tx/${t.id}/reject" style="display:inline;"><button type="submit" class="btn-red">Reject</button></form>
        </td>
      </tr>`
    )
    .join('');

  const userRows = Object.values(users)
    .map(
      (u) => `<tr><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td><td>₹${u.balance.toFixed(2)}</td></tr>`
    )
    .join('');

  res.send(
    pageShell(
      'Admin Panel',
      `
      <div class="card row">
        <h2>Admin Control Panel</h2>
        <a href="/dashboard"><button type="button">Back to Dashboard</button></a>
      </div>

      <div class="card">
        <h3>Next Round (#${currentPeriod}) Result Control</h3>
        <form method="POST" action="/admin/set-result">
          <select name="nextNumber">
            <option value="">Random (Automatic)</option>
            <option value="0">0 (Violet + Red)</option>
            <option value="1">1 (Green)</option>
            <option value="2">2 (Red)</option>
            <option value="3">3 (Green)</option>
            <option value="4">4 (Red)</option>
            <option value="5">5 (Violet + Green)</option>
            <option value="6">6 (Red)</option>
            <option value="7">7 (Green)</option>
            <option value="8">8 (Red)</option>
            <option value="9">9 (Green)</option>
          </select>
          <button type="submit">Save Next Result</button>
          <span class="badge">Current Forced: ${forcedNextResult === null ? 'Random' : forcedNextResult}</span>
        </form>
        <form method="POST" action="/admin/settle-now" style="margin-top:10px;">
          <button type="submit" class="btn-violet">Settle Current Round Now</button>
        </form>
      </div>

      <div class="card">
        <h3>Pending Deposit / Withdraw Requests</h3>
        <table>
          <thead><tr><th>ID</th><th>User</th><th>Type</th><th>Amount</th><th>Note</th><th>Action</th></tr></thead>
          <tbody>${pendingRows || '<tr><td colspan="6">Koi pending request nahi hai.</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card">
        <h3>All Users</h3>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Balance</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
      `
    )
  );
});

app.post('/admin/set-result', requireAuth, requireAdmin, (req, res) => {
  const val = req.body.nextNumber;
  forcedNextResult = val === '' ? null : Number(val);
  res.redirect('/admin');
});

app.post('/admin/settle-now', requireAuth, requireAdmin, (req, res) => {
  settleRound();
  res.redirect('/admin');
});

app.post('/admin/tx/:id/approve', requireAuth, requireAdmin, (req, res) => {
  const tx = transactions.find((item) => item.id === Number(req.params.id));
  if (tx && tx.status === 'Pending') {
    const targetUser = users[tx.userEmail];
    tx.status = 'Approved';
    if (tx.type === 'Deposit Request' && targetUser) {
      targetUser.balance += tx.amount;
    }
  }
  res.redirect('/admin');
});

app.post('/admin/tx/:id/reject', requireAuth, requireAdmin, (req, res) => {
  const tx = transactions.find((item) => item.id === Number(req.params.id));
  if (tx && tx.status === 'Pending') {
    const targetUser = users[tx.userEmail];
    tx.status = 'Rejected';
    if (tx.type === 'Withdraw Request' && targetUser) {
      targetUser.balance += tx.amount;
    }
  }
  res.redirect('/admin');
});

app.listen(PORT, () => {
  console.log(`RS Color V2 running on port ${PORT}`);
});
