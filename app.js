(function () {
  const DATA = window.XICUN_DATA;
  const API_URL = (DATA.config && DATA.config.apiEndpoint || "").trim();
  const FEATURES = Object.assign(
    { promises: true, history: true, profile: true, meetings: false, issues: false },
    (DATA.config && DATA.config.features) || {}
  );
  const ENABLED_TABS = ["promises", "history", "profile", "issues", "meetings"].filter(k => FEATURES[k]);
  const STORAGE_KEY = "xicun_watch_issues_v1";

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function fetchRemoteIssues() {
    if (!API_URL) return;
    try {
      const res = await fetch(API_URL);
      const json = await res.json();
      if (json && json.ok && Array.isArray(json.issues)) {
        state.issues = json.issues;
        renderAll();
      }
    } catch (err) {
      showToast("⚠️ 無法連線至線上資料庫，暫時顯示快取資料");
    }
  }

  // App State
  let state = {
    activeTab: "promises",
    adminMode: false,
    promiseFilter: "all",
    originFilter: "all",    // all | new | existing（篩選 全新承諾 vs 既有/常態項目）
    issueFilter: "all",
    historyMode: "cases",   // cases (社區送案管線) | records (政見實作紀錄) | feeds (官方經費＆公告同步)
    historyPromiseId: "",   // 從「政見查核」跳轉過來時鎖定的單條政見 ID
    historyCategoryId: "",  // 或鎖定的 1G~5G 分類 ID
    historySort: "desc",    // desc (新到舊) | asc (舊到新)
    historyQuery: "",
    caseQuery: "",
    feedFilter: "budget",   // budget (預設先看經費公告) | meetings | bulletin | news | all
    feedQuery: "",
    meetingQuery: "",
    issues: loadIssues()
  };

  const CASE_STAGES = [
    { key: "hoa_discuss", short: "管委討論", label: "管委會內部討論" },
    { key: "vendor_rfq", short: "廠商詢價", label: "向廠商詢價中" },
    { key: "vendor_quoted", short: "取得報價", label: "已取得廠商報價" },
    { key: "submitted_li", short: "送交里辦", label: "已提交里長辦公室" },
    { key: "li_responding", short: "里辦回覆", label: "里辦回覆 / 協調中" },
    { key: "completed", short: "已結案", label: "已結案落實" }
  ];

  const ORIGIN_META = {
    new_promise: { label: "🆕 全新承諾", cls: "origin-new", isExisting: false },
    existing_program: { label: "⚠️ 既有方案", cls: "origin-existing", isExisting: true },
    existing_org: { label: "⚠️ 既有組織", cls: "origin-existing", isExisting: true },
    routine_budget: { label: "⚠️ 常態經費", cls: "origin-existing", isExisting: true }
  };

  function findPromiseMeta(promiseId) {
    for (const g of DATA.promises) {
      const found = g.items.find(i => i.id === promiseId);
      if (found) return { group: g, item: found };
    }
    return null;
  }

  // 單一資料源計算：自動結合 DATA.history 算出單條政見的進度 %、狀態與關聯紀錄筆數
  function getPromiseItemStats(item) {
    const linked = DATA.history.filter(r => r.promiseId === item.id);
    if (linked.length > 0) {
      const avgPct = Math.round(
        linked.reduce((sum, r) => sum + Math.max(0, Math.min(100, Number(r.progress) || 0)), 0) / linked.length
      );
      const allCompleted = linked.every(r => (Number(r.progress) || 0) >= 100 && !!r.completedDate);
      const status = allCompleted ? "done" : (avgPct > 0 ? "in_progress" : "not_started");
      return { pct: avgPct, status, count: linked.length, isDone: status === "done" };
    }
    const isDone = item.status === "done";
    const pct = isDone ? 100 : (item.status === "in_progress" ? 50 : 0);
    return { pct, status: item.status || "not_started", count: 0, isDone };
  }

  function calcElapsedDays(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const [y, m, d] = dateStr.split("-").map(Number);
    const startUtc = Date.UTC(y, m - 1, d);
    const diff = Math.floor((todayUtc - startUtc) / 86400000);
    return diff >= 0 ? diff : null;
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + tab));
    renderStats();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Status Labels
  const PROMISE_STATUS = {
    not_started: { text: "尚未啟動", cls: "badge-not-started" },
    in_progress: { text: "進行中", cls: "badge-progress" },
    done: { text: "已落實", cls: "badge-done" },
    stalled: { text: "延宕 / 待釐清", cls: "badge-stalled" }
  };

  const ISSUE_STATUS = {
    pending_phone: { text: "待人工電話核實", cls: "badge-pending" },
    tracking: { text: "已核實・追蹤中", cls: "badge-progress" },
    awaiting_verify: { text: "待原提案人驗證", cls: "badge-pending" },
    verified_done: { text: "提案人確認落實", cls: "badge-done" },
    verified_rejected: { text: "提案人退回未落實", cls: "badge-rejected" }
  };

  function loadIssues() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DATA.initialIssues));
  }

  function saveIssues() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.issues));
    } catch (e) {}
  }

  function maskName(name) {
    if (!name) return "匿名里民";
    if (name.length <= 1) return name;
    if (name.length === 2) return name[0] + "＊";
    return name[0] + "＊".repeat(name.length - 2) + name[name.length - 1];
  }

  function getCategoryName(catId) {
    const found = DATA.promises.find(p => p.id === catId);
    return found ? found.direction : "其他里政建議";
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add("hidden"), 3000);
  }

  // ==========================================
  // Render Compact Top Dashboard:
  // 完成/總量 + 整體百分比進度條 + 5G各自百分比 + 距下任倒數天數
  // ==========================================
  function calcDaysDiff(targetDateStr) {
    if (!targetDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)) return null;
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const [y, m, d] = targetDateStr.split("-").map(Number);
    const targetUtc = Date.UTC(y, m - 1, d);
    return Math.ceil((targetUtc - todayUtc) / 86400000);
  }

  function calcDaysUntilTermEnd() {
    const endStr = (DATA.config && DATA.config.termEndDate) || "2030-12-25";
    return Math.max(0, calcDaysDiff(endStr) || 0);
  }

  function getTermDayInfo() {
    const startStr = (DATA.config && DATA.config.termStartDate) || "2026-12-25";
    const diffToStart = calcDaysDiff(startStr);
    if (diffToStart !== null && diffToStart > 0) {
      return { started: false, daysUntilStart: diffToStart, daysInOffice: 0 };
    }
    const daysInOffice = diffToStart !== null ? Math.abs(diffToStart) + 1 : 0;
    return { started: true, daysUntilStart: 0, daysInOffice };
  }

  function renderStats() {
    const allItems = DATA.promises.flatMap(g => g.items);
    const total = allItems.length;
    const itemPairs = allItems.map(i => ({ item: i, stat: getPromiseItemStats(i) }));
    const done = itemPairs.filter(p => p.stat.isDone).length;
    const overallPct = total ? Math.round(itemPairs.reduce((sum, p) => sum + p.stat.pct, 0) / total) : 0;

    // 含金量分帳：全新承諾 vs 既有常態
    const newPairs = itemPairs.filter(p => p.item.origin === "new_promise");
    const oldPairs = itemPairs.filter(p => p.item.origin !== "new_promise");
    const newDone = newPairs.filter(p => p.stat.isDone).length;
    const newPct = newPairs.length ? Math.round(newPairs.reduce((s, p) => s + p.stat.pct, 0) / newPairs.length) : 0;
    const oldDone = oldPairs.filter(p => p.stat.isDone).length;
    const oldPct = oldPairs.length ? Math.round(oldPairs.reduce((s, p) => s + p.stat.pct, 0) / oldPairs.length) : 0;

    const daysLeft = calcDaysUntilTermEnd();
    const termInfo = getTermDayInfo();
    const startDisplay = ((DATA.config && DATA.config.termStartDate) || "2026-12-25").replace(/-/g, "/");
    const endDisplay = ((DATA.config && DATA.config.termEndDate) || "2030-12-25").replace(/-/g, "/");
    const termLine = termInfo.started
      ? `已就職第 ${termInfo.daysInOffice} 天 · 下任 ${endDisplay}`
      : `距就職 ${termInfo.daysUntilStart} 天 (${startDisplay}–${endDisplay})`;

    // 五大政見（1G ~ 5G）各自百分比（依底下實作進度自動計算）
    const FIVE_G_LABELS = {
      "cat-1g": "1G 開誠",
      "cat-2g": "2G 關懷",
      "cat-3g": "3G 宜居",
      "cat-4g": "4G 安全",
      "cat-5g": "5G 發展"
    };
    const fiveG = DATA.promises.filter(g => /^cat-[1-5]g$/.test(g.id));
    const fiveGHtml = fiveG.map(g => {
      const gStats = g.items.map(i => getPromiseItemStats(i));
      const gPct = gStats.length
        ? Math.round(gStats.reduce((sum, s) => sum + s.pct, 0) / gStats.length)
        : 0;
      const shortName = FIVE_G_LABELS[g.id] || g.code || "";
      const isSelected = state.activeTab === "promises" && state.promiseFilter === g.id;
      return `
        <button class="dash-5g-cell ${isSelected ? "active-filter" : ""}" data-jump-promise="${esc(g.id)}" title="點擊查看 ${esc(g.direction)}">
          <div class="dash-5g-name">${esc(shortName)}</div>
          <div class="dash-5g-pct">${gPct}%</div>
          <div class="dash-5g-bar"><div class="dash-5g-bar-fill" style="width:${gPct}%"></div></div>
        </button>
      `;
    }).join("");

    const dashEl = document.getElementById("dashboardTop");
    if (dashEl) {
      dashEl.innerHTML = `
        <div class="dash-top-row">
          <div class="dash-total">
            <span class="dash-total-label">政見完成</span>
            <span class="dash-total-num">${done} / ${total}</span>
            <span class="dash-total-pct">(${overallPct}%)</span>
          </div>
          <div class="dash-countdown-wrap">
            <div class="dash-countdown">距下任還剩 <strong>${daysLeft.toLocaleString("zh-TW")}</strong> 天</div>
            <div class="dash-term-dates">${esc(termLine)}</div>
          </div>
        </div>
        <div class="dash-bar-track" aria-label="總政見完成進度 ${overallPct}%">
          <div class="dash-bar-fill" style="width:${overallPct}%"></div>
        </div>
        <div class="dash-split-row">
          <span class="dash-split-item dash-split-new">🆕 全新承諾 <strong>${newDone}/${newPairs.length} (${newPct}%)</strong></span>
          <span class="dash-split-item dash-split-old">⚠️ 既有常態 <strong>${oldDone}/${oldPairs.length} (${oldPct}%)</strong></span>
        </div>
        <div class="dash-5g-grid">${fiveGHtml}</div>
      `;
    }

    if (FEATURES.issues) {
      const awaitingCount = state.issues.filter(
        i => i.status === "awaiting_verify" || (state.adminMode && i.status === "pending_phone")
      ).length;
      const badge = document.getElementById("pendingBadge");
      if (badge) {
        if (awaitingCount > 0) {
          badge.textContent = awaitingCount;
          badge.classList.remove("hidden");
        } else {
          badge.classList.add("hidden");
        }
      }
    }
  }

  // ==========================================
  // TAB 1: Chief Profile (關於里長 + 選舉公報完整原文)
  // ==========================================
  function renderProfile() {
    const p = DATA.chiefProfile;
    const container = document.getElementById("profileContainer");
    if (!p || !container) return;

    const gazetteBlocks = DATA.promises
      .filter(g => !g.isLeaflet)
      .map(g => {
        const rows = g.items
          .filter(item => !String(item.tag || "").startsWith("志工・"))
          .map(item => `
            <div class="gazette-item-row">
              <strong>${esc(item.tag)}：</strong>${esc(item.title)}
            </div>
          `).join("");
        return `
          <div class="gazette-card">
            <div class="gazette-card-head">
              <div class="gazette-card-title">${esc(g.direction)}</div>
              <button class="jump-track-btn" data-jump-promise="${esc(g.id)}">看落實進度 →</button>
            </div>
            ${rows}
          </div>
        `;
      }).join("");

    const leafletGroup = DATA.promises.find(g => g.isLeaflet);
    const leafletSectionHtml = leafletGroup ? `
      <section class="profile-section" style="border-left: 3px solid #d97706;">
        <div class="profile-section-title">
          <span>📣 競選文宣原文｜${esc(p.campaignLeafletTitle || leafletGroup.shortLabel)}</span>
          <button class="jump-track-btn" data-jump-promise="${esc(leafletGroup.id)}">查核 4 大承諾 →</button>
        </div>
        ${p.campaignLeafletIntro ? `<div class="profile-slogan" style="margin-top:0; margin-bottom:8px; border-left-color:#d97706; background:#fffbeb; color:#78350f;">${esc(p.campaignLeafletIntro)}</div>` : ""}
        ${leafletGroup.items.map((item, idx) => `
          <div class="gazette-card" style="border-left-color:#d97706;">
            <div class="gazette-item-row" style="margin-top:0;">
              <strong>${["一", "二", "三", "四", "五"][idx] || (idx + 1)}、${esc(item.tag)}：</strong>${esc(item.title)}
            </div>
          </div>
        `).join("")}
      </section>
    ` : "";

    const teamsHtml = (p.volunteerTeams || []).map(t => `
      <div class="team-pill-card">
        <div class="team-pill-name">${esc(t.id)}、${esc(t.name)}</div>
        <div class="team-pill-duty">${esc(t.duty)}</div>
      </div>
    `).join("");

    const avatarHtml = p.avatar
      ? `<img class="profile-avatar" src="${esc(p.avatar)}" alt="${esc(p.name)} 官方選舉公報照片" />`
      : `<div class="profile-monogram" aria-label="${esc(p.name)}"><span class="profile-monogram-char">${esc((p.name || "里")[0])}</span><span class="profile-monogram-sub">里長</span></div>`;

    const es = p.electionStats;
    const electionSectionHtml = es ? `
      <section class="profile-section" style="border-left: 3px solid var(--red);">
        <div class="profile-section-title">
          <span>📊 第 15 屆官方開票 ＆ 投票異常觀察</span>
          <a href="${esc(es.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="jump-track-btn" style="text-decoration:none;">中選會原始計票 ↗</a>
        </div>

        <div class="elec-kpi-grid">
          <div class="elec-kpi-box warn">
            <div class="elec-kpi-lbl">未過半險勝差距</div>
            <div class="elec-kpi-val">${es.margin} 票</div>
            <div class="elec-kpi-sub">佔總票數 4.45%</div>
          </div>
          <div class="elec-kpi-box danger">
            <div class="elec-kpi-lbl">里長無效票（廢票）</div>
            <div class="elec-kpi-val">${es.invalidVotes} 票</div>
            <div class="elec-kpi-sub">${es.invalidPct}%（大於勝差！）</div>
          </div>
          <div class="elec-kpi-box">
            <div class="elec-kpi-lbl">同四箱市長廢票</div>
            <div class="elec-kpi-val">${es.sameStationsMayorInvalid.count} 票</div>
            <div class="elec-kpi-sub">${es.sameStationsMayorInvalid.pct}%（里長為 7.2 倍）</div>
          </div>
        </div>

        <div class="elec-cand-list">
          ${es.candidates.map(c => `
            <div class="elec-cand-row">
              <div class="elec-cand-top">
                <span><strong>${esc(c.no)}號 ${esc(c.name)}</strong> <small style="color:var(--text-light);">(${esc(c.party)})</small>${c.elected ? ' <span class="badge badge-progress" style="padding:1px 5px; font-size:0.65rem;">當選・未過半</span>' : ''}</span>
                <span class="elec-cand-num">${c.votes.toLocaleString("zh-TW")} 票 (${c.validPct}%)</span>
              </div>
              <div class="promise-mini-track"><div class="promise-mini-fill ${c.elected ? "" : "muted-bar"}" style="width:${c.validPct}%"></div></div>
            </div>
          `).join("")}
        </div>

        <div class="elec-analysis-box">
          <strong>🔍 客觀數據重點（總投票數 ${es.totalCast.toLocaleString("zh-TW")} / 投票率 ${es.turnoutPct}%）：</strong>
          <ul>
            <li><strong>未過半民意基礎</strong>：當選人得票佔有效票 47.96%、佔實際領票投票人數僅 <strong>45.48%</strong>，超過半數投票里民（54.52%）並未投給當選人。</li>
            <li><strong>無效票數大於勝敗差距</strong>：本里出現高達 <strong>${es.invalidVotes} 張無效票（${es.invalidPct}%）</strong>，比前兩名 ${es.margin} 票的差距還多出 ${es.invalidVotes - es.margin} 票，列全信義區 27 個有競爭里<strong>第 4 高</strong>（全區競爭里平均 ${es.xinyiContestedAvgInvalidPct}%）。</li>
            <li><strong>同箱對照反差極大</strong>：同一天、同一批選民在相同 4 個投開票所投市長僅 ${es.sameStationsMayorInvalid.count} 張廢票（${es.sameStationsMayorInvalid.pct}%）、投市議員僅 ${es.sameStationsCouncilorInvalid.count} 張廢票（${es.sameStationsCouncilorInvalid.pct}%），唯獨里長選票廢票率飆升至 <strong>5.18%</strong>（其中 0750 箱達 <strong>6.87%</strong>、0747 乙區箱達 <strong>6.26%</strong>），顯見選民在選前資訊紛擾下出現高度猶豫或不願表態現象。</li>
          </ul>
        </div>

        <div class="elec-table-wrap">
          <table class="elec-table">
            <thead>
              <tr>
                <th>票所</th>
                <th>1號黃</th>
                <th>2號趙</th>
                <th>3號鄭</th>
                <th>廢票</th>
                <th>廢票率</th>
              </tr>
            </thead>
            <tbody>
              ${es.stations.map(s => `
                <tr>
                  <td><strong>${esc(s.id)}</strong></td>
                  <td>${s.c1}</td>
                  <td${s.c2 > s.c3 ? ' style="font-weight:800; color:var(--primary);"' : ''}>${s.c2}</td>
                  <td${s.c3 > s.c2 ? ' style="font-weight:800;"' : ''}>${s.c3}</td>
                  <td${s.invalid >= 40 ? ' style="font-weight:800; color:var(--red);"' : ''}>${s.invalid}</td>
                  <td${s.invalidPct >= 6 ? ' style="font-weight:800; color:var(--red);"' : ''}>${s.invalidPct.toFixed(2)}%</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div class="source-caption">📄 資料來源：${esc(es.sourceLabel)}（2026-11-28）</div>
      </section>
    ` : "";

    container.innerHTML = `
      <section class="profile-hero">
        <div class="profile-hero-top">
          ${avatarHtml}
          <div>
            <div class="profile-name-row">
              <span class="profile-name">${esc(p.name)}</span>
              <span class="ballot-badge">${esc(p.ballotNumber)} 號</span>
              <span class="party-badge">${esc(p.party)}</span>
            </div>
            <div class="profile-role">${esc(p.title)}</div>
          </div>
        </div>

        <div class="profile-slogan">「${esc(p.slogan)}」</div>

        <div class="info-grid">
          <div class="info-cell">
            <div class="info-cell-label">出生年月日</div>
            <div class="info-cell-val">${esc(p.birthDate)}</div>
          </div>
          <div class="info-cell">
            <div class="info-cell-label">性別 / 出生地</div>
            <div class="info-cell-val">${esc(p.gender)}・${esc(p.birthPlace)}</div>
          </div>
        </div>

        <ul class="declaration-list">
          ${(p.declarations || []).map(d => `<li>☑ ${esc(d)}</li>`).join("")}
        </ul>
      </section>

      <section class="profile-section">
        <div class="profile-section-title">🎓 學歷 ＆ 經歷（選舉公報登載）</div>
        <div style="display:grid; gap:12px;">
          <div>
            <div style="font-size:0.78rem; font-weight:800; color:var(--primary); margin-bottom:5px;">學歷</div>
            <ul class="bullet-list">
              ${(p.education || []).map(e => `<li>${esc(e)}</li>`).join("")}
            </ul>
          </div>
          <div style="padding-top:10px; border-top:1px dashed var(--border);">
            <div style="font-size:0.78rem; font-weight:800; color:var(--primary); margin-bottom:5px;">經歷</div>
            <ul class="bullet-list">
              ${(p.experience || []).map(e => `<li>${esc(e)}</li>`).join("")}
            </ul>
          </div>
        </div>
      </section>

      ${electionSectionHtml}

      ${leafletSectionHtml}

      <section class="profile-section">
        <div class="profile-section-title">
          <span>📜 選舉公報完整政見原文（5G 主軸）</span>
          <button class="jump-track-btn" data-jump-promise="all">全部進度 →</button>
        </div>
        ${gazetteBlocks}

        <div class="gazette-card" style="margin-bottom:0; border-left-color:var(--green);">
          <div class="gazette-card-head">
            <div class="gazette-card-title" style="color:var(--green);">成立「幸福志工聯盟」團隊協力 5G 政見落實</div>
            <button class="jump-track-btn" data-jump-promise="all">看 5G 進度 →</button>
          </div>
          <div class="team-grid">${teamsHtml}</div>
        </div>

        <div class="source-caption">
          📄 ${esc(p.sourceNote)}
          ${p.gazettePortalUrl ? `<a href="${esc(p.gazettePortalUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary); font-weight:700; margin-left:4px;">中選會公報系統 ↗</a>` : ""}
        </div>
      </section>
    `;
  }

  // ==========================================
  // TAB 1: Promises (政見查核 ＋ 既有方案防割稻尾標記)
  // ==========================================
  function renderPromises() {
    const originRowEl = document.getElementById("originFilterRow");
    const filterBarEl = document.getElementById("promiseFilterBar");
    const listEl = document.getElementById("promiseList");

    const allItems = DATA.promises.flatMap(g => g.items);
    const leafletGroup = DATA.promises.find(g => g.isLeaflet);
    const leafletCount = leafletGroup ? leafletGroup.items.length : 0;
    const newCount = allItems.filter(i => i.origin === "new_promise").length;
    const existingCount = allItems.length - newCount;

    if (originRowEl) {
      originRowEl.innerHTML = `
        <button class="mini-pill-btn ${state.originFilter === "all" && state.promiseFilter === "all" ? "active" : ""}" data-ofilter="all">全部 (${allItems.length})</button>
        ${leafletGroup ? `<button class="mini-pill-btn ${state.promiseFilter === leafletGroup.id ? "active" : ""}" data-pfilter="${esc(leafletGroup.id)}">🔥 三區共好 (${leafletCount})</button>` : ""}
        <button class="mini-pill-btn ${state.originFilter === "new" ? "active" : ""}" data-ofilter="new">🆕 全新 (${newCount})</button>
        <button class="mini-pill-btn ${state.originFilter === "existing" ? "active" : ""}" data-ofilter="existing">⚠️ 既有 (${existingCount})</button>
        <button class="report-copy-btn" id="copyReportBtn" title="複製客觀進度月報文字供群組分享">📤 複製戰報</button>
      `;
    }

    if (filterBarEl) {
      if (state.promiseFilter === "all") {
        filterBarEl.classList.add("hidden");
        filterBarEl.innerHTML = "";
      } else {
        const activeGroup = DATA.promises.find(p => p.id === state.promiseFilter);
        filterBarEl.classList.remove("hidden");
        filterBarEl.innerHTML = `
          <div class="active-filter-banner" style="width:100%; margin-bottom:0;">
            <span>🔍 篩選中：<strong>${esc(activeGroup ? activeGroup.direction : state.promiseFilter)}</strong></span>
            <button class="clear-filter-btn" data-pfilter="all">看全部 5G</button>
          </div>
        `;
      }
    }

    const filteredGroups = state.promiseFilter === "all"
      ? DATA.promises
      : DATA.promises.filter(p => p.id === state.promiseFilter);

    const cardsHtml = filteredGroups.map(group => {
      const visibleItems = group.items.filter(item => {
        if (state.originFilter === "all") return true;
        const meta = ORIGIN_META[item.origin] || ORIGIN_META.new_promise;
        return state.originFilter === "existing" ? meta.isExisting : !meta.isExisting;
      });
      if (visibleItems.length === 0) return "";

      const gStats = group.items.map(i => getPromiseItemStats(i));
      const total = group.items.length;
      const done = gStats.filter(s => s.isDone).length;
      const pct = total ? Math.round(gStats.reduce((sum, s) => sum + s.pct, 0) / total) : 0;

      const itemsHtml = visibleItems.map(item => {
        const info = getPromiseItemStats(item);
        const st = PROMISE_STATUS[info.status] || PROMISE_STATUS.not_started;
        const originMeta = ORIGIN_META[item.origin] || ORIGIN_META.new_promise;

        const baselineHtml = item.baselineNote ? `
          <div class="baseline-strip ${originMeta.isExisting ? "is-existing" : "is-new"}">
            <span>${esc(item.baselineNote)}</span>
            ${item.baselineFeed ? `<button class="baseline-link-btn" data-jump-feed="${esc(item.baselineFeed)}">查經費 →</button>` : ""}
          </div>
        ` : "";

        // 死線檢核 / 就職後閒置天數紅燈
        let deadlineHtml = "";
        if (!info.isDone) {
          if (item.deadline) {
            const dDiff = calcDaysDiff(item.deadline);
            if (dDiff !== null) {
              const dlText = item.deadlineLabel || item.deadline;
              if (dDiff < 0) {
                deadlineHtml = `<div><span class="deadline-pill deadline-overdue">🚨 ${esc(dlText)} 已逾期 ${Math.abs(dDiff)} 天未見落實紀錄</span></div>`;
              } else {
                deadlineHtml = `<div><span class="deadline-pill deadline-upcoming">⏰ ${esc(dlText)}（剩 ${dDiff} 天）</span></div>`;
              }
            }
          } else {
            const termInfo = getTermDayInfo();
            if (termInfo.started && termInfo.daysInOffice >= 30 && info.count === 0) {
              deadlineHtml = `<div><span class="deadline-pill deadline-overdue">⏳ 已就職 ${termInfo.daysInOffice} 天・尚無公開進度</span></div>`;
            }
          }
        }

        return `
          <div class="promise-item">
            <div class="promise-item-head">
              <div class="promise-item-title">
                <span class="origin-badge ${originMeta.cls}">${originMeta.label}</span>
                ${item.tag ? `<span class="promise-tag-pill">${esc(item.tag)}</span>` : ""}${esc(item.title)}
              </div>
              <span class="badge ${st.cls}">${st.text}</span>
            </div>
            ${deadlineHtml}
            ${baselineHtml}
            <div class="promise-item-footer">
              <div class="promise-mini-bar-wrap">
                <div class="promise-mini-track">
                  <div class="promise-mini-fill ${info.isDone ? "done" : ""}" style="width:${info.pct}%"></div>
                </div>
                <span class="promise-mini-pct">${info.pct}%</span>
              </div>
              <button class="jump-record-btn" data-jump-history-promise="${esc(item.id)}">
                過往紀錄 (${info.count}) →
              </button>
            </div>
          </div>
        `;
      }).join("");

      const leafletAccent = group.isLeaflet ? ' style="border-left: 3px solid #d97706;"' : "";
      return `
        <article class="card"${leafletAccent}>
          <div class="promise-group-head">
            <div class="card-title">${esc(group.direction)}</div>
            <span class="badge badge-progress">${pct}% (${done}/${total})</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          ${itemsHtml}
        </article>
      `;
    }).filter(Boolean).join("");

    listEl.innerHTML = cardsHtml || `<div class="empty-state">此篩選條件下無對應政見項目。</div>`;
  }

  // ==========================================
  // TAB 2: Issues & Proposer Verification
  // ==========================================
  function renderIssues() {
    const chipsEl = document.getElementById("issueChips");
    const listEl = document.getElementById("issueList");

    const filterDefs = [
      { id: "all", label: "全部提案" },
      { id: "pending_phone", label: "待電話核實" },
      { id: "tracking", label: "追蹤中" },
      { id: "awaiting_verify", label: "待原提案人驗證" },
      { id: "verified_done", label: "已驗證落實" },
      { id: "verified_rejected", label: "退回未落實" }
    ];

    chipsEl.innerHTML = filterDefs
      .map(f => `<button class="chip ${state.issueFilter === f.id ? "active" : ""}" data-ifilter="${f.id}">${f.label}</button>`)
      .join("");

    const filtered = state.issueFilter === "all"
      ? state.issues
      : state.issues.filter(i => i.status === state.issueFilter);

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">目前此分類尚無提案紀錄。</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(issue => {
      const st = ISSUE_STATUS[issue.status] || ISSUE_STATUS.pending_phone;
      const safeMasked = issue.proposerMasked || maskName(issue.proposerName);
      const displayPerson = (!API_URL && state.adminMode && issue.proposerName)
        ? `${esc(issue.zone)}・${esc(issue.proposerName)}`
        : `${esc(issue.zone)}・${esc(safeMasked)}`;

      const adminPhoneHtml = (!API_URL && state.adminMode && issue.proposerPhone)
        ? `<div class="admin-phone-tag">📞 志工核實專線：${esc(issue.proposerPhone)}（${esc(issue.proposerName)}）</div>`
        : "";

      let verifyResultHtml = "";
      if (issue.verification) {
        const isRej = issue.status === "verified_rejected";
        verifyResultHtml = `
          <div class="verify-box ${isRej ? "rejected" : ""}">
            <strong>${isRej ? "❌ 原提案人退回" : "✅ 原提案人已親自驗證"}（${esc(issue.verification.date)}）：</strong><br/>
            ${esc(issue.verification.comment)}
          </div>
        `;
      }

      let actionsHtml = "";
      const btns = [];

      if (issue.status === "awaiting_verify" || issue.status === "verified_rejected") {
        btns.push(`<button class="btn-sm btn-verify" data-open-verify="${esc(issue.id)}">✍️ 我是原提案人，前往驗證</button>`);
      }

      if (!API_URL && state.adminMode) {
        if (issue.status === "pending_phone") {
          btns.push(`<button class="btn-sm btn-admin" data-admin-next="${esc(issue.id)}" data-next="tracking">✅ 標記：電話核實通過</button>`);
        } else if (issue.status === "tracking") {
          btns.push(`<button class="btn-sm btn-admin" data-admin-next="${esc(issue.id)}" data-next="awaiting_verify">📣 通知原提案人驗證</button>`);
        }
      }

      if (btns.length > 0) {
        actionsHtml = `<div class="card-actions">${btns.join("")}</div>`;
      }

      const officialReplyHtml = issue.officialReply
        ? `<div class="official-reply-box"><strong>🏛️ 里辦／相關單位回應：</strong>${esc(issue.officialReply)}</div>`
        : "";

      return `
        <article class="card">
          <div class="card-top">
            <div class="card-title">${esc(issue.title)}</div>
            <span class="badge ${st.cls}">${st.text}</span>
          </div>
          <div class="card-meta">
            <span>📍 ${displayPerson}</span>
            <span>🏷️ ${esc(getCategoryName(issue.categoryId).replace(/^[一二三四五六七八九十]+、/, ""))}</span>
            <span>📅 ${esc(issue.createdAt)}</span>
          </div>
          ${adminPhoneHtml}
          <div class="card-desc">${esc(issue.description)}</div>
          ${issue.adminNote ? `<div class="action-log"><strong>追蹤備註：</strong>${esc(issue.adminNote)}</div>` : ""}
          ${officialReplyHtml}
          ${verifyResultHtml}
          ${actionsHtml}
        </article>
      `;
    }).join("");
  }

  // ==========================================
  // TAB 2: History (社區送案管線 ⇄ 政見實作紀錄 ⇄ 官方經費＆公告同步)
  // ==========================================
  function renderExternalCases() {
    const listEl = document.getElementById("caseList");
    if (!listEl) return;
    const cases = Array.isArray(DATA.externalCases) ? DATA.externalCases : [];
    const q = state.caseQuery.trim().toLowerCase();

    if (cases.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <strong>尚無社區送案紀錄（0 件）</strong><br/>
          <span style="font-size:0.78rem;">此區專門追蹤「各區管委會內部討論 ➔ 向廠商詢價 ➔ 取得報價 ➔ 正式提交里長辦公室」的公開推進事實。<br/>一旦案件進入「已提交里長辦公室」，系統將自動啟動紅色等候天數計時器，公開檢視里辦處理進度。</span>
        </div>
      `;
      return;
    }

    const filtered = cases.filter(c => {
      if (!q) return true;
      const hay = (c.title + " " + c.zone + " " + (c.summary || "") + " " + (c.quoteAmount || "")).toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">找不到符合條件的社區送案紀錄。</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(c => {
      const stageIdx = Math.max(0, CASE_STAGES.findIndex(s => s.key === c.stage));
      const isSubmittedToLi = c.stage === "submitted_li";
      const isDone = c.stage === "completed";
      const waitDays = (!isDone && c.submittedToLiDate) ? calcElapsedDays(c.submittedToLiDate) : null;

      let ballHtml = `<span class="ball-badge ball-hoa">社區推進中</span>`;
      if (isDone) {
        ballHtml = `<span class="ball-badge ball-done">✅ 已結案落實</span>`;
      } else if (isSubmittedToLi || c.stage === "li_responding") {
        const waitTxt = waitDays !== null ? `・已等候 ${waitDays} 天` : "";
        ballHtml = `<span class="ball-badge ball-li">🔥 球在里長辦公室${waitTxt}</span>`;
      }

      const stepsHtml = CASE_STAGES.map((st, idx) => {
        let cls = "";
        if (isDone) cls = "done-step";
        else if (idx < stageIdx) cls = "passed";
        else if (idx === stageIdx) cls = (st.key === "submitted_li" ? "current-li" : "current");
        return `<div class="pipe-step ${cls}">${esc(st.short)}</div>`;
      }).join("");

      const tlHtml = (c.timeline || []).map(t => `
        <div class="case-tl-row">
          <span class="case-tl-date">${esc(t.date)}</span>${esc(t.note)}
        </div>
      `).join("");

      const cardCls = isDone ? "case-done" : ((isSubmittedToLi || c.stage === "li_responding") ? "ball-on-li" : "");
      return `
        <article class="case-card ${cardCls}">
          <div class="record-top-row">
            <span class="promise-tag-pill" style="margin-right:0;">${esc(c.zone || "社區")}</span>
            ${ballHtml}
          </div>
          <div class="record-title">${esc(c.title)}</div>
          ${c.quoteAmount ? `<div class="record-meta-tags"><span class="record-budget-tag">📄 報價資訊：${esc(c.quoteAmount)}</span></div>` : ""}
          <div class="pipeline-steps">${stepsHtml}</div>
          ${c.summary ? `<div class="record-note">${esc(c.summary)}</div>` : ""}
          ${tlHtml ? `<div class="case-timeline">${tlHtml}</div>` : ""}
        </article>
      `;
    }).join("");
  }

  function renderHistory() {
    const synced = window.XICUN_SYNCED_FEEDS || { items: [], feeds: [], syncedAt: "尚未同步" };
    const cases = Array.isArray(DATA.externalCases) ? DATA.externalCases : [];
    const caseCountEl = document.getElementById("caseCountTag");
    const recCountEl = document.getElementById("recCountTag");
    const feedCountEl = document.getElementById("feedCountTag");
    if (caseCountEl) caseCountEl.textContent = `(${cases.length})`;
    if (recCountEl) recCountEl.textContent = `(${DATA.history.length})`;
    if (feedCountEl) feedCountEl.textContent = `(${(synced.items || []).length})`;

    document.querySelectorAll("#historySubtabBar .subtab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.hmode === state.historyMode);
    });

    const casesWrap = document.getElementById("historyCasesWrap");
    const recWrap = document.getElementById("historyRecordsWrap");
    const feedWrap = document.getElementById("historyFeedsWrap");
    if (casesWrap) casesWrap.classList.toggle("hidden", state.historyMode !== "cases");
    if (recWrap) recWrap.classList.toggle("hidden", state.historyMode !== "records");
    if (feedWrap) feedWrap.classList.toggle("hidden", state.historyMode !== "feeds");

    renderExternalCases();
    renderOfficialFeeds();

    const sortBtn = document.getElementById("historySortBtn");
    if (sortBtn) {
      sortBtn.textContent = state.historySort === "desc" ? "↓ 新到舊" : "↑ 舊到新";
    }

    const bannerEl = document.getElementById("historyFilterBanner");
    if (bannerEl) {
      if (state.historyPromiseId) {
        const meta = findPromiseMeta(state.historyPromiseId);
        const label = meta
          ? `${meta.group.shortLabel || meta.group.code}｜${meta.item.tag || meta.item.title}`
          : state.historyPromiseId;
        bannerEl.innerHTML = `
          <span>🔍 對應政見：<strong>${esc(label)}</strong></span>
          <button class="clear-filter-btn" id="clearHistoryFilterBtn">看全部紀錄</button>
        `;
        bannerEl.classList.remove("hidden");
      } else {
        bannerEl.classList.add("hidden");
      }
    }

    const q = state.historyQuery.trim().toLowerCase();
    const filtered = DATA.history
      .filter(r => {
        const matchPromise = !state.historyPromiseId || r.promiseId === state.historyPromiseId;
        const matchQ = !q || (String(r.title || "") + String(r.note || "") + String(r.budget || "") + String(r.proposedDate || "")).toLowerCase().includes(q);
        return matchPromise && matchQ;
      })
      .sort((a, b) => {
        const da = String(a.proposedDate || "");
        const db = String(b.proposedDate || "");
        return state.historySort === "desc" ? db.localeCompare(da) : da.localeCompare(db);
      });

    const listEl = document.getElementById("historyList");
    if (DATA.history.length === 0) {
      const msg = state.historyPromiseId
        ? "此條政見目前尚無任何具體實作紀錄（0 筆）。可切換上方「🏛️ 官方經費＆公告」檢視臺北市政府原始經費報表。"
        : "目前尚未建入鄭鴻麗之具體實作紀錄；你也可以切換上方「🏛️ 官方經費＆公告」直接查看已從臺北市政府同步的 46 筆西村里經費與會報原檔。";
      listEl.innerHTML = `<div class="empty-state"><strong>尚無實作紀錄（0 筆）</strong><br/><span style="font-size:0.8rem;">${esc(msg)}</span></div>`;
      return;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">此條件下尚無對應紀錄（0 筆）。</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(r => {
      const pct = Math.max(0, Math.min(100, Number(r.progress) || 0));
      const isDone = pct >= 100 && !!r.completedDate;
      const isZero = pct === 0 && !r.completedDate;
      const catGroup = DATA.promises.find(p => p.id === r.categoryId);
      const catLabel = catGroup ? (catGroup.shortLabel || catGroup.code) : "一般事項";

      const isExistingRec = r.recordType === "existing";
      const recTypeBadge = r.recordType
        ? `<span class="origin-badge ${isExistingRec ? "origin-existing" : "origin-new"}">${isExistingRec ? "⚠️ 延續既有/常態" : "🆕 新增實作"}</span>`
        : "";

      let completedText = "尚未完成";
      if (r.completedDate) {
        completedText = r.completedDate;
      } else {
        const elapsed = calcElapsedDays(r.proposedDate);
        if (elapsed !== null) completedText = `尚未完成（已 ${elapsed} 天）`;
      }

      const cardCls = isDone ? "is-done" : (isZero ? "is-stalled" : "");
      const pctCls = isDone ? "done" : (isZero ? "zero" : "");

      return `
        <article class="record-card ${cardCls}">
          <div class="record-top-row">
            <div>${recTypeBadge}<span class="promise-tag-pill" style="margin-right:0;">${esc(catLabel)}</span></div>
            <span class="record-pct ${pctCls}">${pct}%</span>
          </div>
          <div class="record-title">${esc(r.title)}</div>
          ${(r.budget || r.hoaStatus) ? `<div class="record-meta-tags">
            ${r.budget ? `<span class="record-budget-tag">💰 經費：${esc(r.budget)}</span>` : ""}
            ${r.hoaStatus ? `<span class="promise-tag-pill" style="margin-right:0;">🏛️ 管委會：${esc(r.hoaStatus)}</span>` : ""}
          </div>` : ""}
          <div class="record-dates">
            <div class="record-date-box">
              <div class="record-date-lbl">提案日期</div>
              <div class="record-date-val">${esc(r.proposedDate || "未載明")}</div>
            </div>
            <div class="record-date-box">
              <div class="record-date-lbl">完成日期</div>
              <div class="record-date-val ${isDone ? "done" : "pending"}">${esc(completedText)}</div>
            </div>
          </div>
          <div class="record-progress-track">
            <div class="record-progress-fill ${isDone ? "done" : ""}" style="width:${pct}%"></div>
          </div>
          ${r.note ? `<div class="record-note">${esc(r.note)}</div>` : ""}
          ${r.sourceUrl ? `<a class="record-source-link" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">🔗 查核佐證：${esc(r.sourceLabel || "開啟官方原始連結")} ↗</a>` : ""}
        </article>
      `;
    }).join("");
  }

  function renderOfficialFeeds() {
    const synced = window.XICUN_SYNCED_FEEDS;
    const metaEl = document.getElementById("syncMetaBar");
    const chipsEl = document.getElementById("feedFilterChips");
    const listEl = document.getElementById("feedList");
    if (!metaEl || !chipsEl || !listEl) return;

    if (!synced || !Array.isArray(synced.items)) {
      metaEl.innerHTML = `<span>尚未同步外部官方資料，請執行 <code>python3 scripts/sync_taipei_feeds.py</code></span>`;
      listEl.innerHTML = `<div class="empty-state">尚未載入外部同步資料。</div>`;
      return;
    }

    metaEl.innerHTML = `
      <span>✅ 已同步：<strong>${esc(synced.sourceName)}</strong>（${esc(synced.syncedAt)}）</span>
      <a href="${esc(synced.sourceUrl)}" target="_blank" rel="noopener noreferrer">前往官方原站 ↗</a>
    `;

    const counts = {
      all: synced.items.length,
      budget: synced.items.filter(x => x.feed === "budget").length,
      meetings: synced.items.filter(x => x.feed === "meetings").length,
      bulletin: synced.items.filter(x => x.feed === "bulletin").length,
      news: synced.items.filter(x => x.feed === "news").length
    };

    const feedTabs = [
      { id: "budget", label: `💰 經費 (${counts.budget})` },
      { id: "meetings", label: `📑 會報 (${counts.meetings})` },
      { id: "bulletin", label: `📢 公布欄 (${counts.bulletin})` },
      ...(counts.news > 0 ? [{ id: "news", label: `📰 新聞 (${counts.news})` }] : []),
      { id: "all", label: `全部 (${counts.all})` }
    ];

    chipsEl.innerHTML = feedTabs
      .map(t => `<button class="chip ${state.feedFilter === t.id ? "active" : ""}" data-ffilter="${t.id}">${t.label}</button>`)
      .join("");

    const q = state.feedQuery.trim().toLowerCase();
    const filtered = synced.items.filter(it => {
      const matchType = state.feedFilter === "all" || it.feed === state.feedFilter;
      const matchQ = !q || (String(it.title || "") + String(it.date || "") + String(it.rocDate || "") + (it.matchedKeywords || []).join(" ")).toLowerCase().includes(q);
      return matchType && matchQ;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">找不到符合條件的官方公告或經費報表。</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(it => {
      const typeCls = it.feed === "budget" ? "feed-budget" : (it.feed === "meetings" ? "feed-meetings" : "feed-bulletin");
      const badgeCls = it.feed === "budget" ? "origin-existing" : "origin-new";
      const fileTag = it.isPdf ? "📄 PDF 官方原檔" : (it.feed === "news" ? "📰 公開新聞報導" : "🌐 官方公告頁");
      const kwHtml = (it.matchedKeywords || []).slice(0, 3).map(k => `<span class="kw-pill">#${esc(k)}</span>`).join("");
      return `
        <a class="feed-card ${typeCls}" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
          <div class="feed-card-top">
            <div><span class="origin-badge ${badgeCls}">${esc(it.feedLabel)}</span>${kwHtml}</div>
            <span class="feed-date">${esc(it.date || it.rocDate)} ${it.rocDate ? `(民國${esc(it.rocDate)})` : ""}</span>
          </div>
          <div class="feed-title">${esc(it.title)}</div>
          <div class="feed-ext-hint">${fileTag}・點擊直接查證 ↗</div>
        </a>
      `;
    }).join("");
  }

  // ==========================================
  // TAB 4: Meetings
  // ==========================================
  function renderMeetings() {
    const q = state.meetingQuery.trim().toLowerCase();
    const filtered = DATA.meetings.filter(m => {
      const text = (m.title + m.summary + m.date + m.type + (m.resolutions || []).join(" ")).toLowerCase();
      return !q || text.includes(q);
    });

    const listEl = document.getElementById("meetingList");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">找不到符合條件的會議紀錄。</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((m, idx) => `
      <article class="card">
        <div class="card-top">
          <div class="card-title">${m.title}</div>
          <span class="badge badge-progress">${m.type}</span>
        </div>
        <div class="card-meta">
          <span>📅 ${m.date}</span>
          <span>👥 ${m.attendance}</span>
        </div>
        <div class="card-desc">${m.summary}</div>
        <button class="toggle-detail-btn" data-toggle-meeting="md-${idx}">▾ 展開決議事項 (${m.resolutions.length})</button>
        <div class="meeting-details hidden" id="md-${idx}">
          <strong>核心決議與追蹤事項：</strong>
          <ul>${m.resolutions.map(r => `<li>${r}</li>`).join("")}</ul>
        </div>
      </article>
    `).join("");
  }

  function renderAll() {
    renderStats();
    renderProfile();
    renderPromises();
    renderIssues();
    renderHistory();
    renderMeetings();
  }

  // ==========================================
  // Populate Proposal Form Categories
  // ==========================================
  function initFormOptions() {
    const select = document.getElementById("fCategory");
    select.innerHTML = DATA.promises
      .map(p => `<option value="${p.id}">${p.direction}</option>`)
      .join("");
  }

  // ==========================================
  // Event Listeners
  // ==========================================
  // Bottom Nav Tabs
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Admin Mode Toggle
  const adminBtn = document.getElementById("adminToggleBtn");
  const adminBanner = document.getElementById("adminBanner");
  adminBtn.addEventListener("click", () => {
    state.adminMode = !state.adminMode;
    adminBtn.classList.toggle("active", state.adminMode);
    adminBanner.classList.toggle("hidden", !state.adminMode);
    renderAll();
    showToast(state.adminMode ? "已切換為志工核實視角" : "已切回一般里民公開視角");
  });

  // Delegated Clicks (Chips, Jump, Verify, Admin Actions, Meeting Accordion)
  document.addEventListener("click", e => {
    const jumpBtn = e.target.closest("[data-jump-promise]");
    if (jumpBtn) {
      const targetId = jumpBtn.dataset.jumpPromise;
      // 若已在政見分頁且點同一個 5G 格，再次點擊切換回「全部」
      if (state.activeTab === "promises" && state.promiseFilter === targetId && jumpBtn.classList.contains("dash-5g-cell")) {
        state.promiseFilter = "all";
      } else {
        state.promiseFilter = targetId;
      }
      renderPromises();
      switchTab("promises");
      return;
    }

    const jumpHistBtn = e.target.closest("[data-jump-history-promise]");
    if (jumpHistBtn) {
      state.historyMode = "records";
      state.historyPromiseId = jumpHistBtn.dataset.jumpHistoryPromise;
      renderHistory();
      switchTab("history");
      return;
    }

    const jumpFeedBtn = e.target.closest("[data-jump-feed]");
    if (jumpFeedBtn) {
      state.historyMode = "feeds";
      state.feedFilter = jumpFeedBtn.dataset.jumpFeed || "budget";
      renderHistory();
      switchTab("history");
      return;
    }

    const oFilterBtn = e.target.closest("[data-ofilter]");
    if (oFilterBtn) {
      state.originFilter = oFilterBtn.dataset.ofilter;
      if (state.originFilter === "all") {
        state.promiseFilter = "all";
      }
      renderPromises();
      renderStats();
      return;
    }

    const hModeBtn = e.target.closest("[data-hmode]");
    if (hModeBtn) {
      state.historyMode = hModeBtn.dataset.hmode;
      renderHistory();
      return;
    }

    const fFilterBtn = e.target.closest("[data-ffilter]");
    if (fFilterBtn) {
      state.feedFilter = fFilterBtn.dataset.ffilter;
      renderOfficialFeeds();
      return;
    }

    if (e.target.id === "copyReportBtn") {
      copyObjectiveReport();
      return;
    }

    if (e.target.id === "clearHistoryFilterBtn") {
      state.historyPromiseId = "";
      renderHistory();
      return;
    }

    if (e.target.id === "historySortBtn") {
      state.historySort = state.historySort === "desc" ? "asc" : "desc";
      renderHistory();
      return;
    }

    const pChip = e.target.closest("[data-pfilter]");
    if (pChip) {
      state.promiseFilter = pChip.dataset.pfilter;
      if (state.promiseFilter !== "all") {
        state.originFilter = "all";
      }
      renderPromises();
      renderStats();
      return;
    }

    const iChip = e.target.closest("[data-ifilter]");
    if (iChip) {
      state.issueFilter = iChip.dataset.ifilter;
      renderIssues();
      return;
    }

    const hChip = e.target.closest("[data-hyear]");
    if (hChip) {
      state.historyYear = hChip.dataset.hyear;
      renderHistory();
      return;
    }

    const mBtn = e.target.closest("[data-toggle-meeting]");
    if (mBtn) {
      const el = document.getElementById(mBtn.dataset.toggleMeeting);
      if (el) {
        const isHidden = el.classList.toggle("hidden");
        mBtn.textContent = (isHidden ? "▾ 展開" : "▴ 收合") + mBtn.textContent.slice(4);
      }
      return;
    }

    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      document.getElementById(closeBtn.dataset.close).classList.add("hidden");
      return;
    }

    const openVerify = e.target.closest("[data-open-verify]");
    if (openVerify) {
      openVerifyModal(openVerify.dataset.openVerify);
      return;
    }

    const adminNext = e.target.closest("[data-admin-next]");
    if (adminNext) {
      const id = adminNext.dataset.adminNext;
      const next = adminNext.dataset.next;
      const target = state.issues.find(i => i.id === id);
      if (target) {
        target.status = next;
        const today = new Date().toISOString().slice(0, 10);
        if (next === "tracking") {
          target.adminNote = `${today} 志工已人工電話核實為本里住戶，正式立案列管追蹤。`;
          showToast("已標記為電話核實通過並立案！");
        } else if (next === "awaiting_verify") {
          target.adminNote = `${today} 案件已進入檢核點，已通知原提案人實地確認並上網驗證。`;
          showToast("已推送至「待原提案人驗證」！");
        }
        saveIssues();
        renderAll();
      }
      return;
    }
  });

  function copyObjectiveReport() {
    const allItems = DATA.promises.flatMap(g => g.items);
    const pairs = allItems.map(i => ({ item: i, stat: getPromiseItemStats(i) }));
    const totalDone = pairs.filter(p => p.stat.isDone).length;
    const totalPct = allItems.length ? Math.round(pairs.reduce((s, p) => s + p.stat.pct, 0) / allItems.length) : 0;
    const newPairs = pairs.filter(p => p.item.origin === "new_promise");
    const oldPairs = pairs.filter(p => p.item.origin !== "new_promise");
    const newDone = newPairs.filter(p => p.stat.isDone).length;
    const oldDone = oldPairs.filter(p => p.stat.isDone).length;

    const termInfo = getTermDayInfo();
    const daysLeft = calcDaysUntilTermEnd();
    const termTitle = termInfo.started
      ? `已就職第 ${termInfo.daysInOffice} 天｜距下任倒數 ${daysLeft.toLocaleString("zh-TW")} 天`
      : `距 12/25 就職倒數 ${termInfo.daysUntilStart} 天｜距下任 ${daysLeft.toLocaleString("zh-TW")} 天`;

    const cases = Array.isArray(DATA.externalCases) ? DATA.externalCases : [];
    const onLiCases = cases.filter(c => c.stage === "submitted_li" || c.stage === "li_responding").length;
    const caseLine = cases.length > 0
      ? `\n📮 社區送案追蹤：共 ${cases.length} 件（其中 ${onLiCases} 件已送交里辦待回覆）`
      : "";

    const text = [
      `【西村里第 15 屆里長政見公開查核】`,
      `📅 ${termTitle}`,
      `📊 總政見達成：${totalDone} / ${allItems.length}（${totalPct}%）`,
      `・🆕 全新承諾：${newDone} / ${newPairs.length}`,
      `・⚠️ 既有常態：${oldDone} / ${oldPairs.length}${caseLine}`,
      `🔗 完整 20 項政見與北市府經費同步查核：https://xicunwatch.github.io/`
    ].join("\n");

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast("✅ 已複製本期客觀戰報，可直接貼至群組"))
        .catch(() => showToast("複製失敗，請手動截圖分享"));
    } else {
      showToast("瀏覽器不支援自動複製，請直接分享網址");
    }
  }

  // Search Inputs
  const caseSearchEl = document.getElementById("caseSearch");
  if (caseSearchEl) {
    caseSearchEl.addEventListener("input", e => {
      state.caseQuery = e.target.value;
      renderExternalCases();
    });
  }

  document.getElementById("historySearch").addEventListener("input", e => {
    state.historyQuery = e.target.value;
    renderHistory();
  });

  const feedSearchEl = document.getElementById("feedSearch");
  if (feedSearchEl) {
    feedSearchEl.addEventListener("input", e => {
      state.feedQuery = e.target.value;
      renderOfficialFeeds();
    });
  }

  document.getElementById("meetingSearch").addEventListener("input", e => {
    state.meetingQuery = e.target.value;
    renderMeetings();
  });

  // Open Proposal Modal
  document.getElementById("openProposalModalBtn").addEventListener("click", () => {
    document.getElementById("proposalModal").classList.remove("hidden");
  });

  // Submit New Proposal
  document.getElementById("proposalForm").addEventListener("submit", async e => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      action: "create",
      title: document.getElementById("fTitle").value.trim(),
      categoryId: document.getElementById("fCategory").value,
      zone: document.getElementById("fZone").value.trim(),
      description: document.getElementById("fDesc").value.trim(),
      proposerName: document.getElementById("fName").value.trim(),
      proposerPhone: document.getElementById("fPhone").value.trim()
    };

    if (API_URL) {
      try {
        const res = await fetch(API_URL, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.ok) {
          showToast("❌ " + (json.error || "送出失敗，請稍後再試"));
          return;
        }
        e.target.reset();
        document.getElementById("proposalModal").classList.add("hidden");
        state.issueFilter = "all";
        showToast("✅ 提案已送出！將由志工人工電話核實後正式列管");
        await fetchRemoteIssues();
      } catch (err) {
        showToast("❌ 網路連線失敗，請稍後重試");
      }
      return;
    }

    const newIssue = {
      id: "ISS-" + Date.now().toString().slice(-6),
      title: payload.title,
      categoryId: payload.categoryId,
      zone: payload.zone,
      description: payload.description,
      proposerName: payload.proposerName,
      proposerPhone: payload.proposerPhone,
      createdAt: today,
      status: "pending_phone",
      adminNote: `${today} 已收到提案，等待志工人工電話聯絡核實。`,
      verification: null
    };

    state.issues.unshift(newIssue);
    saveIssues();
    e.target.reset();
    document.getElementById("proposalModal").classList.add("hidden");
    state.issueFilter = "all";
    renderAll();
    showToast("提案已送出！將由志工人工電話核實後正式列管");
  });

  // Open Verify Modal
  function openVerifyModal(issueId) {
    const issue = state.issues.find(i => i.id === issueId);
    if (!issue) return;
    const safeMasked = issue.proposerMasked || maskName(issue.proposerName);
    document.getElementById("vIssueId").value = issue.id;
    document.getElementById("vTargetInfo").innerHTML = `
      <strong>${esc(issue.title)}</strong><br/>
      <span style="color:#64748b;">原提案人：${esc(issue.zone)}・${esc(safeMasked)}</span>
    `;
    document.getElementById("vHintText").textContent =
      (!API_URL && state.adminMode && issue.proposerPhone)
        ? `（志工模式提示：此提案手機後 4 碼為 ${issue.proposerPhone.slice(-4)}）`
        : "僅原提案人可輸入當初留存的手機後 4 碼送出驗證結果。";
    document.getElementById("verifyForm").reset();
    document.getElementById("verifyModal").classList.remove("hidden");
  }

  // Submit Proposer Verification
  document.getElementById("verifyForm").addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("vIssueId").value;
    const last4 = document.getElementById("vPhoneLast4").value.trim();
    const result = document.querySelector('input[name="vResult"]:checked').value;
    const comment = document.getElementById("vComment").value.trim();

    if (API_URL) {
      try {
        const res = await fetch(API_URL, {
          method: "POST",
          body: JSON.stringify({ action: "verify", id, phoneLast4: last4, result, comment })
        });
        const json = await res.json();
        if (!json.ok) {
          showToast("❌ " + (json.error || "驗證失敗"));
          return;
        }
        document.getElementById("verifyModal").classList.add("hidden");
        showToast(result === "verified_done" ? "✅ 已記錄您的驗證：確認落實！" : "❌ 已記錄您的驗證：退回未落實！");
        await fetchRemoteIssues();
      } catch (err) {
        showToast("❌ 網路連線失敗，請稍後重試");
      }
      return;
    }

    const issue = state.issues.find(i => i.id === id);
    if (!issue) return;

    if (issue.proposerPhone.slice(-4) !== last4) {
      showToast("❌ 手機號碼後 4 碼不符，僅限原提案人本人驗證");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    issue.status = result;
    issue.verification = { date: today, comment };
    saveIssues();
    document.getElementById("verifyModal").classList.add("hidden");
    renderAll();
    showToast(result === "verified_done" ? "✅ 已記錄您的驗證：確認落實！" : "❌ 已記錄您的驗證：退回未落實！");
  });

  function applyFeatureFlags() {
    const nav = document.getElementById("bottomNav");
    let visibleCount = 0;

    document.querySelectorAll("#bottomNav .nav-item").forEach(btn => {
      const tab = btn.dataset.tab;
      const enabled = !!FEATURES[tab];
      btn.classList.toggle("hidden", !enabled);
      if (enabled) visibleCount++;
    });

    if (nav && visibleCount > 0) {
      nav.style.gridTemplateColumns = `repeat(${visibleCount}, 1fr)`;
    }

    ["profile", "promises", "issues", "history", "meetings"].forEach(tab => {
      const panel = document.getElementById("panel-" + tab);
      if (panel && !FEATURES[tab]) {
        panel.classList.add("hidden");
      }
    });

    // 若關閉「提案」模組，同步隱藏志工核實鈕與個資蒐集字樣，維持零個資純查核架構
    if (!FEATURES.issues || API_URL) {
      adminBtn.classList.add("hidden");
    }
    const privacyText = document.getElementById("footerPrivacyText");
    if (privacyText) {
      privacyText.textContent = FEATURES.issues
        ? "提案留存之真實姓名與手機僅供志工電話核實與原提案人驗證，前台一律去識別化且不公開。欲查詢或申請刪除個人資料，請來信上述信箱辦理。"
        : "本網站不蒐集任何訪客之個人資料，所有選舉公報政見原文、具體實作紀錄與會議摘要皆依據公開資訊與可查證事實彙整。";
    }

    const defaultTab = (DATA.config && FEATURES[DATA.config.defaultTab])
      ? DATA.config.defaultTab
      : (ENABLED_TABS[0] || "profile");
    switchTab(defaultTab);
  }

  // Init
  if (DATA.config && DATA.config.contactEmail) {
    const emailEl = document.getElementById("contactEmail");
    if (emailEl) emailEl.textContent = DATA.config.contactEmail;
  }
  initFormOptions();
  applyFeatureFlags();
  renderAll();
  if (FEATURES.issues) {
    fetchRemoteIssues();
  }
})();
