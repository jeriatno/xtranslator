<div align="center">
  <img src="icons/icon128.png" alt="XTranslator Logo" width="96" height="96" />
  <h1>XTranslator</h1>
  <p><strong>Chrome Extension (Manifest V3)</strong></p>
  <p>A lightweight and powerful Google Chrome Extension built with Manifest V3 to instantly translate selected text and <strong>entire web pages</strong> using the free Google Translate API.</p>
</div>

---

## 🚀 Key Features

- **🌐 Full-Page Web Translation**:
  - Efficiently translates all visible text nodes across the entire page using batch processing without breaking DOM structure or layouts.
  - Interactive top banner with real-time translation progress indicator.
  - **"Restore Original"** button to revert page text back to the original language in a single click.
  - Accessible via the **Toolbar Popup** or **Right-Click Context Menu**.
- **💬 Instant Selection Tooltip**:
  - Floating popup tooltip appears automatically near the cursor when text is selected on any web page.
  - Built-in **Text-to-Speech (TTS)** pronunciation and one-click copy button.
- **🖱️ Context Menu Integration**:
  - *Translate This Text* (on selected text).
  - *Translate Entire Page* (on any page background).
- **🛡️ Shadow DOM Encapsulation**: Tooltip and banner UIs are 100% encapsulated inside Shadow DOM to guarantee zero CSS conflicts with host websites.
- **⚙️ Target Language Settings**: Easily configure your preferred default target language (Indonesian, English, Japanese, Spanish, Arabic, French, German, and more).

---

## 📁 File Structure

```text
translator/
├── .gitignore
├── README.md           # Documentation
├── manifest.json       # Chrome Manifest V3 configuration
├── background.js       # Service worker for context menus & batch API translation
├── content.js          # Selection listener, full-page translation engine & Shadow DOM UI
├── content.css         # Extension container wrapper styles
├── popup.html          # Quick-access toolbar popup UI
├── popup.js            # Toolbar popup controller
├── options.html        # Settings page UI for target language selection
├── options.js          # Settings persistence logic
└── icons/
    ├── icon16.png      # 16x16 Favicon
    ├── icon48.png      # 48x48 Extension manager icon
    └── icon128.png     # 128x128 Web store & main icon
```

---

## 💻 Installation Guide (Google Chrome)

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** toggle in the top-right corner.
3. Click the **Load unpacked** button in the top-left corner.
4. Select the `translator` directory:
   ```text
   /Users/iwanjeriatno/Sites/JERI/public/extentions/translator
   ```
5. The extension is now installed and active across all web pages.

---

## 📖 How to Use

1. **Translate Entire Page**:
   - **Option 1**: Click the extension icon on your browser toolbar, choose your target language, and click **"Translate This Page"**.
   - **Option 2**: Right-click anywhere on the webpage and select **"Translate Entire Page"**.
   - To revert back to the original language, click **"Restore Original"** on the top banner or via the toolbar popup.
2. **Translate Selected Text**:
   - Highlight/select any text on a webpage. The floating translation tooltip will appear automatically.
3. **Change Default Target Language**:
   - Right-click the extension icon -> select **Options** (or change it directly in the toolbar popup).
