"use strict";

(() => {
  const projectUrl = "https://xcuozgeyusftvcpbebig.supabase.co";
  const publishableKey = "sb_publishable_iVipIx6D5ES-ZOvDSxEaTg_o0oc_Aep";

  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    console.error("Supabase JS did not load. Check the network connection and CDN access.");
    return;
  }

  window.BloonsSupabase = Object.freeze({
    client: window.supabase.createClient(projectUrl, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  });
})();
