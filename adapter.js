// Menghubungkan aplikasi Laju ke Supabase
(() => {
  const sb = supabase.createClient(LAJU_CONFIG.url, LAJU_CONFIG.key);
  let refresh = () => {};
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const FIELDS = ["nama", "wa", "plat"];
  function login() {
    return new Promise(done => {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;inset:0;z-index:2000;background:var(--bg);overflow:auto;padding:48px 20px";
      box.innerHTML = '<div class="card" style="max-width:400px;margin:auto"><h2>Masuk ke Laju</h2><input type="email" placeholder="Email" aria-label="Email" autocomplete="email"><input type="password" placeholder="Kata sandi (minimal 6 huruf)" aria-label="Kata sandi" autocomplete="current-password"><button class="go">Masuk</button><button style="margin-top:8px">Daftar akun baru</button><p class="mute" role="status"></p></div>';
      const [email, pass] = box.querySelectorAll("input"), [masuk, daftar] = box.querySelectorAll("button"), info = box.querySelector("p");
      const go = async register => {
        const data = { email: email.value.trim(), password: pass.value };
        if (!data.email || data.password.length < 6) { info.textContent = "Isi email dan kata sandi minimal 6 huruf."; return; }
        masuk.disabled = daftar.disabled = true; info.textContent = "Memproses…";
        try {
          const r = ok(await (register ? sb.auth.signUp(data) : sb.auth.signInWithPassword(data)));
          if (r.session) { box.remove(); done(r.session); return; }
          info.textContent = "Cek email kamu untuk konfirmasi, lalu tekan Masuk.";
        } catch (e) {
          info.textContent = register ? "Gagal daftar. Email mungkin sudah terpakai." : "Gagal masuk. Periksa email, kata sandi, dan internet.";
        }
        masuk.disabled = daftar.disabled = false;
      };
      masuk.onclick = () => go(false);
      daftar.onclick = () => go(true);
      document.body.append(box);
    });
  }
  async function uid() {
    let { session } = ok(await sb.auth.getSession());
    if (session && session.user.is_anonymous) { await sb.auth.signOut(); session = null; }
    if (!session) session = await login();
    const saved = session.user.user_metadata || {};
    for (const id of FIELDS) {
      const input = document.getElementById(id);
      if (saved[id] !== undefined) { input.value = saved[id]; input.dispatchEvent(new Event("input")); }
      input.addEventListener("change", () => sb.auth.updateUser({ data: { [id]: input.value } }));
    }
    const p = document.createElement("p"), out = document.createElement("button");
    p.className = "mute";
    p.textContent = session.user.email + " · ID akun (untuk daftar pengemudi): " + session.user.id;
    out.textContent = "Keluar";
    out.onclick = async () => {
      await sb.auth.signOut();
      try { FIELDS.forEach(id => localStorage.removeItem("ojol-" + id)); } catch (e) {}
      location.reload();
    };
    document.getElementById("akun").append(p, out);
    return session.user.id;
  }
  const orders = {
    async add(row) { ok(await sb.from("orders").insert(row)); refresh(); },
    doc: id => ({
      async get() {
        const row = ok(await sb.from("orders").select("*").eq("id", id).maybeSingle());
        return { data: () => row || {} };
      },
      async update(patch) {
        const rows = ok(await sb.from("orders").update(patch).eq("id", id).select());
        if (!rows.length) throw new Error("Tidak berubah");
        refresh();
      }
    }),
    orderBy: () => ({ limit: n => ({ onSnapshot(next, fail) {
      let last = "";
      refresh = async () => {
        try {
          const rows = ok(await sb.from("orders").select("*").order("at", { ascending: false }).limit(n));
          const now = JSON.stringify(rows);
          if (now === last) return;
          last = now;
          next({ docs: rows.map(r => ({ id: r.id, data: () => r })) });
        } catch (e) { last = ""; fail(e); }
      };
      refresh();
      setInterval(() => { if (!document.hidden || window.Notification?.permission === "granted") refresh(); }, 5000);
    } }) })
  };
  const pins = {};
  window.lajuPin = async id => pins[id] || (pins[id] = ok(await sb.from("pins").select("pin").eq("order_id", id).maybeSingle())?.pin);
  window.lajuOnline = async (la, lo) => ok(await sb.rpc("set_location", { la, lo }));
  window.claude = { use: async name => name === "db" ? { collection: () => orders } : { id: uid } };
})();
