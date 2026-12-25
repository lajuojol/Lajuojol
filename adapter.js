// Menghubungkan aplikasi Laju ke Supabase
(() => {
  const sb = supabase.createClient(LAJU_CONFIG.url, LAJU_CONFIG.key);
  let refresh = () => {};
  const ok = r => { if (r.error) throw r.error; return r.data; };
  async function uid() {
    let { session } = ok(await sb.auth.getSession());
    if (!session) session = ok(await sb.auth.signInAnonymously()).session;
    const p = document.createElement("p");
    p.className = "mute";
    p.textContent = "ID akun (untuk daftar pengemudi): " + session.user.id;
    document.getElementById("akun").append(p);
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
      setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    } }) })
  };
  window.claude = { use: async name => name === "db" ? { collection: () => orders } : { id: uid } };
})();
