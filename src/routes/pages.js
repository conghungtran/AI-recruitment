// src/routes/pages.js
const path = require('path');
const express = require('express');
const { PUBLIC_DIR } = require('../config/env');

function registerPages(app) {
  // Serve static pages
  app.get('/', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'dashboard.html'));
  });
  app.get('/cv-upload', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'cv-upload.html'));
  });
  app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'dashboard.html'));
  });
  app.get('/post-job', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'post-job.html'));
  });
}

module.exports = { registerPages };