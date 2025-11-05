// src/routes/cv.js
const axios = require('axios');
const { upload } = require('../services/upload');
const { CV_N8N_WEBHOOK_URL, CV_ACCEPT_WEBHOOK_BASE } = require('../config/env');
const { cvInsert, cvList, cvSoftDelete, cvUpdateStatus } = require('../db/cv');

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

      const record = {
        id: Date.now(),
        fullName,
        email,
        phone: phone || '',
        job_id: jobId ? parseInt(jobId, 10) : null,
        file: {
          originalName: req.file.originalname,
          storedName: req.file.filename,
          path: `/uploads/${req.file.filename}`,
          size: req.file.size,
          mimetype: req.file.mimetype,
        },
        status: null,
        uploadedAt: new Date().toISOString(),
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
        const payload = { id: record.id, name: fullName, email, phone, cv_path: cvPathAbs, job_id: record.job_id };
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