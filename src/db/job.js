// src/db/job.js
const db = require('./index');

function jobInsert(job) {
  const stmt = db.prepare(`INSERT INTO jobs (
    id, job_title, company, location, salary, job_type, description, requirements, benefits, contact_email, deadline, experience, working_hours, submission_time, source, link_apply
  ) VALUES (@id, @job_title, @company, @location, @salary, @job_type, @description, @requirements, @benefits, @contact_email, @deadline, @experience, @working_hours, @submission_time, @source, @link_apply)`);
  stmt.run(job);
}

function jobList({ q = '', page = 1, pageSize = 20 }) {
  const where = [];
  const params = {};
  if (q) {
    where.push("(lower(job_title||' '||company||' '||location) LIKE @q)");
    params.q = `%${q.toLowerCase()}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(1) as c FROM jobs ${whereSql}`).get(params).c;
  const offset = (page - 1) * pageSize;
  const items = db.prepare(`SELECT * FROM jobs ${whereSql} ORDER BY submission_time DESC LIMIT @pageSize OFFSET @offset`).all({ ...params, pageSize, offset });
  return { total, items };
}

module.exports = { jobInsert, jobList };
