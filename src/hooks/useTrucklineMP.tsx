import { useState, useCallback } from 'react';
import { exists, mkdir, writeFile } from '@tauri-apps/plugin-fs';
import { appLocalDataDir, join } from '@tauri-apps/api/path';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isTauri } from '@/lib/tauri';
import { TLMP_API_BASE_URL, TLMP_API_KEY } from '@/config/vtc';
import { supabase } from '@/integrations/supabase/client';
import { EventScope, UnifiedEvent, UnifiedServer } from '@/types/events';

/**
 * Centralized TrucklineMP REST endpoints.
 * Extend `vtcAttendingEvents` or `servers` with your endpoint URLs whenever ready.
 */
export const TLMP_ENDPOINTS = {
  userProfile: (handleOrId: string, baseUrl = TLMP_API_BASE_URL) =>
    `${baseUrl.replace(/\/+$/, '')}/users/${encodeURIComponent(handleOrId.trim())}`,
  vtcEvents: (vtcId: string, baseUrl = TLMP_API_BASE_URL) =>
    `${baseUrl.replace(/\/+$/, '')}/vtcs/${encodeURIComponent(vtcId.trim())}/events`,
  vtcAttendingEvents: null as null | ((vtcId: string, baseUrl?: string) => string),
  servers: null as null | ((baseUrl?: string) => string),
};

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (TLMP_API_KEY) {
    headers.Authorization = `Bearer ${TLMP_API_KEY}`;
  }
  return headers;
}

async function httpGetJson(url: string): Promise<any> {
  const fetcher = isTauri() ? tauriFetch : fetch;
  const response = await fetcher(url, {
    method: 'GET',
    headers: buildHeaders(),
  });
  if (response.status === 404) {
    return { __notFound: true };
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

function normalizeUtcIso(raw?: string | null): string {
  if (!raw) return new Date().toISOString();
  let formatted = String(raw).trim().replace(' ', 'T');
  if (formatted && !formatted.endsWith('Z') && !formatted.includes('+')) {
    formatted += 'Z';
  }
  return formatted;
}

function unwrapArray(payload: any): any[] {
  if (!payload || payload.__notFound) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.events)) return payload.events;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.response)) return payload.response;
  if (Array.isArray(payload.items)) return payload.items;
  if (payload.data && Array.isArray(payload.data.events)) return payload.data.events;
  if (payload.data && Array.isArray(payload.data.items)) return payload.data.items;
  return [];
}

function extractAvatarUrl(payload: any): string | null {
  if (!payload || payload.__notFound) return null;
  const candidate =
    payload.user ??
    payload.data?.user ??
    payload.data ??
    payload.response ??
    payload;

  const url =
    candidate?.avatarUrl ??
    candidate?.avatar_url ??
    candidate?.avatar ??
    candidate?.profilePicture ??
    candidate?.profile_picture ??
    candidate?.image ??
    null;

  return typeof url === 'string' && url.trim() ? url.trim() : null;
}

export function mapTrucklineEvent(raw: any, scope: EventScope = 'vtc_hosted'): UnifiedEvent {
  const rawId = String(raw?.id ?? raw?._id ?? raw?.slug ?? Math.random().toString(36).slice(2));
  const startTime = normalizeUtcIso(
    raw?.startAt ?? raw?.start_at ?? raw?.startTime ?? raw?.start_time ?? raw?.startsAt ?? raw?.date
  );
  const meetupRaw =
    raw?.meetupAt ?? raw?.meetup_at ?? raw?.meetupTime ?? raw?.meetup_time ?? null;

  const departureCity =
    typeof raw?.departure === 'string'
      ? raw.departure
      : raw?.departure?.city ?? raw?.departureCity ?? raw?.departure_city ?? raw?.origin?.city ?? 'TBA';

  const arrivalCity =
    typeof raw?.arrive === 'string'
      ? raw.arrive
      : typeof raw?.arrival === 'string'
        ? raw.arrival
        : raw?.arrive?.city ??
          raw?.arrival?.city ??
          raw?.destination?.city ??
          raw?.arrivalCity ??
          raw?.arrival_city ??
          'TBA';

  const externalUrl =
    raw?.externalUrl ??
    raw?.url ??
    (raw?.slug
      ? `https://trucklinemp.com/events/${raw.slug}`
      : raw?.id
        ? `https://trucklinemp.com/events/${raw.id}`
        : null);

  const normalizedUrl =
    typeof externalUrl === 'string' && externalUrl.startsWith('/')
      ? `https://trucklinemp.com${externalUrl}`
      : externalUrl;

  const participantCount = Number(
    raw?.attendances?.confirmed ??
      raw?.attendeesCount ??
      raw?.attendees_count ??
      raw?.participantCount ??
      raw?.participants_count ??
      (Array.isArray(raw?.attendees) ? raw.attendees.length : 0)
  ) || 0;

  return {
    id: scope === 'vtc_hosted' ? `tlmp-vtc-${rawId}` : `tlmp-${rawId}`,
    externalId: rawId,
    platform: 'trucklinemp',
    scope,
    title: raw?.name ?? raw?.title ?? 'Unknown Event',
    description: raw?.description ?? null,
    eventType: raw?.eventType ?? raw?.event_type?.key ?? raw?.event_type ?? raw?.type ?? 'convoy',
    game: raw?.game ?? 'ETS2',
    departureCity,
    departureLocation: raw?.departure?.location ?? raw?.departureLocation ?? raw?.departure_location ?? null,
    arrivalCity,
    arrivalLocation: raw?.arrive?.location ?? raw?.arrival?.location ?? raw?.arrivalLocation ?? raw?.arrival_location ?? null,
    startTime,
    meetupTime: meetupRaw ? normalizeUtcIso(meetupRaw) : null,
    serverName: raw?.server?.name ?? raw?.serverName ?? raw?.server_name ?? (typeof raw?.server === 'string' ? raw.server : null),
    bannerUrl: raw?.banner ?? raw?.bannerUrl ?? raw?.banner_url ?? raw?.coverImage ?? null,
    externalUrl: normalizedUrl,
    participantCount,
    unsureCount: Number(raw?.attendances?.unsure ?? 0) || 0,
    maxParticipants: raw?.maxParticipants ?? raw?.max_participants ?? null,
    isParticipating: false,
    featured: Boolean(raw?.featured),
    hostVtcName: raw?.vtc?.name ?? raw?.vtcName ?? null,
    status: new Date(startTime) > new Date() ? 'upcoming' : 'completed',
    createdAt: raw?.createdAt || raw?.created_at ? normalizeUtcIso(raw.createdAt ?? raw.created_at) : undefined,
  };
}

export function mapTrucklineServer(raw: any): UnifiedServer {
  const rawId = String(raw?.id ?? raw?._id ?? raw?.name ?? Math.random().toString(36).slice(2));
  return {
    id: `tlmp-${rawId}`,
    platform: 'trucklinemp',
    name: raw?.name ?? 'TrucklineMP Server',
    shortname: raw?.shortname ?? raw?.shortName ?? raw?.name,
    game: raw?.game ?? 'ETS2',
    online: Boolean(raw?.online ?? true),
    players: Number(raw?.players ?? raw?.playerCount ?? 0) || 0,
    maxPlayers: Number(raw?.maxPlayers ?? raw?.maxplayers ?? raw?.capacity ?? 0) || 0,
    queue: Number(raw?.queue ?? 0) || 0,
    speedlimiter: Boolean(raw?.speedlimiter ?? raw?.speedLimiter),
    collisions: typeof raw?.collisions === 'boolean' ? raw.collisions : undefined,
    promods: typeof raw?.promods === 'boolean' ? raw.promods : undefined,
    isEventServer: Boolean(raw?.event ?? raw?.isEvent),
  };
}

export function useTrucklineMP() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetch avatar from `https://api.trucklinemp.com/users/{handleOrId}`
   * and sync `avatar_url` to Supabase `profiles` + local Tauri disk cache.
   */
  const fetchPlayerAvatar = useCallback(
    async (handleOrId: string, userId?: string, baseUrl = TLMP_API_BASE_URL): Promise<string | null> => {
      const cleaned = handleOrId.trim();
      if (!cleaned) return null;

      try {
        const data = await httpGetJson(TLMP_ENDPOINTS.userProfile(cleaned, baseUrl));
        const avatarUrl = extractAvatarUrl(data);
        if (!avatarUrl) return null;

        if (userId) {
          const { error: dbError } = await supabase
            .from('profiles')
            .update({ avatar_url: avatarUrl })
            .eq('user_id', userId);
          if (dbError) {
            console.error('[TLMP] Failed to sync avatar to Supabase:', dbError);
          }
        }

        if (isTauri()) {
          try {
            const dir = await appLocalDataDir();
            const cacheDir = await join(dir, 'avatars');
            const safeName = cleaned.replace(/[^a-zA-Z0-9_-]/g, '_');
            const filePath = await join(cacheDir, `tlmp_${safeName}.png`);

            if (!(await exists(cacheDir))) {
              await mkdir(cacheDir, { recursive: true });
            }

            const response = await tauriFetch(avatarUrl, { method: 'GET' });
            if (response.ok) {
              const buffer = await response.arrayBuffer();
              await writeFile(filePath, new Uint8Array(buffer));
            }
          } catch (cacheErr) {
            console.error('[TLMP] Error caching avatar locally:', cacheErr);
          }
        }

        return avatarUrl;
      } catch (err) {
        console.error('[TLMP] Error fetching user avatar:', err);
        return null;
      }
    },
    []
  );

  /**
   * Fetch VTC events from `https://api.trucklinemp.com/vtcs/{id}/events`.
   */
  const getVTCEvents = useCallback(
    async (vtcId: string, baseUrl = TLMP_API_BASE_URL): Promise<UnifiedEvent[]> => {
      const cleanedVtcId = (vtcId || '').trim();
      if (!cleanedVtcId) return [];

      setLoading(true);
      setError(null);
      try {
        const data = await httpGetJson(TLMP_ENDPOINTS.vtcEvents(cleanedVtcId, baseUrl));
        return unwrapArray(data)
          .map((item) => mapTrucklineEvent(item, 'vtc_hosted'))
          .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
      } catch (err) {
        console.error('[TLMP] Error fetching VTC events:', err);
        setError('Failed to fetch TrucklineMP VTC events');
        return [];
      } finally {
        setLoading(false);
      }
    },
    []
  );

  /**
   * Optional slot for TrucklineMP attending events if you configure `TLMP_ENDPOINTS.vtcAttendingEvents`.
   */
  const getAttendingEvents = useCallback(
    async (vtcId: string, baseUrl = TLMP_API_BASE_URL): Promise<UnifiedEvent[]> => {
      const cleanedVtcId = (vtcId || '').trim();
      if (!cleanedVtcId || !TLMP_ENDPOINTS.vtcAttendingEvents) return [];

      try {
        const data = await httpGetJson(TLMP_ENDPOINTS.vtcAttendingEvents(cleanedVtcId, baseUrl));
        return unwrapArray(data)
          .map((item) => mapTrucklineEvent(item, 'vtc_attending'))
          .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
      } catch (err) {
        console.error('[TLMP] Error fetching attending events:', err);
        return [];
      }
    },
    []
  );

  /**
   * Optional slot for TrucklineMP servers if you configure `TLMP_ENDPOINTS.servers`.
   */
  const getServers = useCallback(async (baseUrl = TLMP_API_BASE_URL): Promise<UnifiedServer[]> => {
    if (!TLMP_ENDPOINTS.servers) return [];
    try {
      const data = await httpGetJson(TLMP_ENDPOINTS.servers(baseUrl));
      return unwrapArray(data).map(mapTrucklineServer);
    } catch (err) {
      console.error('[TLMP] Error fetching servers:', err);
      return [];
    }
  }, []);

  return {
    loading,
    error,
    fetchPlayerAvatar,
    getVTCEvents,
    getAttendingEvents,
    getServers,
  };
}
