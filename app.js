(function() {
  const DB = window.EXAM_DB;
  const modMap = Object.fromEntries(DB.modules.map(m => [m.id, m]));
  const cardMap = Object.fromEntries(DB.cards.map(c => [c.id, c]));
  const probMap = Object.fromEntries(DB.problems.map(p => [p.id, p]));

  const STORE_KEY = "osa_exam_v3_progress";
  let state = { mastered: {}, flagged: {}, selfTest: false, selectedMod: "M1", selectedKc: "KC-01", diagSet: new Set() };
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    state.mastered = s.mastered || {};
    state.flagged = s.flagged || {};
  } catch (e) {}

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ mastered: state.mastered, flagged: state.flagged })); } catch (e) {}
    updateProgress();
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function updateProgress() {
    const mCnt = Object.values(state.mastered).filter(Boolean).length;
    const fCnt = Object.values(state.flagged).filter(Boolean).length;
    const tot = DB.problems.length;
    document.getElementById("progText").textContent = `已掌握 ${mCnt}/${tot}`;
    document.getElementById("progFill").style.width = `${Math.round(mCnt * 100 / tot)}%`;
    document.getElementById("flagText").textContent = `重点 ${fCnt}`;
  }

  // Export / Import JSON progress
  document.getElementById("btnExport").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ mastered: state.mastered, flagged: state.flagged }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "有机结构分析_复习进度备份.json";
    a.click();
  });
  document.getElementById("btnImport").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        state.mastered = d.mastered || {};
        state.flagged = d.flagged || {};
        saveState();
        renderProblems();
        alert("复习进度导入成功！");
      } catch (err) { alert("JSON 格式无效"); }
    };
    r.readAsText(f);
  });

  // Tab switcher
  function switchTab(tabId) {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + tabId));
  }
  document.querySelectorAll(".tab-btn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  // Global keyboard shortcuts: '/' for instant search, 'Escape' to close drawer/lightbox
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      switchTab("search");
      document.getElementById("globalSearchInput").focus();
    } else if (e.key === "Escape") {
      closeDrawer();
      closeLightbox();
    }
  });

  // Lightbox
  window.openLightbox = function(src, cap) {
    document.getElementById("lbImg").src = src;
    document.getElementById("lbCap").textContent = cap;
    document.getElementById("lightbox").classList.add("open");
  };
  function closeLightbox() { document.getElementById("lightbox").classList.remove("open"); }
  document.getElementById("lightbox").addEventListener("click", closeLightbox);

  // Slide-over Connected Drawer (Zero-Context-Loss)
  function openDrawer(title, html) {
    document.getElementById("drawerTitle").textContent = title;
    document.getElementById("drawerBody").innerHTML = html;
    document.getElementById("drawerBackdrop").classList.add("open");
    document.getElementById("connDrawer").classList.add("open");
  }
  function closeDrawer() {
    document.getElementById("drawerBackdrop").classList.remove("open");
    document.getElementById("connDrawer").classList.remove("open");
  }
  document.getElementById("btnCloseDrawer").addEventListener("click", closeDrawer);
  document.getElementById("drawerBackdrop").addEventListener("click", closeDrawer);

  function renderCardHtml(c, compact) {
    const m = modMap[c.module];
    const pts = c.key_points.map(pt => `<li>${esc(pt.replace(/^•\s*/, ""))}</li>`).join("");
    const forms = (c.formulas || []).map(esc).join(" ｜ ");
    const l2 = DB.l2_conclusions[c.id] || "";
    const probPills = (c.problem_ids || []).map(pid =>
      `<span class="pill-link" onclick="jumpToProblem('${pid}')">${pid}</span>`
    ).join("");
    return `
      <div class="card-head">
        <span class="badge" style="background:${m.color}">${esc(c.id)}</span>
        <span class="card-title">${esc(c.title)}</span>
        <span class="loc-meta">课件: ${esc(c.ppt_ref)} ｜ 教材: ${esc(c.book_ref)}</span>
      </div>
      <p class="summary">${esc(c.summary)}</p>
      ${l2 ? `<div class="l2-box">${esc(l2)}</div>` : ""}
      <ul class="points">${pts}</ul>
      <div class="meta-box">
        <div><strong>核心公式：</strong>${forms}</div>
        <div><strong>考场提示：</strong>${esc(c.exam_tips)}</div>
      </div>
      <div class="link-pills">
        <button class="btn btn-accent btn-sm" onclick="practiceByCard('${c.id}')">🎯 仅刷本卡关联题 (${(c.problem_ids||[]).length}组)</button>
        ${probPills}
      </div>
    `;
  }

  window.previewCardDrawer = function(kcId) {
    const c = cardMap[kcId];
    if (!c) return;
    openDrawer(`${c.id} · ${c.title}`, renderCardHtml(c, true));
  };

  window.practiceByCard = function(kcId) {
    closeDrawer();
    switchTab("problems");
    document.getElementById("probSourceFilter").value = "ALL";
    document.getElementById("probModuleFilter").value = "ALL";
    document.getElementById("probKcFilter").value = kcId;
    document.getElementById("probSearchInput").value = "";
    renderProblems();
  };

  window.jumpToProblem = function(pid) {
    closeDrawer();
    switchTab("problems");
    document.getElementById("probSourceFilter").value = "ALL";
    document.getElementById("probModuleFilter").value = "ALL";
    document.getElementById("probKcFilter").value = "ALL";
    document.getElementById("probSearchInput").value = "";
    renderProblems();
    setTimeout(() => {
      const el = document.getElementById("prob-" + pid);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("highlight");
        setTimeout(() => el.classList.remove("highlight"), 2200);
      }
    }, 50);
  };

  // ==================== TAB 1: Interactive SVG Knowledge Map ====================
  function renderInteractiveGraph() {
    const leftMods = ["M1", "M2", "M3", "M4"];
    const rightMods = ["M5", "M6", "M7", "M8"];
    let nodesSvg = "";
    const drawNode = (mid, x, y) => {
      const m = modMap[mid];
      const sel = state.selectedMod === mid ? "selected" : "";
      const kcs = DB.cards.filter(c => c.module === mid).map(c => c.id).join(", ");
      const pCnt = DB.problems.filter(p => p.module === mid).length;
      return `
        <g class="svg-node ${sel}" onclick="selectGraphMod('${mid}')">
          <rect x="${x}" y="${y}" width="250" height="58" rx="8" fill="#FFFFFF" stroke="${m.color}" stroke-width="2"/>
          <rect x="${x}" y="${y}" width="7" height="58" rx="3" fill="${m.color}"/>
          <text x="${x+16}" y="${y+21}" font-size="12.5" font-weight="700" fill="${m.color}">${esc(m.name)}</text>
          <text x="${x+16}" y="${y+38}" font-size="10.5" fill="#475569">${esc(kcs)} ｜ ${pCnt} 组题</text>
          <text x="${x+16}" y="${y+52}" font-size="10" fill="#64748B">${esc(m.book)}</text>
        </g>`;
    };
    let lines = "";
    leftMods.forEach((mid, i) => {
      const y = 18 + i * 72;
      lines += `<line x1="365" y1="155" x2="262" y2="${y+29}" stroke="#94A3B8" stroke-width="1.8"/>`;
      nodesSvg += drawNode(mid, 12, y);
    });
    rightMods.forEach((mid, i) => {
      const y = 18 + i * 72;
      lines += `<line x1="365" y1="155" x2="468" y2="${y+29}" stroke="#94A3B8" stroke-width="1.8"/>`;
      nodesSvg += drawNode(mid, 468, y);
    });
    document.getElementById("interactiveSvgHost").innerHTML = `
      <svg viewBox="0 0 730 306" width="100%" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px;">
        ${lines}
        <rect x="292" y="114" width="146" height="82" rx="12" fill="#0F172A"/>
        <text x="365" y="144" text-anchor="middle" font-size="13.5" font-weight="700" fill="#fff">有机结构分析</text>
        <text x="365" y="164" text-anchor="middle" font-size="11" fill="#93C5FD">点击模块联动探索</text>
        <text x="365" y="182" text-anchor="middle" font-size="10.5" fill="#CBD5E1">21卡 ⇄ 49组题</text>
        ${nodesSvg}
      </svg>`;

    // KC chips
    document.getElementById("kcChipGrid").innerHTML = DB.cards.map(c =>
      `<button class="kc-node-btn ${state.selectedKc === c.id ? "active" : ""}" onclick="selectGraphKc('${c.id}')">${c.id} ${esc(c.title.slice(0, 10))}</button>`
    ).join("");

    // Inspector
    const activeCard = cardMap[state.selectedKc] || DB.cards[0];
    document.getElementById("graphInspector").innerHTML = renderCardHtml(activeCard, false);
  }

  window.selectGraphMod = function(mid) {
    state.selectedMod = mid;
    const first = DB.cards.find(c => c.module === mid);
    if (first) state.selectedKc = first.id;
    renderInteractiveGraph();
  };
  window.selectGraphKc = function(kcid) {
    state.selectedKc = kcid;
    if (cardMap[kcid]) state.selectedMod = cardMap[kcid].module;
    renderInteractiveGraph();
  };

  // ==================== TAB 3: Symptom Diagnosis Wizard ====================
  function renderWizard() {
    const groups = {};
    DB.diagnosis_rules.forEach(r => { (groups[r.cat] = groups[r.cat] || []).push(r); });
    document.getElementById("diagOptions").innerHTML = Object.entries(groups).map(([cat, items]) => `
      <div class="sym-group">
        <h4>${esc(cat)} 特征信号</h4>
        <div class="sym-list">
          ${items.map(it => `<button class="sym-btn ${state.diagSet.has(it.id) ? "active" : ""}" onclick="toggleSym('${it.id}')">${esc(it.label)}</button>`).join("")}
        </div>
      </div>
    `).join("");

    const hits = DB.diagnosis_rules.filter(r => state.diagSet.has(r.id));
    const resEl = document.getElementById("diagResults");
    if (!hits.length) {
      resEl.innerHTML = `<h3 style="margin-top:0; color:var(--primary);">实时诊断结论</h3><p class="summary">请在左侧勾选你在考卷谱图中观察到的 1 个或多个特征信号，系统将立即推导对应官能团、核心验证证据，并一键链接至对应知识卡与原题。</p>`;
    } else {
      resEl.innerHTML = `<h3 style="margin-top:0; color:var(--primary);">实时诊断结论（已选 ${hits.length} 项信号）</h3>` +
        hits.map(h => `
          <div style="border-left:4px solid var(--accent); background:#F0FDFA; padding:8px 11px; border-radius:5px; margin-bottom:10px;">
            <div style="font-weight:700; color:#0F766E; font-size:14px;">✓ ${esc(h.hit)}</div>
            <div style="font-size:12.8px; color:#334155; margin:3px 0 6px;">${esc(h.detail)}</div>
            <div class="link-pills">${h.kcs.map(k => `<span class="pill-link" onclick="previewCardDrawer('${k}')">查看 ${k}</span>`).join("")}</div>
          </div>
        `).join("");
    }
  }
  window.toggleSym = function(id) {
    if (state.diagSet.has(id)) state.diagSet.delete(id); else state.diagSet.add(id);
    renderWizard();
  };
  document.getElementById("btnClearDiag").addEventListener("click", () => { state.diagSet.clear(); renderWizard(); });

  // ==================== TAB 4: Full Problem Bank + Original Spectra ====================
  const modSel = document.getElementById("probModuleFilter");
  modSel.innerHTML = `<option value="ALL">全部 8 大知识模块</option>` + DB.modules.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
  const kcSel = document.getElementById("probKcFilter");
  kcSel.innerHTML = `<option value="ALL">全部 21 张知识卡</option>` + DB.cards.map(c => `<option value="${c.id}">${c.id} · ${esc(c.title.slice(0,16))}</option>`).join("");

  function renderProblems() {
    const srcF = document.getElementById("probSourceFilter").value;
    const modF = modSel.value;
    const kcF = kcSel.value;
    const q = document.getElementById("probSearchInput").value.trim().toLowerCase();
    const list = DB.problems.filter(p => {
      if (srcF === "PPT" && p.source_type !== "PPT") return false;
      if (srcF === "HW" && p.source_type !== "作业/随堂") return false;
      if (srcF === "HW_FIX" && !(p.source_type === "作业/随堂" && (p.hw_status === "WRONG" || p.hw_status === "WARN"))) return false;
      if (srcF === "教材" && p.source_type !== "教材") return false;
      if (srcF === "ERRATA" && !p.errata) return false;
      if (srcF === "FLAGGED" && !state.flagged[p.id]) return false;
      if (srcF === "UNMASTERED" && state.mastered[p.id]) return false;
      if (modF !== "ALL" && p.module !== modF) return false;
      if (kcF !== "ALL" && !p.kc_ids.includes(kcF)) return false;
      if (!q) return true;
      return (p.id + " " + p.title + " " + p.ref + " " + (p.formula || "") + " " + p.question + " " + p.answer + " " + p.steps.join(" ") + " " + (p.errata || "")).toLowerCase().includes(q);
    });

    const banner = document.getElementById("probFilterBanner");
    banner.innerHTML = kcF !== "ALL"
      ? `<div class="l2-box" style="display:flex; align-items:center; justify-content:space-between;"><span>🎯 当前处于【定向刷题模式】：仅显示关联 <strong>${kcF} (${esc(cardMap[kcF]?.title||"")})</strong> 的 ${list.length} 组精解题</span><button class="btn btn-sm" onclick="document.getElementById('probKcFilter').value='ALL'; renderProblems();">显示全部题库</button></div>`
      : `<div style="font-size:13px; color:var(--muted);">当前显示 <strong>${list.length}</strong> / ${DB.problems.length} 组题（点击原谱图可全屏灯箱放大，点击知识卡标签右侧抽屉秒查不丢进度）</div>`;

    const el = document.getElementById("problemsList");
    if (!list.length) { el.innerHTML = `<div class="card">当前筛选条件下无匹配题目。</div>`; return; }

    el.innerHTML = list.map(p => {
      const m = modMap[p.module];
      const isM = !!state.mastered[p.id], isF = !!state.flagged[p.id];
      const stepsHtml = p.steps.map(s => `<li>${esc(s).replace(/\n/g, "<br>")}</li>`).join("");
      const kcPills = p.kc_ids.map(k => `<span class="pill-link" onclick="previewCardDrawer('${k}')">📖 ${k} ${esc(cardMap[k] ? cardMap[k].title.slice(0,11) : "")}</span>`).join("");
      const errHtml = p.errata ? `<div class="errata-box"><strong>⚠ 教材印刷勘误：</strong>${esc(p.errata)}</div>` : "";
      const deepHtml = DB.deep_notes[p.id] ? `<div class="deep-box">${esc(DB.deep_notes[p.id])}</div>` : "";
      const fMeta = p.formula ? ` ｜ ${esc(p.formula)} (M=${p.expected_mw}, Ω=${p.expected_un})` : "";
      const figs = DB.fig_map[p.id] || [];
      const figStrip = figs.length ? `<div class="fig-strip">${figs.map(fg =>
        `<div class="fig-item" onclick="openLightbox('images/${esc(fg.file)}','${esc(fg.cap)}')"><img src="images/${esc(fg.file)}" alt="${esc(fg.cap)}" loading="lazy"/><div class="fig-cap">🔍 ${esc(fg.cap)}</div></div>`
      ).join("")}</div>` : "";
      return `
        <div class="card ${state.selfTest ? "hidden-ans" : ""}" id="prob-${p.id}">
          <div class="card-head">
            <span class="badge" style="background:${m.color}">${esc(p.id)}</span>${p.hw_status==="WRONG"?`<span class="badge" style="background:#DC2626">❌ 错题订正</span>`:(p.hw_status==="WARN"?`<span class="badge" style="background:#D97706">⚠ 细节纠偏</span>`:(p.hw_status==="PASS"?`<span class="badge" style="background:#059669">✓ 作业已对·拓展</span>`:""))}
            <span class="card-title">${esc(p.title)}</span>
            <span class="loc-meta">${esc(p.ref)}${fMeta}${DB.supp_wb_pages && DB.supp_wb_pages[p.id] ? ` ｜ <strong style="color:#B45309;">习题增补 补P${DB.supp_wb_pages[p.id]}(总P${50+DB.supp_wb_pages[p.id]})</strong>` : (DB.wb_pages && DB.wb_pages[p.id] ? ` ｜ <strong>习题总册 P${DB.wb_pages[p.id]}</strong>` : "")}${DB.guide_pages && DB.guide_pages["MOD_"+p.module] ? ` ｜ 总览 P${DB.guide_pages["MOD_"+p.module]}` : ""}</span>
            <div class="prob-actions">
              <button class="btn btn-sm btn-mastered ${isM ? "on" : ""}" onclick="toggleMastered('${p.id}')">${isM ? "✓ 已掌握" : "标为已掌握"}</button>
              <button class="btn btn-sm btn-flag ${isF ? "on" : ""}" onclick="toggleFlag('${p.id}')">${isF ? "★ 重点" : "☆ 收藏"}</button>
              <button class="btn btn-sm" onclick="toggleOneAns('${p.id}')">显/隐答案</button><button class="btn btn-sm" onclick="editItemNote('${p.id}','${esc(p.title)}')">✏️ 笔记</button>
            </div>
          </div>
          <div class="prob-q"><strong>【题目】</strong>${esc(p.question)}</div>
          ${figStrip}
          <div class="answer-wrap">
            <div class="prob-a"><strong>【参考结论】</strong>${esc(p.answer)}</div>
            ${errHtml}
            <ul class="steps-list">${stepsHtml}</ul>
            ${deepHtml}
          </div>
          <div id="note-box-${p.id}"></div><div class="link-pills"><strong style="font-size:12px; color:var(--muted);">侧栏联查知识卡：</strong>${kcPills}</div>
        </div>`;
    }).join("");
  }
  window.renderProblems = renderProblems;
  window.toggleMastered = id => { state.mastered[id] = !state.mastered[id]; saveState(); renderProblems(); };
  window.toggleFlag = id => { state.flagged[id] = !state.flagged[id]; saveState(); renderProblems(); };
  window.toggleOneAns = id => { const el = document.getElementById("prob-" + id); if (el) el.classList.toggle("hidden-ans"); };

  document.getElementById("toggleSelfTestBtn").addEventListener("click", function() {
    state.selfTest = !state.selfTest;
    this.textContent = state.selfTest ? "关闭自测模式（显示全部答案）" : "开启自测模式（隐藏答案）";
    renderProblems();
  });
  ["probSourceFilter", "probModuleFilter", "probKcFilter"].forEach(id => document.getElementById(id).addEventListener("change", renderProblems));
  document.getElementById("probSearchInput").addEventListener("input", renderProblems);

  // ==================== TAB 2: Global Search ====================
  function runGlobalSearch(rawQ) {
    const q = rawQ.trim().toLowerCase();
    const out = document.getElementById("searchResults");
    if (!q) {
      out.innerHTML = `<div class="card"><h3 style="margin-top:0; color:var(--primary);">⚡ 开卷极速反查引擎</h3><p class="summary">按键盘 <strong>/</strong> 键随时呼出。同时横跨【21 张知识卡】【49 组含原图精解题】【5 大横向矩阵】【4 大速查表】一秒定位精确页码（钟PPT / 吴第6章PDF / 薛松教材）。</p></div>`;
      return;
    }
    const hitCards = DB.cards.filter(c => (c.id + " " + c.title + " " + c.ppt_ref + " " + c.book_ref + " " + c.summary + " " + c.key_points.join(" ") + " " + (DB.l2_conclusions[c.id]||"")).toLowerCase().includes(q));
    const hitProbs = DB.problems.filter(p => (p.id + " " + p.title + " " + p.ref + " " + (p.formula||"") + " " + p.question + " " + p.answer + " " + p.steps.join(" ") + " " + (p.errata||"")).toLowerCase().includes(q));
    const hitRows = [];
    Object.values(DB.matrices).forEach(mat => mat.rows.forEach(r => { if (r.join(" ").toLowerCase().includes(q)) hitRows.push({ src: mat.title.slice(0, 14), row: r }); }));
    Object.entries(DB.quick_tables).forEach(([k, rows]) => rows.forEach(r => { if (r.join(" ").toLowerCase().includes(q)) hitRows.push({ src: k, row: r }); }));

    let html = `<div style="margin-bottom:10px; font-weight:700; color:var(--primary);">检索 “${esc(rawQ)}”：命中 ${hitCards.length} 张知识卡 · ${hitProbs.length} 组精解题 · ${hitRows.length} 条矩阵/速查记录</div>`;
    if (hitRows.length) {
      html += `<div class="card"><h3 style="margin:0 0 8px;">📊 矩阵 &amp; 速查表命中</h3><table><tbody>` +
        hitRows.slice(0, 14).map(h => `<tr><td style="width:155px;"><strong>${esc(h.src)}</strong></td><td>${h.row.map(esc).join(" ｜ ")}</td></tr>`).join("") +
        `</tbody></table></div>`;
    }
    if (hitCards.length) {
      html += `<div class="card"><h3 style="margin:0 0 8px;">🧭 知识卡片命中（点击右侧抽屉秒查）</h3>` +
        hitCards.map(c => `<div style="padding:7px 0; border-bottom:1px solid #E2E8F0;"><span class="pill-link" onclick="previewCardDrawer('${c.id}')">${c.id}</span> <strong>${esc(c.title)}</strong> <span style="font-size:12px; color:var(--muted); margin-left:6px;">${esc(c.ppt_ref)} ｜ ${esc(c.book_ref)}</span><div style="font-size:13px; color:#92400E; margin-top:3px;">${esc(DB.l2_conclusions[c.id] || c.summary)}</div></div>`).join("") + `</div>`;
    }
    if (hitProbs.length) {
      html += `<div class="card"><h3 style="margin:0 0 8px;">📝 题库精解命中（点击直达原题与原图）</h3>` +
        hitProbs.map(p => `<div style="padding:7px 0; border-bottom:1px solid #E2E8F0;"><span class="pill-link" onclick="jumpToProblem('${p.id}')">${p.id}</span> <strong>${esc(p.title)}</strong> <span style="font-size:12px; color:var(--muted); margin-left:6px;">${esc(p.ref)}</span><div style="font-size:13px; color:#065F46; margin-top:3px;"><strong>结论：</strong>${esc(p.answer)}</div></div>`).join("") + `</div>`;
    }
    out.innerHTML = html;
  }
  document.getElementById("globalSearchInput").addEventListener("input", e => runGlobalSearch(e.target.value));
  document.querySelectorAll(".chip").forEach(ch => ch.addEventListener("click", () => {
    const inp = document.getElementById("globalSearchInput");
    inp.value = ch.dataset.q; runGlobalSearch(ch.dataset.q);
  }));

  // ==================== TAB 5: Five Matrices + 4 Golden Tables (Searchable) ====================
  function renderMatrices(qRaw) {
    const q = (qRaw || "").trim().toLowerCase();
    const mk = (title, heads, rows) => {
      const trs = rows.map(r => {
        const hit = q && r.join(" ").toLowerCase().includes(q);
        return `<tr class="${hit ? "row-hit" : ""}">${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`;
      }).join("");
      return `<h3 style="color:var(--primary); margin:12px 0 6px;">${esc(title)}</h3><table><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${trs}</tbody></table>`;
    };
    let html = "";
    ["M_A", "M_B", "M_C", "M_D", "M_E", "M_F", "M_G", "M_H"].forEach(k => {
      const m = DB.matrices[k];
      html += mk(m.title, m.headers, m.rows);
    });
    const qt = DB.quick_tables;
    html += mk("黄金表 1：常用氘代溶剂 ¹H / ¹³C NMR 残留峰与水峰（Fulmer 2010）", ["氘代溶剂", "¹H 残留峰", "¹³C 溶剂峰", "H₂O 峰", "提示"], qt.nmr_solvents);
    html += mk("黄金表 2：红外光谱 (IR) 特征官能团波数速查", ["波数区间 (cm⁻¹)", "振动归属", "核心判定特征"], qt.ir_cheat);
    html += mk("黄金表 3：有机质谱 (MS) 核心诊断碎片离子", ["特征 m/z", "碎片组成", "诊断来源"], qt.ms_fragments);
    html += mk("黄金表 4：重原子效应边界规律（《大学化学》2016 论文）", ["重原子", "sp³ 碳表现", "sp² 碳表现", "机理与典型数据"], qt.heavy_atom_summary);
    const refsLi = DB.references.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a> — ${esc(r.scope)}</li>`).join("");
    html += `<div class="card"><h3 style="margin-top:0; color:var(--primary);">权威参考文献（可点击溯源）</h3><ul>${refsLi}</ul></div>`;
    document.getElementById("matricesContainer").innerHTML = html;
  }
  document.getElementById("matSearchInput").addEventListener("input", e => renderMatrices(e.target.value));
  document.getElementById("btnClearMat").addEventListener("click", () => { document.getElementById("matSearchInput").value = ""; renderMatrices(""); });

  // ==================== TAB 6: Calculators ====================
  const ATOM_W = { C:12, H:1, O:16, N:14, S:32, Cl:35, Br:79, F:19, I:127 };
  function calcFormula() {
    const raw = document.getElementById("calcFormula").value.trim(), counts = {}, re = /([A-Z][a-z]?)(\d*)/g;
    let m; while ((m = re.exec(raw)) !== null) counts[m[1]] = (counts[m[1]] || 0) + (m[2] ? parseInt(m[2], 10) : 1);
    let mw = 0; for (const [k, v] of Object.entries(counts)) if (ATOM_W[k]) mw += ATOM_W[k] * v;
    const C = counts.C||0, H = counts.H||0, N = counts.N||0, X = (counts.Cl||0)+(counts.Br||0)+(counts.F||0)+(counts.I||0);
    const un = (2*C + 2 + N - H - X)/2;
    let iso = "无明显 Cl/Br/S M+2 特征簇";
    if (counts.Cl === 1 && !counts.Br) iso = "1 Cl → M:(M+2) ≈ 3:1";
    else if (counts.Cl === 2 && !counts.Br) iso = "2 Cl → 9:6:1";
    else if (counts.Br === 1 && !counts.Cl) iso = "1 Br → M:(M+2) ≈ 1:1";
    else if (counts.Br === 2 && !counts.Cl) iso = "2 Br → 1:2:1";
    else if (counts.S) iso = `${counts.S} S → M+2 ≈ ${(counts.S*4.4).toFixed(1)}%`;
    document.getElementById("outFormula").textContent = `组成：${JSON.stringify(counts)}\n名义分子量 M = ${mw} ｜ 不饱和度 Ω = ${un}\n氮规则：${N%2===0?"偶N→偶M ✓":"奇N→奇M ✓"} ｜ 同位素：${iso}`;
  }
  document.getElementById("btnCalcFormula").addEventListener("click", calcFormula);

  function calcWF() {
    const v = id => parseInt(document.getElementById(id).value, 10) || 0;
    const base = v("wfBase"), ext = v("wfExt"), exo = v("wfExo"), homo = document.getElementById("wfHomo").checked ? 39 : 0;
    const dAlk = v("wfDieneAlk"), a = v("wfA"), b = v("wfB"), g = v("wfG"), solv = v("wfSolv");
    const lam = base + ext*30 + exo*5 + homo + dAlk*5 + a*10 + b*12 + g*18 + solv;
    document.getElementById("outWF").textContent = `估算 λmax = ${lam} nm\n=${base}(母体)+${ext*30}(延伸)+${exo*5}(环外)+${homo}(同环)+${dAlk*5}(二烯烷基)+${a*10+b*12+g*18}(烯酮烷基)+${solv}(溶剂)`;
  }
  document.getElementById("btnCalcWF").addEventListener("click", calcWF);

  const SHOOLERY = [["-CH₃ (0.47)",0.47],["-Ph (1.85)",1.85],["-COR (1.70)",1.70],["-COOR (1.55)",1.55],["-CN (1.70)",1.70],["-OH (2.56)",2.56],["-OR (2.36)",2.36],["-OCOR (3.13)",3.13],["-Cl (2.53)",2.53],["-Br (2.33)",2.33],["-I (1.82)",1.82],["-NR₂ (1.57)",1.57]];
  ["shX","shY"].forEach((id, i) => { document.getElementById(id).innerHTML = SHOOLERY.map((it, idx) => `<option value="${it[1]}" ${idx===i?"selected":""}>${it[0]}</option>`).join(""); });
  function calcNMR() {
    const x = parseFloat(document.getElementById("shX").value), y = parseFloat(document.getElementById("shY").value);
    const freq = parseFloat(document.getElementById("nmrFreq").value)||400, dp = parseFloat(document.getElementById("nmrDppm").value)||0;
    document.getElementById("outNMR").textContent = `Shoolery δ(CH₂) = 0.23 + ${x} + ${y} = ${(0.23+x+y).toFixed(2)} ppm\n${freq} MHz 下 Δδ ${dp} ppm = ${(dp*freq).toFixed(2)} Hz`;
  }
  document.getElementById("btnCalcNMR").addEventListener("click", calcNMR);

  const C13_BENZ = {"-OH (苯酚)":[26.9,-12.7,1.4,-7.3],"-OCH₃ (苯甲醚)":[31.4,-14.4,1.0,-7.7],"-NH₂ (苯胺)":[18.0,-13.3,0.9,-9.8],"-NO₂ (硝基苯)":[20.0,-4.8,0.9,5.8],"-CN (苯甲腈·屏蔽)":[-15.4,3.6,0.6,3.9],"-Cl (氯苯·无重原子)":[6.2,0.4,1.3,-1.9],"-Br (溴苯·重原子)":[-5.5,3.4,1.7,-1.6],"-I (碘苯·强重原子)":[-32.2,9.9,2.6,-0.4],"-CH₃ (甲苯)":[8.9,0.7,-0.1,-2.9]};
  const c13Sel = document.getElementById("c13Sub");
  c13Sel.innerHTML = Object.keys(C13_BENZ).map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join("");
  function calcC13() {
    const k = c13Sel.value, z = C13_BENZ[k];
    document.getElementById("outC13").textContent = `${k} (基准 128.5)：\nC1=${(128.5+z[0]).toFixed(1)} | 邻=${(128.5+z[1]).toFixed(1)} | 间=${(128.5+z[2]).toFixed(1)} | 对=${(128.5+z[3]).toFixed(1)} ppm`;
  }
  document.getElementById("btnCalcC13").addEventListener("click", calcC13);

  // Init all tabs
  updateProgress();
  renderInteractiveGraph();
  runGlobalSearch("");
  renderWizard();
  renderProblems();
  renderMatrices("");
  calcFormula(); calcWF(); calcNMR(); calcC13();

  // ==================== V5 Extensible Reserved Studio & Per-Item Sticky Notes ====================
  const V4_EXT_KEY = "osa_exam_v4_ext";
  let ext = { notes: {}, customs: [], checks: {} };
  try {
    const rawExt = JSON.parse(localStorage.getItem(V4_EXT_KEY) || "{}");
    ext.notes = rawExt.notes || {};
    ext.customs = Array.isArray(rawExt.customs) ? rawExt.customs : [];
    ext.checks = rawExt.checks || {};
  } catch (e) {}

  function saveExt() {
    try { localStorage.setItem(V4_EXT_KEY, JSON.stringify(ext)); } catch (e) {}
    renderStudio();
    paintProblemNotes();
  }

  function paintProblemNotes() {
    DB.problems.forEach(p => {
      const el = document.getElementById("note-box-" + p.id);
      if (!el) return;
      const nt = ext.notes[p.id];
      el.innerHTML = nt ? `<div class="l2-box" style="margin-top:6px;"><strong>✏️ 我的考场批注：</strong>${esc(nt)}</div>` : "";
    });
  }

  window.editItemNote = function(id, title) {
    const cur = ext.notes[id] || "";
    const val = prompt(`为【${id} · ${title}】添加/修改专属考场批注（留空则删除）：`, cur);
    if (val === null) return;
    if (val.trim()) ext.notes[id] = val.trim();
    else delete ext.notes[id];
    saveExt();
  };

  const CHECK_ITEMS = [
    ["c1", "全套纸质资料齐备：原《总览 22页》+《总览增补 4页(2张双面)》 ｜ 原《习题总册 50页》+《习题增补 6页(3张双面)》"],
    ["c2", "已攻克错题 1：d₂-CD₂Cl₂ 氢谱看 CHDCl₂ (三重峰) vs 碳谱看 CD₂Cl₂ (五重峰)"],
    ["c3", "已攻克错题 2：C₅H₉N 5-氨基-1-戊炔 (δ_C 85/68 + D₂O 交换 2H) 非戊腈"],
    ["c4", "已掌握陷阱 1/2：14-OMe (2.96) < 15-NMe (3.02) 芳环屏蔽反转；78.2 (-OCH₂CCl₃) 勿漏看"],
    ["c5", "已掌握吴第4章 2D NMR：¹³C APT 季碳/CH₂朝上(↑)、CH₃/CH朝下(↓)；HMBC伴峰双峰；NOESY扣COSY"],
    ["c6", "已掌握吴第4/5章规范与质谱：¹H 2位/¹³C 1位(含F写d与J)；Si(M+1=5.1%) vs S(0.8%)；麦氏58+29锁2-己酮"],
    ["c7", "已熟记 3 处薛松教材错印：习题 2.10 (-CHF₂)、习题 5.5 (1-辛烯)、习题 6.2 (259nm=A)"],
  ];

  const custModSel = document.getElementById("custMod");
  if (custModSel) {
    custModSel.innerHTML = DB.modules.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
  }

  function renderStudio() {
    const chHost = document.getElementById("checklistHost");
    if (chHost) {
      chHost.innerHTML = CHECK_ITEMS.map(([cid, label]) => `
        <label style="display:flex; gap:8px; align-items:flex-start; cursor:pointer; margin-bottom:5px;">
          <input type="checkbox" ${ext.checks[cid] ? "checked" : ""} onchange="toggleCheck('${cid}')" style="margin-top:4px;"/>
          <span style="${ext.checks[cid] ? "text-decoration:line-through; color:var(--muted);" : ""}">${esc(label)}</span>
        </label>
      `).join("");
    }
    const cList = document.getElementById("customListHost");
    if (cList) {
      if (!ext.customs.length) {
        cList.innerHTML = `<div style="font-size:13px; color:var(--muted);">暂无自定义考点。你可以在上方表单随时录入老师考前新画重点或模拟卷错题！</div>`;
      } else {
        cList.innerHTML = ext.customs.map((it, i) => `
          <div style="border:1px solid var(--border); border-radius:7px; padding:10px 12px; margin-bottom:8px; background:#F8FAFC;">
            <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
              <strong>[${esc(modMap[it.module]?.name || it.module)}] ${esc(it.title)}</strong>
              <div>
                <span style="font-size:12px; color:var(--muted); margin-right:8px;">${esc(it.ref || "")}</span>
                <button class="btn btn-sm" onclick="delCustom(${i})">删除</button>
              </div>
            </div>
            <div style="font-size:13px; margin-top:5px; white-space:pre-line;">${esc(it.ans)}</div>
          </div>
        `).join("");
      }
    }
    const nHost = document.getElementById("notesSummaryHost");
    if (nHost) {
      const entries = Object.entries(ext.notes);
      nHost.innerHTML = entries.length
        ? entries.map(([pid, txt]) => `<div style="padding:7px 0; border-bottom:1px solid #E2E8F0;"><span class="pill-link" onclick="jumpToProblem('${pid}')">${pid}</span> <strong>${esc(probMap[pid]?.title || "")}</strong><div style="font-size:13px; color:#92400E; margin-top:3px;">${esc(txt)}</div></div>`).join("")
        : `<div style="font-size:13px; color:var(--muted);">暂无便签。在题库任意题目右上角点击 “✏️ 笔记” 即可添加个人考场批注。</div>`;
    }
  }

  window.toggleCheck = function(cid) { ext.checks[cid] = !ext.checks[cid]; saveExt(); };
  window.delCustom = function(idx) { ext.customs.splice(idx, 1); saveExt(); };

  const btnAdd = document.getElementById("btnAddCustom");
  if (btnAdd) {
    btnAdd.addEventListener("click", () => {
      const title = document.getElementById("custTitle").value.trim();
      const ans = document.getElementById("custAns").value.trim();
      if (!title || !ans) { alert("请填写标题与核心结论/解析！"); return; }
      ext.customs.unshift({
        module: document.getElementById("custMod").value,
        title,
        ref: document.getElementById("custRef").value.trim() || "考前自定义补充",
        ans,
        ts: new Date().toLocaleString()
      });
      document.getElementById("custTitle").value = "";
      document.getElementById("custRef").value = "";
      document.getElementById("custAns").value = "";
      saveExt();
    });
  }

  const _origRenderProbs = window.renderProblems;
  window.renderProblems = function() { _origRenderProbs(); paintProblemNotes(); };

  renderStudio();
  paintProblemNotes();

})();
