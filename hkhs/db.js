/* ============================================================
   港討 資料庫層（Supabase）
   config.js 沒填金鑰時 DB.ready = false，app.js 自動退回
   展示模式（假資料）。介面程式完全共用。
   ============================================================ */

const DB = (() => {
  const cfg = window.KGSH_CONFIG || {};
  const ready = !!(cfg.url && cfg.anonKey && window.supabase);
  if (cfg.url && !window.supabase) {
    console.warn("港討：supabase-js 載入失敗，退回展示模式");
  }
  const client = ready ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;

  // 每台裝置一個隨機代號（按讚／檢舉去重、發文冷卻用）。
  // 純亂數，與任何個人資訊無關，不會洩漏匿名者身分。
  let deviceId = localStorage.getItem("kgsh-device");
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem("kgsh-device", deviceId);
  }

  function likedSet() {
    try { return new Set(JSON.parse(localStorage.getItem("kgsh-likes")) || []); }
    catch { return new Set(); }
  }

  // ---------- 自己發過的貼文（靜默隱藏用） ----------
  //
  // 洗版被偵測到的貼文會被隱藏，但發文的人仍然看得到自己那幾篇——因為它們
  // 存在這台裝置的瀏覽器裡，首頁載入時再補回去。
  //
  // 為什麼要這樣：站上那位一直在測試審查的人，發完會回頭確認貼文還在不在，
  // 不在就原封不動再發一次（2026/10/04 的紀錄裡，同一批十篇在 13 分鐘後
  // 一字不差地重來）。讓他看得到自己的貼文，他就不會重試、不會換寫法、
  // 也不會知道自己被擋了——他花的力氣完全沒有產出，而且察覺不到。
  //
  // 只存在他自己的瀏覽器裡，伺服器不經手，別人看不到。
  const MINE_KEY = "kgsh-mine";
  const MINE_TTL_MS = 3 * 86400e3;   // 放三天就夠，太久會讓舊貼文一直卡在首頁
  const MINE_MAX = 50;

  // ---------- 影子模式（伺服器端 lib/site-mode.js） ----------
  // 開著的時候，伺服器收下發文與留言但不寫資料庫，回一筆假資料；這些內容
  // 只存在這台裝置的瀏覽器裡。編號 >= 1e12 的都是這種，不能拿去問伺服器。
  // 恢復時把 PURGE_SHADOW 改成 true 再部署，大家瀏覽器裡殘留的影子內容會清掉。
  const PURGE_SHADOW = false;
  const SHADOW_ID_MIN = 1e12;
  const SHADOW_TTL_MS = 14 * 86400e3;
  const isShadowId = (id) => Number(id) >= SHADOW_ID_MIN;
  const SC_KEY = "kgsh-shadow-comments";

  function readShadowComments() {
    if (PURGE_SHADOW) return {};
    try {
      const now = Date.now();
      const all = JSON.parse(localStorage.getItem(SC_KEY)) || {};
      for (const k of Object.keys(all)) all[k] = all[k].filter((c) => c && now - c.at < SHADOW_TTL_MS);
      return all;
    } catch { return {}; }
  }
  function rememberShadowComment(postId, row) {
    try {
      const all = readShadowComments();
      (all[postId] ||= []).push({ at: Date.now(), row });
      localStorage.setItem(SC_KEY, JSON.stringify(all));
    } catch { /* 存不進去就算了 */ }
  }
  // 把這台裝置上的影子留言補回對應的貼文
  function mergeShadowComments(rows) {
    const all = readShadowComments();
    if (!Object.keys(all).length) return rows;
    return rows.map((r) => (all[r.id]?.length
      ? { ...r, comments: [...(r.comments || []), ...all[r.id].map((c) => c.row)] }
      : r));
  }

  function readMine() {
    try {
      const now = Date.now();
      return (JSON.parse(localStorage.getItem(MINE_KEY)) || [])
        .filter((r) => {
          if (!r || !r.post) return false;
          if (isShadowId(r.post.id)) return !PURGE_SHADOW && now - r.at < SHADOW_TTL_MS;
          return now - r.at < MINE_TTL_MS;
        });
    } catch { return []; }
  }

  function rememberMine(postRow) {
    try {
      const list = readMine().filter((r) => r.post.id !== postRow.id);
      list.unshift({ at: Date.now(), post: postRow });
      localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, MINE_MAX)));
    } catch { /* 無痕模式之類的存不進去，就算了，不影響發文 */ }
  }

  // 把自己發過、但這次沒從資料庫載回來的那幾篇補進列表
  function mergeMine(rows) {
    const have = new Set(rows.map((r) => r.id));
    const extra = readMine().map((r) => r.post).filter((p) => !have.has(p.id));
    if (!extra.length) return rows;
    return [...rows, ...extra].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );
  }

  // ---------- DB 列 → 前端物件 ----------
  function mapComment(c) {
    return {
      id: c.id, anon: [c.anon_emoji, c.anon_name], text: c.body,
      time: Date.parse(c.created_at), reports: c.report_count, hidden: c.hidden,
    };
  }
  function mapPost(row, liked) {
    return {
      id: row.id, board: row.board, anon: [row.anon_emoji, row.anon_name],
      title: row.title, text: row.body, time: Date.parse(row.created_at),
      likes: row.likes, liked: liked.has(row.id),
      pinned: row.pinned, hidden: row.hidden, reports: row.report_count,
      comments: (row.comments || [])
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
        .map(mapComment),
    };
  }

  const FETCH_SIZE = 200;
  let hasMore = false;

  async function must(query) {
    const { error } = await query;
    if (error) throw error;
  }

  async function rpc(name, args) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data;
  }

  async function loadPosts(offset = 0) {
    const { data, error } = await client
      .from("posts")
      .select("*, comments(*)")
      .order("created_at", { ascending: false })
      .range(offset, offset + FETCH_SIZE - 1);
    if (error) throw error;
    hasMore = data.length === FETCH_SIZE;
    const liked = likedSet();
    // 第一頁才補自己的貼文，不然往下翻時每一頁都會重複出現
    const rows = mergeShadowComments(offset === 0 ? mergeMine(data) : data);
    return rows.map((r) => mapPost(r, liked));
  }

  // 單篇讀取：從 /p/123 或 #post/123 進站時，那篇可能不在第一頁的貼文裡
  // （首頁只載入最新一批），沒有這個的話舊貼文的分享連結會開出空白
  async function loadPost(id) {
    const { data, error } = await client
      .from("posts")
      .select("*, comments(*)")
      .eq("id", id)
      .limit(1);
    if (error) throw error;
    // 讀不到時再看看是不是自己發過的（被隱藏的貼文資料庫不會回給匿名者）
    const row = data[0] || readMine().map((r) => r.post).find((p) => String(p.id) === String(id));
    return row ? mapPost(mergeShadowComments([row])[0], likedSet()) : null;
  }

  // 全站搜尋：標題、內文、留言（中文用子字串比對即可，不需斷詞）
  async function searchPosts(kw) {
    const safe = kw.replace(/[%_,().]/g, " ").trim();
    if (!safe) return [];
    const [byText, byComment] = await Promise.all([
      client.from("posts").select("*, comments(*)")
        .or(`title.ilike.%${safe}%,body.ilike.%${safe}%`).limit(100),
      client.from("comments").select("post_id").ilike("body", `%${safe}%`).limit(100),
    ]);
    if (byText.error) throw byText.error;
    const found = byText.data || [];
    const ids = new Set(found.map((r) => r.id));
    const extraIds = [...new Set((byComment.data || []).map((c) => c.post_id))]
      .filter((id) => !ids.has(id));
    let extra = [];
    if (extraIds.length) {
      const res = await client.from("posts").select("*, comments(*)").in("id", extraIds);
      extra = res.data || [];
    }
    const liked = likedSet();
    return [...found, ...extra].map((r) => mapPost(r, liked));
  }

  return {
    ready,
    get hasMore() { return hasMore; },

    // ---------- 版主登入 ----------
    isMod: async () => ready && !!(await client.auth.getSession()).data.session,
    // 給需要後端驗身分的管理功能用（例如社群同步狀態，那些表前端讀不到）
    sessionToken: async () => ready ? (await client.auth.getSession()).data.session?.access_token : null,
    signIn: (email, password) => client.auth.signInWithPassword({ email, password }),
    signOut: () => client.auth.signOut(),

    // ---------- 讀取 ----------
    loadBoards: async () => {
      const { data, error } = await client.from("boards").select("*").order("sort");
      if (error) throw error;
      return data.map((b) => ({ id: b.id, name: b.name, emoji: b.emoji, color: b.color, desc: b.descr }));
    },
    loadAbout: async () => {
      const { data, error } = await client.from("about_sections").select("*").order("id");
      if (error) throw error;
      return data.map((s) => ({ id: s.id, emoji: s.emoji, title: s.title, text: s.body }));
    },
    loadPosts,
    loadPost,
    searchPosts,

    // ---------- 匿名寫入（走資料庫函式，規則在伺服器端） ----------
    // 發文走伺服器的審查端點，不直接寫資料庫（資料庫已收回匿名者的發文權限）。
    // 被審查擋下時丟出帶 blocked 資訊的錯誤，讓畫面告訴使用者原因並保留他打的字。
    createPost: async ({ board, title, text, anon }) => {
      // 直接寫入 Supabase（重建版不再經過伺服器端點；發文規則由資料庫 RLS 把關）
      const { data, error } = await client
        .from("posts")
        .insert({ board, title, body: text, anon_emoji: anon[0], anon_name: anon[1] })
        .select("*")
        .single();
      if (error) throw new Error(error.message || "連線失敗");
      rememberMine({ ...data, comments: [] });
      return mapPost({ ...data, comments: [] }, likedSet());
    },
    // 留言跟發文一樣走伺服器的審查端點（資料庫已收回匿名者呼叫 add_comment 的權限）
    addComment: async (postId, text, anon) => {
      // 直接寫入 Supabase
      const { data, error } = await client
        .from("comments")
        .insert({ post_id: postId, body: text, anon_emoji: anon[0], anon_name: anon[1] })
        .select("*")
        .single();
      if (error) throw new Error(error.message || "連線失敗");
      return mapComment(data);
    },
    toggleLike: (postId) =>
      ready && !isShadowId(postId) ? rpc("toggle_like", { p_post: postId, p_device: deviceId }) : Promise.resolve(),
    report: async (type, id) => {
      if (isShadowId(id)) return { count: 0, hidden: false };   // 影子內容不在資料庫裡
      const rows = await rpc("report_target", { p_type: type, p_id: id, p_device: deviceId });
      return { count: rows[0].report_count, hidden: rows[0].hidden };
    },

    // ---------- 版主操作（需登入，RLS 驗證） ----------
    updatePost: (id, patch) =>
      ready ? must(client.from("posts").update(patch).eq("id", id)) : Promise.resolve(),
    deletePost: (id) =>
      ready ? must(client.from("posts").delete().eq("id", id)) : Promise.resolve(),
    updateComment: (id, patch) =>
      ready ? must(client.from("comments").update(patch).eq("id", id)) : Promise.resolve(),
    deleteComment: (id) =>
      ready ? must(client.from("comments").delete().eq("id", id)) : Promise.resolve(),
    upsertBoard: (b, sort) =>
      ready ? must(client.from("boards").upsert({
        id: b.id, name: b.name, emoji: b.emoji, color: b.color, descr: b.desc,
        ...(sort != null ? { sort } : {}),
      })) : Promise.resolve(),
    deleteBoard: async (id, moveTo) => {
      if (!ready) return;
      await must(client.from("posts").update({ board: moveTo }).eq("board", id));
      await must(client.from("boards").delete().eq("id", id));
    },
    saveAboutSection: (s) =>
      ready ? must(client.from("about_sections").upsert({
        id: s.id, emoji: s.emoji, title: s.title, body: s.text,
      })) : Promise.resolve(),

    // ---------- AI 審查（需登入） ----------
    // 待處理：AI 判斷不確定（review），或發文當下審查服務掛掉還沒補審（unreviewed）
    // 含已隱藏的：洗版偵測現在會把整批隱藏起來，如果這裡過濾掉 hidden，
    // 那些貼文就沒有任何地方看得到，也就無法複核與放行了
    loadModQueue: async () => {
      const { data, error } = await client.from("posts")
        .select("id, title, body, mod_status, hidden, created_at")
        .in("mod_status", ["review", "unreviewed"])
        // 還顯示在站上的排前面：那些才需要版主看。只照編號排的話，
        // 會被大量已隱藏的洗版文擠出 60 筆之外
        .order("hidden", { ascending: true })
        .order("id", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data;
    },
    // 版主模式首頁的提醒數字：只算還顯示在站上、沒人處理過的
    countModPending: async () => {
      const { count, error } = await client.from("posts")
        .select("id", { count: "exact", head: true })
        .in("mod_status", ["review", "unreviewed"])
        .eq("hidden", false);
      if (error) throw error;
      return count || 0;
    },
    loadModLog: async () => {
      const { data, error } = await client.from("moderation_log")
        .select("*").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },
    setModStatus: (id, patch) => must(client.from("posts").update(patch).eq("id", id)),

    // ---------- 管理後台（需登入） ----------
    loadDashboardStats: async () => {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const count = (q) => q.then(({ count, error }) => { if (error) throw error; return count || 0; });
      const [totalPosts, hiddenPosts, totalComments, hiddenComments, todayPosts, boardsRaw] = await Promise.all([
        count(client.from("posts").select("*", { count: "exact", head: true })),
        count(client.from("posts").select("*", { count: "exact", head: true }).eq("hidden", true)),
        count(client.from("comments").select("*", { count: "exact", head: true })),
        count(client.from("comments").select("*", { count: "exact", head: true }).eq("hidden", true)),
        count(client.from("posts").select("*", { count: "exact", head: true }).gte("created_at", todayStart.toISOString())),
        client.from("posts").select("board"),
      ]);
      if (boardsRaw.error) throw boardsRaw.error;
      const boardCounts = {};
      boardsRaw.data.forEach((r) => { boardCounts[r.board] = (boardCounts[r.board] || 0) + 1; });
      return { totalPosts, hiddenPosts, totalComments, hiddenComments, todayPosts, boardCounts };
    },

    // 檢舉佇列：只要曾被檢舉過（含未達門檻、正在觀察中的）都列出來，不是只列已隱藏的
    loadReportQueue: async () => {
      const [postsRes, commentsRes] = await Promise.all([
        client.from("posts").select("*").gt("report_count", 0).order("report_count", { ascending: false }),
        client.from("comments").select("*, posts(id, title, body)").gt("report_count", 0).order("report_count", { ascending: false }),
      ]);
      if (postsRes.error) throw postsRes.error;
      if (commentsRes.error) throw commentsRes.error;
      const liked = likedSet();
      return {
        posts: postsRes.data.map((r) => mapPost({ ...r, comments: [] }, liked)),
        comments: commentsRes.data.map((c) => ({ ...mapComment(c), postId: c.post_id, postTitle: c.posts?.title || c.posts?.body || "" })),
      };
    },
  };
})();
