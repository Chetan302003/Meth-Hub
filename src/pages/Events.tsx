import { useState } from 'react';
import { GlassCard } from '@/components/layout/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useCombinedEventsQuery } from '@/hooks/useCombinedEvents';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format, formatDistanceToNow, parseISO, isFuture } from 'date-fns';
import {
  Calendar,
  MapPin,
  Users,
  Clock,
  Truck,
  Globe,
  RefreshCw,
  Plus,
  ExternalLink,
  CheckCircle,
  HelpCircle,
  Server,
  Route,
  Flag,
  Edit,
  Trash2,
  UserPlus,
  UserMinus,
  BellRing,
  Send
} from 'lucide-react';
import { sendNativeNotification } from '@/lib/tauri';
import { EventPlatform, UnifiedEvent } from '@/types/events';

type PlatformFilter = 'all' | EventPlatform;

function PlatformBadge({ platform }: { platform: EventPlatform }) {
  if (platform === 'truckersmp') {
    return (
      <Badge variant="outline" className="bg-blue-500/20 text-blue-400 border-blue-500/40 gap-1">
        <Globe size={11} />
        TruckersMP
      </Badge>
    );
  }
  if (platform === 'trucklinemp') {
    return (
      <Badge variant="outline" className="bg-emerald-500/20 text-emerald-400 border-emerald-500/40 gap-1">
        <Globe size={11} />
        TrucklineMP
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="bg-primary/20 text-primary border-primary/40 gap-1">
      <Truck size={11} />
      VTC
    </Badge>
  );
}

export default function Events() {
  const { user, profile, isStaff } = useAuth();
  const queryClient = useQueryClient();

  const { data: eventsData, isLoading: loading, isFetching: fetchingEvents } = useCombinedEventsQuery();

  const vtcEvents = eventsData?.vtcEvents || [];
  const networkEvents = eventsData?.networkEvents || [];

  const [activeTab, setActiveTab] = useState('vtc');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingEvent, setEditingEvent] = useState<UnifiedEvent | null>(null);
  const [networkEventCount, setNetworkEventCount] = useState(10);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    event_type: 'convoy',
    game: 'ETS2',
    departure_city: '',
    departure_location: '',
    arrival_city: '',
    arrival_location: '',
    start_time: '',
    meetup_time: '',
    server_name: '',
    max_participants: '',
    banner_url: '',
    route_url: ''
  });

  const invalidateEvents = () => {
    queryClient.invalidateQueries({ queryKey: ['combinedEvents'] });
  };

  const handleCreateEvent = async () => {
    if (!formData.title || !formData.departure_city || !formData.arrival_city || !formData.start_time) {
      toast.error('Please fill in all required fields');
      return;
    }

    const eventData = {
      ...formData,
      max_participants: formData.max_participants ? parseInt(formData.max_participants) : null,
      created_by: user?.id
    };

    const { error } = await supabase.from('vtc_events').insert(eventData);

    if (error) {
      toast.error('Failed to create event');
      console.error(error);
      return;
    }

    toast.success('Event created successfully');
    setShowCreateDialog(false);
    resetForm();
    invalidateEvents();
  };

  const handleUpdateEvent = async () => {
    if (!editingEvent) return;

    const eventData = {
      ...formData,
      max_participants: formData.max_participants ? parseInt(formData.max_participants) : null
    };

    const { error } = await supabase
      .from('vtc_events')
      .update(eventData)
      .eq('id', editingEvent.id);

    if (error) {
      toast.error('Failed to update event');
      console.error(error);
      return;
    }

    toast.success('Event updated successfully');
    setEditingEvent(null);
    resetForm();
    invalidateEvents();
  };

  const handleDeleteEvent = async (eventId: string) => {
    const { error } = await supabase.from('vtc_events').delete().eq('id', eventId);

    if (error) {
      toast.error('Failed to delete event');
      return;
    }

    toast.success('Event deleted');
    invalidateEvents();
  };

  const handleRSVP = async (eventId: string, isParticipating: boolean) => {
    if (!user) return;

    if (isParticipating) {
      const { error } = await supabase
        .from('event_participants')
        .delete()
        .eq('event_id', eventId)
        .eq('user_id', user.id);

      if (error) {
        toast.error('Failed to cancel RSVP');
        return;
      }
      toast.success('RSVP cancelled');
    } else {
      const { error } = await supabase
        .from('event_participants')
        .insert({ event_id: eventId, user_id: user.id });

      if (error) {
        toast.error('Failed to RSVP');
        return;
      }
      toast.success("You're signed up for this event!");
    }

    invalidateEvents();
  };

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      event_type: 'convoy',
      game: 'ETS2',
      departure_city: '',
      departure_location: '',
      arrival_city: '',
      arrival_location: '',
      start_time: '',
      meetup_time: '',
      server_name: '',
      max_participants: '',
      banner_url: '',
      route_url: ''
    });
  };

  const openEditDialog = (event: UnifiedEvent) => {
    const formatForInput = (val: any) => {
      if (!val) return '';
      const str = String(val);
      return str.length >= 16 ? str.slice(0, 16) : str;
    };

    setFormData({
      title: event.title,
      description: event.description || '',
      event_type: event.eventType,
      game: event.game,
      departure_city: event.departureCity,
      departure_location: event.departureLocation || '',
      arrival_city: event.arrivalCity,
      arrival_location: event.arrivalLocation || '',
      start_time: formatForInput(event.startTime),
      meetup_time: formatForInput(event.meetupTime),
      server_name: event.serverName || '',
      max_participants: event.maxParticipants?.toString() || '',
      banner_url: event.bannerUrl || '',
      route_url: event.externalUrl || ''
    });
    setEditingEvent(event);
  };

  const getEventStatusColor = (status: string) => {
    switch (status) {
      case 'upcoming': return 'bg-primary/20 text-primary border-primary/40';
      case 'live': return 'bg-red-500/20 text-red-400 border-red-500/40';
      case 'completed': return 'bg-muted text-muted-foreground border-muted';
      case 'cancelled': return 'bg-destructive/20 text-destructive border-destructive/40';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getGameBadge = (game: string) => {
    if (game.toLowerCase().includes('ets') || game.toLowerCase().includes('euro')) {
      return <Badge variant="outline" className="bg-blue-500/20 text-blue-400 border-blue-500/40">ETS2</Badge>;
    }
    return <Badge variant="outline" className="bg-orange-500/20 text-orange-400 border-orange-500/40">ATS</Badge>;
  };

  const matchesPlatform = (ev: UnifiedEvent) =>
    platformFilter === 'all' || ev.platform === platformFilter;

  const filteredVTCEvents = vtcEvents.filter(matchesPlatform);
  const upcomingVTCEvents = filteredVTCEvents.filter(
    (e) => isFuture(parseISO(e.startTime)) && e.status !== 'cancelled'
  );
  const pastVTCEvents = filteredVTCEvents.filter(
    (e) => !isFuture(parseISO(e.startTime)) || e.status === 'cancelled'
  );

  const filteredNetworkEvents = networkEvents.filter(matchesPlatform);
  const isRefreshing = loading || fetchingEvents;

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Events</h1>
            <p className="text-muted-foreground mt-1">
              Live TruckersMP, TrucklineMP & VTC convoys
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ['combinedEvents'] });
              }}
              disabled={isRefreshing}
              className="gap-2 rounded-full"
            >
              <RefreshCw size={18} className={isRefreshing ? 'animate-spin' : ''} />
              Refresh
            </Button>
            {isStaff && (
              <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                <DialogTrigger asChild>
                  <Button className="gap-2 rounded-full neon-glow">
                    <Plus size={18} />
                    Create Event
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Create VTC Event</DialogTitle>
                  </DialogHeader>
                  <EventForm
                    formData={formData}
                    setFormData={setFormData}
                    onSubmit={handleCreateEvent}
                    submitLabel="Create Event"
                  />
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>

        {/* Tabs + Platform Filter */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <TabsList className="grid w-full grid-cols-2 max-w-sm">
              <TabsTrigger value="vtc" className="gap-2">
                <Truck size={16} />
                VTC Events
              </TabsTrigger>
              <TabsTrigger value="network" className="gap-2">
                <Globe size={16} />
                Attending
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-1.5 flex-wrap">
                {(['all', 'internal', 'truckersmp', 'trucklinemp'] as PlatformFilter[]).map((p) => {
                  const label =
                    p === 'all'
                      ? 'All'
                      : p === 'internal'
                        ? 'Internal'
                        : p === 'truckersmp'
                          ? 'TruckersMP'
                          : 'TrucklineMP';
                  return (
                    <Button
                      key={p}
                      size="sm"
                      variant={platformFilter === p ? 'default' : 'outline'}
                      onClick={() => setPlatformFilter(p)}
                      className="rounded-full h-8 text-xs"
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
          </div>

          {/* VTC Events Tab */}
          <TabsContent value="vtc" className="space-y-6 mt-6">
            <div>
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <Calendar size={20} className="text-primary" />
                Upcoming Events ({upcomingVTCEvents.length})
              </h2>
              {upcomingVTCEvents.length === 0 ? (
                <GlassCard className="p-8 text-center">
                  <Calendar size={48} className="mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No upcoming events scheduled</p>
                  {isStaff && (
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => setShowCreateDialog(true)}
                    >
                      Create First Event
                    </Button>
                  )}
                </GlassCard>
              ) : (
                <div className="grid gap-4">
                  {upcomingVTCEvents.map((event) => (
                    <VTCEventCard
                      key={event.id}
                      event={event}
                      isStaff={isStaff}
                      profile={profile}
                      onEdit={openEditDialog}
                      onDelete={handleDeleteEvent}
                      onRSVP={handleRSVP}
                      getGameBadge={getGameBadge}
                      getEventStatusColor={getEventStatusColor}
                    />
                  ))}
                </div>
              )}
            </div>

            {pastVTCEvents.length > 0 && (
              <div>
                <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-muted-foreground">
                  <Clock size={20} />
                  Past Events ({pastVTCEvents.length})
                </h2>
                <div className="grid gap-4 opacity-60">
                  {pastVTCEvents.slice(0, 2).map((event) => (
                    <VTCEventCard
                      key={event.id}
                      event={event}
                      isStaff={isStaff}
                      profile={profile}
                      onEdit={openEditDialog}
                      onDelete={handleDeleteEvent}
                      onRSVP={handleRSVP}
                      getGameBadge={getGameBadge}
                      getEventStatusColor={getEventStatusColor}
                      isPast
                    />
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          {/* Network Attending Events Tab (TruckersMP + TrucklineMP) */}
          <TabsContent value="network" className="space-y-4 mt-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Globe size={20} className="text-primary" />
                Partner & Attending Events
                <Badge variant="outline" className="ml-2 font-mono">
                  {Math.min(networkEventCount, filteredNetworkEvents.length)} / {filteredNetworkEvents.length}
                </Badge>
              </h2>

              <div className="flex items-center gap-3">
                <Label className="text-sm text-muted-foreground whitespace-nowrap">Show events:</Label>
                <Select
                  value={networkEventCount.toString()}
                  onValueChange={(value) => setNetworkEventCount(parseInt(value))}
                >
                  <SelectTrigger className="w-[110px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5</SelectItem>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                    <SelectItem value="500">All</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {filteredNetworkEvents.length > 0 ? (
              <div className="grid gap-4">
                {filteredNetworkEvents.slice(0, networkEventCount).map((event) => (
                  <NetworkEventCard key={event.id} event={event} getGameBadge={getGameBadge} />
                ))}
              </div>
            ) : (
              <GlassCard className="p-8 text-center">
                <Globe size={48} className="mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">
                  {isRefreshing ? 'Loading events...' : 'No upcoming attending events found'}
                </p>
              </GlassCard>
            )}
          </TabsContent>
        </Tabs>

        {/* Edit Event Dialog */}
        <Dialog open={!!editingEvent} onOpenChange={(open) => !open && setEditingEvent(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Event</DialogTitle>
            </DialogHeader>
            <EventForm
              formData={formData}
              setFormData={setFormData}
              onSubmit={handleUpdateEvent}
              submitLabel="Update Event"
            />
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}

function EventForm({
  formData,
  setFormData,
  onSubmit,
  submitLabel
}: {
  formData: any;
  setFormData: (data: any) => void;
  onSubmit: () => void;
  submitLabel: string;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Label>Event Title *</Label>
          <Input
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="Weekly Convoy to Paris"
          />
        </div>

        <div>
          <Label>Event Type</Label>
          <Select
            value={formData.event_type}
            onValueChange={(value) => setFormData({ ...formData, event_type: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="convoy">Convoy</SelectItem>
              <SelectItem value="meetup">Meetup</SelectItem>
              <SelectItem value="race">Race</SelectItem>
              <SelectItem value="training">Training</SelectItem>
              <SelectItem value="special">Special Event</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Game</Label>
          <Select
            value={formData.game}
            onValueChange={(value) => setFormData({ ...formData, game: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ETS2">Euro Truck Simulator 2</SelectItem>
              <SelectItem value="ATS">American Truck Simulator</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Departure City *</Label>
          <Input
            value={formData.departure_city}
            onChange={(e) => setFormData({ ...formData, departure_city: e.target.value })}
            placeholder="Berlin"
          />
        </div>

        <div>
          <Label>Arrival City *</Label>
          <Input
            value={formData.arrival_city}
            onChange={(e) => setFormData({ ...formData, arrival_city: e.target.value })}
            placeholder="Paris"
          />
        </div>

        <div>
          <Label>Departure Location</Label>
          <Input
            value={formData.departure_location}
            onChange={(e) => setFormData({ ...formData, departure_location: e.target.value })}
            placeholder="Company Name or Landmark"
          />
        </div>

        <div>
          <Label>Arrival Location</Label>
          <Input
            value={formData.arrival_location}
            onChange={(e) => setFormData({ ...formData, arrival_location: e.target.value })}
            placeholder="Company Name or Landmark"
          />
        </div>

        <div>
          <Label>Start Time *</Label>
          <Input
            type="datetime-local"
            value={formData.start_time}
            onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
          />
        </div>

        <div>
          <Label>Meetup Time</Label>
          <Input
            type="datetime-local"
            value={formData.meetup_time}
            onChange={(e) => setFormData({ ...formData, meetup_time: e.target.value })}
          />
        </div>

        <div>
          <Label>Server</Label>
          <Input
            value={formData.server_name}
            onChange={(e) => setFormData({ ...formData, server_name: e.target.value })}
            placeholder="Simulation 1"
          />
        </div>

        <div>
          <Label>Max Participants</Label>
          <Input
            type="number"
            value={formData.max_participants}
            onChange={(e) => setFormData({ ...formData, max_participants: e.target.value })}
            placeholder="50"
          />
        </div>

        <div className="col-span-2">
          <Label>Description</Label>
          <Textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Event details, rules, and requirements..."
            rows={3}
          />
        </div>

        <div>
          <Label>Banner URL</Label>
          <Input
            value={formData.banner_url}
            onChange={(e) => setFormData({ ...formData, banner_url: e.target.value })}
            placeholder="https://..."
          />
        </div>

        <div>
          <Label>Route URL</Label>
          <Input
            value={formData.route_url}
            onChange={(e) => setFormData({ ...formData, route_url: e.target.value })}
            placeholder="https://..."
          />
        </div>
      </div>

      <Button onClick={onSubmit} className="w-full neon-glow">
        {submitLabel}
      </Button>
    </div>
  );
}

function VTCEventCard({
  event,
  isStaff,
  profile,
  onEdit,
  onDelete,
  onRSVP,
  getGameBadge,
  getEventStatusColor,
  isPast = false
}: {
  event: UnifiedEvent;
  isStaff: boolean;
  profile: any;
  onEdit: (event: UnifiedEvent) => void;
  onDelete: (id: string) => void;
  onRSVP: (id: string, isParticipating: boolean) => void;
  getGameBadge: (game: string) => React.ReactNode;
  getEventStatusColor: (status: string) => string;
  isPast?: boolean;
}) {
  const isInternal = event.platform === 'internal';
  const externalLabel =
    event.platform === 'trucklinemp' ? 'View on TrucklineMP' : 'View on TruckersMP';

  return (
    <GlassCard className="p-6">
      <div className="flex flex-col lg:flex-row gap-4">
        {event.bannerUrl && (
          <div className="lg:w-48 h-32 lg:h-auto rounded-xl overflow-hidden bg-muted/50 flex-shrink-0">
            <img
              src={event.bannerUrl}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex-1 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <PlatformBadge platform={event.platform} />
                {getGameBadge(event.game)}
                <Badge variant="outline" className={getEventStatusColor(event.status)}>
                  {event.status}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {event.eventType}
                </Badge>
              </div>
              <h3 className="text-xl font-semibold">{event.title}</h3>
            </div>

            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="icon"
                title="Set Local Reminder"
                onClick={async () => {
                  await sendNativeNotification(
                    `Reminder: ${event.title}`,
                    `Event starts ${formatDistanceToNow(parseISO(event.startTime), { addSuffix: true })}`
                  );
                  toast.success('Desktop reminder set!');
                }}
              >
                <BellRing size={16} className="text-muted-foreground hover:text-primary transition-colors" />
              </Button>
              {isStaff && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Push Notification to App Users"
                    onClick={async () => {
                      const channel = supabase.channel('aura-broadcasts');
                      const result = await channel.httpSend('event-alert', {
                        title: `🚛 MY HUB: ${event.title}`,
                        body: `${event.departureCity} → ${event.arrivalCity} — ${format(parseISO(event.startTime), 'MMM dd, HH:mm')}`,
                        url: '/events',
                        sentBy: profile?.username || 'Staff',
                      });

                      if (result.success) {
                        toast.success('Notification broadcasted to all online drivers!');
                      } else {
                        console.error('Broadcast error:', result);
                        toast.error('Failed to send broadcast');
                      }
                    }}
                  >
                    <Send size={16} className="text-blue-400" />
                  </Button>
                  {isInternal && (
                    <>
                      <Button variant="ghost" size="icon" onClick={() => onEdit(event)}>
                        <Edit size={16} />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => onDelete(event.id)}>
                        <Trash2 size={16} className="text-destructive" />
                      </Button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm">
            <MapPin size={16} className="text-primary" />
            <span className="font-medium">{event.departureCity}</span>
            <Route size={14} className="text-muted-foreground" />
            <Flag size={16} className="text-primary" />
            <span className="font-medium">{event.arrivalCity}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar size={16} />
              <span>{format(parseISO(event.startTime), 'PPP')}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={16} />
              <span>{format(parseISO(event.startTime), 'HH:mm')} UTC</span>
            </div>
            {!isPast && (
              <span className="text-primary font-medium">
                {formatDistanceToNow(parseISO(event.startTime), { addSuffix: true })}
              </span>
            )}
          </div>

          {event.description && (
            <div className="text-sm text-muted-foreground line-clamp-3 space-y-1">
              {event.description.split('\n').map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-primary" />
                <span>{event.participantCount} attending</span>
                {event.maxParticipants && (
                  <span className="text-muted-foreground">/ {event.maxParticipants} max</span>
                )}
              </div>
              {event.serverName && (
                <div className="flex items-center gap-2">
                  <Server size={16} />
                  <span>{event.serverName}</span>
                </div>
              )}
            </div>

            {!isPast && (
              !isInternal ? (
                event.externalUrl && (
                  <a href={event.externalUrl} target="_blank" rel="noopener noreferrer">
                    <Button variant="secondary" size="sm" className="gap-2">
                      <ExternalLink size={16} />
                      {externalLabel}
                    </Button>
                  </a>
                )
              ) : (
                <Button
                  variant={event.isParticipating ? 'outline' : 'default'}
                  size="sm"
                  onClick={() => onRSVP(event.id, event.isParticipating || false)}
                  className="gap-2"
                >
                  {event.isParticipating ? (
                    <>
                      <UserMinus size={16} />
                      Leave Event
                    </>
                  ) : (
                    <>
                      <UserPlus size={16} />
                      Join Event
                    </>
                  )}
                </Button>
              )
            )}
          </div>
        </div>
      </div>
    </GlassCard>
  );
}

function NetworkEventCard({
  event,
  getGameBadge
}: {
  event: UnifiedEvent;
  getGameBadge: (game: string) => React.ReactNode;
}) {
  return (
    <GlassCard className="p-6">
      <div className="flex flex-col lg:flex-row gap-4">
        {event.bannerUrl && (
          <div className="lg:w-48 h-32 lg:h-auto rounded-xl overflow-hidden bg-muted/50 flex-shrink-0">
            <img
              src={event.bannerUrl}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex-1 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <PlatformBadge platform={event.platform} />
                {getGameBadge(event.game)}
                {event.featured && (
                  <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/40">
                    Featured
                  </Badge>
                )}
                {event.hostVtcName && (
                  <Badge variant="outline">{event.hostVtcName}</Badge>
                )}
              </div>
              <h3 className="text-xl font-semibold">{event.title}</h3>
            </div>

            {event.externalUrl && (
              <a
                href={event.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="ghost" size="icon">
                  <ExternalLink size={16} />
                </Button>
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm">
            <MapPin size={16} className="text-primary" />
            <span className="font-medium">{event.departureCity}</span>
            <Route size={14} className="text-muted-foreground" />
            <Flag size={16} className="text-primary" />
            <span className="font-medium">{event.arrivalCity}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar size={16} />
              <span>{event.startTime ? format(parseISO(event.startTime), 'PPP') : 'TBA'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={16} />
              <span>{event.startTime ? format(parseISO(event.startTime), 'HH:mm') : '--:--'} UTC</span>
            </div>
            <span className="text-primary font-medium">
              {event.startTime ? formatDistanceToNow(parseISO(event.startTime), { addSuffix: true }) : ''}
            </span>
          </div>

          {event.description && (
            <div className="text-sm text-muted-foreground line-clamp-3 space-y-1">
              {event.description.split('\n').map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}

          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle size={16} className="text-primary" />
              <span>{event.participantCount} confirmed</span>
            </div>
            {event.unsureCount !== undefined && (
              <div className="flex items-center gap-2">
                <HelpCircle size={16} className="text-muted-foreground" />
                <span>{event.unsureCount} unsure</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Server size={16} />
              <span>{event.serverName || 'Simulator'}</span>
            </div>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
