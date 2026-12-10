import { useState, useCallback } from 'react';
import { exists, mkdir, writeFile } from '@tauri-apps/plugin-fs';
import { appLocalDataDir, join } from '@tauri-apps/api/path';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isTauri } from '@/lib/tauri';
import { DEFAULT_TMP_VTC_ID } from '@/config/vtc';
import { supabase } from '@/integrations/supabase/client';
import { EventScope, UnifiedEvent } from '@/types/events';

export const VTC_ID = DEFAULT_TMP_VTC_ID;

export interface TMPEvent {
  id: number;
  name: string;
  slug: string;
  game: string;
  event_type?: {
    key?: string;
    name?: string;
  };
  server?: {
    id: number;
    name: string;
  };
  language?: string;
  departure?: {
    location?: string;
    city?: string;
  };
  arrive?: {
    location?: string;
    city?: string;
  };
  startAt: string;
  meetupAt?: string;
  created_at?: string;
  url?: string;
  banner?: string;
  map?: string;
  description?: string;
  attendances?: {
    confirmed: number;
    unsure: number;
  };
  vtc?: {
    id: number;
    name: string;
  };
  user?: {
    id: number;
    username: string;
  };
  featured?: boolean;
}

function normalizeUtcIso(raw?: string): string {
  if (!raw) return new Date().toISOString();
  let formatted = raw.replace(' ', 'T');
  if (formatted && !formatted.endsWith('Z') && !formatted.includes('+')) {
    formatted += 'Z';
  }
  return formatted;
}

export function mapTruckersMPEvent(event: TMPEvent, scope: EventScope): UnifiedEvent {
  const startTime = normalizeUtcIso(event.startAt || (event as any).start_at);
  const meetupRaw = event.meetupAt || (event as any).meetup_at;
  const meetupTime = meetupRaw ? normalizeUtcIso(meetupRaw) : null;
  const externalUrl = event.url
    ? `https://truckersmp.com${event.url}`
    : event.slug
      ? `https://truckersmp.com/events/${event.slug}`
      : event.id
        ? `https://truckersmp.com/events/${event.id}`
        : null;

  return {
    id: scope === 'vtc_hosted' ? `tmp-vtc-${event.id}` : `tmp-${event.id}`,
    externalId: String(event.id),
    platform: 'truckersmp',
    scope,
    title: event.name || 'Unknown Event',
    description: event.description || null,
    eventType: event.event_type?.key || 'convoy',
    game: event.game || 'ETS2',
    departureCity: event.departure?.city || 'TBA',
    departureLocation: event.departure?.location || null,
    arrivalCity: event.arrive?.city || 'TBA',
    arrivalLocation: event.arrive?.location || null,
    startTime,
    meetupTime,
    serverName: event.server?.name || null,
    bannerUrl: event.banner || null,
    externalUrl,
    participantCount: event.attendances?.confirmed || 0,
    unsureCount: event.attendances?.unsure || 0,
    maxParticipants: null,
    isParticipating: false,
    featured: Boolean(event.featured),
    hostVtcName: event.vtc?.name || null,
    status: new Date(startTime) > new Date() ? 'upcoming' : 'completed',
    createdAt: event.created_at ? normalizeUtcIso(event.created_at) : undefined,
  };
}

async function httpGetJson(url: string): Promise<any> {
  const fetcher = isTauri() ? tauriFetch : fetch;
  const response = await fetcher(url, { method: 'GET' });
  if (response.status === 404) {
    return { __notFound: true };
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

export function useTruckersMP() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const extractData = (data: any) => {
    if (!data) return [];
    const raw = data.response !== undefined ? data.response : data;
    return Array.isArray(raw) ? raw : [];
  };

  // Get player avatar URL directly from TruckersMP (no CORS for images)
  const getPlayerAvatarUrl = useCallback((tmpId: string): string => {
    if (!tmpId || !/^\d+$/.test(tmpId)) {
      return '';
    }
    return `https://truckersmp.com/user/${tmpId}/avatar`;
  }, []);

  // Fetch player avatar only (no member/VTC metadata stored) and sync to Supabase profiles
  const fetchPlayerAvatar = useCallback(async (tmpId: string, userId?: string): Promise<string | null> => {
    if (!tmpId || !/^\d+$/.test(tmpId)) return null;

    try {
      const data = await httpGetJson(`https://api.truckersmp.com/v2/player/${tmpId}`);
      if (data?.__notFound) {
        console.warn(`[TMP] Player not found on TruckersMP (ID: ${tmpId})`);
        return null;
      }

      const extracted = data?.response || data;
      const avatarUrl = extracted?.avatar || null;
      if (!avatarUrl) return null;

      try {
        let query = supabase.from('profiles').update({ avatar_url: avatarUrl });
        if (userId) {
          query = query.eq('user_id', userId);
        } else {
          query = query.eq('tmp_id', tmpId);
        }
        const { error: dbError } = await query;
        if (dbError) {
          console.error('[TMP] Failed to sync avatar to Supabase:', dbError);
        }
      } catch (dbErr) {
        console.error('[TMP] Error updating Supabase profile avatar:', dbErr);
      }

      if (avatarUrl && isTauri()) {
        try {
          const dir = await appLocalDataDir();
          const cacheDir = await join(dir, 'avatars');
          const filePath = await join(cacheDir, `${tmpId}.png`);

          if (!(await exists(cacheDir))) {
            await mkdir(cacheDir, { recursive: true });
          }

          const response = await tauriFetch(avatarUrl, { method: 'GET' });
          if (response.ok) {
            const buffer = await response.arrayBuffer();
            await writeFile(filePath, new Uint8Array(buffer));
          }
        } catch (e) {
          console.error('[TMP] Error writing local cache:', e);
        }
      }

      return avatarUrl;
    } catch (err) {
      console.error('[TMP] Error fetching avatar:', err);
      return null;
    }
  }, []);

  // Fetch attending events for the given VTC ID
  const getEvents = useCallback(async (vtcIdOverride?: string): Promise<TMPEvent[]> => {
    const activeVtcId = (vtcIdOverride ?? DEFAULT_TMP_VTC_ID).trim();
    if (!activeVtcId) return [];

    setLoading(true);
    setError(null);
    try {
      const data = await httpGetJson(`https://api.truckersmp.com/v2/vtc/${activeVtcId}/events/attending`);
      if (data?.__notFound) return [];

      const rawEvents = extractData(data) || [];
      const twoMonthsAgo = new Date();
      twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);

      return rawEvents
        .map((e: any) => ({
          ...e,
          startAt: normalizeUtcIso(e.startAt || e.start_at),
          meetupAt: e.meetupAt || e.meetup_at ? normalizeUtcIso(e.meetupAt || e.meetup_at) : undefined,
        }))
        .filter((e: any) => new Date(e.startAt) >= twoMonthsAgo)
        .sort((a: any, b: any) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    } catch (err) {
      console.error('[TMP] Error fetching events:', err);
      setError('Failed to fetch events');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch VTC-hosted events for the given VTC ID
  const getVTCEvents = useCallback(async (vtcIdOverride?: string): Promise<TMPEvent[]> => {
    const activeVtcId = (vtcIdOverride ?? DEFAULT_TMP_VTC_ID).trim();
    if (!activeVtcId) return [];

    setLoading(true);
    setError(null);
    try {
      const json = await httpGetJson(`https://api.truckersmp.com/v2/vtc/${activeVtcId}/events`);
      if (json?.__notFound) return [];

      const rawEvents = Array.isArray(json?.response) ? json.response : [];
      return rawEvents.map((e: any) => ({
        ...e,
        startAt: normalizeUtcIso(e.startAt || e.start_at),
        meetupAt: e.meetupAt || e.meetup_at ? normalizeUtcIso(e.meetupAt || e.meetup_at) : undefined,
      }));
    } catch (err) {
      console.error('[TMP] Error fetching VTC events:', err);
      setError('Failed to fetch VTC events');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const isValidTMPId = useCallback((tmpId: string): boolean => {
    return /^\d+$/.test(tmpId);
  }, []);

  return {
    loading,
    error,
    getPlayerAvatarUrl,
    fetchPlayerAvatar,
    getEvents,
    getVTCEvents,
    isValidTMPId,
    vtcId: DEFAULT_TMP_VTC_ID,
  };
}
