// Menghubungkan aplikasi Laju ke Supabase
(() => {
  const sb = supabase.createClient(LAJU_CONFIG.url, LAJU_CONFIG.key);
  let refresh = () => {};
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const FIELDS = ["nama", "wa", "plat"];
  function login(pesan) {
    return new Promise(done => {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;inset:0;z-index:2000;background:var(--bg);overflow:auto;padding:48px 20px";
      box.innerHTML = '<div class="card" style="max-width:400px;margin:auto"><h2>Masuk ke Laju</h2><select hidden aria-label="Daftar sebagai" style="width:100%;padding:13px;margin:4px 0;border-radius:14px;font:inherit;background:var(--card);color:var(--ink)"><option value="penumpang">Daftar sebagai Penumpang</option><option value="motor">Daftar sebagai Driver Motor</option><option value="mobil">Daftar sebagai Driver Mobil</option></select><input type="email" placeholder="Email" aria-label="Email" autocomplete="email"><input type="password" placeholder="Kata sandi (minimal 6 huruf)" aria-label="Kata sandi" autocomplete="current-password"><div hidden><input data-f="nama" placeholder="Nama lengkap" aria-label="Nama lengkap" maxlength="40"><input data-f="wa" placeholder="Nomor HP / WhatsApp" aria-label="Nomor HP" inputmode="tel" maxlength="16"><input data-f="plat" hidden placeholder="Plat nomor kendaraan" aria-label="Plat nomor" maxlength="12"></div><button class="go">Masuk</button><button style="margin-top:8px">Daftar akun baru</button><p class="mute" role="status"></p></div>';
      const [email, pass] = box.querySelectorAll("input"), [masuk, daftar] = box.querySelectorAll("button"), info = box.querySelector("p");
      const jenisBox = box.querySelector("select"), isian = box.querySelector("[data-f]").parentNode, f = k => box.querySelector('[data-f="' + k + '"]');
      jenisBox.onchange = () => { f("plat").hidden = jenisBox.value === "penumpang"; };
      const go = async register => {
        const data = { email: email.value.trim(), password: pass.value };
        if (!data.email || data.password.length < 6) { info.textContent = "Isi email dan kata sandi minimal 6 huruf."; return; }
        const profil = { daftar: jenisBox.value, nama: f("nama").value.trim(), wa: f("wa").value.trim(), plat: jenisBox.value === "penumpang" ? "" : f("plat").value.trim().toUpperCase() };
        if (register && (!profil.nama || !/^\+?[0-9]{9,15}$/.test(profil.wa) || (profil.daftar !== "penumpang" && !profil.plat))) {
          info.textContent = "Isi nama, nomor HP (angka saja), dan plat nomor untuk driver."; return;
        }
        masuk.disabled = daftar.disabled = true; info.textContent = "Memproses…";
        try {
          const r = ok(await (register ? sb.auth.signUp({ ...data, options: { data: profil } }) : sb.auth.signInWithPassword(data)));
          if (r.session) { box.remove(); done(r.session); return; }
          info.textContent = "Cek email kamu untuk konfirmasi, lalu tekan Masuk.";
        } catch (e) {
          info.textContent = register ? "Gagal daftar. Email mungkin sudah terpakai." : "Gagal masuk. Periksa email, kata sandi, dan internet.";
        }
        masuk.disabled = daftar.disabled = false;
      };
      masuk.onclick = () => go(false);
      daftar.onclick = () => {
        if (isian.hidden) { isian.hidden = jenisBox.hidden = false; masuk.hidden = true; daftar.textContent = "Kirim pendaftaran"; info.textContent = "Isi email, kata sandi, dan data diri."; return; }
        go(true);
      };
      const kembali = document.createElement("button");
      kembali.textContent = "Sudah punya akun? Masuk";
      kembali.style.marginTop = "8px";
      kembali.onclick = () => { isian.hidden = jenisBox.hidden = true; masuk.hidden = false; daftar.textContent = "Daftar akun baru"; info.textContent = ""; };
      daftar.after(kembali);
      const nanti = document.createElement("button");
      nanti.textContent = "Nanti saja";
      nanti.style.marginTop = "8px";
      nanti.onclick = () => { box.remove(); done(null); };
      kembali.after(nanti);
      document.body.append(box);
      if (pesan) { daftar.onclick(); jenisBox.value = "penumpang"; jenisBox.hidden = true; f("plat").hidden = true; box.querySelector("h2").textContent = "Daftar akun penumpang"; }
    });
  }
  async function uid() {
    let { session } = ok(await sb.auth.getSession());
    if (session && session.user.is_anonymous) { await sb.auth.signOut(); session = null; }
    if (!session) { tamu(); return ""; }
    return siapkan(session);
  }
  function tamu() {
    document.getElementById("role").hidden = true;
    document.getElementById("plat").hidden = true;
    try { localStorage.removeItem("laju-mode"); } catch (e) {}
    const b = document.createElement("button");
    b.id = "masukTamu"; b.className = "go"; b.textContent = "Masuk / Daftar";
    b.onclick = async () => { if (await login()) location.reload(); };
    document.getElementById("akun").append(b);
  }
  // dipanggil saat tamu menekan Pesan
  window.lajuMasuk = async () => {
    const session = await login(true);
    if (!session) return "";
    document.getElementById("masukTamu")?.remove();
    const id = await siapkan(session);
    refresh();
    return id;
  };
  // notifikasi FCM, hanya aktif di aplikasi Android
  async function daftarPush() {
    const P = window.Capacitor?.Plugins?.PushNotifications;
    if (!P) return;
    try {
      await P.createChannel({ id: "pesanan", name: "Pesanan", importance: 5, vibration: true });
      await P.addListener("registration", t => sb.rpc("simpan_token", { t: t.value }).then(() => {}));
      if ((await P.requestPermissions()).receive === "granted") await P.register();
    } catch (e) { console.error(e); }
  }
  async function siapkan(session) {
    daftarPush();
    const saved = session.user.user_metadata || {};
    for (const id of FIELDS) {
      const input = document.getElementById(id);
      if (saved[id] !== undefined) { input.value = saved[id]; input.dispatchEvent(new Event("input")); }
      input.addEventListener("change", () => sb.auth.updateUser({ data: { [id]: input.value } }));
    }
    const resmi = (await sb.from("drivers").select("name,wa,plate").eq("uid", session.user.id).maybeSingle()).data;
    if (resmi) {
      for (const [id, val] of [["nama", resmi.name], ["wa", resmi.wa], ["plat", resmi.plate]]) {
        const input = document.getElementById(id);
        input.value = val || "";
        input.readOnly = true;
        input.style.opacity = "0.6";
        input.dispatchEvent(new Event("input"));
      }
      const kunci = document.createElement("p");
      kunci.textContent = "🔒 Data driver terverifikasi admin. Hubungi admin untuk mengubah.";
      document.getElementById("akun").append(kunci);
    }
    const jenis = saved.daftar;
    const role = document.getElementById("role");
    if (jenis === "penumpang") { role.hidden = true; document.getElementById("plat").hidden = true; }
    if (jenis === "motor" || jenis === "mobil") {
      for (const id of FIELDS) {
        const input = document.getElementById(id);
        if (saved[id]) { input.readOnly = true; input.style.opacity = "0.6"; }
      }
      const info = document.createElement("p");
      info.textContent = "Terdaftar sebagai Driver " + (jenis === "motor" ? "Motor" : "Mobil");
      document.getElementById("akun").append(info);
      let mode = null;
      try { mode = localStorage.getItem("laju-mode"); } catch (e) {}
      if (mode === null) role.click();
    }
    const p = document.createElement("p"), out = document.createElement("button");
    p.className = "mute";
    p.textContent = session.user.email + " · ID akun (untuk daftar pengemudi): " + session.user.id;
    out.textContent = "Keluar";
    out.onclick = async () => {
      await sb.auth.signOut();
      try { FIELDS.forEach(id => localStorage.removeItem("ojol-" + id)); localStorage.removeItem("laju-mode"); } catch (e) {}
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
      let last = "", gagal = 0;
      refresh = async () => {
        try {
          const masukSudah = (await sb.auth.getSession()).data.session;
          const rows = !masukSudah ? [] : ok(await sb.from("orders").select("*").order("at", { ascending: false }).limit(n));
          const now = JSON.stringify(rows);
          gagal = 0;
          if (now === last) return;
          last = now;
          next({ docs: rows.map(r => ({ id: r.id, data: () => r })) });
        } catch (e) { if (++gagal >= 3) { last = ""; fail(e); } }
      };
      refresh();
      setInterval(() => { if (!document.hidden || window.Notification?.permission === "granted") refresh(); }, 5000);
    } }) })
  };
  const pins = {};
  window.lajuPin = async id => pins[id] || (pins[id] = ok(await sb.from("pins").select("pin").eq("order_id", id).maybeSingle())?.pin);
  window.lajuOnline = async (la, lo) => ok(await sb.rpc("set_location", { la, lo }));
  window.lajuSaldo = async () => {
    const { data: { session } } = await sb.auth.getSession();
    const d = ok(await sb.from("drivers").select("saldo").eq("uid", session.user.id).maybeSingle());
    const log = ok(await sb.from("saldo_log").select("amount,note,created").order("created", { ascending: false }).limit(20));
    return { peran: "D", saldo: d ? d.saldo : 0, log, email: session.user.email };
  };
  window.lajuDompet = async () => {
    const { data: { session } } = await sb.auth.getSession();
    const d = ok(await sb.from("wallets").select("saldo").eq("uid", session.user.id).maybeSingle());
    const log = ok(await sb.from("wallet_log").select("amount,note,created").order("created", { ascending: false }).limit(20));
    return { peran: "P", saldo: d ? d.saldo : 0, log, email: session.user.email };
  };
  window.claude = { use: async name => name === "db" ? { collection: () => orders } : { id: uid } };
})();
