"use client";

import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

export async function getCurrentAccessToken() {
  if (!isSupabaseConfigured) {
    return undefined;
  }

  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();

  return data.session?.access_token;
}

export async function getCurrentUserId() {
  if (!isSupabaseConfigured) {
    return undefined;
  }

  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getUser();

  return data.user?.id;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getCurrentAccessToken();

  return token ? { Authorization: `Bearer ${token}` } : {};
}

// A fresh document discards private account data retained in client component state.
export function hasPrivateLibraryIdentityChanged(previous: string | null | undefined, next: string | null) {
  return Boolean(previous) && previous !== next;
}
