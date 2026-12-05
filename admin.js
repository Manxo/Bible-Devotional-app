// Hold downloaded records and newly edited offline passages in the form state.
let entries = [];
let pendingLocalPassages = [];
let lastTextArea = null;
const form = document.getElementById("entryForm");
const blocksEditor = document.getElementById("blocksEditor");
const picker = document.getElementById("entryPicker");
const statusLine = document.getElementById("saveStatus");
const loginPanel = document.getElementById("adminLoginPanel");
const loginForm = document.getElementById("adminLoginForm");
const authStatus = document.getElementById("authStatus");

// Tell the admin whether a read or save action succeeded.
function setStatus(message, isError = false) { statusLine.textContent = message; statusLine.style.color = isError ? "#e98b8b" : "var(--accent)"; }
// Draw the list of local passages and let admins remove an attached text version.
function renderLocalPassages() {
  const list = document.getElementById("localPassageList"); list.replaceChildren();
  pendingLocalPassages.forEach((passage, index) => {
    const row = document.createElement("div"); row.className = "local-passage-row";
    const label = document.createElement("span"); label.textContent = `${passage.reference} · ${passage.version}`;
    const remove = document.createElement("button"); remove.type = "button"; remove.className = "remove-block"; remove.textContent = "Remove"; remove.setAttribute("aria-label", `Remove ${passage.reference} ${passage.version}`);
    remove.addEventListener("click", () => { pendingLocalPassages.splice(index, 1); renderLocalPassages(); });
    row.append(label, remove); list.appendChild(row);
  });
}
// Keep move controls enabled only when a block has a neighboring position.
function updateBlockOrderControls() {
  const cards = [...blocksEditor.querySelectorAll(".block-card")];
  cards.forEach((card, index) => {
    card.querySelector("[data-move='up']").disabled = index === 0;
    card.querySelector("[data-move='down']").disabled = index === cards.length - 1;
    card.setAttribute("aria-label", `${card.dataset.label} ${index + 1} of ${cards.length}`);
  });
}
// Move a whole paragraph, heading, or list while leaving its text and references intact.
function moveBlock(card, direction) {
  const neighbor = direction === "up" ? card.previousElementSibling : card.nextElementSibling;
  if (!neighbor) return;
  if (direction === "up") blocksEditor.insertBefore(card, neighbor);
  else blocksEditor.insertBefore(neighbor, card);
  updateBlockOrderControls();
  setStatus(`${card.dataset.label} moved ${direction}.`);
}
// Create one editable content block from its saved content and type.
function addBlock(type = "paragraph", value = "") {
  const card = document.createElement("section"); card.className = "block-card"; card.dataset.type = type;
  const label = { paragraph: "Paragraph", heading: "Heading", bullets: "Bullet list", numbered: "Numbered list" }[type];
  card.dataset.label = label;
  const header = document.createElement("div"); header.className = "block-card-head";
  header.innerHTML = `<span>${label}</span><div class="block-card-controls"><button type="button" class="move-block" data-move="up" aria-label="Move ${label.toLowerCase()} up" title="Move up">↑</button><button type="button" class="move-block" data-move="down" aria-label="Move ${label.toLowerCase()} down" title="Move down">↓</button><button type="button" class="remove-block" aria-label="Remove ${label.toLowerCase()}">Remove</button></div>`;
  header.querySelector("[data-move='up']").addEventListener("click", () => moveBlock(card, "up"));
  header.querySelector("[data-move='down']").addEventListener("click", () => moveBlock(card, "down"));
  header.querySelector(".remove-block").addEventListener("click", () => { card.remove(); updateBlockOrderControls(); });
  card.appendChild(header);
  if (type === "bullets" || type === "numbered") {
    const listItems = Array.isArray(value) ? value : String(value || "").split("\n").filter(Boolean);
    const area = document.createElement("textarea"); area.rows = Math.max(3, listItems.length); area.dataset.field = "items"; area.placeholder = "One list item per line"; area.value = listItems.join("\n"); card.appendChild(area);
  } else {
    const area = document.createElement("textarea"); area.rows = type === "heading" ? 2 : 4; area.dataset.field = "text"; area.placeholder = type === "heading" ? "Section heading" : "Write a paragraph"; area.value = typeof value === "string" ? value : ""; card.appendChild(area);
  }
  // Track the most recently selected paragraph or list item for citation insertion.
  card.querySelectorAll("textarea").forEach(area => area.addEventListener("focus", () => { lastTextArea = area; }));
  blocksEditor.appendChild(card);
  updateBlockOrderControls();
}
// Replace the selectable entry list with dates currently stored in Supabase.
function refreshPicker(selectedDate = "") {
  picker.innerHTML = '<option value="">Choose a date…</option>';
  [...entries].sort((a, b) => a.date.localeCompare(b.date)).forEach(entry => { const option = document.createElement("option"); option.value = entry.date; option.textContent = `${entry.date} — ${entry.title}`; picker.appendChild(option); });
  picker.value = selectedDate; document.getElementById("deleteEntry").disabled = !selectedDate;
}
// Fill the editor fields with a saved entry without altering its local passage links.
function loadEntry(entry) {
  form.reset(); blocksEditor.replaceChildren(); lastTextArea = null;
  if (!entry) { pendingLocalPassages = []; const today = new Date(); document.getElementById("entryDate").value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`; addBlock("paragraph"); renderLocalPassages(); refreshPicker(""); return; }
  document.getElementById("entryDate").value = entry.date; document.getElementById("entryTitle").value = entry.title;
  document.getElementById("passageReference").value = entry.passageReference; document.getElementById("passageText").value = entry.passageText;
  document.getElementById("prayer").value = entry.prayer; document.getElementById("thoughtText").value = entry.foodForThought?.text || ""; document.getElementById("thoughtReference").value = entry.foodForThought?.reference || "";
  document.getElementById("dailyDeclaration").value = entry.dailyDeclaration || "";
  (entry.blocks || []).forEach(block => addBlock(block.type, block.items || block.text));
  pendingLocalPassages = (entry.localPassages || []).map(item => ({ ...item })); renderLocalPassages(); refreshPicker(entry.date);
}
// Fetch the current Supabase records directly through the browser client.
async function loadEntries() {
  try { const data = await window.dailyMoriahSupabase.loadReadings(); entries = data.devotionals || []; refreshPicker(); loadEntry(null); }
  catch (error) { setStatus(`Could not load readings. ${error.message}`, true); loadEntry(null); }
}
// Show the editor only after Supabase confirms this browser has an approved admin session.
async function showAdminWorkspace() {
  loginPanel.hidden = true;
  document.getElementById("adminWorkspace").hidden = false;
  document.getElementById("adminLogout").hidden = false;
  await loadEntries();
}
// Read public Supabase configuration and admin session state before showing the sign-in form.
async function checkAdminSession() {
  document.getElementById("adminWorkspace").hidden = true;
  document.getElementById("adminLogout").hidden = true;
  loginPanel.hidden = false;
  authStatus.textContent = "Checking admin access…";
  try {
    const state = await window.dailyMoriahSupabase.checkSession();
    if (state.authenticated) return showAdminWorkspace();
    document.getElementById("loginHeading").textContent = "Admin sign in";
    document.getElementById("loginHelp").textContent = state.configured
      ? "Sign in with the admin email and password created in Supabase."
      : "Add the Supabase project URL and publishable key in supabase-config.js.";
    document.getElementById("adminLoginSubmit").disabled = !state.configured;
    authStatus.textContent = "";
  } catch (error) { authStatus.textContent = `${error.message} Check your connection and Supabase project settings.`; }
}
// Add a typed reference token that opens the complete bundled WEB text in the reader.
document.getElementById("addInlinePassage").addEventListener("click", () => {
  const reference = document.getElementById("inlineReference").value.trim();
  if (!lastTextArea || !["text", "items"].includes(lastTextArea.dataset.field)) return setStatus("Click inside a paragraph or list item before inserting a reference.", true);
  if (!reference) return setStatus("Enter a Bible passage reference.", true);
  const token = `[[${reference}]]`; const start = lastTextArea.selectionStart; const end = lastTextArea.selectionEnd;
  lastTextArea.setRangeText(token, start, end, "end");
  document.getElementById("inlineReference").value = "";
  setStatus(`Inserted [[${reference}]]. It will open from the complete offline WEB Bible.`);
});
// Collect form fields and ordered content blocks into the Supabase record format.
function collectEntry() {
  const blocks = [...blocksEditor.querySelectorAll(".block-card")].map(card => {
    const type = card.dataset.type;
    if (type === "bullets" || type === "numbered") return { type, items: card.querySelector("[data-field='items']").value.split("\n").map(item => item.trim()).filter(Boolean) };
    return { type, text: card.querySelector("[data-field='text']").value.trim() };
  }).filter(block => block.type === "bullets" || block.type === "numbered" ? block.items.length : block.text);
  return { date: document.getElementById("entryDate").value, title: document.getElementById("entryTitle").value.trim(), passageReference: document.getElementById("passageReference").value.trim(), passageVersion: "WEB", passageText: document.getElementById("passageText").value.trim(), blocks, localPassages: pendingLocalPassages, prayer: document.getElementById("prayer").value.trim(), foodForThought: { text: document.getElementById("thoughtText").value.trim(), reference: document.getElementById("thoughtReference").value.trim(), version: "WEB" }, dailyDeclaration: document.getElementById("dailyDeclaration").value.trim() };
}
// Wire content block buttons to add the matching editable block.
document.querySelectorAll(".add-block").forEach(button => button.addEventListener("click", () => addBlock(button.dataset.type)));
// Load a selected date into the form, or reset the page for a new entry.
picker.addEventListener("change", () => { const entry = entries.find(item => item.date === picker.value); loadEntry(entry || null); });
document.getElementById("newEntry").addEventListener("click", () => loadEntry(null)); document.getElementById("resetForm").addEventListener("click", () => loadEntry(null));
// Save new or edited content directly to Supabase; RLS checks the admin permission.
form.addEventListener("submit", async event => {
  event.preventDefault(); setStatus("Saving…");
  try { const result = await window.dailyMoriahSupabase.saveReading(collectEntry()); await loadEntries(); loadEntry(result.item); setStatus("Reading saved to Supabase."); }
  catch (error) { setStatus(error.message, true); }
});
// Delete the selected date only after a browser confirmation prompt.
document.getElementById("deleteEntry").addEventListener("click", async () => {
  const date = picker.value; if (!date || !confirm(`Delete the devotional for ${date}?`)) return;
  try { await window.dailyMoriahSupabase.deleteReading(date); await loadEntries(); setStatus("Reading deleted from Supabase."); }
  catch (error) { setStatus(error.message, true); }
});
// Sign in through Supabase Auth; the browser client checks admin membership before storing a session.
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  authStatus.textContent = "Signing in…";
  try {
    await window.dailyMoriahSupabase.signIn(document.getElementById("adminEmail").value, document.getElementById("adminPassword").value);
    document.getElementById("adminPassword").value = "";
    await showAdminWorkspace();
  } catch (error) { authStatus.textContent = error.message; }
});
// End the Supabase Auth session and return to the sign-in screen.
document.getElementById("adminLogout").addEventListener("click", async () => {
  try { await window.dailyMoriahSupabase.signOut(); }
  finally { await checkAdminSession(); }
});
// Restore a valid Supabase admin session when the admin page opens.
checkAdminSession();
