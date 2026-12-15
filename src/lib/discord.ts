export interface JobStartedPayload {
  username: string;
  avatar_url?: string;
  job_id: string;
  origin_city: string;
  destination_city: string;
  cargo_type: string;
  cargo_weight: number;
  truck_name: string;
  planned_distance_km: number;
  started_at: string;
}

export interface JobCompletedPayload extends JobStartedPayload {
  distance_km: number;
  revenue: number;
  fuel_consumed: number;
  avg_fuel_consumption: number;
  expenses: number;
  xp_earned: number;
  damage_percent: number;
  status: string;
  duration_seconds?: number;
  stops?: number;
}

const WEBHOOK_URL = import.meta.env.VITE_DISCORD_WEBHOOK_URL;

function formatDurationCompact(seconds?: number): string {
  if (!seconds || seconds <= 0) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

export const sendDiscordWebhook = async (
  type: 'job_started' | 'job_completed',
  payload: JobStartedPayload | JobCompletedPayload
) => {
  if (!WEBHOOK_URL) {
    console.warn('Discord webhook URL not configured in .env');
    return;
  }

  const isCompleted = type === 'job_completed';
  if (!isCompleted) return;

  const cPayload = payload as JobCompletedPayload;
  const isDelivered = cPayload.status === 'completed' || cPayload.status === 'delivered';
  const isBusJob = cPayload.cargo_type === 'Passengers';

  const color = isDelivered ? 3066993 : 15158332;
  const title = isDelivered ? 'Job delivered' : 'Job cancelled';
  const description = isBusJob
    ? `**${cPayload.username}** ${isDelivered ? 'completed' : 'cancelled'} a coach route from **${cPayload.origin_city}** to **${cPayload.destination_city}**.`
    : `**${cPayload.username}** ${isDelivered ? 'delivered' : 'cancelled'} **${cPayload.cargo_type}** from **${cPayload.origin_city}** to **${cPayload.destination_city}**.`;

  const fields = [
    {
      name: 'Distance',
      value: `${cPayload.distance_km.toFixed(1)} km`,
      inline: true,
    },
    {
      name: 'Revenue',
      value: `${Math.round(cPayload.revenue).toLocaleString()} EUR`,
      inline: true,
    },
    {
      name: 'Duration',
      value: formatDurationCompact(cPayload.duration_seconds),
      inline: true,
    },
  ];

  if (isBusJob) {
    const satisfaction = Math.max(0, 100 - (cPayload.damage_percent || 0));
    fields.push(
      {
        name: 'Stops',
        value: `${cPayload.stops ?? 1}`,
        inline: true,
      },
      {
        name: 'Satisfaction',
        value: `${satisfaction.toFixed(1)}%`,
        inline: true,
      },
      {
        name: 'Vehicle',
        value: cPayload.truck_name,
        inline: true,
      }
    );
  } else {
    fields.push(
      {
        name: 'Cargo damage',
        value: `${(cPayload.damage_percent || 0).toFixed(1)}%`,
        inline: true,
      },
      {
        name: 'Vehicle',
        value: cPayload.truck_name,
        inline: true,
      },
      {
        name: 'Cargo mass',
        value: `${Math.round((cPayload.cargo_weight || 0) * 1000).toLocaleString()}`,
        inline: true,
      }
    );
  }

  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(payload.username)}&background=3447003&color=fff`;

  const embed: any = {
    title,
    description,
    color,
    author: {
      name: payload.username,
      icon_url: payload.avatar_url || fallbackAvatar
    },
    thumbnail: {
      url: payload.avatar_url || fallbackAvatar
    },
    fields,
    footer: {
      text: "Provided by METH VTC",
      icon_url: "https://media.discordapp.net/attachments/1069502621062086707/1118165684610732152/Aura_VTC_Logo.png"
    },
    timestamp: new Date().toISOString()
  };

  const maxRetries = 3;
  let attempt = 0;
  
  while (attempt < maxRetries) {
    try {
      const response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: "METH Tracker",
          avatar_url: "https://media.discordapp.net/attachments/1069502621062086707/1118165684610732152/Aura_VTC_Logo.png",
          embeds: [embed]
        })
      });

      if (response.ok) {
        console.log(`[Discord] Successfully posted ${type} webhook.`);
        return;
      }
      
      if (response.status === 429) {
        // Rate limited, wait and retry
        const retryAfter = parseInt(response.headers.get('Retry-After') || '5000');
        await new Promise(resolve => setTimeout(resolve, retryAfter));
      } else {
        throw new Error(`Discord API error: ${response.status}`);
      }
    } catch (error) {
      attempt++;
      console.error(`[Discord] Webhook attempt ${attempt} failed:`, error);
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, attempt * 2000));
      }
    }
  }
};
