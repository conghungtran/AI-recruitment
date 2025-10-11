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

  // Modal elements
  const modal = $("#scheduleModal");
  const modalWhen = $("#modalWhen");
  const modalSave = $("#modalSave");
  const modalCancel = $("#modalCancel");
  let modalForId = null;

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

function statusBadge(status) {
    if (status === 1) return '<span class="badge success">Đáp ứng</span>';
    if (status === 0) return '<span class="badge danger">Không đáp ứng</span>';
    return '<span class="badge">Chờ duyệt</span>';
  }
  function interviewBadge(s, t) {
    if (s === 'accepted' && t) return '<span class="badge success">Đã đặt lịch</span> ' + `<span class="meta">${escapeHtml(t)}</span>`;
    if (s === 'accepted') return '<span class="badge info">Đồng ý phỏng vấn</span>';
    if (s === 'declined') return '<span class="badge danger">Từ chối</span>';
    return '<span class="badge">Chưa xác nhận</span>';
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
        const link = x.file?.path ? `<a class=\"badge\" href=\"${x.file.path}\" target=\"_blank\" rel=\"noopener\">Xem tệp</a>` : "-";
        const size = fmtBytes(x.file?.size);
        const st = statusBadge(x.status);
        const ist = interviewBadge(x.interview_status, x.interview_time);
        const scheduleBtn = x.interview_status === 'accepted' ? `<button class=\"btn\" data-schedule=\"${x.id}\">Chọn lịch</button>` : '';
        const interviewLink = `<a class=\"badge\" href=\"/api/interview/${x.id}\" target=\"_blank\">Link PV</a>`;
        return `
          <tr data-id=\"${x.id}\">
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
              <div class=\"meta\">${ist}</div>
              <div style=\"display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;\">
                ${scheduleBtn}
                ${interviewLink}
              </div>
            </td>
            
          </tr>`;
      })
      .join("");

    // bind schedule buttons (open modal)
    $$("[data-schedule]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        modalForId = e.currentTarget.getAttribute("data-schedule");
        // preset to next half hour
        const now = new Date();
        now.setMinutes(now.getMinutes() + (30 - (now.getMinutes() % 30)) % 30, 0, 0);
        const pad = (n)=> String(n).padStart(2,'0');
        const localISO = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
        if (modalWhen) modalWhen.value = localISO;
        if (modal) modal.style.display = 'block';
      });
    });

    if (modalCancel) modalCancel.addEventListener('click', () => { modal.style.display = 'none'; modalForId = null; });
    if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) { modal.style.display = 'none'; modalForId = null; } });
    if (modalSave) modalSave.addEventListener('click', async () => {
      const when = modalWhen && modalWhen.value;
      if (!modalForId || !when) { showAlert('error','Vui lòng chọn thời gian'); return; }
      try {
        const res = await fetch(`/api/interview/${modalForId}/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ time: when }) });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Lưu lịch thất bại');
        showAlert('success','Đã lưu lịch phỏng vấn');
        if (modal) modal.style.display = 'none';
        modalForId = null;
        await fetchList();
      } catch (err) {
        console.error(err);
        showAlert('error', err.message || 'Có lỗi khi lưu lịch');
      }
    });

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

  // Lắng nghe cập nhật trạng thái CV
  if (socket) {
    socket.on("cv:status", (payload) => {
      try {
        const row = document.querySelector(`tr[data-id="${payload.id}"]`);
        if (row) {
          const spot = row.querySelector('[data-status]');
          if (spot) spot.innerHTML = statusBadge(payload.status);
        } else if (state.page === 1) {
          // Nếu chưa ở trong trang hiện tại, thử làm tươi danh sách ở trang 1
          fetchList().catch(console.error);
        }
      } catch (e) {
        console.error(e);
      }
    });

    socket.on("interview:status", (payload) => {
      try {
        const row = document.querySelector(`tr[data-id="${payload.id}"]`);
        if (row) {
          // We will refresh the list to reflect the new badge and buttons
          fetchList().catch(console.error);
        }
      } catch (e) { console.error(e); }
    });

    socket.on("interview:schedule", (payload) => {
      try {
        const row = document.querySelector(`tr[data-id="${payload.id}"]`);
        if (row) {
          fetchList().catch(console.error);
        }
      } catch (e) { console.error(e); }
    });
  }

  // initial load
  fetchList().catch((err) => {
    console.error(err);
    showAlert("error", err.message || "Không thể tải dữ liệu ban đầu");
  });
})();
