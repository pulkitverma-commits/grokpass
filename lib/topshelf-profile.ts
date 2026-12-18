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

// Resize and re-encode so the account never stores the original file or its metadata.
export async function profilePhoto(file: File) {
  if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('invalid');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('unavailable');
    const side = Math.min(image.width, image.height);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 192, 192);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192);
    const photo = canvas.toDataURL('image/jpeg', 0.8);
    if (photo.length > 65_000) throw new Error('too_large');
    return photo;
  } finally { image.close(); }
}
