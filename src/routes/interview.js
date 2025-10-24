// src/routes/interview.js
const axios = require('axios');
const { interviewGet, interviewUpdateStatus, interviewSchedule } = require('../db/cv');
const { INTERVIEW_WEBHOOK_URL } = require('../config/env');

function registerInterviewRoutes(app) {
  // Interview confirmation page
  app.get('/api/interview/:id', (req, res) => {
    const id = req.params.id;
    const rec = interviewGet(id);
    if (!rec) return res.status(404).send('Không tìm thấy ứng viên');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const statusLabel = rec.interview_status === 'accepted' ? 'Đã đồng ý phỏng vấn' : (rec.interview_status === 'declined' ? 'Đã từ chối phỏng vấn' : 'Chưa xác nhận');
    const scheduled = rec.interview_time ? `<p><strong>Lịch phỏng vấn:</strong> ${rec.interview_time}</p>` : '';
    return res.end(`<!doctype html>
<html lang="vi"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Xác nhận phỏng vấn</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,\"Helvetica Neue\",Arial,sans-serif;padding:24px;line-height:1.5} .btn{display:inline-block;padding:8px 12px;border-radius:6px;border:1px solid #ccc;text-decoration:none;color:#111;margin-right:8px} .btn.primary{background:#0ea5e9;color:#fff;border-color:#0ea5e9} .btn.destructive{background:#ef4444;color:#fff;border-color:#ef4444} .meta{color:#555} .row{margin:12px 0}</style>
</head>
<body>
  <h2>Trang xác nhận phỏng vấn</h2>
  <p class="meta">Ứng viên: <strong>${rec.fullName || ''}</strong> — Email: ${rec.email || ''}</p>
  <div class="row"><strong>Trạng thái hiện tại:</strong> <span id="status">${statusLabel}</span></div>
  ${scheduled}
  <div class="row" id="actions">
    <button id="accept" class="btn primary">Đồng ý phỏng vấn</button>
    <button id="decline" class="btn destructive">Từ chối</button>
  </div>
  <div id="msg" class="row meta"></div>
  <script>
    async function call(url, opts){
      const r = await fetch(url, {method: (opts && opts.method) || 'POST', headers:{'Content-Type':'application/json'}, body: opts && opts.body ? JSON.stringify(opts.body) : undefined});
      const d = await r.json().catch(()=>({success:false}));
      if(!r.ok || !d.success){ throw new Error(d.message || 'Lỗi'); }
      return d;
    }
    const id = ${JSON.stringify(String(id))};
    const $ = (s)=>document.querySelector(s);
    const status = $('#status');
    const msg = $('#msg');
    const actions = $('#actions');
    $('#accept').onclick = async ()=>{
      try{ await call('/api/interview/'+id+'/accept');
        status.textContent='Đã đồng ý phỏng vấn';
        msg.textContent='Cảm ơn bạn đã chấp nhận, chúng tôi sẽ gửi email về lịch phỏng vấn cho bạn trong thời gian sớm nhất';
        actions.style.display='none';
      } catch(e){ msg.textContent=e.message; }
    };
    $('#decline').onclick = async ()=>{
      try{ await call('/api/interview/'+id+'/decline');
        status.textContent='Đã từ chối phỏng vấn';
        msg.textContent='Bạn đã từ chối phỏng vấn.';
        actions.style.display='none';
      } catch(e){ msg.textContent=e.message; }
    };
  </script>
</body></html>`);
  });

  app.post('/api/interview/:id/accept', (req, res) => {
    const id = req.params.id;
    const updated = interviewUpdateStatus(id, 'accepted');
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy ứng viên' });
    const io = req.app.get('io');
    if (io) io.emit('interview:status', { id, interview_status: 'accepted' });
    res.json({ success: true, message: 'Đã đồng ý phỏng vấn', data: { id, interview_status: 'accepted' } });
  });

  app.post('/api/interview/:id/decline', (req, res) => {
    const id = req.params.id;
    const updated = interviewUpdateStatus(id, 'declined');
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy ứng viên' });
    const io = req.app.get('io');
    if (io) io.emit('interview:status', { id, interview_status: 'declined' });
    res.json({ success: true, message: 'Đã từ chối phỏng vấn', data: { id, interview_status: 'declined' } });
  });

  app.post('/api/interview/:id/schedule', (req, res) => {
    const id = req.params.id;
    const time = (req.body && req.body.time) || null;
    if (!time) return res.status(400).json({ success: false, message: 'Thiếu thời gian phỏng vấn' });
    const updated = interviewSchedule(id, time);
    if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy ứng viên' });
    interviewUpdateStatus(id, 'accepted');
    const io = req.app.get('io');
    if (io) io.emit('interview:schedule', { id, interview_status: 'accepted', interview_time: time });

    setImmediate(async () => {
      try {
        const rec = interviewGet(id);
        if (rec) {
          const payload = {
            id: rec.id,
            fullName: rec.fullName,
            email: rec.email,
            phone: rec.phone,
            interview_status: 'accepted',
            interview_time: time,
            uploadedAt: rec.uploadedAt,
            status: rec.status,
            file: {
              originalName: rec.originalName,
              storedName: rec.storedName,
              path: rec.path,
              size: rec.size,
              mimetype: rec.mimetype,
            },
          };
          await axios.post(INTERVIEW_WEBHOOK_URL, payload, { timeout: 10000, headers: { 'Content-Type': 'application/json' } });
        }
      } catch (e) {
        console.warn('Gọi webhook interview thất bại:', e.response?.status || e.message);
      }
    });

    res.json({ success: true, message: 'Đã lưu lịch phỏng vấn', data: { id, interview_time: time } });
  });
}

module.exports = { registerInterviewRoutes };