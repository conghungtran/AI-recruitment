// src/config/env.js
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "../../");

const PORT = process.env.PORT;
const HTTPS_PORT = process.env.HTTPS_PORT || 4444;

const ALLOWED_ORIGINS = [
  "http://localhost:5678",
  "http://127.0.0.1:3000",
  "http://0.0.0.0:3000",
  "https://hung.pxus.live",
];

const DB_PATH = path.join(PROJECT_ROOT, "data.sqlite");
const UPLOAD_DIR = path.join(PROJECT_ROOT, "uploads");
const PUBLIC_DIR = path.join(PROJECT_ROOT, "public");

const N8N_WEBHOOK_URL =
  process.env.N8N_WEBHOOK_URL ||
  "http://localhost:5678/webhook/job-recruitment";
const CV_N8N_WEBHOOK_URL =
  process.env.CV_N8N_WEBHOOK_URL || "http://localhost:5678/webhook/get-cv";
const CV_ACCEPT_WEBHOOK_BASE =
  process.env.CV_ACCEPT_WEBHOOK_BASE ||
  "http://localhost:5678/webhook/accept-cv";
const INTERVIEW_WEBHOOK_URL =
  process.env.INTERVIEW_WEBHOOK_URL ||
  "http://localhost:5678/webhook/interview";
const EMAIL_WEBHOOK_URL =
  process.env.EMAIL_WEBHOOK_URL || "http://localhost:5678/webhook/email-send";
const QUIZ_COMPLETED_WEBHOOK_URL =
  process.env.QUIZ_COMPLETED_WEBHOOK_URL ||
  "http://localhost:5678/webhook/quiz-completed";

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
