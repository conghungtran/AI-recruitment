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

function jobGet(id) {
  const job = db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(id);
  return job || null;
}

function jobDelete(id) {
  const job = jobGet(id);
  if (!job) return null;
  db.prepare(`DELETE FROM jobs WHERE id = ?`).run(id);
  return job;
}

function jobUpdate(id, jobData) {
  const job = jobGet(id);
  if (!job) return null;
  
  const stmt = db.prepare(`UPDATE jobs SET 
    job_title = @job_title,
    company = @company,
    location = @location,
    salary = @salary,
    job_type = @job_type,
    description = @description,
    requirements = @requirements,
    benefits = @benefits,
    contact_email = @contact_email,
    deadline = @deadline,
    experience = @experience,
    working_hours = @working_hours,
    link_apply = @link_apply
  WHERE id = @id`);
  
  stmt.run({
    id,
    job_title: jobData.job_title,
    company: jobData.company,
    location: jobData.location,
    salary: jobData.salary,
    job_type: jobData.job_type,
    description: jobData.description,
    requirements: jobData.requirements,
    benefits: jobData.benefits,
    contact_email: jobData.contact_email,
    deadline: jobData.deadline,
    experience: jobData.experience,
    working_hours: jobData.working_hours,
    link_apply: jobData.link_apply,
  });
  
  return jobGet(id);
}

module.exports = { jobInsert, jobList, jobGet, jobDelete, jobUpdate };
