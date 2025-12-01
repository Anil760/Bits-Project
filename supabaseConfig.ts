
// -----------------------------------------------------------------------------
// IMPORTANT: CONFIGURATION FILE
// -----------------------------------------------------------------------------

/**
 * Your Supabase project's unique URL.
 */
export const SUPABASE_URL = 'https://lfbeideiwfnnbtzgtall.supabase.co';

/**
 * Your Supabase project's anonymous public key.
 */
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxmYmVpZGVpd2ZubmJ0emd0YWxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjE4MzYxNzksImV4cCI6MjA3NzQxMjE3OX0.QEuiV47YbLU3l4pAVTCJKRIaFnMilwrrMot13qjJc8U';

/**
 * The URL for the Supabase Edge Function.
 * This function handles AI processing and Telegram notifications securely.
 */
export const SUPABASE_EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/dynamic-service`;
