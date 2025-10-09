const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const axios = require("axios");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const http = require("http");
const { Server } = require("socket.io");
const Database = require("better-sqlite3");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:5500",
    ],
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Initialize SQLite DB
const DB_PATH = path.join(__dirname, "data.sqlite");
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS cv_uploads (
  id INTEGER PRIMARY KEY,
  fullName TEXT,
  email TEXT,
  phone TEXT,
  originalName TEXT,
  storedName TEXT,
  path TEXT,
  size INTEGER,
  mimetype TEXT,
  status INTEGER,
  statusUpdatedAt TEXT,
  uploadedAt TEXT,
  deleted INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  job_title TEXT,
  company TEXT,
  location TEXT,
  salary TEXT,
  job_type TEXT,
  description TEXT,
  requirements TEXT,
  benefits TEXT,
  contact_email TEXT,
  deadline TEXT,
  experience TEXT,
  working_hours TEXT,
  submission_time TEXT,
  source TEXT,
  link_apply TEXT
);
`);

// Ensure uploads directory exists
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// SQLite helpers
const LOG_FILE = path.join(UPLOAD_DIR, "cv-uploads.log");

function cvInsert(rec) {
  const stmt = db.prepare(`INSERT INTO cv_uploads (
    id, fullName, email, phone, originalName, storedName, path, size, mimetype, status, uploadedAt, deleted
  ) VALUES (@id, @fullName, @email, @phone, @originalName, @storedName, @path, @size, @mimetype, @status, @uploadedAt, 0)`);
  stmt.run(rec);
}

function cvList({ q = "", page = 1, pageSize = 20 }) {
  const where = ["deleted = 0"];
  const params = {};
  if (q) {
    where.push("(lower(fullName||' '||email||' '||phone||' '||originalName||' '||storedName) LIKE @q)");
    params.q = `%${q.toLowerCase()}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(1) as c FROM cv_uploads ${whereSql}`).get(params).c;
  const offset = (page - 1) * pageSize;
  const rows = db.prepare(`SELECT * FROM cv_uploads ${whereSql} ORDER BY uploadedAt DESC LIMIT @pageSize OFFSET @offset`).all({ ...params, pageSize, offset });
  const items = rows.map((r) => ({
    id: r.id,
    fullName: r.fullName,
    email: r.email,
    phone: r.phone,
    file: {
      originalName: r.originalName,
      storedName: r.storedName,
      path: r.path,
      size: r.size,
      mimetype: r.mimetype,
    },
    status: r.status,
    uploadedAt: r.uploadedAt,
  }));
  return { total, items };
}

function cvSoftDelete(id) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  try {
    const abs = path.join(__dirname, rec.path.replace(/^\/+/, ""));
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch (e) {
    console.warn("Không thể xóa tệp:", e.message);
  }
  db.prepare(`UPDATE cv_uploads SET deleted = 1 WHERE id = ?`).run(id);
  return { id: rec.id, fullName: rec.fullName, email: rec.email, phone: rec.phone, file: { originalName: rec.originalName, storedName: rec.storedName, path: rec.path, size: rec.size, mimetype: rec.mimetype }, deleted: 1, deletedAt: new Date().toISOString() };
}

function cvUpdateStatus(id, status, note) {
  const rec = db.prepare(`SELECT * FROM cv_uploads WHERE id = ?`).get(id);
  if (!rec) return null;
  const statusUpdatedAt = new Date().toISOString();
  db.prepare(`UPDATE cv_uploads SET status = @status, statusUpdatedAt = @statusUpdatedAt WHERE id = @id`).run({ id, status, statusUpdatedAt });
  return { id: rec.id, fullName: rec.fullName, email: rec.email, phone: rec.phone, file: { originalName: rec.originalName, storedName: rec.storedName, path: rec.path, size: rec.size, mimetype: rec.mimetype }, status, statusUpdatedAt };
}

function jobInsert(job) {
  const stmt = db.prepare(`INSERT INTO jobs (
    id, job_title, company, location, salary, job_type, description, requirements, benefits, contact_email, deadline, experience, working_hours, submission_time, source, link_apply
  ) VALUES (@id, @job_title, @company, @location, @salary, @job_type, @description, @requirements, @benefits, @contact_email, @deadline, @experience, @working_hours, @submission_time, @source, @link_apply)`);
  stmt.run(job);
}

function jobList({ q = "", page = 1, pageSize = 20 }) {
  const where = [];
  const params = {};
  if (q) {
    where.push("(lower(job_title||' '||company||' '||location) LIKE @q)");
    params.q = `%${q.toLowerCase()}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(1) as c FROM jobs ${whereSql}`).get(params).c;
  const offset = (page - 1) * pageSize;
  const items = db.prepare(`SELECT * FROM jobs ${whereSql} ORDER BY submission_time DESC LIMIT @pageSize OFFSET @offset`).all({ ...params, pageSize, offset });
  return { total, items };
}

// Multer configuration for CV uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeOriginal = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${timestamp}-${safeOriginal}`);
  },
});

const allowedMime = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (allowedMime.includes(file.mimetype)) return cb(null, true);
    cb(new Error("Định dạng tệp không được hỗ trợ. Chỉ nhận PDF, DOC, DOCX."));
  },
});

// Middleware
app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:5500",
    ],
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use("/uploads", express.static(UPLOAD_DIR));

// Configuration
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;
const CV_N8N_WEBHOOK_URL =
  process.env.CV_N8N_WEBHOOK_URL || "http://localhost:5678/webhook-test/get-cv";
const CV_ACCEPT_WEBHOOK_BASE =
  process.env.CV_ACCEPT_WEBHOOK_BASE || "http://localhost:5678/webhook/accept-cv";

// Routes
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

// Serve CV upload page
app.get("/cv-upload", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "cv-upload.html"));
});

// Serve Dashboard page (alias)
app.get("/dashboard", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

// Serve Job Posting page
app.get("/post-job", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "post-job.html"));
});

// Upload CV endpoint
app.post("/api/upload-cv", upload.single("cvFile"), async (req, res) => {
  try {
    const { fullName, email, phone } = req.body;

    if (!fullName || !email) {
      return res.status(400).json({
        success: false,
        message: "Thiếu thông tin bắt buộc: Họ và Tên, Email",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng tải lên tệp CV",
      });
    }

    const record = {
      id: Date.now(),
      fullName,
      email,
      phone: phone || "",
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

    // Lưu vào SQLite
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
      });
    } catch (e) {
      console.error("Không thể lưu CV vào DB:", e.message);
    }

    // Phát sự kiện real-time tới dashboard trước
    io.emit("cv:new", record);

    // Trả về ngay cho client (không chờ n8n)
    res.json({
      success: true,
      message: "Tải CV thành công!",
      data: record,
    });

    // Gửi thông tin tới n8n (backgr/ound, không chặn phản hồi)
    // const cvPathAbs = `${req.protocol}://${req.get("host")}${record.file.path}`;
    const cvPathAbs = `${record.file.storedName}`;
    setImmediate(() => {
      const payload = { id: record.id, name: fullName, email, phone, cv_path: cvPathAbs };
      const config = { headers: { "Content-Type": "application/json" }, timeout: 10000 };

      async function postTo(url) {
        try {
          const resp = await axios.post(url, payload, config);
          return { ok: true, data: resp.data };
        } catch (e) {
          const status = e.response?.status;
          const body = e.response?.data;
          console.warn(
            `Không thể gửi dữ liệu CV tới n8n (${url}) -> status: ${status || "n/a"}`,
            typeof body === "string" ? body : JSON.stringify(body || {}),
          );
          return { ok: false, status };
        }
      }

      (async () => {
        // Thử gửi tới URL cấu hình (thường là /webhook/...) trước
        const res1 = await postTo(CV_N8N_WEBHOOK_URL);
        // Nếu 404/405 có thể workflow chưa active -> thử /webhook-test/
        if (!res1.ok && /\/webhook\//.test(CV_N8N_WEBHOOK_URL)) {
          const fallback = CV_N8N_WEBHOOK_URL.replace("/webhook/", "/webhook-test/");
          await postTo(fallback);
        }
      })().catch((e) => {
        console.warn("Lỗi không xác định khi gửi CV tới n8n:", e.message);
      });
    });
  } catch (error) {
    console.error("❌ Lỗi upload CV:", error.message);
    return res.status(500).json({
      success: false,
      message:
        error.message || "Có lỗi xảy ra khi tải lên CV. Vui lòng thử lại sau.",
    });
  }
});

// List CVs (SQLite)
app.get("/api/cv", (req, res) => {
  const q = (req.query.q || "").toString();
  const page = Math.max(1, parseInt(req.query.page || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "20", 10)));
  try {
    const { total, items } = cvList({ q, page, pageSize });
    res.json({ success: true, items, total, page, pageSize });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: "Không thể lấy danh sách CV" });
  }
});

// Delete CV (soft)
app.delete("/api/cv/:id", (req, res) => {
  const id = req.params.id;
  const rec = cvSoftDelete(id);
  if (!rec) return res.status(404).json({ success: false, message: "Không tìm thấy CV" });
  res.json({ success: true, message: "Đã xóa CV", data: rec });
});

// Update CV status from n8n (server-to-server)
app.post("/api/cv/status", async (req, res) => {
  try {
    const { id, status, note } = req.body || {};
    if (!id || typeof status === "undefined") {
      return res.status(400).json({ success: false, message: "Thiếu id hoặc status" });
    }
    const s = (status === 1 || status === "1" || status === true || status === "true" || status === "approved") ? 1 : 0;
const updated = cvUpdateStatus(id, s, note);
    if (!updated) return res.status(404).json({ success: false, message: "Không tìm thấy CV" });

    // Emit realtime
    io.emit("cv:status", { id: updated.id, status: s, statusUpdatedAt: updated.statusUpdatedAt });

    return res.json({ success: true, message: "Đã cập nhật trạng thái", data: updated });
  } catch (e) {
    console.error("Lỗi /api/cv/status:", e.message);
    return res.status(500).json({ success: false, message: "Lỗi máy chủ" });
  }
});

// Accept/Reject CV via link
app.get("/cv/accept/:id/:status", async (req, res) => {
  try {
    const id = req.params.id;
    const s = req.params.status === "1" ? 1 : 0;
const updated = cvUpdateStatus(id, s);
    if (!updated) {
      return res.status(404).send("Không tìm thấy CV");
    }

    // Emit realtime event
    io.emit("cv:status", { id: updated.id, status: s, statusUpdatedAt: updated.statusUpdatedAt });

    // Fire n8n webhook in background
    setImmediate(async () => {
      const url = `${CV_ACCEPT_WEBHOOK_BASE}/${id}/${s}`;
      try {
        await axios.post(url, {}, { timeout: 10000 });
      } catch (e) {
        console.warn("Gọi n8n accept-cv thất bại:", e.response?.status || e.message);
      }
    });

    // Simple HTML response to show result
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(
      `<html><body style="font-family: sans-serif; padding:20px;">
        <h3>✅ Đã cập nhật trạng thái CV (#${id}) thành: ${s === 1 ? "ĐÁP ỨNG" : "KHÔNG ĐÁP ỨNG"}</h3>
        <p>Bạn có thể đóng tab này. Dashboard sẽ tự động cập nhật.</p>
        <a href="/" style="display:inline-block;margin-top:10px;">← Quay về Dashboard</a>
      </body></html>`,
    );
  } catch (e) {
    console.error("Lỗi accept-cv:", e.message);
    return res.status(500).send("Lỗi máy chủ");
  }
});

// API endpoint để gửi dữ liệu đến n8n và lưu job vào DB
app.post("/api/submit-job", async (req, res) => {
  try {
    console.log("📨 Nhận dữ liệu từ form:", req.body);

    // Validate dữ liệu
const requiredFields = [
      "job_title",
      "company",
      "location",
      "salary",
      "contact_email",
      "link_apply",
    ];
    for (const field of requiredFields) {
      if (!req.body[field]) {
        return res.status(400).json({
          success: false,
          message: `Thiếu trường bắt buộc: ${field}`,
        });
      }
    }

// Chuẩn bị dữ liệu và lưu DB
    const jobId = Date.now();
    const jobData = {
      id: jobId,
      job_title: req.body.job_title,
      company: req.body.company,
      location: req.body.location,
      salary: req.body.salary,
      job_type: req.body.job_type || "Full-time",
      description: req.body.description || "",
      requirements: req.body.requirements || "",
      benefits: req.body.benefits || "Theo chính sách công ty",
      contact_email: req.body.contact_email,
      deadline: req.body.deadline || "",
      experience: req.body.experience || "Không yêu cầu",
      working_hours: req.body.working_hours || "Giờ hành chính",
      submission_time: new Date().toISOString(),
      source: "website-form",
      link_apply: req.body.link_apply,
    };

    try {
      jobInsert(jobData);
    } catch (e) {
      console.error("Không thể lưu job vào DB:", e.message);
    }

    console.log("🚀 Gửi dữ liệu đến n8n:", jobData);

    // Gửi dữ liệu đến n8n webhook
    const n8nResponse = await axios.post(
      N8N_WEBHOOK_URL,
      JSON.stringify(jobData),
      {
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Job-Recruitment-Backend/1.0", // ← THÊM DÒNG NÀY
          Accept: "application/json", // ← VÀ DÒNG NÀY
        },
        timeout: 10000, // 30 seconds timeout
      },
    );

    console.log("✅ n8n response:", n8nResponse.data);

res.json({
      success: true,
      message: "Đăng bài tuyển dụng thành công!",
      data: n8nResponse.data,
      job_id: jobId,
    });
  } catch (error) {
    console.error("❌ Lỗi khi gửi dữ liệu đến n8n:", error.message);

    // Xử lý lỗi chi tiết
    let errorMessage = "Có lỗi xảy ra khi xử lý dữ liệu";

    if (error.code === "ECONNREFUSED") {
      errorMessage =
        "Không thể kết nối đến hệ thống xử lý. Vui lòng thử lại sau.";
    } else if (error.response) {
      errorMessage = `Lỗi từ hệ thống: ${error.response.status} - ${error.response.statusText}`;
    } else if (error.request) {
      errorMessage =
        "Không nhận được phản hồi từ hệ thống. Vui lòng kiểm tra kết nối.";
    }

    res.status(500).json({
      success: false,
      message: errorMessage,
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
});

// API lấy danh sách job dạng JSON
app.get("/api/post-job", (req, res) => {
  const q = (req.query.q || "").toString();
  const page = Math.max(1, parseInt(req.query.page || "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "20", 10)));
  try {
    const { total, items } = jobList({ q, page, pageSize });
    res.json({ success: true, items, total, page, pageSize });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: "Không thể lấy danh sách bài đăng" });
  }
});
// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    n8n_webhook: N8N_WEBHOOK_URL ? "Configured" : "Missing",
  });
});

// Khởi động server
server.listen(PORT, () => {
  console.log(`🚀 Server đang chạy trên port ${PORT}`);
  console.log(`📝 Truy cập: http://localhost:${PORT}`);
  console.log(`🔗 N8N Webhook URL: ${N8N_WEBHOOK_URL}`);
});

module.exports = app;
