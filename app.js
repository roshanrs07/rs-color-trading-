const express = require('express');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@rsv.local').trim().toLowerCase();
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

const users = {
  [ADMIN_EMAIL]: {
    name: 'Admin',
    email: ADMIN_EMAIL,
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
  if (!req.user) {
    return res.redirect('/login');
  }
  if (req.user.role === 'admin' || req.user.email === ADMIN_EMAIL || req.user.email === 'admin@rsv.local') {
    req.user.role = 'admin';
    return next();
  }
  return res.status(403).send('Admin access only');
}

app.get('/manifest.json', (req, res) => {
  res.json({
    name: 'RS Color App',
    short_name: 'RS Color',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#1e293b',
    icons: [
      {
        src: '
