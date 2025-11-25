// src/routes/email.js
const axios = require('axios');
const { EMAIL_WEBHOOK_URL } = require('../config/env');

function registerEmailRoutes(app) {
  app.post('/api/email/send', async (req, res) => {
    try {
      const { to, template, vars } = req.body || {};
      if (!to || !template) {
        return res.status(400).json({ success: false, message: 'Thiếu to hoặc template' });
      }
      const payload = { to, template, vars: vars || {} };
      const r = await axios.post(EMAIL_WEBHOOK_URL, payload, { headers: { 'Content-Type': 'application/json' }, timeout: 10000 });
      return res.json({ success: true, data: r.data });
    } catch (e) {
      console.warn('Email send failed:', e.response?.status || e.message);
      return res.status(500).json({ success: false, message: 'Không thể gửi email' });
    }
  });
}

module.exports = { registerEmailRoutes };