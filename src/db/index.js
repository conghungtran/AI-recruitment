// src/db/index.js
const path = require('path');
const Database = require('better-sqlite3');
const { DB_PATH } = require('../config/env');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS cv_uploads (
  id INTEGER PRIMARY KEY,
  fullName TEXT,
  email TEXT,
  phone TEXT,
  originalName TEXT,
  storedName TEXT,
  path TEXT,
  size INTEGER,
  mimetype TEXT,
  status INTEGER,
  statusUpdatedAt TEXT,
  uploadedAt TEXT,
  deleted INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  job_title TEXT,
  company TEXT,
  location TEXT,
  salary TEXT,
  job_type TEXT,
  description TEXT,
  requirements TEXT,
  benefits TEXT,
  contact_email TEXT,
  deadline TEXT,
  experience TEXT,
  working_hours TEXT,
  submission_time TEXT,
  source TEXT,
  link_apply TEXT
);

-- Notes for applications
CREATE TABLE IF NOT EXISTS cv_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cv_id INTEGER NOT NULL,
  author TEXT,
  note TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (cv_id) REFERENCES cv_uploads(id)
);

-- Tags and mapping
CREATE TABLE IF NOT EXISTS cv_tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cv_tag_map (
  cv_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (cv_id, tag_id),
  FOREIGN KEY (cv_id) REFERENCES cv_uploads(id),
  FOREIGN KEY (tag_id) REFERENCES cv_tags(id)
);
`);

// Quiz tables
db.exec(`
CREATE TABLE IF NOT EXISTS quiz_sessions (
  id INTEGER PRIMARY KEY,
  cv_id INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  total_questions INTEGER,
  time_per_question INTEGER DEFAULT 60,
  started_at TEXT,
  completed_at TEXT,
  score REAL,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (cv_id) REFERENCES cv_uploads(id)
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_order INTEGER NOT NULL,
  answer TEXT,
  submitted_at TEXT,
  time_taken INTEGER,
  FOREIGN KEY (session_id) REFERENCES quiz_sessions(id)
);
`);

// Migrations for interview columns and new features
try {
  const cols = db.prepare('PRAGMA table_info(cv_uploads)').all();
  const hasInterviewStatus = cols.some((c) => c.name === 'interview_status');
  const hasInterviewTime = cols.some((c) => c.name === 'interview_time');
  const hasCvStatus = cols.some((c) => c.name === 'cv_status');
  const hasJobId = cols.some((c) => c.name === 'job_id');
  const hasCandidateToken = cols.some((c) => c.name === 'candidate_token');
  if (!hasInterviewStatus) db.exec('ALTER TABLE cv_uploads ADD COLUMN interview_status TEXT');
  if (!hasInterviewTime) db.exec('ALTER TABLE cv_uploads ADD COLUMN interview_time TEXT');
  if (!hasCvStatus) db.exec("ALTER TABLE cv_uploads ADD COLUMN cv_status TEXT DEFAULT 'checking'");
  if (!hasJobId) db.exec('ALTER TABLE cv_uploads ADD COLUMN job_id INTEGER');
  if (!hasCandidateToken) db.exec('ALTER TABLE cv_uploads ADD COLUMN candidate_token TEXT');
  // Ensure unique token via index (allows multiple NULLs)
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_cv_candidate_token ON cv_uploads(candidate_token)');
} catch (e) {
  console.warn('Migration check failed:', e.message);
}

module.exports = db;
