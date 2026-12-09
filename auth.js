// LINK-Match (LINK-Care Osun) - login gate (Supabase Auth, no extra libraries)
// Uses the shared dqsentinel-pilot Supabase project. Accounts are created by the
// admin in Supabase (Authentication > Users); there is no public sign-up.
(function () {
  const SUPABASE_URL = "https://xzwjhbepttecghwvoogz.supabase.co";
  const SUPABASE_KEY = "sb_publishable_eVkgrZ3ZM5XqWx-uLfR0rg_fluTH8Gi"; // public key
  const STORE = "linkmatch_session";

  // hide the page until we know the user is signed in
  const hide = document.createElement("style");
  hide.id = "lm-hide";
  hide.textContent = "body>*:not(#lm-login){visibility:hidden}";
  document.documentElement.appendChild(hide);

  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
  function save(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch {} }
  function clear() { try { localStorage.removeItem(STORE); } catch {} }

  async function auth(path, body, token) {
    const r = await fetch(SUPABASE_URL + "/auth/v1/" + path, {
      method: "POST",
      headers: Object.assign({ "apikey": SUPABASE_KEY, "content-type": "application/json" },
                             token ? { "authorization": "Bearer " + token } : {}),
      body: JSON.stringify(body || {})
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error_description || data.msg || data.message || "Sign-in failed");
    return data;
  }
  function keep(d) {
    const s = { access_token: d.access_token, refresh_token: d.refresh_token,
                expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
                email: d.user && d.user.email };
    save(s); return s;
  }

  async function session() {
    let s = load();
    if (!s) return null;
    if (s.expires_at - 60 > Date.now() / 1000) return s;
    try { return keep(await auth("token?grant_type=refresh_token", { refresh_token: s.refresh_token })); }
    catch { clear(); return null; }
  }

  function unlock(s) {
    const h = document.getElementById("lm-hide"); if (h) h.remove();
    const box = document.getElementById("lm-login"); if (box) box.remove();
    const head = document.querySelector("header");
    if (head && !document.getElementById("lm-user")) {
      const u = document.createElement("div");
      u.id = "lm-user";
      u.style.cssText = "margin-top:8px;font-size:13px;opacity:.95";
      u.innerHTML = 'Signed in as <b></b> · <a href="#" style="color:#fff;font-weight:600">Sign out</a>';
      u.querySelector("b").textContent = s.email || "";
      u.querySelector("a").onclick = async (e) => {
        e.preventDefault();
        try { await auth("logout", {}, s.access_token); } catch {}
        clear(); location.reload();
      };
      head.appendChild(u);
    }
    document.dispatchEvent(new Event("lm-ready"));
  }

  function showLogin(msg) {
    if (document.getElementById("lm-login")) return;
    const d = document.createElement("div");
    d.id = "lm-login";
    d.style.cssText = "position:fixed;inset:0;background:#f6f8fa;display:flex;align-items:center;justify-content:center;z-index:9999;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;padding:16px";
    d.innerHTML = `
      <form style="background:#fff;border:1px solid #dde3e8;border-radius:10px;padding:24px;width:100%;max-width:360px">
        <div style="background:#0f6e5a;color:#fff;margin:-24px -24px 18px;padding:16px 24px;border-radius:10px 10px 0 0">
          <div style="font-size:19px;font-weight:700">LINK-Match</div>
          <div style="font-size:12px;opacity:.9;margin-top:3px">LINK-Care Osun · patient record linkage</div>
        </div>
        <label style="font-size:12px;color:#5d6b77">Email</label>
        <input name="email" type="email" required autocomplete="username" style="width:100%;font-size:15px;padding:8px;margin:4px 0 12px;border:1px solid #dde3e8;border-radius:6px;box-sizing:border-box">
        <label style="font-size:12px;color:#5d6b77">Password</label>
        <input name="password" type="password" required autocomplete="current-password" style="width:100%;font-size:15px;padding:8px;margin:4px 0 16px;border:1px solid #dde3e8;border-radius:6px;box-sizing:border-box">
        <button type="submit" style="width:100%;font-size:15px;padding:10px;border:0;border-radius:6px;background:#0f6e5a;color:#fff;cursor:pointer">Sign in</button>
        <div class="m" style="color:#c0392b;font-size:13px;margin-top:10px;min-height:18px"></div>
        <div style="font-size:11px;color:#5d6b77;margin-top:6px;line-height:1.4">Access is by invitation. Contact the project team at the Institute of Public Health, OAU, Ile-Ife.</div>
      </form>`;
    document.body.appendChild(d);
    const f = d.querySelector("form"), m = d.querySelector(".m");
    if (msg) m.textContent = msg;
    f.onsubmit = async (e) => {
      e.preventDefault(); m.textContent = "Signing in…";
      try {
        const s = keep(await auth("token?grant_type=password",
                       { email: f.email.value.trim(), password: f.password.value }));
        unlock(s);
      } catch (err) { m.textContent = err.message === "Invalid login credentials" ? "Wrong email or password." : err.message; }
    };
  }

  // used by pages to prove the user is signed in
  window.lmAuth = { url: SUPABASE_URL, key: SUPABASE_KEY, email: () => (load() || {}).email || "", token: async () => { const s = await session(); return s && s.access_token; },
                       signOut: () => { clear(); location.reload(); } };

  async function start() {
    const s = await session();
    if (s) unlock(s); else showLogin();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
