/**
 * 西村里里長監督網 — 零成本真實後端（Google Apps Script + Google Sheets）
 *
 * 【特色與個資防護】
 * 1. 所有里民提案寫入團隊私人的 Google 試算表，志工打完核實電話直接在試算表改狀態即可。
 * 2. 前台 GET 查詢只會回傳「遮蔽後姓名（林＊明）」且「絕對不回傳手機號碼」，徹底符合個資法。
 * 3. 原提案人驗證時，由 Google 後端直接比對該筆資料的手機後 4 碼，前端永遠碰不到完整電話。
 *
 * 【5 分鐘部署步驟】
 * 1. 新建一個 Google 試算表，將第一個工作表命名為 `Issues`。
 * 2. 在第 1 列貼上表頭（A1~L1）：
 *    id | createdAt | title | categoryId | zone | description | proposerName | proposerPhone | status | adminNote | officialReply | verificationJson
 * 3. 點選上方選單「擴充功能」➔「Apps Script」，將本檔案完整貼上並儲存。
 * 4. 點選右上角「部署」➔「新增部署作業」➔ 類型選「網頁應用程式」：
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 5. 複製部署後的網址，貼進 `data.js` 的 `config.apiEndpoint` 即可上線！
 */

const SHEET_NAME = "Issues";

function maskName_(name) {
  const s = String(name || "").trim();
  if (!s) return "匿名里民";
  if (s.length <= 1) return s;
  if (s.length === 2) return s[0] + "＊";
  return s[0] + "＊".repeat(s.length - 2) + s[s.length - 1];
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * GET: 取得公開提案清單（已嚴格去識別化，絕不輸出手機號碼與完整姓名）
 */
function doGet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return jsonResponse_({ ok: true, issues: [] });

  const issues = [];
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    if (!r[0]) continue;
    let verification = null;
    try {
      if (r[11]) verification = JSON.parse(r[11]);
    } catch (e) {}

    issues.push({
      id: r[0],
      createdAt: r[1],
      title: r[2],
      categoryId: r[3],
      zone: r[4],
      description: r[5],
      proposerMasked: maskName_(r[6]), // 僅回傳去識別化姓名，絕不輸出 r[7] 手機號碼
      status: r[8] || "pending_phone",
      adminNote: r[9] || "",
      officialReply: r[10] || "",
      verification: verification
    });
  }
  return jsonResponse_({ ok: true, issues: issues });
}

/**
 * POST: 支援兩種動作
 *  - action: "create" (里民提交新提案，進入 pending_phone 待志工人工電話核實)
 *  - action: "verify" (原提案人輸入手機後 4 碼親自驗證是否落實)
 */
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    const today = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");

    if (payload.action === "create") {
      const phone = String(payload.proposerPhone || "").trim();
      if (!/^09\d{8}$/.test(phone)) {
        return jsonResponse_({ ok: false, error: "請填寫正確的台灣手機號碼格式（09開頭共10碼）" });
      }
      const id = "ISS-" + Utilities.formatDate(new Date(), "Asia/Taipei", "yyyyMMddHHmmss");
      sheet.appendRow([
        id,
        today,
        String(payload.title || "").trim().slice(0, 60),
        String(payload.categoryId || ""),
        String(payload.zone || "").trim().slice(0, 20),
        String(payload.description || "").trim().slice(0, 400),
        String(payload.proposerName || "").trim().slice(0, 20),
        "'" + phone, // 加單引號避免 Google Sheets 吃掉開頭 0
        "pending_phone",
        today + " 已收到提案，等待志工人工電話聯絡核實。",
        "",
        ""
      ]);
      return jsonResponse_({ ok: true, id: id });
    }

    if (payload.action === "verify") {
      const targetId = String(payload.id || "").trim();
      const last4 = String(payload.phoneLast4 || "").trim();
      const result = payload.result === "verified_done" ? "verified_done" : "verified_rejected";
      const comment = String(payload.comment || "").trim().slice(0, 200);

      const rows = sheet.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === targetId) {
          const savedPhone = String(rows[i][7] || "").replace(/^'/, "").trim();
          if (savedPhone.slice(-4) !== last4) {
            return jsonResponse_({ ok: false, error: "手機後 4 碼不符，僅限原提案人本人驗證" });
          }
          const rowNum = i + 1;
          sheet.getRange(rowNum, 9).setValue(result);
          sheet.getRange(rowNum, 12).setValue(JSON.stringify({ date: today, comment: comment }));
          return jsonResponse_({ ok: true });
        }
      }
      return jsonResponse_({ ok: false, error: "找不到此提案編號" });
    }

    return jsonResponse_({ ok: false, error: "未知的操作類型" });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}
