// Keep downloaded devotional data and display preferences in the browser session.
const toast = document.getElementById("toast");
let toastTimer;
let database = { devotionals: [], dailyVerses: [] };
// Cache each complete offline translation separately so switching versions stays fast.
const bibleDataByVersion = Object.create(null);
const bibleLoadPromises = Object.create(null);
let selectedDate = "";
let activeDevotional = null;
let activeBibleReference = "";
let dailyVerseMode = ["whole", "psalms"].includes(localStorage.getItem("daily-moriah-verse-mode")) ? localStorage.getItem("daily-moriah-verse-mode") : "whole";
// Keep the expensive list of verses ready after the Bible has loaded instead of rebuilding it on each render.
const dailyVersePools = Object.create(null);
// List only full offline translations bundled with the app and offered by both readers.
const BIBLE_VERSIONS = ["WEB", "ASV", "BSB", "MSB", "KJV", "NET", "EASY", "ISV", "ASVBT", "BBE", "MLV", "GREAT", "MKJV", "LOGOS", "KJVLITE", "NET2", "NET2006"];
// Add newly converted local translations to both public and in-reader version menus.
const ADDED_BIBLE_OPTIONS = [
  ["MLV", "MLV · Modern Literal Version"], ["GREAT", "Great Bible · 1539"],
  ["MKJV", "MKJV · Modern King James Version"], ["LOGOS", "Logos Bible"],
  ["KJVLITE", "KJV Lite · King James Version"], ["NET2", "NET Bible 2.0"],
  ["NET2006", "NET Bible · 2006 text"]
];
["versionSelect", "readerVersion"].forEach(selectId => {
  const selector = document.getElementById(selectId);
  ADDED_BIBLE_OPTIONS.forEach(([code, label]) => {
    if (selector.querySelector(`option[value="${code}"]`)) return;
    const option = document.createElement("option"); option.value = code; option.textContent = label; selector.appendChild(option);
  });
});

// Show a brief, accessible status message without interrupting reading.
function showToast(message) { toast.textContent = message; toast.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2400); }
// Add the required translation abbreviation after quotations that need visible attribution.
function bibleAttributionTag(versionCode) { return ["EASY", "ISV", "MLV", "GREAT", "MKJV", "LOGOS", "KJVLITE", "NET", "NET2", "NET2006"].includes(versionCode) ? ` (${versionCode})` : ""; }
// Format local dates as YYYY-MM-DD without UTC timezone shifts.
function localDateString(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
// Escape user-authored JSON text before placing it in HTML markup.
function escapeHtml(value = "") { return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
// Remove WEB source Strong's-number annotations while preserving the readable verse words.
function cleanBibleText(value = "") { return String(value).replace(/\|strong="[^"]*"/gi, "").replace(/([’'])\s+([A-Za-z])/g, "$1$2").replace(/\s+([,.;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim(); }
// Turn admin citation notation into clickable in-app Bible reader buttons.
function renderLinkedText(value = "") {
  return String(value).split(/(\[\[[^\]]+\]\])/g).map(part => {
    const match = part.match(/^\[\[([^\]]+)\]\]$/);
    return match ? `<button type="button" class="bible-ref inline-bible-ref" data-ref="${escapeHtml(match[1].trim())}">${escapeHtml(match[1].trim())}</button>` : escapeHtml(part);
  }).join("");
}
// Return an already loaded local Bible by its translation code.
function bibleDataFor(versionCode = document.getElementById("versionSelect").value) { return bibleDataByVersion[versionCode] || null; }
// Choose a repeatable verse from the selected complete translation and date.
function dailyVerseFor(dateString, versionCode = document.getElementById("versionSelect").value) {
  const bible = bibleDataFor(versionCode);
  if (!dailyVersePools[versionCode]) dailyVersePools[versionCode] = { whole: null, psalms: null };
  if (bible && !dailyVersePools[versionCode][dailyVerseMode]) dailyVersePools[versionCode][dailyVerseMode] = bible.books
    .filter(book => dailyVerseMode !== "psalms" || /^psalms?$/i.test(book.name))
    .flatMap(book => book.chapters.flatMap(chapter => chapter.verses.map(verse => ({
      reference: `${book.name} ${chapter.number}:${verse.label}`,
      text: cleanBibleText(verse.text),
    })))).filter(verse => verse.text);
  const bibleVerses = dailyVersePools[versionCode][dailyVerseMode] || [];
  const savedVerses = database.dailyVerses.filter(verse => dailyVerseMode !== "psalms" || /^psalms?\s/i.test(verse.reference || ""));
  const collection = bibleVerses.length ? bibleVerses : savedVerses;
  if (!collection.length) return null;
  // Hashing the date and mode makes the daily selection varied but stable for that date.
  const seed = `${dateString}:${dailyVerseMode}`;
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  return collection[(hash >>> 0) % collection.length];
}
// Render a paragraph, heading, bullet list, or numbered list safely.
function renderBlock(block) {
  if (block.type === "heading") return `<h2>${escapeHtml(block.text)}</h2>`;
  if (block.type === "bullets" || block.type === "numbered") { const tag = block.type === "bullets" ? "ul" : "ol"; return `<${tag}>${(block.items || []).map(item => `<li>${renderLinkedText(item)}</li>`).join("")}</${tag}>`; }
  return `<p>${renderLinkedText(block.text)}</p>`;
}
// Look up a reference from the requested local translation and return its clean verse text.
function bibleTextForReference(reference, versionCode = document.getElementById("versionSelect").value) {
  const parsed = parseReference(reference);
  const book = getBibleBook(parsed.book, versionCode);
  const chapter = book?.chapters.find(item => item.number === parsed.chapter);
  if (!chapter) return "";
  const verses = selectVerseRange(chapter.verses, parsed);
  return verses.map(verse => cleanBibleText(verse.text)).join(" ");
}
// Render the selected date's devotional and supporting prayer cards.
function render(dateString) {
  selectedDate = dateString;
  document.getElementById("readingDate").value = dateString;
  const dateObject = new Date(`${dateString}T12:00:00`);
  const formattedDate = Number.isNaN(dateObject.getTime()) ? dateString : new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(dateObject);
  const version = document.getElementById("versionSelect").value;
  const verse = dailyVerseFor(dateString);
  const dailyVerseText = verse ? bibleTextForReference(verse.reference, version) || verse.text : "";
  document.getElementById("dailyVerseText").textContent = dailyVerseText ? `“${dailyVerseText}”` : "The offline Bible is loading or unavailable.";
  const dailyVerseButton = document.getElementById("dailyVerseReference"); dailyVerseButton.textContent = verse ? `${verse.reference}${bibleAttributionTag(version)}` : ""; dailyVerseButton.dataset.ref = verse?.reference || "";
  document.getElementById("navVersion").textContent = version;
  const entry = database.devotionals.find(item => item.date === dateString);
  activeDevotional = entry || null;
  // Keep the fixed Bible button synchronized to the selected date's assigned reference.
  document.getElementById("bibleLink").dataset.ref = entry?.passageReference || "";
  const reading = document.getElementById("reading");
  if (!entry) {
    reading.innerHTML = `<div class="meta-row"><time>${escapeHtml(formattedDate)}</time></div><p class="eyebrow">Daily devotional</p><h1>No reading for this date</h1><p>Choose another date or ask an admin to add a devotional for this day.</p>`;
    document.getElementById("prayerCard").hidden = true; document.getElementById("thoughtCard").hidden = true; document.getElementById("declarationCard").hidden = true; return;
  }
  const blocks = entry.blocks.map(renderBlock).join("");
  reading.innerHTML = `<div class="meta-row"><time datetime="${escapeHtml(entry.date)}">${escapeHtml(formattedDate)}</time><button type="button" class="reading-tag bible-ref" data-ref="${escapeHtml(entry.passageReference)}">▤ &nbsp;${escapeHtml(entry.passageReference)} · ${escapeHtml(version)}</button></div><p class="eyebrow">Today’s devotional</p><h1>${escapeHtml(entry.title)}</h1><p class="scripture">${renderLinkedText(entry.passageText)}</p><button type="button" class="share-reading-button" aria-label="Share the full devotional reading">↗ Share full devotional reading</button>${blocks}`;
  // Bind directly to the newly rendered control so it always shares this date's visible card.
  reading.querySelector(".share-reading-button").addEventListener("click", shareDevotionalReading);
  const prayerCard = document.getElementById("prayerCard"); prayerCard.hidden = !entry.prayer;
  document.getElementById("prayerText").textContent = entry.prayer || "";
  const thoughtCard = document.getElementById("thoughtCard"); thoughtCard.hidden = !entry.foodForThought;
  document.getElementById("thoughtText").textContent = entry.foodForThought?.text || "";
  const thoughtButton = document.getElementById("thoughtReference"); thoughtButton.textContent = entry.foodForThought?.reference || ""; thoughtButton.dataset.ref = entry.foodForThought?.reference || "";
  const declarationCard = document.getElementById("declarationCard"); declarationCard.hidden = !entry.dailyDeclaration?.trim();
  document.getElementById("dailyDeclarationText").textContent = entry.dailyDeclaration || "";
  // Bind the separate card actions to the selected date's devotional content.
  document.getElementById("sharePrayer").onclick = () => shareDevotionalSection("Prayer", entry.prayer);
  document.getElementById("shareThought").onclick = () => shareDevotionalSection("Food for thought", `${entry.foodForThought?.text || ""}${entry.foodForThought?.reference ? ` - ${entry.foodForThought.reference}` : ""}`);
  document.getElementById("shareDeclaration").onclick = () => shareDevotionalSection("Daily Declaration", entry.dailyDeclaration || "");
}
// Load public Supabase readings and fall back to the last successful browser copy offline.
async function loadDatabase() {
  try { database = await window.dailyMoriahSupabase.loadReadings(); localStorage.setItem("daily-fountain-cache", JSON.stringify(database)); }
  catch (error) { const cached = localStorage.getItem("daily-fountain-cache"); if (cached) { database = JSON.parse(cached); showToast("Offline mode: showing saved readings"); } else { database = { devotionals: [], dailyVerses: [] }; showToast("No saved readings yet. Connect once to load the app."); } }
  render(selectedDate || localDateString());
}
// Load one complete bundled translation and cache it for later offline reads.
function loadBible(versionCode = document.getElementById("versionSelect").value) {
  if (bibleDataByVersion[versionCode]) return Promise.resolve(bibleDataByVersion[versionCode]);
  if (!bibleLoadPromises[versionCode]) {
    const file = new URL(versionCode === "WEB" ? "data/bible.json" : `data/${versionCode.toLowerCase()}.json`, document.baseURI);
    bibleLoadPromises[versionCode] = fetch(file).then(response => { if (!response.ok) throw new Error(`${versionCode} Bible file is unavailable.`); return response.json(); })
      .then(data => {
        bibleDataByVersion[versionCode] = data;
        if (selectedDate && document.getElementById("versionSelect").value === versionCode) render(selectedDate);
        if (activeBibleReference && document.getElementById("bibleDialog").open && document.getElementById("readerVersion").value === versionCode) renderBibleReader(activeBibleReference);
        return data;
      })
      .catch(error => { delete bibleLoadPromises[versionCode]; showToast(`The offline ${versionCode} Bible could not be loaded.`); throw error; });
  }
  return bibleLoadPromises[versionCode];
}
// Split a Bible reference into book, chapter, and optional verse range.
function parseReference(reference) {
  const match = String(reference || "").trim().match(/^(.+?)\s+(\d+)(?::(\d+)(?:[-–](\d+))?)?$/);
  return match ? { book: match[1].trim(), chapter: Number(match[2]), verseStart: match[3] ? Number(match[3]) : null, verseEnd: match[4] ? Number(match[4]) : (match[3] ? Number(match[3]) : null) } : { book: String(reference || "").trim(), chapter: 1, verseStart: null, verseEnd: null };
}
// Match common singular/plural spellings to the bundled Bible's official book names.
function getBibleBook(name, versionCode = document.getElementById("readerVersion").value) {
  const bible = bibleDataFor(versionCode);
  if (!bible) return null;
  const normalizedName = String(name).toLowerCase();
  const aliases = { "song of songs": "Song of Solomon" };
  const target = aliases[normalizedName] || String(name);
  return bible.books.find(book => book.name.toLowerCase() === target.toLowerCase())
    || (normalizedName === "psalm" || normalizedName === "psalms" ? bible.books.find(book => /^psalms?$/i.test(book.name)) : null)
    || (normalizedName === "song" || normalizedName === "song of songs" || normalizedName === "song of solomon" ? bible.books.find(book => /^song(?: of solomon)?$/i.test(book.name)) : null)
    || null;
}
// Select a verse range from a chapter, including source verses that span a verse pair.
function selectVerseRange(verses, parsed) {
  if (parsed.verseStart == null) return verses;
  return verses.filter(verse => {
    const bounds = String(verse.label).split("-").map(Number);
    const first = bounds[0]; const last = bounds[1] || first;
    return first <= parsed.verseEnd && last >= parsed.verseStart;
  });
}
// Fill the reader's book, chapter, and complete offline version selectors.
function populateBibleSelectors(book, chapter, version) {
  const availableBooks = bibleDataFor(version)?.books || [];
  const books = availableBooks.map(item => item.name);
  const bookSelect = document.getElementById("readerBook");
  bookSelect.innerHTML = books.map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("");
  // Resolve aliases before selecting so "Psalm" correctly selects the "Psalms" book.
  const canonicalBook = getBibleBook(book, version)?.name || book;
  if (books.includes(canonicalBook)) bookSelect.value = canonicalBook;
  const currentBook = bookSelect.value || books[0] || "";
  const bibleBook = availableBooks.find(item => item.name === currentBook);
  const chapters = bibleBook ? bibleBook.chapters.map(item => item.number) : [];
  const chapterSelect = document.getElementById("readerChapter");
  chapterSelect.innerHTML = chapters.map(value => `<option value="${value}">${value}</option>`).join("");
  if (chapters.includes(Number(chapter))) chapterSelect.value = String(chapter);
  document.getElementById("readerVersion").value = BIBLE_VERSIONS.includes(version) ? version : "WEB";
}
// Paint the requested chapter or cited verse range from the selected complete local Bible.
function renderBibleReader(reference) {
  activeBibleReference = reference;
  const parsed = parseReference(reference);
  const version = document.getElementById("readerVersion").value;
  const bible = bibleDataFor(version);
  populateBibleSelectors(parsed.book, parsed.chapter, version);
  const selectedBook = document.getElementById("readerBook").value || parsed.book;
  const selectedChapter = Number(document.getElementById("readerChapter").value || parsed.chapter);
  const canonicalReferenceBook = getBibleBook(parsed.book, version)?.name || selectedBook;
  const heading = parsed.verseStart == null ? `${selectedBook} ${selectedChapter}` : `${canonicalReferenceBook} ${parsed.chapter}:${parsed.verseStart}${parsed.verseEnd !== parsed.verseStart ? `–${parsed.verseEnd}` : ""}`;
  document.getElementById("bibleReaderHeading").textContent = heading;
  const sourceLabel = document.getElementById("bibleReaderSource");
  const textArea = document.getElementById("bibleReaderText");
  const note = document.getElementById("bibleReaderNote");
  textArea.replaceChildren();

  // Every listed translation is bundled in full, so chapters and cited ranges stay offline.
  if (!bible) {
    sourceLabel.textContent = `${version} · Offline Bible`;
    textArea.textContent = `Loading the complete ${version} Bible…`;
    note.textContent = "The selected Bible version is stored in this app for offline reading.";
    return;
  }
    const book = getBibleBook(selectedBook, version);
    const chapter = book?.chapters.find(item => item.number === selectedChapter);
    // Compare canonical names so singular or plural Psalm references match each translation's book name.
    const sameSelectedChapter = getBibleBook(parsed.book, version)?.name === selectedBook && parsed.chapter === selectedChapter;
    const verses = chapter ? selectVerseRange(chapter.verses, sameSelectedChapter ? parsed : { verseStart: null, verseEnd: null }) : [];
    sourceLabel.textContent = `${bible.translation} (${bible.abbreviation}) · ${sameSelectedChapter && parsed.verseStart != null ? reference : heading}`;
    verses.forEach(verse => {
      const paragraph = document.createElement("p");
      const number = document.createElement("sup"); number.className = "bible-verse-number"; number.textContent = verse.label;
      paragraph.append(number, document.createTextNode(` ${cleanBibleText(verse.text)}${bibleAttributionTag(version)}`)); textArea.appendChild(paragraph);
    });
    note.replaceChildren(document.createTextNode(bible.copyright || `Complete ${bible.translation} stored in this app for offline reading. Public-domain text from eBible.org.`));
    if (bible.attributionUrl) {
      const attributionLink = document.createElement("a");
      attributionLink.href = bible.attributionUrl;
      attributionLink.target = "_blank";
      attributionLink.rel = "noopener noreferrer";
      attributionLink.textContent = ["NET", "NET2", "NET2006", "ISV", "MLV", "GREAT", "MKJV", "LOGOS", "KJVLITE", "EASY"].includes(bible.abbreviation) ? `${bible.abbreviation} copyright and permissions` : "Source";
      note.append(" ", attributionLink);
    }
    if (bible.note) note.append(document.createTextNode(` ${bible.note}`));
    if (!verses.length) textArea.textContent = "This passage could not be found in the bundled Bible.";
}
// Open a cited reference as a full-screen Bible reader, never as an external page.
async function openBiblePassage(reference) {
  reference = String(reference || activeDevotional?.passageReference || "").trim();
  if (!reference) return;
  const reader = document.getElementById("bibleDialog");
  const version = document.getElementById("readerVersion").value;
  try { await loadBible(version); } catch { /* Keep the reader open and show its offline load message. */ }
  renderBibleReader(reference);
  if (!reader.open) reader.showModal();
  document.querySelector(".bible-reader-scroll").scrollTop = 0;
}
// Copy through the Clipboard API, with a browser fallback that does not open a share sheet.
async function copyShareText(text, successMessage) {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else throw new Error("Clipboard API unavailable");
    showToast(`${successMessage} Copied. Paste it to share.`);
  } catch {
    let copied = false;
    const field = document.createElement("textarea");
    try {
      field.value = text; field.setAttribute("readonly", "");
      field.style.position = "fixed"; field.style.opacity = "0";
      document.body.appendChild(field); field.select();
      copied = document.execCommand("copy");
    } catch { /* Report failure below if both clipboard methods are blocked. */ }
    finally { field.remove(); }
    if (copied) showToast(`${successMessage} Copied. Paste it to share.`);
    else showToast("Could not copy. Check clipboard permissions and try again.");
  }
}
// Copy the daily verse and its reference without attaching an app link.
function shareDailyVerse() {
  const verse = dailyVerseFor(selectedDate);
  if (!verse) return showToast("There is no daily verse to share");
  const versionTag = bibleAttributionTag(document.getElementById("versionSelect").value);
  const text = `${bibleTextForReference(verse.reference) || verse.text}\n${verse.reference}${versionTag}`;
  return copyShareText(text, "Daily verse");
}
// Copy only the app URL from the fixed bottom navigation control.
function shareAppLink() { return copyShareText(location.href, "App link"); }
// Add a stable app/date/topic header to devotional and section shares.
function devotionalShareHeader() {
  const card = document.getElementById("reading");
  const dateValue = activeDevotional?.date || "";
  const parsedDate = dateValue ? new Date(`${dateValue}T12:00:00`) : null;
  const date = parsedDate && !Number.isNaN(parsedDate.getTime())
    ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(parsedDate)
    : card.querySelector(".meta-row time")?.innerText.trim() || dateValue;
  const title = card.querySelector("h1")?.innerText.trim() || "";
  return `**Daily Moriah**\n**Date:** ${date}\n**Topic/Title:** ${title}`;
}
// Read the visible passage and ordered explanation blocks into plain text.
function devotionalReadingContent() {
  const card = document.getElementById("reading");
  const reference = card.querySelector(".reading-tag")?.innerText.replace(/^▤\s*/, "").trim() || "";
  // Remove the legacy display prefix so the exported label is not duplicated.
  const passage = (card.querySelector(".scripture")?.innerText.trim() || "").replace(/^Reading focus:\s*/i, "");
  const explanation = [...card.children].filter(element =>
    ["H2", "UL", "OL"].includes(element.tagName) ||
    (element.tagName === "P" && !element.classList.contains("eyebrow") && !element.classList.contains("scripture"))
  ).map(element => {
    if (element.tagName === "UL") return [...element.children].map(item => `• ${item.innerText.trim()}`).join("\n");
    if (element.tagName === "OL") return [...element.children].map((item, index) => `${index + 1}. ${item.innerText.trim()}`).join("\n");
    return element.innerText.trim();
  }).filter(Boolean);
  return { reference, passage, explanation: explanation.join("\n\n") };
}
// Copy the full devotional in the requested order and without an app link.
function shareDevotionalReading() {
  if (!activeDevotional) return showToast("There is no devotional reading to share");
  const content = devotionalReadingContent();
  const sections = [
    `${devotionalShareHeader()}\n**Bible passage reference:** ${content.reference}`,
    `**Featured/Key Bible Verse:** ${content.passage}${content.reference ? ` - ${content.reference}` : ""}`,
    `**Devotional Reading:**\n${content.explanation}`,
    `**Prayer:**\n${activeDevotional.prayer || ""}`,
    `**Food for thought:**\n${activeDevotional.foodForThought?.text || ""}${activeDevotional.foodForThought?.reference ? ` - ${activeDevotional.foodForThought.reference}` : ""}`,
    activeDevotional.dailyDeclaration?.trim() ? `**Daily Declaration:**\n${activeDevotional.dailyDeclaration.trim()}` : "",
  ];
  return copyShareText(sections.filter(Boolean).join("\n\n"), "Devotional reading");
}
// Copy a single supporting card with the same date and topic context.
function shareDevotionalSection(section, text) {
  if (!activeDevotional) return showToast(`There is no ${section.toLowerCase()} to share`);
  return copyShareText(`${devotionalShareHeader()}\n\n**${section}:**\n${text || ""}`, section);
}
// Read all text in the devotional, including bullets, the passage, prayer, and reflection.
function readAllText() {
  if (!("speechSynthesis" in window)) return showToast("Audio reading is not available in this browser");
  if (!activeDevotional) return showToast("There is no devotional for this date");
  const fullText = [activeDevotional.passageReference, activeDevotional.passageText, activeDevotional.title, ...activeDevotional.blocks.flatMap(block => block.type === "bullets" || block.type === "numbered" ? block.items : [block.text]), activeDevotional.prayer, activeDevotional.foodForThought?.text, activeDevotional.foodForThought?.reference, activeDevotional.dailyDeclaration].filter(Boolean).join(". ");
  window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(fullText); utterance.rate = 0.92; window.speechSynthesis.speak(utterance); showToast("Reading the full devotional aloud");
}
// Apply the saved theme and keep the settings pop-up's description and control current.
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("daily-fountain-theme", theme);
  const nextTheme = theme === "dark" ? "light" : "dark";
  document.getElementById("themeToggle").textContent = `Switch to ${nextTheme} theme`;
  document.getElementById("themeDescription").textContent = `${theme === "dark" ? "Dark" : "Light"} theme is active.`;
}
// Speak a selected short section, such as the prayer, using the browser's speech service.
function speakText(text) { if (!("speechSynthesis" in window)) return showToast("Audio reading is not available"); window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }
// Connect the date, version, theme, sharing, speech, and Bible reader controls.
document.getElementById("readingDate").addEventListener("change", event => render(event.target.value || localDateString()));
document.getElementById("versionSelect").addEventListener("change", event => {
  const version = event.target.value;
  localStorage.setItem("daily-fountain-version", version);
  document.getElementById("readerVersion").value = version;
  render(selectedDate);
  loadBible(version).then(() => render(selectedDate)).catch(() => {});
});
// Open and close settings without leaving the reading page.
document.getElementById("settingsOpen").addEventListener("click", () => document.getElementById("settingsDialog").showModal());
document.getElementById("settingsClose").addEventListener("click", () => document.getElementById("settingsDialog").close());
document.getElementById("settingsDialog").addEventListener("click", event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
// Offer the browser's native install prompt when it is available on this device.
let pendingInstallPrompt = null;
const installButton = document.getElementById("installApp");
const installHelp = document.getElementById("installHelp");
const isStandaloneApp = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
if (isStandaloneApp()) installHelp.textContent = "Daily Moriah is installed on this device.";
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault(); pendingInstallPrompt = event; installButton.hidden = false;
  installHelp.textContent = "Install Daily Moriah for an app-style view and easy access from your Home Screen.";
});
installButton.addEventListener("click", async () => {
  if (!pendingInstallPrompt) return showToast("Open your browser menu and choose Add to Home Screen.");
  pendingInstallPrompt.prompt();
  const choice = await pendingInstallPrompt.userChoice;
  if (choice.outcome === "accepted") installHelp.textContent = "Daily Moriah is being added to your device.";
  pendingInstallPrompt = null; installButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installButton.hidden = true; installHelp.textContent = "Daily Moriah is installed on this device.";
});
// Give iPhone and iPad users the Safari Home Screen steps when no native prompt exists.
const isAppleTouchDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (isAppleTouchDevice && !isStandaloneApp()) installHelp.textContent = "In Safari, tap Share, then choose Add to Home Screen to install Daily Moriah.";
document.getElementById("themeToggle").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
document.querySelectorAll('input[name="dailyVerseMode"]').forEach(input => {
  input.checked = input.value === dailyVerseMode;
  input.addEventListener("change", event => {
    dailyVerseMode = event.target.value;
    localStorage.setItem("daily-moriah-verse-mode", dailyVerseMode);
    render(selectedDate);
    showToast(dailyVerseMode === "psalms" ? "Daily verse set to Psalms" : "Daily verse set to the whole Bible");
  });
});
document.getElementById("dailyVerseShare").addEventListener("click", shareDailyVerse);
document.getElementById("appShare").addEventListener("click", shareAppLink);
document.getElementById("playAudio").addEventListener("click", readAllText);
document.getElementById("listenPrayer").addEventListener("click", () => { if (activeDevotional) speakText(activeDevotional.prayer); });
document.getElementById("stopAudio").addEventListener("click", () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); showToast("Audio stopped"); });
document.getElementById("bibleLink").addEventListener("click", () => openBiblePassage(document.getElementById("bibleLink").dataset.ref));
document.getElementById("closeBibleDialog").addEventListener("click", () => document.getElementById("bibleDialog").close());
document.getElementById("bibleDialog").addEventListener("click", event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
document.addEventListener("click", event => { const button = event.target.closest(".bible-ref"); if (button) openBiblePassage(button.dataset.ref); });
document.getElementById("readerBook").addEventListener("change", event => { const firstChapter = document.getElementById("readerChapter").options[0]?.value || "1"; renderBibleReader(`${event.target.value} ${firstChapter}`); });
document.getElementById("readerChapter").addEventListener("change", event => { renderBibleReader(`${document.getElementById("readerBook").value} ${event.target.value}`); });
document.getElementById("readerVersion").addEventListener("change", event => {
  const version = event.target.value;
  document.getElementById("versionSelect").value = version;
  localStorage.setItem("daily-fountain-version", version);
  render(selectedDate);
  loadBible(version).then(() => { render(selectedDate); renderBibleReader(activeBibleReference); }).catch(() => renderBibleReader(activeBibleReference));
});
// Restore app preferences, populate the version pickers, and begin loading the selected Bible.
const savedTheme = localStorage.getItem("daily-fountain-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"); applyTheme(savedTheme);
const savedBibleVersion = localStorage.getItem("daily-fountain-version");
document.getElementById("versionSelect").value = BIBLE_VERSIONS.includes(savedBibleVersion) ? savedBibleVersion : "WEB";
document.getElementById("readerVersion").value = document.getElementById("versionSelect").value;
// Keep the visible copyright year current without requiring a yearly HTML edit.
document.getElementById("copyrightYear").textContent = String(new Date().getFullYear());
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register(new URL("service-worker.js", document.baseURI)).then(registration => registration.update()).catch(() => {}));
selectedDate = localDateString();
loadDatabase();
loadBible(document.getElementById("versionSelect").value).catch(() => {});
