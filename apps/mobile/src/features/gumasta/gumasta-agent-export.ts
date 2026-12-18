import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL } from '../../config';
import { storage } from '../../lib/api';
import type { GumastaDeskScope } from './types';

async function agentAuthHeaders(extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extra };
  const token = await storage.getAccessToken();
  const tenant = await storage.getSelectedTenantId();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tenant) headers['x-tenant-id'] = tenant;
  return headers;
}

function scopeQuery(scope: GumastaDeskScope) {
  const q = new URLSearchParams();
  if (scope.from) q.set('from', scope.from);
  if (scope.to) q.set('to', scope.to);
  if (scope.legalEntityId) q.set('legalEntityId', scope.legalEntityId);
  return q;
}

export async function fetchAgentDeskReportHtml(scope: GumastaDeskScope): Promise<string> {
  const q = scopeQuery(scope);
  const url = `${API_BASE_URL}/manufacturing/agent/export/report?${q}`;
  const res = await fetch(url, {
    headers: await agentAuthHeaders({ Accept: 'text/html' }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `Report failed (${res.status})`);
  }
  return res.text();
}

export async function shareAgentDeskPdf(scope: GumastaDeskScope) {
  const html = await fetchAgentDeskReportHtml(scope);
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) return uri;
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: 'Gumasta report',
  });
  return uri;
}

export async function shareAgentDeskCsv(scope: GumastaDeskScope) {
  const q = scopeQuery(scope);
  const url = `${API_BASE_URL}/manufacturing/agent/export/csv?${q}`;
  const res = await fetch(url, {
    headers: await agentAuthHeaders({ Accept: 'text/csv' }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `CSV failed (${res.status})`);
  }
  const csv = await res.text();
  const dispo = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(dispo);
  const filename = match?.[1] ?? `gumasta-desk-${scope.from}-${scope.to}.csv`;
  const path = `${FileSystem.cacheDirectory ?? ''}${filename}`;
  await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) return path;
  await Sharing.shareAsync(path, { mimeType: 'text/csv', dialogTitle: 'Gumasta CSV' });
  return path;
}
