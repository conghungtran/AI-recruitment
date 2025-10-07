const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const axios = require("axios");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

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

// Configuration
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

// Routes
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// API endpoint để gửi dữ liệu đến n8n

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
    ];
    for (const field of requiredFields) {
      if (!req.body[field]) {
        return res.status(400).json({
          success: false,
          message: `Thiếu trường bắt buộc: ${field}`,
        });
      }
    }

    // Chuẩn bị dữ liệu gửi đến n8n
    const jobData = {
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
    };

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
      message:
        "Đăng bài tuyển dụng thành công! Bài viết đang được xử lý và sẽ được đăng lên Facebook.",
      data: n8nResponse.data,
      job_id: Date.now(), // Có thể thay bằng ID thực tế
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
// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    n8n_webhook: N8N_WEBHOOK_URL ? "Configured" : "Missing",
  });
});

// Khởi động server
app.listen(PORT, () => {
  console.log(`🚀 Server đang chạy trên port ${PORT}`);
  console.log(`📝 Truy cập: http://localhost:${PORT}`);
  console.log(`🔗 N8N Webhook URL: ${N8N_WEBHOOK_URL}`);
});

module.exports = app;
