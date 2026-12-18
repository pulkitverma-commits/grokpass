import { supabase } from './supabase';

export type CommunityProfile = {
  username: string;
  display_name: string;
  photo: string | null;
  find_by_email: boolean;
};

export type CommunityPerson = Pick<CommunityProfile, 'username' | 'display_name' | 'photo'> & { online?: boolean };

export type CommunityRoom = CommunityPerson & {
  room_id: string;
  incoming: boolean;
  membership: 'pending' | 'active' | null;
};

async function call<T>(method: string, parameters?: Record<string, unknown>) {
  if (!supabase) throw new Error('OnePeek is unavailable.');
  const { error, data } = await supabase.rpc(method, parameters);
  if (error?.code === '23505') throw new Error('That username is taken.');
  if (error) throw new Error('Community couldn’t finish the request. Try again.');
  return data as T;
}

export async function communityProfile() {
  const data = await call<CommunityProfile[]>('topshelf_community_profile');
  return data[0] ?? null;
}

export function saveCommunityProfile(profile: CommunityProfile) {
  return call('topshelf_community_set_profile', {
    p_username: profile.username,
    p_name: profile.display_name,
    p_photo: profile.photo,
    p_find_email: profile.find_by_email,
  });
}

export const communityPeople = (query: string) => call<CommunityPerson[]>('topshelf_community_people', { p_query: query });
export const communityRooms = () => call<CommunityRoom[]>('topshelf_community_rooms');
export const declineCommunityRoom = (roomId: string) => call('topshelf_community_decline', { p_room: roomId });
