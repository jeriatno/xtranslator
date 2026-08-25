document.addEventListener("DOMContentLoaded", async () => {
  const selectLang = document.getElementById("popupTargetLang");
  const translateBtn = document.getElementById("btnTranslatePage");
  const restoreBtn = document.getElementById("btnRestorePage");
  const optionsBtn = document.getElementById("btnOpenOptions");

  // Load current target lang
  const { targetLang = "id" } = await chrome.storage.sync.get(["targetLang"]);
  selectLang.value = targetLang;

  selectLang.addEventListener("change", () => {
    chrome.storage.sync.set({ targetLang: selectLang.value });
  });

  async function sendToActiveTab(message) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return;

      if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://") || tab.url.startsWith("https://chromewebstore.google.com"))) {
        alert("Ekstensi tidak dapat berjalan di halaman internal browser atau Chrome Web Store.");
        return;
      }

      try {
        await chrome.tabs.sendMessage(tab.id, message);
      } catch (err) {
        if (err && err.message && err.message.includes("Could not establish connection")) {
          await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ["content.css"] });
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
          await chrome.tabs.sendMessage(tab.id, message);
        } else {
          console.warn(err);
        }
      }
      window.close();
    } catch (e) {
      console.warn(e);
      window.close();
    }
  }

  translateBtn.addEventListener("click", () => {
    sendToActiveTab({
      action: "startFullPageTranslation",
      targetLang: selectLang.value
    });
  });

  restoreBtn.addEventListener("click", () => {
    sendToActiveTab({
      action: "restoreOriginalPage"
    });
  });

  optionsBtn.addEventListener("click", () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL("options.html"));
    }
  });
});
