// src/server/http.js
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

function createServers(app) {
  const httpServer = http.createServer(app);
  let httpsServer = null;
  try {
    const SSL_DIR = path.resolve(__dirname, '../../ssl');
    const keyPath = path.join(SSL_DIR, 'private.key');
    const certPath = path.join(SSL_DIR, 'certificate.crt');
    const caPath = path.join(SSL_DIR, 'ca_bundle.crt');
    if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
      const httpsOpts = {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      };
      if (fs.existsSync(caPath)) httpsOpts.ca = fs.readFileSync(caPath);
      httpsServer = https.createServer(httpsOpts, app);
    }
  } catch (e) {
    console.warn('Không thể khởi tạo HTTPS:', e.message);
  }
  return { httpServer, httpsServer };
}

module.exports = { createServers };