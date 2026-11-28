// ⚙️ SAZLAMALAR. Cloudflare'de bul mánisler avtomat /api/config arqalı alınadı — hesh nárseni ózgertiw shárt emes.
export const CONFIG = {
  firebase: { databaseURL: "https://ludokingqr-default-rtdb.firebaseio.com" },
  BOT_USERNAME: "",
  APP_SHORT_NAME: "",
  AUTHOR: "@Qonarbaev_Darmenbay",
};

let loading = null;
export function loadConfig() {
  if (loading) return loading;
  loading = (async () => {
    if (location.protocol === 'file:') return CONFIG;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(new URL('api/config', location.origin + '/'), { signal: ctl.signal });
      clearTimeout(tm);
      if (r.ok) {
        const j = await r.json();
        if (j.databaseURL) CONFIG.firebase.databaseURL = j.databaseURL;
        if (j.botUsername) CONFIG.BOT_USERNAME = j.botUsername;
        if (j.appShortName != null) CONFIG.APP_SHORT_NAME = j.appShortName;
      }
    } catch {}
    return CONFIG;
  })();
  return loading;
}

export function inviteLink(rid) {
  return CONFIG.APP_SHORT_NAME
    ? `https://t.me/${CONFIG.BOT_USERNAME}/${CONFIG.APP_SHORT_NAME}?startapp=${rid}`
    : `https://t.me/${CONFIG.BOT_USERNAME}?start=r_${rid}`;
}
