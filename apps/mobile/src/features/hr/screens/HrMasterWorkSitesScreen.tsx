import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MasterListPage } from '../ui/patterns';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Site = { id: string; name?: string; code?: string };

export function HrMasterWorkSitesScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const [items, setItems] = useState<Site[]>([]);

  const load = useCallback(async () => {
    const res = await manufacturingApi.hrmWorkSites();
    const data = unwrapData<{ sites?: Array<Record<string, unknown>> }>(res.data);
    setItems(
      (data.sites ?? []).map((d) => ({
        id: String(d.id),
        code: String(d.code ?? ''),
        name: String(d.name ?? ''),
        geofenceRadiusM: d.geofenceRadiusM != null ? Number(d.geofenceRadiusM) : 100,
        latitude: d.latitude != null ? Number(d.latitude) : 0,
        longitude: d.longitude != null ? Number(d.longitude) : 0,
      })) as Site[],
    );
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }}>
        <MasterListPage
          title="Work sites"
          note="Geofence radius in metres. Lat/lng for GPS attendance."
          items={items}
          rowTitle={(x) => x.name ?? x.code ?? 'Site'}
          rowSub={(x) => x.code ?? ''}
          fields={(x) => {
            const s = x as Site & { geofenceRadiusM?: number; latitude?: number; longitude?: number };
            return [
              { key: 'code', label: 'Code', required: true, initial: s?.code ?? '' },
              { key: 'name', label: 'Name', required: true, initial: s?.name ?? '' },
              { key: 'latitude', label: 'Latitude', type: 'number', required: true, initial: String(s?.latitude ?? 0) },
              { key: 'longitude', label: 'Longitude', type: 'number', required: true, initial: String(s?.longitude ?? 0) },
              { key: 'geofenceRadiusM', label: 'Geofence (m)', type: 'number', initial: String(s?.geofenceRadiusM ?? 100) },
              { key: 'siteType', label: 'Type', type: 'select', options: ['FACTORY', 'OFFICE', 'WAREHOUSE', 'STALL', 'EVENT'], initial: 'FACTORY' },
            ];
          }}
          onSave={async (v, cur) => {
            await manufacturingApi.hrmSaveWorkSite(
              {
                code: v.code.trim(),
                name: v.name.trim(),
                latitude: Number(v.latitude),
                longitude: Number(v.longitude),
                geofenceRadiusM: Number(v.geofenceRadiusM || 100),
                siteType: v.siteType,
              },
              cur?.id,
            );
            await load();
          }}
          onRemove={async (x) => {
            await manufacturingApi.hrmDeleteWorkSite(x.id);
            await load();
          }}
          onBack={() => navigation.goBack()}
        />
      </ScrollView>
    </HrShell>
  );
}
