// Connect the static browser app directly to Supabase Auth and PostgREST.
(() => {
  // Read only the public project settings injected by the static config file.
  const config = window.DAILY_MORIAH_CONFIG || {};
  const projectUrl = String(config.supabaseUrl || "").replace(/\/+$/, "");
  const publishableKey = String(config.publishableKey || "");
  const sessionStorageKey = "daily-moriah-supabase-session";

  // Report whether the browser has the public settings needed to reach Supabase.
  function isConfigured() { return Boolean(projectUrl && publishableKey && !publishableKey.includes("YOUR_")); }
  // Read a locally persisted Supabase Auth session without exposing it to the public page UI.
  function readSession() {
    try { return JSON.parse(localStorage.getItem(sessionStorageKey) || "null"); }
    catch { return null; }
  }
  // Persist refreshed tokens so an admin can stay signed in across page reloads.
  function writeSession(session) { localStorage.setItem(sessionStorageKey, JSON.stringify(session)); }
  // Remove tokens after sign-out, failed refresh, or an account without admin access.
  function clearSession() { localStorage.removeItem(sessionStorageKey); }
  // Decode Supabase's JSON response and turn provider errors into clear UI messages.
  async function decodeResponse(response) {
    const body = await response.text();
    let result;
    try { result = body ? JSON.parse(body) : null; }
    catch { result = { message: body }; }
    if (!response.ok) throw new Error(result?.msg || result?.message || result?.error_description || result?.error || `Supabase request failed (${response.status}).`);
    return result;
  }
  // Send a request with the publishable key and, for admins, their own RLS-scoped access token.
  async function request(resource, options = {}, accessToken = "") {
    if (!isConfigured()) throw new Error("Add the Supabase project URL and publishable key in supabase-config.js.");
    const headers = { apikey: publishableKey, ...options.headers };
    headers.Authorization = `Bearer ${accessToken || publishableKey}`;
    return decodeResponse(await fetch(`${projectUrl}${resource}`, { ...options, headers }));
  }
  // Refresh a Supabase access token before it expires and save its rotated refresh token.
  async function getFreshSession() {
    let session = readSession();
    if (!session) throw new Error("Sign in with an approved admin account.");
    if ((session.expiresAt || 0) - Date.now() < 60_000) {
      try {
        const updated = await request("/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: session.refreshToken }) });
        session = { accessToken: updated.access_token, refreshToken: updated.refresh_token, userId: updated.user.id, email: updated.user.email, expiresAt: (updated.expires_at || Date.now() / 1000 + updated.expires_in) * 1000 };
        writeSession(session);
      } catch (error) { clearSession(); throw error; }
    }
    return session;
  }
  // Query the allow-list with the signed-in user's own token; database RLS confirms membership.
  async function userIsAdmin(userId, accessToken) {
    const query = new URLSearchParams({ select: "user_id", user_id: `eq.${userId}`, limit: "1" });
    const rows = await request(`/rest/v1/admin_users?${query}`, {}, accessToken);
    return Array.isArray(rows) && rows.some(row => row.user_id === userId);
  }
  // Convert database rows into the camelCase record format already used by the app.
  function fromDatabase(row) {
    return { id: row.reading_date, date: row.reading_date, title: row.title, passageReference: row.passage_reference, passageVersion: row.passage_version, passageText: row.passage_text, blocks: row.blocks || [], localPassages: row.local_passages || [], prayer: row.prayer, foodForThought: row.food_for_thought || {}, dailyDeclaration: row.daily_declaration || "" };
  }
  // Convert an admin form record into the public.devotionals table shape.
  function toDatabase(item) {
    return { reading_date: item.date, title: item.title.trim(), passage_reference: item.passageReference.trim(), passage_version: item.passageVersion || "WEB", passage_text: item.passageText, blocks: item.blocks || [], local_passages: item.localPassages || [], prayer: item.prayer, food_for_thought: item.foodForThought || {}, daily_declaration: item.dailyDeclaration || "" };
  }
  // Load public readings and fallback verses directly from the Supabase REST API.
  async function loadReadings() {
    const [rows, verses] = await Promise.all([
      request("/rest/v1/devotionals?select=*&order=reading_date.asc"),
      request("/rest/v1/daily_verses?select=reference,text&order=reference.asc")
    ]);
    return { devotionals: rows.map(fromDatabase), dailyVerses: verses };
  }
  // Sign in, then discard the session unless its account appears on the admin allow-list.
  async function signIn(email, password) {
    const data = await request("/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), password }) });
    const session = { accessToken: data.access_token, refreshToken: data.refresh_token, userId: data.user.id, email: data.user.email, expiresAt: (data.expires_at || Date.now() / 1000 + data.expires_in) * 1000 };
    if (!(await userIsAdmin(session.userId, session.accessToken))) {
      clearSession();
      try { await request("/auth/v1/logout", { method: "POST" }, session.accessToken); } catch { /* The rejected account has no stored browser session. */ }
      throw new Error("This account is not approved to manage readings.");
    }
    writeSession(session);
    return { authenticated: true, email: session.email };
  }
  // Validate the saved session with Supabase Auth and the admin allow-list.
  async function checkSession() {
    if (!isConfigured()) return { configured: false, authenticated: false };
    if (!readSession()) return { configured: true, authenticated: false };
    try {
      const session = await getFreshSession();
      const user = await request("/auth/v1/user", {}, session.accessToken);
      const authenticated = user?.id === session.userId && await userIsAdmin(user.id, session.accessToken);
      if (!authenticated) clearSession();
      return { configured: true, authenticated, email: authenticated ? user.email : "" };
    } catch { clearSession(); return { configured: true, authenticated: false }; }
  }
  // Revoke the current Auth session where possible and always clear browser storage.
  async function signOut() {
    const session = readSession();
    try { if (session) await request("/auth/v1/logout", { method: "POST" }, session.accessToken); }
    finally { clearSession(); }
  }
  // Check the expected record shape before sending an insert or update to Postgres.
  function validateReading(item) {
    const blockTypes = ["paragraph", "heading", "bullets", "numbered"];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || "") || Number.isNaN(Date.parse(`${item.date}T00:00:00Z`))) return "Choose a valid devotional date.";
    if (!item.title?.trim() || !item.passageReference?.trim() || !item.passageText?.trim()) return "Title, Bible passage reference, and passage text are required.";
    if (!Array.isArray(item.blocks) || item.blocks.some(block => !blockTypes.includes(block.type) || (["bullets", "numbered"].includes(block.type) ? !Array.isArray(block.items) : !block.text?.trim()))) return "Check the devotional text blocks.";
    if (!item.prayer?.trim() || !item.foodForThought?.text?.trim() || !item.foodForThought?.reference?.trim()) return "Prayer and food-for-thought verse are required.";
    if (!item.dailyDeclaration?.trim()) return "A daily declaration is required.";
    return "";
  }
  // Save one devotional with the admin token; RLS is the final permission check.
  async function saveReading(item) {
    const problem = validateReading(item);
    if (problem) throw new Error(problem);
    const session = await getFreshSession();
    if (!(await userIsAdmin(session.userId, session.accessToken))) { clearSession(); throw new Error("This account is not approved to manage readings."); }
    const query = new URLSearchParams({ on_conflict: "reading_date" });
    const rows = await request(`/rest/v1/devotionals?${query}`, { method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(toDatabase(item)) }, session.accessToken);
    return { saved: true, item: fromDatabase(rows[0]) };
  }
  // Delete the requested date with the admin token; Postgres RLS enforces the admin rule.
  async function deleteReading(date) {
    const session = await getFreshSession();
    const query = new URLSearchParams({ reading_date: `eq.${date}`, select: "reading_date" });
    const rows = await request(`/rest/v1/devotionals?${query}`, { method: "DELETE", headers: { Prefer: "return=representation" } }, session.accessToken);
    if (!rows.length) throw new Error("No devotional exists for that date.");
    return { deleted: true };
  }

  // Expose only the app operations needed by its public and admin pages.
  window.dailyMoriahSupabase = { isConfigured, loadReadings, signIn, checkSession, signOut, saveReading, deleteReading };
})();
