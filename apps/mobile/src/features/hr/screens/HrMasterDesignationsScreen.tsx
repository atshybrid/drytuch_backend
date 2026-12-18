import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MasterListPage } from '../ui/patterns';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

type Row = { id: string; code?: string; name?: string };

export function HrMasterDesignationsScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const [items, setItems] = useState<Row[]>([]);

  const load = useCallback(async () => {
    const res = await manufacturingApi.hrmDesignations(false);
    const data = unwrapData<{ designations?: Array<Record<string, unknown>> }>(res.data);
    setItems(
      (data.designations ?? []).map((d) => ({
        id: String(d.id),
        code: String(d.code ?? ''),
        name: String(d.name ?? ''),
      })),
    );
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }}>
        <MasterListPage
          title="Designations"
          items={items}
          rowTitle={(x) => x.name ?? x.code ?? 'Role'}
          rowSub={(x) => x.code ?? ''}
          fields={(x) => [
            { key: 'code', label: 'Code', required: true, initial: x?.code ?? '' },
            { key: 'name', label: 'Name', required: true, initial: x?.name ?? '' },
          ]}
          onSave={async (v, cur) => {
            await manufacturingApi.hrmSaveDesignation({ code: v.code.trim(), name: v.name.trim() }, cur?.id);
            await load();
          }}
          onRemove={async (x) => {
            await manufacturingApi.hrmDeleteDesignation(x.id);
            await load();
          }}
          onBack={() => navigation.goBack()}
        />
      </ScrollView>
    </HrShell>
  );
}
