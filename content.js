(() => {
  let rootContainer = null;
  let shadowRoot = null;
  let tooltipEl = null;
  let bannerEl = null;
  let lastSelectionCoords = { x: 0, y: 0 };
  let currentTargetLang = "id";

  // State terjemahan halaman
  let isPageTranslated = false;
  let originalNodesData = [];

  function isExtensionValid() {
    return typeof chrome !== "undefined" && chrome.runtime && !!chrome.runtime.id;
  }

  // Muat opsi bahasa target secara aman
  if (isExtensionValid() && chrome.storage && chrome.storage.sync) {
    try {
      chrome.storage.sync.get(["targetLang"], (res) => {
        if (res && res.targetLang) currentTargetLang = res.targetLang;
      });

      chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === "sync" && changes.targetLang) {
          currentTargetLang = changes.targetLang.newValue;
        }
      });
    } catch (e) {
      console.warn("XTranslator: Storage init skipped:", e);
    }
  }

  function safeSendMessage(message, callback) {
    if (!isExtensionValid()) {
      console.warn("XTranslator: Konteks ekstensi terputus (ekstensi baru saja di-reload). Silakan refresh tab web ini.");
      if (callback) {
        callback({
          success: false,
          error: "Ekstensi baru saja di-reload. Silakan muat ulang (refresh) tab halaman web ini."
        });
      }
      return;
    }

    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          console.warn("XTranslator:", chrome.runtime.lastError.message);
          if (callback) {
            callback({ success: false, error: chrome.runtime.lastError.message });
          }
          return;
        }
        if (callback) callback(response);
      });
    } catch (err) {
      console.warn("XTranslator: Extension context invalidated.", err);
      if (callback) {
        callback({
          success: false,
          error: "Ekstensi baru saja di-reload. Silakan muat ulang (refresh) tab halaman web ini."
        });
      }
    }
  }

  function initShadowDOM() {
    if (rootContainer) return;
    rootContainer = document.createElement("div");
    rootContainer.id = "google-translate-ext-root";
    shadowRoot = rootContainer.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }

      /* === TOOLTIP POPUP === */
      .tooltip-card {
        pointer-events: auto;
        position: absolute;
        background: #ffffff;
        color: #202124;
        border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.18), 0 2px 6px rgba(0,0,0,0.08);
        border: 1px solid rgba(0,0,0,0.08);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13.5px;
        line-height: 1.5;
        width: 320px;
        max-width: calc(100vw - 32px);
        display: flex;
        flex-direction: column;
        z-index: 2147483647;
        opacity: 0;
        transform: translateY(6px) scale(0.98);
        transition: opacity 0.18s ease, transform 0.18s ease;
        overflow: hidden;
      }
      .tooltip-card.visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .tooltip-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: #f8f9fa;
        border-bottom: 1px solid #edf0f2;
      }
      .tooltip-brand {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
        font-size: 12px;
        color: #1a73e8;
      }
      .tooltip-brand svg {
        width: 16px;
        height: 16px;
        fill: currentColor;
      }
      .tooltip-actions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .btn-icon {
        border: none;
        background: transparent;
        cursor: pointer;
        padding: 4px;
        border-radius: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #5f6368;
        transition: background 0.15s, color 0.15s;
      }
      .btn-icon:hover {
        background: #e8eaed;
        color: #202124;
      }
      .tooltip-body {
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 220px;
        overflow-y: auto;
      }
      .text-original {
        font-size: 12px;
        color: #5f6368;
        border-bottom: 1px dashed #dadce0;
        padding-bottom: 6px;
        word-break: break-word;
      }
      .text-translated {
        font-weight: 500;
        color: #202124;
        font-size: 14px;
        word-break: break-word;
      }
      .loading-state {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #5f6368;
        font-size: 13px;
        padding: 6px 0;
      }
      .spinner {
        width: 14px;
        height: 14px;
        border: 2px solid #dadce0;
        border-top-color: #1a73e8;
        border-radius: 50%;
        animation: spin 0.6s linear infinite;
      }
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      .error-msg {
        color: #d93025;
        font-size: 12px;
      }
      .copied-toast {
        position: absolute;
        bottom: 8px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(32, 33, 36, 0.9);
        color: #fff;
        font-size: 11px;
        padding: 4px 8px;
        border-radius: 4px;
        pointer-events: none;
        animation: fadeOut 1.5s forwards;
      }
      @keyframes fadeOut {
        0%, 70% { opacity: 1; }
        100% { opacity: 0; }
      }

      /* === TOP PAGE TRANSLATE BANNER === */
      .page-banner {
        pointer-events: auto;
        position: fixed;
        top: 16px;
        left: 50%;
        transform: translateX(-50%) translateY(-20px);
        background: #ffffff;
        color: #202124;
        padding: 10px 18px;
        border-radius: 50px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08);
        border: 1px solid rgba(0,0,0,0.08);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13.5px;
        display: flex;
        align-items: center;
        gap: 12px;
        z-index: 2147483647;
        opacity: 0;
        transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease;
      }
      .page-banner.visible {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      .banner-brand {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
        color: #1a73e8;
      }
      .banner-brand svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
      }
      .banner-status {
        color: #3c4043;
        font-weight: 500;
      }
      .banner-btn {
        background: #f1f3f4;
        color: #1a73e8;
        border: none;
        font-size: 12.5px;
        font-weight: 600;
        padding: 6px 12px;
        border-radius: 20px;
        cursor: pointer;
        transition: background 0.15s, color 0.15s;
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .banner-btn:hover {
        background: #e8f0fe;
        color: #174ea6;
      }
      .banner-btn-close {
        background: transparent;
        border: none;
        cursor: pointer;
        padding: 4px;
        border-radius: 50%;
        color: #5f6368;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .banner-btn-close:hover {
        background: #e8eaed;
        color: #202124;
      }
      /* === FLOATING TRIGGER BUTTON === */
      .translator-trigger-btn {
        pointer-events: auto;
        position: absolute;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: #ffffff;
        border: 1px solid rgba(0, 0, 0, 0.12);
        box-shadow: 0 3px 8px rgba(0, 0, 0, 0.16), 0 1px 3px rgba(0, 0, 0, 0.08);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        z-index: 2147483647;
        padding: 0;
        opacity: 0;
        transform: scale(0.6) translateY(2px);
        transition: transform 0.16s cubic-bezier(0.18, 0.89, 0.32, 1.28), opacity 0.16s ease, background 0.15s, box-shadow 0.15s;
        user-select: none;
      }
      .translator-trigger-btn.visible {
        opacity: 1;
        transform: scale(1) translateY(0);
      }
      .translator-trigger-btn:hover {
        background: #f8fafd;
        border-color: #1a73e8;
        box-shadow: 0 4px 12px rgba(26, 115, 232, 0.28), 0 2px 4px rgba(0, 0, 0, 0.1);
        transform: scale(1.1) translateY(0);
      }
      .translator-trigger-btn svg {
        width: 16px;
        height: 16px;
        fill: #1a73e8;
        pointer-events: none;
      }
    `;

    shadowRoot.appendChild(style);
    document.documentElement.appendChild(rootContainer);
  }

  // ==========================================
  // SELECTION TOOLTIP & TRIGGER LOGIC
  // ==========================================
  let triggerBtnEl = null;
  let selectedTextForTrigger = "";

  function removeTriggerBtn() {
    if (triggerBtnEl) {
      triggerBtnEl.classList.remove("visible");
      const elToRemove = triggerBtnEl;
      triggerBtnEl = null;
      setTimeout(() => {
        if (elToRemove && elToRemove.parentNode) elToRemove.remove();
      }, 160);
    }
  }

  function showTriggerBtn(x, y, text) {
    initShadowDOM();
    removeTriggerBtn();
    removeTooltip();

    selectedTextForTrigger = text;
    triggerBtnEl = document.createElement("button");
    triggerBtnEl.className = "translator-trigger-btn";
    triggerBtnEl.setAttribute("title", "Terjemahkan dengan Google Translate");
    triggerBtnEl.innerHTML = `
      <svg viewBox="0 0 24 24"><path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>
    `;
    shadowRoot.appendChild(triggerBtnEl);

    const btnSize = 28;
    const pageX = x + window.scrollX;
    const pageY = y + window.scrollY;

    let posX = pageX + 4;
    let posY = pageY + 4;

    if (x + btnSize > window.innerWidth - 12) {
      posX = window.innerWidth - btnSize - 12 + window.scrollX;
    }
    if (posX < window.scrollX + 12) {
      posX = window.scrollX + 12;
    }
    if (y + btnSize > window.innerHeight - 12) {
      posY = pageY - btnSize - 6;
    }

    triggerBtnEl.style.left = `${posX}px`;
    triggerBtnEl.style.top = `${posY}px`;

    requestAnimationFrame(() => {
      if (triggerBtnEl) triggerBtnEl.classList.add("visible");
    });

    triggerBtnEl.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      e.preventDefault();
    });

    triggerBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const textToTranslate = selectedTextForTrigger;
      const targetX = lastSelectionCoords.x;
      const targetY = lastSelectionCoords.y;
      removeTriggerBtn();
      executeTranslation(targetX, targetY, textToTranslate);
    });
  }

  function executeTranslation(x, y, text) {
    showTooltip(x, y, text, renderLoading(text));

    safeSendMessage(
      { action: "translate", text: text, targetLang: currentTargetLang },
      (response) => {
        if (!tooltipEl) return;
        if (response && response.success) {
          tooltipEl.innerHTML = renderResult(
            text,
            response.translatedText,
            response.detectedLang || "auto",
            currentTargetLang
          );
          bindTooltipEvents(text);
        } else {
          tooltipEl.innerHTML = renderError(
            text,
            response?.error || "Gagal menerjemahkan teks."
          );
          bindTooltipEvents(text);
        }
      }
    );
  }

  function removeTooltip() {
    if (tooltipEl) {
      tooltipEl.classList.remove("visible");
      setTimeout(() => {
        if (tooltipEl && tooltipEl.parentNode) tooltipEl.remove();
        tooltipEl = null;
      }, 180);
    }
  }

  function showTooltip(x, y, originalText, initialContentHtml = "") {
    initShadowDOM();
    if (tooltipEl) {
      tooltipEl.remove();
      tooltipEl = null;
    }

    tooltipEl = document.createElement("div");
    tooltipEl.className = "tooltip-card";
    tooltipEl.innerHTML = initialContentHtml;
    shadowRoot.appendChild(tooltipEl);

    const width = 320;
    const height = 140;
    const pageX = x + window.scrollX;
    const pageY = y + window.scrollY;

    let posX = pageX - 10;
    let posY = pageY + 12;

    if (x + width > window.innerWidth - 16) {
      posX = window.innerWidth - width - 16 + window.scrollX;
    }
    if (posX < window.scrollX + 16) {
      posX = window.scrollX + 16;
    }
    if (y + height > window.innerHeight - 16) {
      posY = pageY - height - 16;
    }

    tooltipEl.style.left = `${posX}px`;
    tooltipEl.style.top = `${posY}px`;

    requestAnimationFrame(() => {
      if (tooltipEl) tooltipEl.classList.add("visible");
    });

    bindTooltipEvents(originalText);
  }

  function bindTooltipEvents(originalText) {
    if (!tooltipEl) return;

    const closeBtn = tooltipEl.querySelector(".btn-close");
    if (closeBtn) {
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        removeTooltip();
      };
    }

    const copyBtn = tooltipEl.querySelector(".btn-copy");
    if (copyBtn) {
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        const translatedTextEl = tooltipEl.querySelector(".text-translated");
        if (translatedTextEl) {
          navigator.clipboard.writeText(translatedTextEl.textContent.trim());
          showToast("Teks disalin!");
        }
      };
    }

    const speakBtn = tooltipEl.querySelector(".btn-speak");
    if (speakBtn) {
      speakBtn.onclick = (e) => {
        e.stopPropagation();
        const translatedTextEl = tooltipEl.querySelector(".text-translated");
        if (translatedTextEl && "speechSynthesis" in window) {
          const utterance = new SpeechSynthesisUtterance(translatedTextEl.textContent.trim());
          utterance.lang = currentTargetLang || "id";
          window.speechSynthesis.speak(utterance);
        }
      };
    }
  }

  function showToast(msg) {
    if (!tooltipEl) return;
    const toast = document.createElement("div");
    toast.className = "copied-toast";
    toast.textContent = msg;
    tooltipEl.appendChild(toast);
    setTimeout(() => toast.remove(), 1500);
  }

  function renderLoading(originalText) {
    return `
      <div class="tooltip-header">
        <div class="tooltip-brand">
          <svg viewBox="0 0 24 24"><path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>
          Google Translate
        </div>
        <button class="btn-icon btn-close" title="Tutup">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="tooltip-body">
        <div class="text-original">${escapeHtml(originalText)}</div>
        <div class="loading-state">
          <div class="spinner"></div>
          <span>Menerjemahkan...</span>
        </div>
      </div>
    `;
  }

  function renderResult(original, translated, detectedLang, targetLang) {
    return `
      <div class="tooltip-header">
        <div class="tooltip-brand">
          <svg viewBox="0 0 24 24"><path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>
          <span>${detectedLang.toUpperCase()} → ${targetLang.toUpperCase()}</span>
        </div>
        <div class="tooltip-actions">
          <button class="btn-icon btn-speak" title="Dengarkan Suara">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
          </button>
          <button class="btn-icon btn-copy" title="Salin Terjemahan">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
          </button>
          <button class="btn-icon btn-close" title="Tutup">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>
      <div class="tooltip-body">
        <div class="text-original">${escapeHtml(original)}</div>
        <div class="text-translated">${escapeHtml(translated)}</div>
      </div>
    `;
  }

  function renderError(original, errorMsg) {
    return `
      <div class="tooltip-header">
        <div class="tooltip-brand">Google Translate</div>
        <button class="btn-icon btn-close" title="Tutup">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="tooltip-body">
        <div class="text-original">${escapeHtml(original)}</div>
        <div class="error-msg">${escapeHtml(errorMsg)}</div>
      </div>
    `;
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  document.addEventListener("mousedown", (e) => {
    if (!isExtensionValid()) return;
    if (rootContainer && rootContainer.contains(e.target)) return;
    removeTriggerBtn();
    removeTooltip();
  });

  document.addEventListener("mouseup", (e) => {
    if (!isExtensionValid()) return;
    if (rootContainer && rootContainer.contains(e.target)) return;

    setTimeout(() => {
      if (!isExtensionValid()) return;
      const selection = window.getSelection();
      const text = selection ? selection.toString().trim() : "";

      if (!text || text.length === 0) {
        removeTriggerBtn();
        removeTooltip();
        return;
      }

      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;

        lastSelectionCoords = {
          x: rect.left + rect.width / 2,
          y: rect.bottom
        };

        showTriggerBtn(rect.right, rect.bottom, text);
      }
    }, 10);
  });

  document.addEventListener("keydown", (e) => {
    if (!isExtensionValid()) return;
    if (e.key === "Escape") {
      removeTriggerBtn();
      removeTooltip();
    }
  });

  // ==========================================
  // FULL PAGE TRANSLATE ENGINE
  // ==========================================
  function showPageBanner(statusText, isLoading = false, showRestore = false) {
    initShadowDOM();
    if (!bannerEl) {
      bannerEl = document.createElement("div");
      bannerEl.className = "page-banner";
      shadowRoot.appendChild(bannerEl);
    }

    bannerEl.innerHTML = `
      <div class="banner-brand">
        <svg viewBox="0 0 24 24"><path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>
        <span>Google Translate</span>
      </div>
      ${isLoading ? '<div class="spinner"></div>' : ""}
      <div class="banner-status">${escapeHtml(statusText)}</div>
      ${
        showRestore
          ? `<button id="btnRestoreOriginal" class="banner-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
              Kembalikan Asli
            </button>`
          : ""
      }
      <button id="btnCloseBanner" class="banner-btn-close" title="Tutup">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
      </button>
    `;

    requestAnimationFrame(() => {
      if (bannerEl) bannerEl.classList.add("visible");
    });

    const restoreBtn = bannerEl.querySelector("#btnRestoreOriginal");
    if (restoreBtn) {
      restoreBtn.onclick = () => restoreOriginalPage();
    }

    const closeBtn = bannerEl.querySelector("#btnCloseBanner");
    if (closeBtn) {
      closeBtn.onclick = () => {
        bannerEl.classList.remove("visible");
        setTimeout(() => {
          if (bannerEl) bannerEl.remove();
          bannerEl = null;
        }, 250);
      };
    }
  }

  function getEligibleTextNodes() {
    const ignoredTags = new Set([
      "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SVG", "CODE", "PRE", "IFRAME", "OBJECT"
    ]);

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node || !node.parentElement) return NodeFilter.FILTER_REJECT;
          if (rootContainer && rootContainer.contains(node)) return NodeFilter.FILTER_REJECT;
          if (ignoredTags.has(node.parentElement.tagName)) return NodeFilter.FILTER_REJECT;
          if (node.parentElement.isContentEditable) return NodeFilter.FILTER_REJECT;

          const text = node.nodeValue.trim();
          if (text.length === 0 || /^\d+$/.test(text) || /^[\p{P}\p{S}]+$/u.test(text)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodes = [];
    let currentNode;
    while ((currentNode = walker.nextNode())) {
      nodes.push(currentNode);
    }
    return nodes;
  }

  async function translateFullPage(targetLang = currentTargetLang) {
    if (isPageTranslated) {
      restoreOriginalPage();
    }

    showPageBanner("Mengumpulkan teks halaman...", true);

    const nodes = getEligibleTextNodes();
    if (nodes.length === 0) {
      showPageBanner("Tidak ada teks yang dapat diterjemahkan.", false);
      return;
    }

    originalNodesData = nodes.map((node) => ({
      node: node,
      originalText: node.nodeValue
    }));

    showPageBanner(`Menerjemahkan halaman ke ${targetLang.toUpperCase()} (0/${nodes.length})...`, true);

    const textsToTranslate = originalNodesData.map((item) => item.originalText.trim());
    const CHUNK_SIZE = 80;
    let processedCount = 0;

    for (let i = 0; i < textsToTranslate.length; i += CHUNK_SIZE) {
      const sliceTexts = textsToTranslate.slice(i, i + CHUNK_SIZE);
      const sliceNodes = originalNodesData.slice(i, i + CHUNK_SIZE);

      try {
        const response = await new Promise((resolve) => {
          safeSendMessage(
            { action: "translateBatch", texts: sliceTexts, targetLang: targetLang },
            resolve
          );
        });

        if (response && response.success && Array.isArray(response.translations)) {
          for (let j = 0; j < sliceNodes.length; j++) {
            const translated = response.translations[j];
            if (translated && sliceNodes[j].node && sliceNodes[j].node.parentNode) {
              const orig = sliceNodes[j].originalText;
              // Pertahankan leading & trailing whitespace
              const leadingSpaces = orig.match(/^\s*/)[0];
              const trailingSpaces = orig.match(/\s*$/)[0];
              sliceNodes[j].node.nodeValue = leadingSpaces + translated + trailingSpaces;
            }
          }
        }
      } catch (err) {
        console.error("Gagal menerjemahkan batch:", err);
      }

      processedCount += sliceTexts.length;
      showPageBanner(
        `Menerjemahkan halaman (${Math.min(processedCount, nodes.length)}/${nodes.length})...`,
        true
      );
    }

    isPageTranslated = true;
    showPageBanner(`Halaman berhasil diterjemahkan ke ${targetLang.toUpperCase()}!`, false, true);
  }

  function restoreOriginalPage() {
    if (originalNodesData.length > 0) {
      for (const item of originalNodesData) {
        if (item.node && item.node.parentNode) {
          item.node.nodeValue = item.originalText;
        }
      }
    }
    isPageTranslated = false;
    showPageBanner("Teks asli halaman telah dipulihkan.", false, false);
    setTimeout(() => {
      if (bannerEl) {
        bannerEl.classList.remove("visible");
        setTimeout(() => {
          if (bannerEl) bannerEl.remove();
          bannerEl = null;
        }, 250);
      }
    }, 2500);
  }

  // ==========================================
  // MESSAGE LISTENERS
  // ==========================================
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "showTranslationResult") {
      const { original, translated, detectedLang, targetLang } = message.data;
      const x = lastSelectionCoords.x || window.innerWidth / 2;
      const y = lastSelectionCoords.y || window.innerHeight / 3;

      showTooltip(
        x,
        y,
        original,
        renderResult(original, translated, detectedLang, targetLang)
      );
    } else if (message.action === "showTranslationError") {
      const x = lastSelectionCoords.x || window.innerWidth / 2;
      const y = lastSelectionCoords.y || window.innerHeight / 3;

      showTooltip(x, y, "", renderError("", message.error));
    } else if (message.action === "startFullPageTranslation") {
      const targetLang = message.targetLang || currentTargetLang || "id";
      translateFullPage(targetLang);
      sendResponse({ status: "started" });
    } else if (message.action === "restoreOriginalPage") {
      restoreOriginalPage();
      sendResponse({ status: "restored" });
    }
  });
})();
