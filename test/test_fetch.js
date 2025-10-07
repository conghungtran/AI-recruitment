// test_fetch.js - SỬA LẠI
const fetch = require("node-fetch").default; // ← THÊM .default

async function testWithFetch() {
  const webhookUrl = "http://localhost:5678/webhook/job-recruitment";
  const testData = {
    job_title: "Test Developer Fetch",
    company: "Test Corp",
    location: "Hanoi",
    salary: "15-20 triệu",
    contact_email: "test@company.com",
  };

  console.log("🧪 Testing with FETCH...");
  console.log("🔗 URL:", webhookUrl);

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Job-Recruitment-Backend",
      },
      body: JSON.stringify(testData),
      redirect: "manual",
    });

    console.log("📊 Response Status:", response.status);
    console.log("📊 Response OK:", response.ok);
    console.log("📊 Headers:", Object.fromEntries(response.headers));

    const data = await response.text();
    console.log("📦 Response Data:", data);

    if (response.ok) {
      console.log("✅ FETCH SUCCESS");
      return true;
    } else {
      console.log("❌ FETCH FAILED - Status:", response.status);
      return false;
    }
  } catch (error) {
    console.log("❌ FETCH ERROR:", error.message);
    return false;
  }
}

testWithFetch();
