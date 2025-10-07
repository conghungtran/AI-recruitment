// test.js - SỬA LẠI
async function testWithAxios() {
  // THAY YOUR_ACTUAL_WEBHOOK_ID BẰNG ID THẬT
  const webhookUrl = "http://localhost:5678/webhook/job-recruitment"; // ← DÙNG ID THẬT

  const testData = {
    job_title: "Test Developer Axios",
    company: "Test Corp",
    location: "Hanoi",
    salary: "15-20 triệu",
    contact_email: "test@company.com",
  };

  console.log("🧪 Testing with AXIOS...");
  console.log("🔗 URL:", webhookUrl);

  try {
    const response = await axios({
      method: "POST",
      url: webhookUrl,
      data: testData, // KHÔNG cần JSON.stringify()
      headers: {
        "Content-Type": "application/json",
      },
      timeout: 10000,
      // QUAN TRỌNG: Tắt transform để giữ nguyên URL
      transformRequest: [
        (data, headers) => {
          // Chỉ stringify data, không động đến URL
          if (data && headers["Content-Type"] === "application/json") {
            return JSON.stringify(data);
          }
          return data;
        },
      ],
    });

    console.log("✅ AXIOS SUCCESS:", response.status);
    return true;
  } catch (error) {
    console.log("❌ AXIOS FAILED:", error.message);
    if (error.response) {
      console.log("   Status:", error.response.status);
      console.log("   Data:", error.response.data);
    }
    return false;
  }
}
