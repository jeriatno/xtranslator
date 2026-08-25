document.addEventListener("DOMContentLoaded", () => {
  const selectLang = document.getElementById("targetLang");
  const saveBtn = document.getElementById("saveBtn");
  const statusMsg = document.getElementById("statusMsg");

  // Muat preferensi tersimpan
  chrome.storage.sync.get(["targetLang"], (res) => {
    if (res.targetLang) {
      selectLang.value = res.targetLang;
    } else {
      selectLang.value = "id";
    }
  });

  // Simpan preferensi
  saveBtn.addEventListener("click", () => {
    const selected = selectLang.value;
    chrome.storage.sync.set({ targetLang: selected }, () => {
      statusMsg.classList.add("show");
      setTimeout(() => {
        statusMsg.classList.remove("show");
      }, 2000);
    });
  });
});
