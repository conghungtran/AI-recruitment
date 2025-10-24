// src/routes/jobs.js
const axios = require('axios');
const { jobInsert, jobList, jobGet, jobDelete, jobUpdate } = require('../db/job');
const { N8N_WEBHOOK_URL } = require('../config/env');

function registerJobRoutes(app) {
  // Submit job
  app.post('/api/submit-job', async (req, res) => {
    try {
      const requiredFields = ['job_title', 'company', 'location', 'salary', 'contact_email', 'link_apply'];
      for (const field of requiredFields) {
        if (!req.body[field]) {
          return res.status(400).json({ success: false, message: `Thiếu trường bắt buộc: ${field}` });
        }
      }

      const jobId = Date.now();
      const jobData = {
        id: jobId,
        job_title: req.body.job_title,
        company: req.body.company,
        location: req.body.location,
        salary: req.body.salary,
        job_type: req.body.job_type || 'Full-time',
        description: req.body.description || '',
        requirements: req.body.requirements || '',
        benefits: req.body.benefits || 'Theo chính sách công ty',
        contact_email: req.body.contact_email,
        deadline: req.body.deadline || '',
        experience: req.body.experience || 'Không yêu cầu',
        working_hours: req.body.working_hours || 'Giờ hành chính',
        submission_time: new Date().toISOString(),
        source: 'website-form',
        link_apply: req.body.link_apply,
      };

      try { jobInsert(jobData); } catch (e) { console.error('Không thể lưu job vào DB:', e.message); }

      const n8nResponse = await axios.post(
        N8N_WEBHOOK_URL,
        JSON.stringify(jobData),
        { headers: { 'Content-Type': 'application/json', 'User-Agent': 'Job-Recruitment-Backend/1.0', Accept: 'application/json' }, timeout: 10000 },
      );

      res.json({ success: true, message: 'Đăng bài tuyển dụng thành công!', data: n8nResponse.data, job_id: jobId });
    } catch (error) {
      console.error('❌ Lỗi khi gửi dữ liệu đến n8n:', error.message);
      let errorMessage = 'Có lỗi xảy ra khi xử lý dữ liệu';
      if (error.code === 'ECONNREFUSED') errorMessage = 'Không thể kết nối đến hệ thống xử lý. Vui lòng thử lại sau.';
      else if (error.response) errorMessage = `Lỗi từ hệ thống: ${error.response.status} - ${error.response.statusText}`;
      else if (error.request) errorMessage = 'Không nhận được phản hồi từ hệ thống. Vui lòng kiểm tra kết nối.';
      res.status(500).json({ success: false, message: errorMessage, error: process.env.NODE_ENV === 'development' ? error.message : undefined });
    }
  });

  // List jobs
  app.get('/api/post-job', (req, res) => {
    const q = (req.query.q || '').toString();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '20', 10)));
    try {
      const { total, items } = jobList({ q, page, pageSize });
      res.json({ success: true, items, total, page, pageSize });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Không thể lấy danh sách bài đăng' });
    }
  });

  // Get single job
  app.get('/api/jobs/:id', (req, res) => {
    const id = req.params.id;
    try {
      const job = jobGet(id);
      if (!job) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy job' });
      }
      res.json({ success: true, data: job });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Lỗi khi lấy thông tin job' });
    }
  });

  // Delete job
  app.delete('/api/jobs/:id', (req, res) => {
    const id = req.params.id;
    try {
      const job = jobDelete(id);
      if (!job) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy job' });
      }
      res.json({ success: true, message: 'Đã xóa job thành công', data: job });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Lỗi khi xóa job' });
    }
  });

  // Update job
  app.put('/api/jobs/:id', (req, res) => {
    const id = req.params.id;
    try {
      const requiredFields = ['job_title', 'company', 'location', 'salary', 'contact_email', 'link_apply'];
      for (const field of requiredFields) {
        if (!req.body[field]) {
          return res.status(400).json({ success: false, message: `Thiếu trường bắt buộc: ${field}` });
        }
      }

      const jobData = {
        job_title: req.body.job_title,
        company: req.body.company,
        location: req.body.location,
        salary: req.body.salary,
        job_type: req.body.job_type || 'Full-time',
        description: req.body.description || '',
        requirements: req.body.requirements || '',
        benefits: req.body.benefits || '',
        contact_email: req.body.contact_email,
        deadline: req.body.deadline || '',
        experience: req.body.experience || '',
        working_hours: req.body.working_hours || '',
        link_apply: req.body.link_apply,
      };

      const updatedJob = jobUpdate(id, jobData);
      if (!updatedJob) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy job' });
      }

      res.json({ success: true, message: 'Cập nhật job thành công', data: updatedJob });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Lỗi khi cập nhật job' });
    }
  });
}

module.exports = { registerJobRoutes };
