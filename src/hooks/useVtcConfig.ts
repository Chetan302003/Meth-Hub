import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  DEFAULT_TMP_VTC_ID,
  DEFAULT_TLMP_VTC_ID,
  TLMP_API_BASE_URL,
} from '@/config/vtc';
import { VtcPlatformConfig } from '@/types/events';

const VTC_CONFIG_KEY = 'vtc_config';
const LOCAL_CACHE_KEY = 'hub_vtc_config_cache_v2';

export const DEFAULT_VTC_CONFIG: VtcPlatformConfig = {
  truckersmp: {
    enabled: true,
    vtcId: DEFAULT_TMP_VTC_ID,
  },
  trucklinemp: {
    enabled: Boolean(DEFAULT_TLMP_VTC_ID),
    vtcId: DEFAULT_TLMP_VTC_ID,
    apiBaseUrl: TLMP_API_BASE_URL,
  },
};

function mergeConfig(raw: any): VtcPlatformConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_VTC_CONFIG;
  }

  return {
    truckersmp: {
      enabled:
        typeof raw.truckersmp?.enabled === 'boolean'
          ? raw.truckersmp.enabled
          : DEFAULT_VTC_CONFIG.truckersmp.enabled,
      vtcId:
        typeof raw.truckersmp?.vtcId === 'string' && raw.truckersmp.vtcId.trim()
          ? raw.truckersmp.vtcId.trim()
          : DEFAULT_VTC_CONFIG.truckersmp.vtcId,
    },
    trucklinemp: {
      enabled:
        typeof raw.trucklinemp?.vtcId === 'string' && raw.trucklinemp.vtcId.trim()
          ? typeof raw.trucklinemp?.enabled === 'boolean'
            ? raw.trucklinemp.enabled
            : DEFAULT_VTC_CONFIG.trucklinemp.enabled
          : DEFAULT_VTC_CONFIG.trucklinemp.enabled,
      vtcId:
        typeof raw.trucklinemp?.vtcId === 'string' && raw.trucklinemp.vtcId.trim()
          ? raw.trucklinemp.vtcId.trim()
          : DEFAULT_VTC_CONFIG.trucklinemp.vtcId,
      apiBaseUrl:
        typeof raw.trucklinemp?.apiBaseUrl === 'string' && raw.trucklinemp.apiBaseUrl.trim()
          ? raw.trucklinemp.apiBaseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_VTC_CONFIG.trucklinemp.apiBaseUrl,
    },
  };
}

function readLocalCache(): VtcPlatformConfig | null {
  try {
    const saved = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!saved) return null;
    return mergeConfig(JSON.parse(saved));
  } catch {
    return null;
  }
}

export function useVtcConfig() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: config = readLocalCache() || DEFAULT_VTC_CONFIG, isLoading } =
    useQuery<VtcPlatformConfig>({
      queryKey: ['vtcConfig'],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', VTC_CONFIG_KEY)
          .maybeSingle();

        if (error) {
          console.warn('[VtcConfig] Failed to load from app_settings, using fallback:', error.message);
          return readLocalCache() || DEFAULT_VTC_CONFIG;
        }

        const merged = mergeConfig(data?.value);
        try {
          localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(merged));
        } catch {
          // Ignore storage quota errors
        }
        return merged;
      },
      staleTime: 300_000,
    });

  const updateMutation = useMutation({
    mutationFn: async (nextConfig: VtcPlatformConfig) => {
      const normalized = mergeConfig(nextConfig);

      const { error } = await supabase
        .from('app_settings')
        .upsert(
          {
            key: VTC_CONFIG_KEY,
            value: normalized as any,
            updated_at: new Date().toISOString(),
            updated_by: user?.id || null,
          },
          { onConflict: 'key' }
        );

      if (error) {
        throw error;
      }

      try {
        localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore storage errors
      }

      return normalized;
    },
    onSuccess: (normalized) => {
      queryClient.setQueryData(['vtcConfig'], normalized);
      queryClient.invalidateQueries({ queryKey: ['vtcConfig'] });
      queryClient.invalidateQueries({ queryKey: ['combinedEvents'] });
      queryClient.invalidateQueries({ queryKey: ['combinedServers'] });
      queryClient.invalidateQueries({ queryKey: ['eventsVtcEvents'] });
      queryClient.invalidateQueries({ queryKey: ['eventsTmpEvents'] });
      queryClient.invalidateQueries({ queryKey: ['eventsServers'] });
      queryClient.invalidateQueries({ queryKey: ['calendarTmpEvents'] });
      queryClient.invalidateQueries({ queryKey: ['calendarVtcEvents'] });
    },
  });

  return {
    config,
    isLoading,
    updateVtcConfig: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
  };
}
