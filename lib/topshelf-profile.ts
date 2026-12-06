import { supabase } from './supabase';

export const TOPSHELF_AVATARS = {
  iris: '#623ea5', ocean: '#155e75', moss: '#326044', sunset: '#993f24',
} as const;

export type TopShelfProfile = { username: string; avatar: keyof typeof TOPSHELF_AVATARS; photo: string | null };

export async function getTopShelfProfile(userId: string): Promise<TopShelfProfile | null> {
  if (!supabase) throw new Error('Profile unavailable');
  const { data, error } = await supabase.from('topshelf_chat_profiles').select('username,avatar,photo').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data as TopShelfProfile | null;
}

export async function saveTopShelfProfile(userId: string, profile: TopShelfProfile) {
  if (!supabase) throw new Error('Profile unavailable');
  const { error } = await supabase.from('topshelf_chat_profiles').upsert({ ...profile, user_id: userId });
  if (error) throw error;
}
