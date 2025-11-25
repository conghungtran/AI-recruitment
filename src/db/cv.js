// src/db/cv.js
const fs = require('fs');
const path = require('path');
const db = require('./index');
const { PROJECT_ROOT } = require('../config/env');

function cvInsert(rec) {
  const stmt = db.prepare(`INSERT INTO cv_uploads (
    id, fullName, email, phone, originalName, storedName, path, size, mimetype, status, uploadedAt, deleted, job_id, candidate_token, cv_status
  ) VALUES (@id, @fullName, @email, @phone, @originalName, @storedName, @path, @size, @mimetype, @status, @uploadedAt, 0, @job_id, @candidate_token, @cv_status)`);
  stmt.run(rec);
}

function cvList({ q = '', page = 1, pageSize = 20 }) {
  const where = ['deleted = 0'];
  const params = {};
  if (q) {
    where.push("(lower(fullName||' '||email||' '||phone||' '||originalName||' '||storedName) LIKE @q)");
    params.q = `%${q.toLowerCase()}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(1) as c FROM cv_uploads ${whereSql}`).get(params).c;
  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(`SELECT * FROM cv_uploads ${whereSql} ORDER BY uploadedAt DESC LIMIT @pageSize OFFSET @offset`)
    .all({ ...params, pageSize, offset });
  const items = rows.map((r) => ({
    id: r.id,
    fullName: r.fullName,
    email: r.email,
    phone: r.phone,
    file: {
      originalName: r.originalName,
      storedName: r.storedName,
      path: r.path,
      size: r.size,
      mimetype: r.mimetype,
    },
    status: r.status,
    uploadedAt: r.uploadedAt,
    interview_status: r.interview_status || null,
    interview_time: r.interview_time || null,
    job_id: r.job_id || null,
    cv_status: r.cv_status || 'applied',
    candidate_token: r.candidate_token || null,
  }));
  return { total, items };
}

function cvSoftDelete(id) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  try {
    const abs = path.join(PROJECT_ROOT, rec.path.replace(/^\/+/, ''));
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch (e) {
    console.warn('Không thể xóa tệp:', e.message);
  }
  db.prepare(`UPDATE cv_uploads SET deleted = 1 WHERE id = ?`).run(id);
  return {
    id: rec.id,
    fullName: rec.fullName,
    email: rec.email,
    phone: rec.phone,
    file: {
      originalName: rec.originalName,
      storedName: rec.storedName,
      path: rec.path,
      size: rec.size,
      mimetype: rec.mimetype,
    },
    deleted: 1,
    deletedAt: new Date().toISOString(),
  };
}

function cvUpdateStatus(id, status, note) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  const statusUpdatedAt = new Date().toISOString();
  db.prepare(`UPDATE cv_uploads SET status = @status, statusUpdatedAt = @statusUpdatedAt WHERE id = @id`).run({ id, status, statusUpdatedAt });
  return {
    id: rec.id,
    fullName: rec.fullName,
    email: rec.email,
    phone: rec.phone,
    file: {
      originalName: rec.originalName,
      storedName: rec.storedName,
      path: rec.path,
      size: rec.size,
      mimetype: rec.mimetype,
    },
    status,
    statusUpdatedAt,
    interview_status: rec.interview_status,
    interview_time: rec.interview_time,
    job_id: rec.job_id,
  };
}

function cvUpdateStage(id, stage) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  const v = String(stage || '').toLowerCase() || 'applied';
  db.prepare(`UPDATE cv_uploads SET cv_status = @v WHERE id = @id`).run({ id, v });
  return { ...rec, cv_status: v };
}

function cvBulkUpdateStage(ids, stage) {
  const v = String(stage || '').toLowerCase() || 'applied';
  const stmt = db.prepare(`UPDATE cv_uploads SET cv_status = @v WHERE id = @id`);
  let count = 0;
  for (const id of ids) {
    stmt.run({ id, v });
    count++;
  }
  return { updated: count, stage: v };
}

function cvGetByToken(token) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE candidate_token = ? AND deleted = 0`).get(token);
  return rec || null;
}

function notesAdd(cv_id, note, author) {
  const stmt = db.prepare(`INSERT INTO cv_notes (cv_id, author, note) VALUES (?, ?, ?)`);
  const info = stmt.run(cv_id, author || null, note);
  return { id: info.lastInsertRowid, cv_id, note, author: author || null };
}

function notesList(cv_id) {
  const rows = db.prepare(`SELECT * FROM cv_notes WHERE cv_id = ? ORDER BY created_at DESC`).all(cv_id);
  return rows;
}

function tagsEnsure(name) {
  const n = String(name).trim().toLowerCase();
  if (!n) return null;
  const ex = db.prepare(`SELECT * FROM cv_tags WHERE name = ?`).get(n);
  if (ex) return ex;
  const info = db.prepare(`INSERT INTO cv_tags (name) VALUES (?)`).run(n);
  return { id: info.lastInsertRowid, name: n };
}

function tagsList(cv_id) {
  const rows = db.prepare(`
    SELECT t.id, t.name
    FROM cv_tag_map m JOIN cv_tags t ON t.id = m.tag_id
    WHERE m.cv_id = ?
  `).all(cv_id);
  return rows;
}

function tagsAdd(cv_id, name) {
  const tag = tagsEnsure(name);
  if (!tag) return null;
  db.prepare(`INSERT OR IGNORE INTO cv_tag_map (cv_id, tag_id) VALUES (?, ?)`)
    .run(cv_id, tag.id);
  return tag;
}

function tagsRemove(cv_id, name) {
  const tag = db.prepare(`SELECT * FROM cv_tags WHERE name = ?`).get(String(name).trim().toLowerCase());
  if (!tag) return 0;
  const info = db.prepare(`DELETE FROM cv_tag_map WHERE cv_id = ? AND tag_id = ?`).run(cv_id, tag.id);
  return info.changes || 0;
}

function findDuplicate(email, job_id) {
  if (!email || !job_id) return null;
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE lower(email)=lower(?) AND job_id = ? AND deleted = 0 ORDER BY uploadedAt DESC LIMIT 1`).get(email, job_id);
  return rec || null;
}

function interviewGet(id) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  return rec || null;
}

function interviewUpdateStatus(id, istatus) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  const v = istatus; // 'accepted' | 'declined' | null
  db.prepare(`UPDATE cv_uploads SET interview_status = @v WHERE id = @id`).run({ id, v });
  const updated = { ...rec, interview_status: v };
  return updated;
}

function interviewSchedule(id, timeISO) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  db.prepare(`UPDATE cv_uploads SET interview_time = @timeISO WHERE id = @id`).run({ id, timeISO });
  const updated = { ...rec, interview_time: timeISO };
  return updated;
}

function exportCsv({ q = '' }) {
  const where = ['deleted = 0'];
  const params = {};
  if (q) { where.push("(lower(fullName||' '||email||' '||phone||' '||originalName) LIKE @q)"); params.q = `%${q.toLowerCase()}%`; }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM cv_uploads ${whereSql} ORDER BY uploadedAt DESC`).all(params);
  const headers = ['id','fullName','email','phone','originalName','storedName','path','size','mimetype','status','cv_status','uploadedAt','interview_status','interview_time','job_id'];
  const toCsv = (v)=>`"${String(v ?? '').replace(/"/g,'""')}"`;
  const lines = [headers.join(',')];
  for (const r of rows) {
    const line = [r.id,r.fullName,r.email,r.phone,r.originalName,r.storedName,r.path,r.size,r.mimetype,r.status,r.cv_status,r.uploadedAt,r.interview_status,r.interview_time,r.job_id].map(toCsv).join(',');
    lines.push(line);
  }
  return lines.join('\n');
}

module.exports = {
  cvInsert,
  cvList,
  cvSoftDelete,
  cvUpdateStatus,
  cvUpdateStage,
  cvBulkUpdateStage,
  cvGetByToken,
  notesAdd,
  notesList,
  tagsList,
  tagsAdd,
  tagsRemove,
  exportCsv,
  findDuplicate,
  interviewGet,
  interviewUpdateStatus,
  interviewSchedule,
};
