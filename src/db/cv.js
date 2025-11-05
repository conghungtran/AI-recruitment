// src/db/cv.js
const fs = require('fs');
const path = require('path');
const db = require('./index');
const { PROJECT_ROOT } = require('../config/env');

function cvInsert(rec) {
  const stmt = db.prepare(`INSERT INTO cv_uploads (
    id, fullName, email, phone, originalName, storedName, path, size, mimetype, status, uploadedAt, deleted, job_id
  ) VALUES (@id, @fullName, @email, @phone, @originalName, @storedName, @path, @size, @mimetype, @status, @uploadedAt, 0, @job_id)`);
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

module.exports = {
  cvInsert,
  cvList,
  cvSoftDelete,
  cvUpdateStatus,
  interviewGet,
  interviewUpdateStatus,
  interviewSchedule,
};
