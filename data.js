/**
 * 西村里里長監督網 - 結構化資料檔
 * 資料來源：台北市信義區西村里第 14 屆里長選舉公報（3 號 鄭鴻麗）＆ 臺北市鄰里服務網西村里公開資料
 *
 * 基準線標記（防把既有方案／常態業務包裝成新政績）：
 *   - new_promise      : 🆕 全新承諾（無既有常態方案，完全檢核新里長具體實作）
 *   - existing_program : ⚠️ 既有方案（前任里長／市府早已建立既有服務，須檢核實質新增量）
 *   - existing_org     : ⚠️ 既有組織（社區原本就已運作之志工隊／班隊，非新創組織）
 *   - routine_budget   : ⚠️ 常態經費（北市府每年固定補助之里鄰建設30萬／睦鄰／資收經費，非新爭取）
 */

window.XICUN_DATA = {
  config: {
    apiEndpoint: "",
    contactEmail: "xicunwatch@gmail.com",
    defaultTab: "promises",
    termStartDate: "2026-12-25", // 第 15 屆里長就職日
    termEndDate: "2030-12-25",   // 任期屆滿下任日（倒數計算基準）
    officialBudgetUrl: "https://li.taipei/News.aspx?n=162DE844F7EE9F6C&sms=22C3979E4EC1D3CF",
    officialHomeUrl: "https://li.taipei/cp.aspx?n=F836E18842FCE2FA",
    features: {
      promises: true,  // 📋 政見查核（5G 政見 ＋ 既有方案防割稻尾標記）
      history: true,   // 🗂️ 過往紀錄（政見實作紀錄 ＋ 官方經費/公告即時同步）
      profile: true,   // 👤 關於里長（選舉公報完整檔案與 5G 原文）
      meetings: false, // 📑 獨立會議紀錄分頁（已整合進官方同步「工作會報」與佐證備註）
      issues: false    // 🗣️ 里民提案（預設關閉，需用時改 true）
    }
  },

  // 0. 關於里長（依據官方選舉公報原文建檔）
  chiefProfile: {
    name: "鄭鴻麗",
    ballotNumber: "3",
    title: "台北市信義區西村里・第 15 屆當選里長",
    avatar: "", // 預設使用文字徽章（避免翻拍黑白照顯得陰暗或衍生肖像爭議；日後若從中選會電子公報取得官方彩色原檔可再填入）
    gazettePortalUrl: "https://bulletin.cec.gov.tw/",
    party: "中國國民黨",
    birthDate: "民國 48 年 9 月 25 日（1959/09/25）",
    gender: "女",
    birthPlace: "臺南市",
    slogan: "真心守護西村里，5G 讓每位里民都能被理解與照顧。",
    campaignLeafletTitle: "西村里三區共好，住戶權益有保障",
    campaignLeafletIntro: "忠駝國宅是我們共同的家。如果有機會擔任里長，我會協助甲、乙、丙三區一起商量社區大小事，徵詢並理解住戶的需求帶到市府，並定期向大家說明進度。",
    sourceNote: "以上基本資料、學經歷、5G 政見皆依據官方選舉公報照實登載；「三區共好」四大承諾依據候選人公開競選文宣原文登載。",
    declarations: [
      "候選人聲明確未在大陸地區設有戶籍（含大陸地區居民身分證及定居證）或領用大陸地區護照",
      "候選人聲明確不具中華民國以外國家國籍"
    ],
    education: [
      "臺南市長榮女子中學",
      "國防部情幹班專二期"
    ],
    experience: [
      "西村里 16 鄰鄰長",
      "西村里乙區 25 棟委員",
      "西村里守望相助巡守隊隊員",
      "西村里社區關懷據點志工",
      "忠駝社區發展協會成員"
    ],
    volunteerTeams: [
      { id: "1", name: "資服隊", duty: "公設反應與生活協助" },
      { id: "2", name: "關懷隊", duty: "長者關懷與弱勢協助" },
      { id: "3", name: "環綠隊", duty: "環境維護與社區美化" },
      { id: "4", name: "守望隊", duty: "社區巡守與治安維護" },
      { id: "5", name: "文康隊", duty: "健康、藝文、親子與旅遊活動" }
    ],
    // 中選會《115年臺北市村里長選舉信義區各投開票所得票數一覽表》官方原始數據
    electionStats: {
      sourceLabel: "中央選舉委員會 115 年官方計票原始數據",
      sourceUrl: "https://vote.cec.gov.tw/2026-local/zh-TW/indexP.html",
      eligibleVoters: 3417,
      totalCast: 2608,
      turnoutPct: 76.32,
      validVotes: 2473,
      invalidVotes: 135,
      invalidPct: 5.18,
      margin: 116,
      xinyiContestedAvgInvalidPct: 3.85,
      xinyiInvalidRank: "第 4 高（全信義區 27 個有競爭里）",
      sameStationsMayorInvalid: { count: 19, total: 2625, pct: 0.72 },
      sameStationsCouncilorInvalid: { count: 31, total: 2615, pct: 1.19 },
      candidates: [
        { no: "3", name: "鄭鴻麗", party: "中國國民黨", votes: 1186, validPct: 47.96, totalPct: 45.48, elected: true },
        { no: "2", name: "趙行蕙", party: "中國國民黨", votes: 1070, validPct: 43.27, totalPct: 41.03, elected: false },
        { no: "1", name: "黃鵬樺", party: "無黨籍", votes: 217, validPct: 8.77, totalPct: 8.32, elected: false }
      ],
      stations: [
        { id: "0747", loc: "364巷10號（乙區管委會）", c1: 74, c2: 260, c3: 325, valid: 659, invalid: 44, total: 703, invalidPct: 6.26, turnoutPct: 77.08 },
        { id: "0748", loc: "364巷22號", c1: 38, c2: 297, c3: 222, valid: 557, invalid: 27, total: 584, invalidPct: 4.62, turnoutPct: 73.27 },
        { id: "0749", loc: "364巷22號", c1: 46, c2: 275, c3: 367, valid: 688, invalid: 22, total: 710, invalidPct: 3.10, turnoutPct: 79.60 },
        { id: "0750", loc: "364巷26號", c1: 59, c2: 238, c3: 272, valid: 569, invalid: 42, total: 611, invalidPct: 6.87, turnoutPct: 74.88 }
      ]
    }
  },

  // 1. 鄭鴻麗政見完整清單（競選文宣「忠駝三區共好」4 大具體承諾 ＋ 選舉公報「5G＋志工聯盟」16 條 ＝ 共 20 條）
  promises: [
    {
      id: "cat-3zone",
      code: "三區共好",
      isLeaflet: true,
      direction: "競選文宣｜忠駝三區共好（四大承諾）",
      shortLabel: "忠駝三區共好",
      summary: "選前針對忠駝國宅甲、乙、丙三區提出之四項具體量化承諾（協調會頻率、租金收益、跨年路跑回饋、公辦都更評估）。",
      items: [
        {
          id: "p-3z-1",
          tag: "三區協調會",
          origin: "new_promise",
          deadline: "2027-06-25",
          deadlineLabel: "第 1 期半年協調會",
          baselineNote: "具體時間指標：承諾「每半年召開一次」甲、乙、丙三區管委會／鄰長／住戶協調會（任期 4 年應開 8 次），並追蹤會議結論與辦理進度；首場應於 2027/06/25 前檢核。",
          title: "每半年召開三區共好協調會議：邀請甲、乙、丙三區管委會、鄰長及住戶代表討論停車管理、公共空間使用與社區規約，邀請市府或專業人員說明並追蹤進度。",
          status: "not_started"
        },
        {
          id: "p-3z-2",
          tag: "幼兒園租金",
          origin: "new_promise",
          deadline: "2027-12-25",
          deadlineLabel: "首年租金檢視調整",
          baselineNote: "具體金額指標：承諾協助乙、丙兩區檢視現行租約、租金計算依據與分配方式並向主管機關爭取調整（文宣估算每戶每年約可增加近新臺幣 1,000 元上下收益）；重點檢核實際協商與進度。",
          title: "檢視幼兒園場地租金，保障乙、丙兩區住戶權益：檢視租約與分配方式並向主管機關爭取調整方案（估算每戶每年約增加近 1,000 元上下收益）。",
          status: "not_started"
        },
        {
          id: "p-3z-3",
          tag: "大型活動回饋",
          origin: "new_promise",
          deadline: "2026-12-31",
          deadlineLabel: "2026/12/31 跨年首場檢核",
          baselineNote: "即刻檢核指標：針對跨年、路跑等大型活動，檢核是否事前與主辦單位協調、提早公告交管替代動線、反映噪音違停，以及是否真正爭取到「合理在地回饋」。",
          title: "改善大型活動對居民的影響，爭取在地回饋：針對跨年、路跑等活動推動事前協調、提早公告交管與替代動線，反映噪音及違停並爭取合理在地回饋。",
          status: "not_started"
        },
        {
          id: "p-3z-4",
          tag: "公辦都更評估",
          origin: "new_promise",
          baselineNote: "具體行動指標：檢核是否邀請市府及專業團隊至社區辦理說明會、盤點各棟修繕需求與住戶意願，以及爭取「公辦都更評估」之具體公文與進度。",
          title: "規劃忠駝社區未來都更，爭取公辦都更評估：邀請市府及專業團隊說明修繕、整建維護與公辦都更條件費用影響，掌握各棟需求意願再研議方案。",
          status: "not_started"
        }
      ]
    },
    {
      id: "cat-1g",
      code: "1G",
      direction: "1G｜Genuine Service 開誠服務",
      shortLabel: "1G 開誠服務",
      summary: "里辦公室透明化、建立網路社群與志工反饋，確保「有問題找得到人，有事情有人處理」。",
      items: [
        {
          id: "p-1g-1",
          tag: "透明治理",
          origin: "new_promise",
          baselineNote: "基準線：北市鄰里服務網（li.taipei）原已依法公布經費；須檢核新里長是否額外建立公開透明之網路社群與政務揭露。",
          title: "里辦公室透明化，建立網路社群，提供政務資訊與建議反映管道。",
          status: "not_started"
        },
        {
          id: "p-1g-2",
          tag: "居民參與",
          origin: "new_promise",
          baselineNote: "須檢核是否建立可追蹤的公開反饋機制與具體處置紀錄。",
          title: "強化志工團隊，推動社群反饋，確保「有問題找得到人，有事情有人處理」。",
          status: "not_started"
        },
        {
          id: "p-1g-3",
          tag: "志工・資服隊",
          origin: "new_promise",
          baselineNote: "須檢核「資服隊」是否獨立成軍、公開名單與實際公設反應協助紀錄。",
          title: "成立「幸福志工聯盟－資服隊」：公設反應與生活協助。",
          status: "not_started"
        }
      ]
    },
    {
      id: "cat-2g",
      code: "2G",
      direction: "2G｜Grand Care 溫暖關懷",
      shortLabel: "2G 溫暖關懷",
      summary: "建置高齡與弱勢動態名冊提供照顧轉介，並發放新住戶及新生兒歡迎福袋。",
      items: [
        {
          id: "p-2g-1",
          tag: "銀髮關懷",
          origin: "existing_program",
          baselineNote: "既有事實：前任里長馬念慈任內原已設立西村里社區照顧關懷據點（基隆路1段364巷22號）、共好小站（共餐、問安、義剪、陪同就醫）及西村拾憶站；須檢核除延續既有據點外有無新增量。",
          title: "建置高齡名冊，提供問安、居家服務、醫療轉介、共餐與樂齡活動。",
          status: "not_started"
        },
        {
          id: "p-2g-2",
          tag: "弱勢扶助",
          origin: "new_promise",
          baselineNote: "區公所社福轉介原屬里辦公處常態職責；須檢核是否真正建立動態名冊並精準挹注額外資源。",
          title: "結合區公所與社福資源，建立動態名冊，精準挹注資源。",
          status: "not_started"
        },
        {
          id: "p-2g-3",
          tag: "散播良善",
          origin: "new_promise",
          baselineNote: "具體可驗收新承諾：檢核「新住戶及新生兒歡迎福袋」發放辦法、經費來源與實際發放紀錄。",
          title: "發放「新住戶及新生兒歡迎福袋」，建立鄰里互助機制。",
          status: "not_started"
        },
        {
          id: "p-2g-4",
          tag: "志工・關懷隊",
          origin: "existing_org",
          baselineNote: "既有事實：西村里原本即有「社區關懷據點志工」（鄭鴻麗本人亦曾任志工）與慈濟關懷班；非全新創設組織，須防舊志工更名包裝。",
          title: "成立「幸福志工聯盟－關懷隊」：長者關懷與弱勢協助。",
          status: "not_started"
        }
      ]
    },
    {
      id: "cat-3g",
      code: "3G",
      direction: "3G｜Green Renewal 綠色宜居",
      shortLabel: "3G 綠色宜居",
      summary: "推動公共空間綠化、雨水回收、優化減塑廚餘與智慧資源回收，積極設置電動車充電樁。",
      items: [
        {
          id: "p-3g-1",
          tag: "環境綠美化",
          origin: "routine_budget",
          baselineNote: "既有事實：北市每年固定 30 萬「里鄰建設服務經費」原即常態支用於鄰里綠美化（如花台植栽）；真正新承諾在於「增設雨水回收系統」（須過管委會同意）。",
          baselineFeed: "budget",
          title: "推動公共空間綠化，增設雨水回收系統。",
          status: "not_started"
        },
        {
          id: "p-3g-2",
          tag: "低碳生活",
          origin: "routine_budget",
          baselineNote: "既有事實：113、114 年西村里均固定領取市府經費辦理「資源回收宣導活動」；真正須驗收的新承諾是「智慧資源回收機」與「電動車充電樁」。",
          baselineFeed: "budget",
          title: "優化減塑與廚餘回收，爭取智慧資源回收積極設置電動車充電樁。",
          status: "not_started"
        },
        {
          id: "p-3g-3",
          tag: "志工・環綠隊",
          origin: "new_promise",
          baselineNote: "須檢核「環綠隊」是否實際成軍運作並有公開維護紀錄。",
          title: "成立「幸福志工聯盟－環綠隊」：環境維護與社區美化。",
          status: "not_started"
        }
      ]
    },
    {
      id: "cat-4g",
      code: "4G",
      direction: "4G｜Guard & Safety 安全守護",
      shortLabel: "4G 安全守護",
      summary: "定期巡檢消防防災排水照明、汰換增設監視器，協助申請外牆管線補助、遮蔭座椅與無障礙空間。",
      items: [
        {
          id: "p-4g-1",
          tag: "全面守護",
          origin: "routine_budget",
          baselineNote: "既有事實：滅火器換藥、巷道水溝與簡易照明維護原屬每年 30 萬「里鄰建設服務經費」常態項目；真正要查核的是有無「額外爭取預算汰換增設監視器」。",
          baselineFeed: "budget",
          title: "定期巡檢消防、防災、排水及照明設備；爭取預算汰換增設監視器。",
          status: "not_started"
        },
        {
          id: "p-4g-2",
          tag: "環境改善",
          origin: "new_promise",
          baselineNote: "具體可驗收新承諾：檢核協助住戶／管委會申請外牆剝落與管線補助之件數、遮蔭座椅及無障礙改善紀錄。",
          title: "協助申請補助外牆剝落與管線檢修，增設公共遮蔭座椅，保障無障礙空間。",
          status: "not_started"
        },
        {
          id: "p-4g-3",
          tag: "志工・守望隊",
          origin: "existing_org",
          baselineNote: "既有事實：西村里原本即依法設有「西村里守望相助巡守隊」（鄭鴻麗本人公報經歷即為隊員），屬於既有組織而非新創，須查核有無實質增量。",
          title: "成立「幸福志工聯盟－守望隊」：社區巡守與治安維護。",
          status: "not_started"
        }
      ]
    },
    {
      id: "cat-5g",
      code: "5G",
      direction: "5G｜Gathering & Growth 凝聚與發展",
      shortLabel: "5G 凝聚發展",
      summary: "推廣眷村文化與節慶旅遊活動，並配合管委會推動都市更新與老宅再生。",
      items: [
        {
          id: "p-5g-1",
          tag: "活用空間",
          origin: "routine_budget",
          baselineNote: "既有事實：113、114 年皆固定使用北市府「睦鄰互助聯誼活動」補助辦一日遊、重陽敬老與國慶升旗；真正新承諾是「推廣眷村文化」（借用私人社區場地亦須向管委會申請）。",
          baselineFeed: "budget",
          title: "辦理文化活動、推廣眷村文化；與重要節日舉辦鄰里節慶與旅遊活動。",
          status: "not_started"
        },
        {
          id: "p-5g-2",
          tag: "都更發展",
          origin: "new_promise",
          baselineNote: "具體可驗收新承諾：檢核其如何「配合管委會」推動都更與老宅再生說明會、整合資源之紀錄。",
          title: "配合管委會推動都市更新與老宅再生，協助住戶整合資源與了解政策。",
          status: "not_started"
        },
        {
          id: "p-5g-3",
          tag: "志工・文康隊",
          origin: "existing_org",
          baselineNote: "既有事實：西村活動中心原已有排舞、太極、插花、羽球、桌球、擊劍等既有里民班隊長期運作；須檢核有無新增實質活動而非收割舊班隊。",
          title: "成立「幸福志工聯盟－文康隊」：健康、藝文、親子與旅遊活動。",
          status: "not_started"
        }
      ]
    }
  ],

  // 2. 里民提案範例（目前 features.issues: false 預設關閉）
  initialIssues: [],

  // 3. 鄭鴻麗「政見實作紀錄」（單一資料源：與「政見查核」及頂部 5G 百分比自動連動）
  // 新增事件時複製以下結構填入即可：
  // {
  //   id: "REC-001",
  //   promiseId: "p-4g-1",           // 對應政見 ID（p-3z-1 ~ p-5g-3）
  //   categoryId: "cat-4g",          // 對應分類（cat-3zone, cat-1g ~ cat-5g）
  //   recordType: "existing",        // "new" (🆕 新增實作) | "existing" (⚠️ 延續既有/常態業務)
  //   hoaStatus: "未接獲正式申請",    // 管委會互動事實（例如：未接獲正式場地/提案申請 | 已送件審核中 | 管委會已核准）
  //   title: "具體事件大標題",
  //   proposedDate: "2027-01-10",    // 提案 / 啟動日期（YYYY-MM-DD）
  //   completedDate: "",             // 完成日期（尚未完成留空 ""）
  //   progress: 20,                  // 進度 0 ~ 100
  //   budget: "里鄰建設服務經費（30萬常態額度）",
  //   sourceLabel: "臺北市鄰里服務網 116Q1 經費報表",
  //   sourceUrl: "https://li.taipei/...",
  //   note: "具體查核說明或會議紀錄佐證"
  // }
  history: [],

  // 3.5 社區送案 ＆ 外部請求追蹤（公開事實管線：管委會討論 ➔ 向廠商詢價 ➔ 取得報價 ➔ 提交里辦［啟動等候計時］ ➔ 里辦回應 ➔ 結案）
  // 階段代碼（stage）：
  //   1: "hoa_discuss"   (管委會內部討論)
  //   2: "vendor_rfq"    (向廠商詢價中)
  //   3: "vendor_quoted" (已取得廠商報價)
  //   4: "submitted_li"  (已提交里長辦公室 — 自動啟動紅色等候天數計時器！)
  //   5: "li_responding" (里辦回覆 / 協調中)
  //   6: "completed"     (已結案落實)
  // 範例結構（待有實際推進案件時直接複製填入）：
  // {
  //   id: "CASE-001",
  //   zone: "乙區管委會",              // 提案單位（甲區管委會 / 乙區管委會 / 丙區管委會 / 三區聯合）
  //   categoryId: "cat-4g",           // 對應政見領域
  //   title: "乙區中庭監視器汰換增設評估與報價送件",
  //   stage: "submitted_li",          // 目前所處階段
  //   submittedToLiDate: "2027-01-15",// 正式提交里長辦公室之日期（有填且未結案即自動計時「已等待 X 天」）
  //   quoteAmount: "NT$ 128,000（2家廠商報價單）", // 可選：報價資訊
  //   summary: "乙區管委會已完成內部討論並取得兩家廠商報價單，正式函送西村里辦公處協助爭取市府補助預算。",
  //   timeline: [
  //     { date: "2027-01-03", stage: "hoa_discuss", note: "乙區管委會月會決議啟動中庭死角監視器汰換評估。" },
  //     { date: "2027-01-08", stage: "vendor_rfq", note: "聯繫兩家監控廠商現場勘查並請款報價。" },
  //     { date: "2027-01-12", stage: "vendor_quoted", note: "取得兩家正式報價單（最低 NT$ 128,000）。" },
  //     { date: "2027-01-15", stage: "submitted_li", note: "檢附報價單與會勘照片正式送交西村里辦公處，待里辦回覆協助爭取預算。" }
  //   ]
  // }
  externalCases: [],

  // 4. 獨立會議紀錄（目前 features.meetings: false；改直接同步官方「工作會報」）
  meetings: []
};
