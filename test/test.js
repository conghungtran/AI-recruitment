const axios = require("axios");

async function testWithAxios() {
  const webhookUrl = "http://localhost:5678/webhook/job-recruitment";
  const testData = {
    job_title: "Test Developer Axios",
    company: "Test Corp",
    location: "Hanoi",
    salary: "15-20 triệu",
    contact_email: "test@company.com",
  };

  console.log("🧪 Testing with AXIOS...");

  try {
    const response = await axios({
      method: "POST",
      url: webhookUrl,
      data: JSON.stringify(testData),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Test-Script",
      },
      timeout: 10000,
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

async function testWithCurlStyle() {
  const { exec } = require("child_process");
  const testData = JSON.stringify({
    job_title: "Test Developer Curl",
    company: "Test Corp",
    location: "Hanoi",
    salary: "15-20 triệu",
    contact_email: "test@company.com",
  });

  console.log("🧪 Testing with CURL STYLE...");

  return new Promise((resolve) => {
    const curlCommand = `curl -X POST http://localhost:5678/webhook/job-recruitment -H "Content-Type: application/json" -d '${testData}'`;

    exec(curlCommand, (error, stdout, stderr) => {
      if (error) {
        console.log("❌ CURL STYLE FAILED:", error.message);
        resolve(false);
      } else {
        console.log("✅ CURL STYLE SUCCESS");
        resolve(true);
      }
    });
  });
}

// Run both tests
async function runTests() {
  console.log("=== COMPARISON TESTS ===");

  const axiosResult = await testWithAxios();
  console.log("---");
  const curlResult = await testWithCurlStyle();

  console.log("=== RESULTS ===");
  console.log("Axios:", axiosResult ? "✅" : "❌");
  console.log("Curl:", curlResult ? "✅" : "❌");
}

runTests();
