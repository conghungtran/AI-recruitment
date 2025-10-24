// src/routes/health.js
function registerHealth(app) {
  app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
  });
}

module.exports = { registerHealth };