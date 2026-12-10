export type EventPlatform = 'internal' | 'truckersmp' | 'trucklinemp';
export type EventScope = 'vtc_hosted' | 'vtc_attending';

export interface UnifiedEvent {
  id: string;
  externalId?: string;
  platform: EventPlatform;
  scope: EventScope;
  title: string;
  description: string | null;
  eventType: string;
  game: string;
  departureCity: string;
  departureLocation: string | null;
  arrivalCity: string;
  arrivalLocation: string | null;
  startTime: string;
  meetupTime: string | null;
  serverName: string | null;
  bannerUrl: string | null;
  externalUrl: string | null;
  participantCount: number;
  unsureCount?: number;
  maxParticipants?: number | null;
  isParticipating?: boolean;
  featured?: boolean;
  hostVtcName?: string | null;
  status: 'upcoming' | 'live' | 'completed' | 'cancelled';
  createdAt?: string;
}

export interface UnifiedServer {
  id: string;
  platform: Exclude<EventPlatform, 'internal'>;
  name: string;
  shortname?: string;
  game: string;
  online: boolean;
  players: number;
  maxPlayers: number;
  queue: number;
  speedlimiter?: boolean;
  collisions?: boolean;
  promods?: boolean;
  isEventServer?: boolean;
}

export interface VtcPlatformConfig {
  truckersmp: {
    enabled: boolean;
    vtcId: string;
  };
  trucklinemp: {
    enabled: boolean;
    vtcId: string;
    apiBaseUrl: string;
  };
}
