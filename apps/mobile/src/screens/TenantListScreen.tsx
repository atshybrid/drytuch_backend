import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiError } from '@gumasta/mobile-api';
import { PaginationMeta } from '@gumasta/types';
import { platformApi, storage } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { unwrapData } from '../lib/unwrap';

type TenantRow = {
  id: string;
  businessName: string;
  email: string;
  mobile: string;
  status: string;
  gstin?: string | null;
  industry?: { name?: string };
};

type TenantListPayload = {
  data: TenantRow[];
  meta: PaginationMeta;
};

export function TenantListScreen() {
  const { user, logout } = useAuth();
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadTenants = useCallback(async () => {
    setError(null);
    try {
      const res = await platformApi.listTenants({ page: 1, limit: 50 });
      const payload = unwrapData<TenantListPayload | TenantRow[]>(res.data);

      if (Array.isArray(payload)) {
        setTenants(payload);
      } else {
        setTenants(payload.data ?? []);
      }

      const savedTenant = await storage.getSelectedTenantId();
      setSelectedId(savedTenant);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load tenants');
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadTenants();
      setLoading(false);
    })();
  }, [loadTenants]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTenants();
    setRefreshing(false);
  };

  const selectTenant = async (tenant: TenantRow) => {
    await storage.setSelectedTenantId(tenant.id);
    setSelectedId(tenant.id);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1a56db" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.welcome}>
          Hi, {user?.firstName} {user?.lastName}
        </Text>
        <Text style={styles.role}>{user?.userType} · {user?.email}</Text>
        <Pressable onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={tenants}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={<Text style={styles.empty}>No tenants yet. Create one from Swagger.</Text>}
        renderItem={({ item }) => {
          const isSelected = item.id === selectedId;
          return (
            <Pressable
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => selectTenant(item)}
            >
              <Text style={styles.name}>{item.businessName}</Text>
              <Text style={styles.meta}>{item.email} · {item.mobile}</Text>
              <Text style={styles.meta}>
                {item.industry?.name ?? 'Industry'} · {item.status}
                {item.gstin ? ` · GST: ${item.gstin}` : ' · No GST'}
              </Text>
              {isSelected ? <Text style={styles.badge}>Selected for tenant APIs</Text> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  welcome: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  role: { fontSize: 13, color: '#64748b', marginTop: 4 },
  logoutBtn: { alignSelf: 'flex-start', marginTop: 10 },
  logoutText: { color: '#dc2626', fontWeight: '600' },
  error: { color: '#dc2626', padding: 12 },
  empty: { textAlign: 'center', color: '#94a3b8', marginTop: 40 },
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardSelected: { borderColor: '#1a56db', backgroundColor: '#eff6ff' },
  name: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
  badge: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#1a56db',
  },
});
