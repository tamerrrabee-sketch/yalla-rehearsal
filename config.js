// Public settings for the Yalla app.
// The Supabase "anon / publishable" key is designed to be public: the database is protected by
// row-level security rules (see supabase/schema.sql). Never put the service_role key here.
window.YALLA_CONFIG = {
  supabaseUrl: 'https://mvpwzobxuijvntcgvdru.supabase.co',
  supabaseAnonKey: 'sb_publishable_jYXsKNik5N_M6EfZRfoTkA_794nZs5u',
  // Cloudflare Turnstile site key (public). The secret key lives only in Supabase → Authentication → Attack Protection.
  turnstileSiteKey: '0x4AAAAAAGsXkvPRHnj8fS_v',
  // Public address that shared plan links and QR codes open (must be public HTTPS, ending in /). Owner: confirm this
  // is the canonical app address for both the website and the native app before release.
  shareOrigin: 'https://tamerrrabee-sketch.github.io/yalla-app/'
};
