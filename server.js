require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { Server } = require("socket.io");
const path = require("path");

// Local modules
const CONFIG = require("./src/config/env");
require("./src/db"); // initialize DB
const { createServers } = require("./src/server/http");
const { registerPages } = require("./src/routes/pages");
const { registerCvRoutes } = require("./src/routes/cv");
const { registerInterviewRoutes } = require("./src/routes/interview");
const { registerJobRoutes } = require("./src/routes/jobs");
const { registerQuizRoutes } = require("./src/routes/quiz");
const { registerEmailRoutes } = require("./src/routes/email");
const { registerHealth } = require("./src/routes/health");

const app = express();

// Middleware
app.use(
  cors({
    origin: CONFIG.ALLOWED_ORIGINS,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Static
app.use(express.static("public"));
app.use("/uploads", express.static(CONFIG.UPLOAD_DIR));

// Routes
registerPages(app);
registerCvRoutes(app);
registerInterviewRoutes(app);
registerJobRoutes(app);
registerQuizRoutes(app);
registerEmailRoutes(app);
registerHealth(app);

// Servers
const { httpServer, httpsServer } = createServers(app);
const io = new Server(httpsServer || httpServer, {
  cors: { origin: CONFIG.ALLOWED_ORIGINS, methods: ["GET", "POST"], credentials: true },
});
app.set("io", io);

if (httpsServer) {
  httpsServer.listen(CONFIG.HTTPS_PORT, '0.0.0.0', () => {
    console.log(`🔒 HTTPS server đang chạy trên 0.0.0.0:${CONFIG.HTTPS_PORT}`);
    console.log(`🌐 Truy cập: https://conghung.servegame.com`);
  });
}

httpServer.listen(CONFIG.PORT, '0.0.0.0', () => {
  console.log(`🚀 HTTP server đang chạy trên 0.0.0.0:${CONFIG.PORT}`);
  console.log(`📝 Truy cập: http://0.0.0.0:${CONFIG.PORT}`);
});

module.exports = app;
