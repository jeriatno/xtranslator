const API_URL = "https://translate.googleapis.com/translate_a/single";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "translateSelection",
    title: "Terjemahkan Teks Ini",
    contexts: ["selection"]
  });

  chrome.contextMenus.create({
    id: "translatePage",
    title: "Terjemahkan Seluruh Halaman Ini",
    contexts: ["page"]
  });

  chrome.storage.sync.get(["targetLang"], (res) => {
    if (!res.targetLang) {
      chrome.storage.sync.set({ targetLang: "id" });
    }
  });
});

async function safelySendMessageToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (err) {
    if (err && err.message && err.message.includes("Could not establish connection")) {
      try {
        await chrome.scripting.insertCSS({
          target: { tabId },
          files: ["content.css"]
        });
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["content.js"]
        });
        return await chrome.tabs.sendMessage(tabId, message);
      } catch (injectionErr) {
        console.warn("XTranslator: Tab tidak mendukung content script (misal chrome:// URL).", injectionErr.message);
      }
    } else {
      console.warn("XTranslator: Pesan ke tab gagal terkirim:", err.message);
    }
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  const { targetLang = "id" } = await chrome.storage.sync.get(["targetLang"]);

  if (info.menuItemId === "translateSelection" && info.selectionText) {
    const text = info.selectionText.trim();
    if (!text) return;

    try {
      const result = await translateText(text, targetLang);
      await safelySendMessageToTab(tab.id, {
        action: "showTranslationResult",
        data: {
          original: text,
          translated: result.translatedText,
          detectedLang: result.detectedLang,
          targetLang: targetLang
        }
      });
    } catch (err) {
      await safelySendMessageToTab(tab.id, {
        action: "showTranslationError",
        error: err.message
      });
    }
  } else if (info.menuItemId === "translatePage") {
    await safelySendMessageToTab(tab.id, {
      action: "startFullPageTranslation",
      targetLang: targetLang
    });
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "translate") {
    const { text, targetLang = "id" } = request;
    translateText(text, targetLang)
      .then((res) => sendResponse({ success: true, ...res }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "translateBatch") {
    const { texts, targetLang = "id" } = request;
    translateBatchTexts(texts, targetLang)
      .then((translations) => sendResponse({ success: true, translations }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function translateText(text, targetLang = "id") {
  const url = `${API_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Gagal memuat terjemahan: status ${response.status}`);
  }
  const data = await response.json();
  let translatedText = "";
  if (Array.isArray(data[0])) {
    translatedText = data[0].map((item) => item[0]).filter(Boolean).join("");
  }
  const detectedLang = data[2] || "auto";
  return { translatedText, detectedLang };
}

async function translateBatchTexts(texts, targetLang = "id") {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const DELIMITER = "\n###___###\n";
  const BATCH_CHAR_LIMIT = 2500;
  const results = new Array(texts.length);

  let currentBatch = [];
  let currentIndices = [];
  let currentBatchLength = 0;

  const batches = [];

  for (let i = 0; i < texts.length; i++) {
    const item = texts[i];
    if (currentBatchLength + item.length > BATCH_CHAR_LIMIT && currentBatch.length > 0) {
      batches.push({ batch: currentBatch, indices: currentIndices });
      currentBatch = [];
      currentIndices = [];
      currentBatchLength = 0;
    }
    currentBatch.push(item);
    currentIndices.push(i);
    currentBatchLength += item.length + DELIMITER.length;
  }

  if (currentBatch.length > 0) {
    batches.push({ batch: currentBatch, indices: currentIndices });
  }

  for (const b of batches) {
    const joinedText = b.batch.join(DELIMITER);
    try {
      const { translatedText } = await translateText(joinedText, targetLang);
      const parts = translatedText.split(/###___###|\n###___###\n|\s*###___###\s*/);

      for (let j = 0; j < b.indices.length; j++) {
        const targetIdx = b.indices[j];
        results[targetIdx] = (parts[j] !== undefined ? parts[j].trim() : b.batch[j]);
      }
    } catch (e) {
      for (let j = 0; j < b.indices.length; j++) {
        const targetIdx = b.indices[j];
        results[targetIdx] = b.batch[j];
      }
    }
  }

  return results;
}
