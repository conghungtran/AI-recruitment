// public/script.js
(() => {
  const form = document.getElementById("cvForm");
  const btn = document.querySelector(".submit-btn");
  const btnText = document.querySelector(".btn-text");
  const btnLoading = document.querySelector(".btn-loading");
  const messageBox = document.getElementById("message");

  function setLoading(loading) {
    if (!btn || !btnText || !btnLoading) return;
    btn.disabled = loading;
    btnText.style.display = loading ? "none" : "inline";
    btnLoading.style.display = loading ? "inline" : "none";
  }

  function showMessage(type, text) {
    if (!messageBox) return;
    messageBox.className = `message ${type}`;
    messageBox.textContent = text;
  }

  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const cvFile = document.getElementById("cvFile").files[0];

    if (!fullName || !email || !cvFile) {
      showMessage("error", "Vui lòng nhập đầy đủ Họ Tên, Email và chọn tệp CV.");
      return;
    }

    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowed.includes(cvFile.type)) {
      showMessage("error", "Định dạng tệp không hợp lệ. Chỉ nhận PDF, DOC, DOCX.");
      return;
    }
    if (cvFile.size > 5 * 1024 * 1024) {
      showMessage("error", "Kích thước tệp vượt quá 5MB.");
      return;
    }

    const formData = new FormData();
    formData.append("fullName", fullName);
    formData.append("email", email);
    formData.append("phone", phone);
    formData.append("cvFile", cvFile);

    setLoading(true);
    showMessage("", "");

    try {
      const res = await fetch("/api/upload-cv", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.message || "Upload thất bại");
      }

      showMessage("success", data.message || "Tải CV thành công!");
      // Optionally, show link to stored file
      if (data?.data?.file?.path) {
        const a = document.createElement("a");
        a.href = data.data.file.path;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Xem tệp đã tải lên";
        const wrap = document.createElement("div");
        wrap.style.marginTop = "10px";
        wrap.appendChild(a);
        messageBox.appendChild(wrap);
      }

      form.reset();
    } catch (err) {
      console.error(err);
      showMessage("error", err.message || "Có lỗi xảy ra, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  });
})();
