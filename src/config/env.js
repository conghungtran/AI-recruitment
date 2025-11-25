// src/config/env.js
const path = require('path');

const PROJECT_ROOT = path.resolve(__dirname, '../../');

const PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5500',
  'https://conghung.servegame.com',
];

const DB_PATH = path.join(PROJECT_ROOT, 'data.sqlite');
const UPLOAD_DIR = path.join(PROJECT_ROOT, 'uploads');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;
const CV_N8N_WEBHOOK_URL = process.env.CV_N8N_WEBHOOK_URL || 'http://localhost:5678/webhook-test/get-cv';
const CV_ACCEPT_WEBHOOK_BASE = process.env.CV_ACCEPT_WEBHOOK_BASE || 'http://localhost:5678/webhook-test/accept-cv';
const INTERVIEW_WEBHOOK_URL = process.env.INTERVIEW_WEBHOOK_URL || 'http://localhost:5678/webhook/interview';
const EMAIL_WEBHOOK_URL = process.env.EMAIL_WEBHOOK_URL || 'http://localhost:5678/webhook/email-send';
const QUIZ_COMPLETED_WEBHOOK_URL = process.env.QUIZ_COMPLETED_WEBHOOK_URL || 'http://localhost:5678/webhook-test/quiz-completed';


module.exports = {
  PROJECT_ROOT,
  PORT,
  HTTPS_PORT,
  ALLOWED_ORIGINS,
  DB_PATH,
  UPLOAD_DIR,
  PUBLIC_DIR,
  N8N_WEBHOOK_URL,
  CV_N8N_WEBHOOK_URL,
  CV_ACCEPT_WEBHOOK_BASE,
  INTERVIEW_WEBHOOK_URL,
  EMAIL_WEBHOOK_URL,
  QUIZ_COMPLETED_WEBHOOK_URL,
};
