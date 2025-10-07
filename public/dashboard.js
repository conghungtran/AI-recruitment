// public/dashboard.js
(() => {
  const state = {
    q: "",
    page: 1,
    pageSize: 10,
    total: 0,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const tbody = $("#cv-body");
  const search = $("#search");
  const refresh = $("#refresh");
  const meta = $("#meta");
  const pageInfo = $("#pageInfo");
  const prevBtn = $("#prev");
  const nextBtn = $("#next");
  const alertBox = $("#alert");

  function showAlert(type, text) {
    alertBox.className = `alert ${type}`;
    alertBox.textContent = text;
    if (text) {
      alertBox.style.display = "block";
      setTimeout(() => (alertBox.style.display = "none"), 3500);
    } else {
      alertBox.style.display = "none";
    }
  }

  function fmtBytes(n) {
    if (!n && n !== 0) return "-";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(n) / Math.log(k));
    return `${(n / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  }

  function fmtDate(s) {
    try {
      const d = new Date(s);
      return d.toLocaleString();
    } catch {
      return s;
    }
  }

  async function fetchList() {
    tbody.innerHTML = `<tr><td colspan="5" class="meta">Đang tải dữ liệu...</td></tr>`;
    const params = new URLSearchParams({ q: state.q, page: String(state.page), pageSize: String(state.pageSize) });
    const res = await fetch(`/api/cv?${params.toString()}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.message || "Tải dữ liệu thất bại");
    state.total = data.total;
    renderRows(data.items);
    updateFooter();
  }

  function renderRows(items) {
    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="meta">Không có dữ liệu</td></tr>`;
      return;
    }
    tbody.innerHTML = items
      .map((x) => {
        const link = x.file?.path ? `<a class="badge" href="${x.file.path}" target="_blank" rel="noopener">Xem tệp</a>` : "-";
        const size = fmtBytes(x.file?.size);
        return `
          <tr>
            <td>
              <div><strong>${escapeHtml(x.fullName || "-")}</strong></div>
              <div class="meta">${escapeHtml(x.file?.originalName || x.file?.storedName || "-")}</div>
            </td>
            <td>
              <div>${escapeHtml(x.email || "-")}</div>
              <div class="meta">${escapeHtml(x.phone || "")}</div>
            </td>
            <td>
              <div>${link}</div>
              <div class="meta">${size}</div>
            </td>
            <td>${fmtDate(x.uploadedAt)}</td>
            <td>
              <button class="btn destructive" data-del="${x.id}">Xóa</button>
            </td>
          </tr>`;
      })
      .join("");

    // bind delete buttons
    $$("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.currentTarget.getAttribute("data-del");
        if (!confirm("Xóa CV này? Hành động không thể hoàn tác.")) return;
        try {
          const res = await fetch(`/api/cv/${id}`, { method: "DELETE" });
          const data = await res.json();
          if (!data.success) throw new Error(data.message || "Xóa thất bại");
          showAlert("success", "Đã xóa CV");
          await fetchList();
        } catch (err) {
          console.error(err);
          showAlert("error", err.message || "Có lỗi xảy ra khi xóa");
        }
      });
    });
  }

  function updateFooter() {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    pageInfo.textContent = `Trang ${state.page}/${totalPages}`;
    meta.textContent = `${state.total} CV`;
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = state.page >= totalPages;
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  const onSearch = debounce(async (e) => {
    state.q = e.target.value.trim();
    state.page = 1;
    try {
      await fetchList();
    } catch (err) {
      console.error(err);
      showAlert("error", err.message || "Không thể tải dữ liệu");
    }
  }, 400);

  search.addEventListener("input", onSearch);
  refresh.addEventListener("click", () => fetchList().catch(console.error));
  prevBtn.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      fetchList().catch(console.error);
    }
  });
  nextBtn.addEventListener("click", () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      fetchList().catch(console.error);
    }
  });

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  // WebSocket realtime updates via Socket.IO
  const socket = window.io ? window.io() : null;
  if (socket) {
    socket.on("connect", () => {
      // console.log("Socket connected");
    });
    socket.on("cv:new", async (record) => {
      // Tự động cập nhật nếu đang ở trang 1 và không lọc
      if (state.page === 1 && !state.q) {
        const MAX_TRIES = 6; // ~6 * 1.2s = ~7.2s tối đa đợi server khởi động lại
        let attempt = 0;
        const retry = async () => {
          try {
            await fetchList();
            showAlert("success", `Có CV mới từ ${record.fullName || "Ứng viên"}`);
          } catch (e) {
            attempt++;
            // Nếu server đang restart (nodemon) có thể tạm thời connection refused
            if (attempt < MAX_TRIES) {
              setTimeout(retry, 1200);
            } else {
              console.error(e);
              showAlert("error", "Không thể cập nhật ngay. Vui lòng thử lại sau giây lát.");
            }
          }
        };
        retry();
      } else {
        showAlert("success", "Có CV mới. Nhấn 'Tải lại' để cập nhật.");
      }
    });
  }

  // initial load
  fetchList().catch((err) => {
    console.error(err);
    showAlert("error", err.message || "Không thể tải dữ liệu ban đầu");
  });
})();
