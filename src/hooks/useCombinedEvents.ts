import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useVtcConfig } from '@/hooks/useVtcConfig';
import {
  useTruckersMP,
  mapTruckersMPEvent,
} from '@/hooks/useTruckersMP';
import { useTrucklineMP } from '@/hooks/useTrucklineMP';
import { UnifiedEvent } from '@/types/events';

interface CombinedEventsResult {
  vtcEvents: UnifiedEvent[];
  networkEvents: UnifiedEvent[];
  allEvents: UnifiedEvent[];
  errors: Partial<Record<'internal' | 'truckersmp' | 'trucklinemp', string>>;
}

function normalizeSupabaseTime(raw?: string | null): string {
  if (!raw) return new Date().toISOString();
  return raw.replace(' ', 'T');
}

export function useCombinedEventsQuery() {
  const { user } = useAuth();
  const { config } = useVtcConfig();
  const { getEvents: getTmpAttending, getVTCEvents: getTmpVtcEvents } = useTruckersMP();
  const { getVTCEvents: getTlmpVtcEvents, getAttendingEvents: getTlmpAttending } = useTrucklineMP();

  return useQuery<CombinedEventsResult>({
    queryKey: [
      'combinedEvents',
      user?.id || 'anon',
      config.truckersmp.enabled,
      config.truckersmp.vtcId,
      config.trucklinemp.enabled,
      config.trucklinemp.vtcId,
      config.trucklinemp.apiBaseUrl,
    ],
    queryFn: async () => {
      const errors: CombinedEventsResult['errors'] = {};

      const tmpEnabled = config.truckersmp.enabled && Boolean(config.truckersmp.vtcId.trim());
      const tlmpEnabled = config.trucklinemp.enabled && Boolean(config.trucklinemp.vtcId.trim());

      const [
        internalRes,
        participantsRes,
        tmpHostedRes,
        tmpAttendingRes,
        tlmpHostedRes,
        tlmpAttendingRes,
      ] = await Promise.allSettled([
        supabase.from('vtc_events').select('*').order('start_time', { ascending: true }),
        supabase.from('event_participants').select('event_id, user_id'),
        tmpEnabled ? getTmpVtcEvents(config.truckersmp.vtcId) : Promise.resolve([]),
        tmpEnabled ? getTmpAttending(config.truckersmp.vtcId) : Promise.resolve([]),
        tlmpEnabled
          ? getTlmpVtcEvents(config.trucklinemp.vtcId, config.trucklinemp.apiBaseUrl)
          : Promise.resolve([]),
        tlmpEnabled
          ? getTlmpAttending(config.trucklinemp.vtcId, config.trucklinemp.apiBaseUrl)
          : Promise.resolve([]),
      ]);

      // Build participant counts & user participation lookup for internal VTC events
      const countByEvent = new Map<string, number>();
      const userJoined = new Set<string>();
      if (participantsRes.status === 'fulfilled' && !participantsRes.value.error) {
        for (const row of participantsRes.value.data || []) {
          countByEvent.set(row.event_id, (countByEvent.get(row.event_id) || 0) + 1);
          if (user?.id && row.user_id === user.id) {
            userJoined.add(row.event_id);
          }
        }
      }

      const internalEvents: UnifiedEvent[] = [];
      if (internalRes.status === 'fulfilled' && !internalRes.value.error) {
        for (const row of internalRes.value.data || []) {
          internalEvents.push({
            id: row.id,
            platform: 'internal',
            scope: 'vtc_hosted',
            title: row.title,
            description: row.description,
            eventType: row.event_type,
            game: row.game,
            departureCity: row.departure_city,
            departureLocation: row.departure_location,
            arrivalCity: row.arrival_city,
            arrivalLocation: row.arrival_location,
            startTime: normalizeSupabaseTime(row.start_time),
            meetupTime: row.meetup_time ? normalizeSupabaseTime(row.meetup_time) : null,
            serverName: row.server_name,
            bannerUrl: row.banner_url,
            externalUrl: row.route_url,
            participantCount: countByEvent.get(row.id) || 0,
            maxParticipants: row.max_participants,
            isParticipating: userJoined.has(row.id),
            status: (row.status as UnifiedEvent['status']) || 'upcoming',
            createdAt: row.created_at,
          });
        }
      } else {
        errors.internal = 'Failed to load internal VTC events';
      }

      const tmpHosted: UnifiedEvent[] = [];
      if (tmpHostedRes.status === 'fulfilled') {
        for (const ev of tmpHostedRes.value) {
          tmpHosted.push(mapTruckersMPEvent(ev, 'vtc_hosted'));
        }
      } else {
        errors.truckersmp = 'Failed to fetch TruckersMP VTC events';
      }

      const tmpAttending: UnifiedEvent[] = [];
      if (tmpAttendingRes.status === 'fulfilled') {
        for (const ev of tmpAttendingRes.value) {
          tmpAttending.push(mapTruckersMPEvent(ev, 'vtc_attending'));
        }
      } else {
        errors.truckersmp = 'Failed to fetch TruckersMP attending events';
      }

      const tlmpHosted: UnifiedEvent[] =
        tlmpHostedRes.status === 'fulfilled' ? tlmpHostedRes.value : [];
      if (tlmpHostedRes.status === 'rejected') {
        errors.trucklinemp = 'Failed to fetch TrucklineMP VTC events';
      }

      const tlmpAttending: UnifiedEvent[] =
        tlmpAttendingRes.status === 'fulfilled' ? tlmpAttendingRes.value : [];

      const byStartAsc = (a: UnifiedEvent, b: UnifiedEvent) =>
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime();

      const vtcEvents = [...internalEvents, ...tmpHosted, ...tlmpHosted].sort(byStartAsc);
      const networkEvents = [...tmpAttending, ...tlmpAttending].sort(byStartAsc);
      const allEvents = [...vtcEvents, ...networkEvents].sort(byStartAsc);

      return {
        vtcEvents,
        networkEvents,
        allEvents,
        errors,
      };
    },
    staleTime: 60_000,
  });
}
