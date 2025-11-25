// src/routes/cv.js
const axios = require('axios');
const crypto = require('crypto');
const { upload } = require('../services/upload');
const { CV_N8N_WEBHOOK_URL, CV_ACCEPT_WEBHOOK_BASE } = require('../config/env');
const { 
  cvInsert, cvList, cvSoftDelete, cvUpdateStatus,
  cvUpdateStage, cvBulkUpdateStage, cvGetByToken,
  notesAdd, notesList, tagsList, tagsAdd, tagsRemove,
  exportCsv, findDuplicate,
} = require('../db/cv');

function genToken() {
  return crypto.randomBytes(16).toString('hex');
}

function registerCvRoutes(app) {
  // Upload CV endpoint
  app.post('/api/upload-cv', upload.single('cvFile'), async (req, res) => {
    try {
      const { fullName, email, phone, jobId } = req.body;
      if (!fullName || !email) {
        return res.status(400).json({ success: false, message: 'Thiếu thông tin bắt buộc: Họ và Tên, Email' });
      }
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Vui lòng tải lên tệp CV' });
      }

      // Dedup check by email + job
      let stage = 'applied';
      const job_id_val = jobId ? parseInt(jobId, 10) : null;
      try {
        const dup = findDuplicate(email, job_id_val);
        if (dup) stage = 'duplicate';
      } catch {}

      const record = {
        id: Date.now(),
        fullName,
        email,
        phone: phone || '',
        job_id: job_id_val,
        file: {
          originalName: req.file.originalname,
          storedName: req.file.filename,
          path: `/uploads/${req.file.filename}`,
          size: req.file.size,
          mimetype: req.file.mimetype,
        },
        status: null,
        uploadedAt: new Date().toISOString(),
        candidate_token: genToken(),
        cv_status: stage,
      };

      try {
        cvInsert({
          id: record.id,
          fullName: record.fullName,
          email: record.email,
          phone: record.phone,
          originalName: record.file.originalName,
          storedName: record.file.storedName,
          path: record.file.path,
          size: record.file.size,
          mimetype: record.file.mimetype,
          status: record.status,
          uploadedAt: record.uploadedAt,
          job_id: record.job_id,
          candidate_token: record.candidate_token,
          cv_status: record.cv_status,
        });
      } catch (e) {
        console.error('Không thể lưu CV vào DB:', e.message);
      }

      // Realtime
      const io = req.app.get('io');
      if (io) io.emit('cv:new', record);

      res.json({ success: true, message: 'Tải CV thành công!', data: record });

      // Background webhook to n8n
      const cvPathAbs = `${record.file.storedName}`;
      setImmediate(() => {
        const payload = { id: record.id, name: fullName, email, phone, cv_path: cvPathAbs, job_id: record.job_id, candidate_token: record.candidate_token, cv_status: record.cv_status };
        const config = { headers: { 'Content-Type': 'application/json' }, timeout: 10000 };
        async function postTo(url) {
          try {
            const resp = await axios.post(url, payload, config);
            return { ok: true, data: resp.data };
          } catch (e) {
            const status = e.response?.status;
            const body = e.response?.data;
            console.warn(`Không thể gửi dữ liệu CV tới n8n (${url}) -> status: ${status || 'n/a'}`,
              typeof body === 'string' ? body : JSON.stringify(body || {}));
            return { ok: false, status };
          }
        }
        (async () => {
          const res1 = await postTo(CV_N8N_WEBHOOK_URL);
          if (!res1.ok && /\/webhook\//.test(CV_N8N_WEBHOOK_URL)) {
            const fallback = CV_N8N_WEBHOOK_URL.replace('/webhook/', '/webhook-test/');
            await postTo(fallback);
          }
        })().catch((e) => console.warn('Lỗi không xác định khi gửi CV tới n8n:', e.message));
      });
    } catch (error) {
      console.error('❌ Lỗi upload CV:', error.message);
      return res.status(500).json({ success: false, message: error.message || 'Có lỗi xảy ra khi tải lên CV. Vui lòng thử lại sau.' });
    }
  });

  // Candidate portal by token
  app.get('/api/candidate/:token', (req, res) => {
    const token = req.params.token;
    const rec = cvGetByToken(token);
    if (!rec) return res.status(404).json({ success: false, message: 'Không tìm thấy ứng viên' });
    return res.json({ success: true, data: {
      id: rec.id,
      fullName: rec.fullName,
      email: rec.email,
      phone: rec.phone,
      uploadedAt: rec.uploadedAt,
      status: rec.status,
      cv_status: rec.cv_status,
      interview_status: rec.interview_status || null,
      interview_time: rec.interview_time || null,
      job_id: rec.job_id || null,
    }});
  });

  // Update stage (pipeline)
  app.post('/api/cv/stage', (req, res) => {
    const { id, stage } = req.body || {};
    if (!id || !stage) return res.status(400).json({ success: false, message: 'Thiếu id hoặc stage' });
    const updated = cvUpdateStage(id, stage);
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy CV' });
    const io = req.app.get('io');
    if (io) io.emit('cv:stage', { id, cv_status: updated.cv_status });
    return res.json({ success: true, message: 'Đã cập nhật giai đoạn', data: { id, cv_status: updated.cv_status } });
  });

  app.post('/api/cv/bulk-stage', (req, res) => {
    const { ids, stage } = req.body || {};
    if (!Array.isArray(ids) || !ids.length || !stage) return res.status(400).json({ success: false, message: 'Thiếu ids hoặc stage' });
    const result = cvBulkUpdateStage(ids, stage);
    return res.json({ success: true, message: 'Đã cập nhật', data: result });
  });

  // Notes
  app.get('/api/cv/:id/notes', (req, res) => {
    const id = req.params.id;
    const items = notesList(id);
    return res.json({ success: true, items });
  });

  app.post('/api/cv/:id/notes', (req, res) => {
    const id = req.params.id;
    const { note, author } = req.body || {};
    if (!note || !String(note).trim()) return res.status(400).json({ success: false, message: 'Thiếu nội dung ghi chú' });
    const item = notesAdd(id, String(note).trim(), author || null);
    return res.json({ success: true, data: item });
  });

  // Tags
  app.get('/api/cv/:id/tags', (req, res) => {
    const id = req.params.id;
    const items = tagsList(id);
    return res.json({ success: true, items });
  });

  app.post('/api/cv/:id/tags', (req, res) => {
    const id = req.params.id;
    const { name } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: 'Thiếu tên tag' });
    const tag = tagsAdd(id, name);
    if (!tag) return res.status(400).json({ success: false, message: 'Tag không hợp lệ' });
    return res.json({ success: true, data: tag });
  });

  app.delete('/api/cv/:id/tags', (req, res) => {
    const id = req.params.id;
    const { name } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: 'Thiếu tên tag' });
    const removed = tagsRemove(id, name);
    return res.json({ success: true, removed });
  });

  // Export CSV
  app.get('/api/cv/export', (req, res) => {
    const q = (req.query.q || '').toString();
    const csv = exportCsv({ q });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="applications.csv"`);
    return res.end(csv);
  });

  // List CVs
  app.get('/api/cv', (req, res) => {
    const q = (req.query.q || '').toString();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '20', 10)));
    try {
      const { total, items } = cvList({ q, page, pageSize });
      res.json({ success: true, items, total, page, pageSize });
    } catch (e) {
      console.error(e);
      res.status(500).json({ success: false, message: 'Không thể lấy danh sách CV' });
    }
  });

  // Delete CV
  app.delete('/api/cv/:id', (req, res) => {
    const id = req.params.id;
    const rec = cvSoftDelete(id);
    if (!rec) return res.status(404).json({ success: false, message: 'Không tìm thấy CV' });
    res.json({ success: true, message: 'Đã xóa CV', data: rec });
  });

  // Update CV status (server-to-server from n8n)
  app.post('/api/cv/status', async (req, res) => {
    try {
      const { id, status, note } = req.body || {};
      if (!id || typeof status === 'undefined') {
        return res.status(400).json({ success: false, message: 'Thiếu id hoặc status' });
      }
      const s = (status === 1 || status === '1' || status === true || status === 'true' || status === 'approved') ? 1 : 0;
      const updated = cvUpdateStatus(id, s, note);
      if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy CV' });
      const io = req.app.get('io');
      if (io) io.emit('cv:status', { id: updated.id, status: s, statusUpdatedAt: updated.statusUpdatedAt });
      return res.json({ success: true, message: 'Đã cập nhật trạng thái', data: updated });
    } catch (e) {
      console.error('Lỗi /api/cv/status:', e.message);
      return res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
    }
  });

  // Accept/Reject CV via link
  app.get('/cv/accept/:id/:status', async (req, res) => {
    try {
      const id = req.params.id;
      const s = req.params.status === '1' ? 1 : 0;
      const updated = cvUpdateStatus(id, s);
      if (!updated) return res.status(404).send('Không tìm thấy CV');
      const io = req.app.get('io');
      if (io) io.emit('cv:status', { id: updated.id, status: s, statusUpdatedAt: updated.statusUpdatedAt });

      setImmediate(async () => {
        const url = `${CV_ACCEPT_WEBHOOK_BASE}/${id}/${s}`;
        try { await axios.post(url, {}, { timeout: 10000 }); }
        catch (e) { console.warn('Gọi n8n accept-cv thất bại:', e.response?.status || e.message); }
      });

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(`<html><body style="font-family: sans-serif; padding:20px;">
        <h3>✅ Đã cập nhật trạng thái CV (#${id}) thành: ${s === 1 ? 'ĐÁP ỨNG' : 'KHÔNG ĐÁP ỨNG'}</h3>
        <p>Bạn có thể đóng tab này. Dashboard sẽ tự động cập nhật.</p>
        <a href="/" style="display:inline-block;margin-top:10px;">← Quay về Dashboard</a>
      </body></html>`);
    } catch (e) {
      console.error('Lỗi accept-cv:', e.message);
      return res.status(500).send('Lỗi máy chủ');
    }
  });
}

module.exports = { registerCvRoutes };
