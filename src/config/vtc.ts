// Centralized VTC default configuration loaded from environment variables.
// Runtime overrides can be managed via Supabase `app_settings` (`vtc_config`).
export const DEFAULT_TMP_VTC_ID: string =
  import.meta.env.VITE_TMP_VTC_ID || import.meta.env.VITE_VTC_ID || '';

// Kept for backwards compatibility with any direct imports
export const VTC_ID: string = DEFAULT_TMP_VTC_ID;

export const DEFAULT_TLMP_VTC_ID: string =
  import.meta.env.VITE_TLMP_VTC_ID || import.meta.env.VITE_VTC_ID || '';

export const TLMP_API_BASE_URL: string = (
  import.meta.env.VITE_TLMP_API_URL || 'https://api.trucklinemp.com'
).replace(/\/+$/, '');

export const TLMP_API_KEY: string = import.meta.env.VITE_TLMP_API_KEY || '';
