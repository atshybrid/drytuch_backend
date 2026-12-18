import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MfgIcon } from '../../../components/mfg-icons';
import { resolvePublicUrl } from '../../../lib/media-url';
import type { AttendanceRosterRow, WeekDayPresence } from '../hr-attendance-desk';
import { STATUS_LABEL } from '../hrRules';
import type { AttendanceStatus } from '../types';
import type { HrWorkforceScope } from '../hr-employee-query';
import { todayIso } from '../../../lib/format';
import { B, tabular } from '../theme';
import { Btn } from './primitives';
import { BottomSheet } from './sheets';

/** Tap stat chips in the day hero to filter the roster. */
export type HrAttendanceStatusFilter = 'all' | 'present' | 'absent' | 'unmarked' | 'face';

const ABSENT = { ink: '#C23B2E', soft: '#FCECEA', border: '#E8B4AE' };

const SCOPE_TABS: { key: HrWorkforceScope; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'branch', label: 'Outlets' },
  { key: 'company', label: 'HQ' },
];

function presenceDotColor(p: WeekDayPresence): string {
  if (p === 'present') return B.green;
  if (p === 'half') return B.amber;
  if (p === 'absent') return ABSENT.ink;
  if (p === 'leave') return B.slate;
  if (p === 'future') return B.line;
  return B.track;
}

function teamDayDotColor(pct: number): string {
  if (pct < 0) return B.line;
  if (pct >= 70) return B.green;
  if (pct >= 40) return B.amber;
  return ABSENT.ink;
}

function weekRangeLabel(weekDates: string[]): string {
  if (weekDates.length < 2) return '';
  const fmt = (ymd: string) =>
    new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kolkata',
    });
  const a = fmt(weekDates[0]);
  const b = fmt(weekDates[weekDates.length - 1]);
  return a === b ? a : `${a} – ${b}`;
}

function HrAttendanceWeekCalendar({
  weekDates,
  workDate,
  todayYmd,
  dayPresentPct,
  onSelectDate,
  onShiftWeek,
  onJumpToday,
  isTodaySelected,
}: {
  weekDates: string[];
  workDate: string;
  todayYmd: string;
  dayPresentPct: number[];
  onSelectDate: (ymd: string) => void;
  onShiftWeek: (delta: number) => void;
  onJumpToday: () => void;
  isTodaySelected: boolean;
}) {
  return (
    <View style={styles.weekCal}>
      <View style={styles.weekCalHead}>
        <Pressable onPress={() => onShiftWeek(-7)} style={styles.weekCalNav} hitSlop={8}>
          <Text style={styles.weekCalNavText}>‹</Text>
        </Pressable>
        <View style={styles.weekCalTitleWrap}>
          <Text style={styles.weekCalTitle}>{weekRangeLabel(weekDates)}</Text>
          {!isTodaySelected ? (
            <Pressable onPress={onJumpToday} hitSlop={6}>
              <Text style={styles.weekTodayLink}>Today</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => onShiftWeek(7)} style={styles.weekCalNav} hitSlop={8}>
          <Text style={styles.weekCalNavText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.weekRow}>
        {weekDates.map((ymd, i) => {
          const selected = ymd === workDate;
          const isToday = ymd === todayYmd;
          const dow = new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString('en-IN', {
            weekday: 'narrow',
            timeZone: 'Asia/Kolkata',
          });
          const dayNum = Number(ymd.slice(8, 10));
          const pct = dayPresentPct[i] ?? 0;
          return (
            <Pressable
              key={ymd}
              onPress={() => onSelectDate(ymd)}
              style={[
                styles.weekCell,
                selected && styles.weekCellOn,
                isToday && !selected && styles.weekCellToday,
              ]}
              accessibilityLabel={`${ymd}${selected ? ', selected' : ''}`}
            >
              <Text style={[styles.weekDow, selected && styles.weekDowOn]}>{dow}</Text>
              <Text style={[styles.weekNum, tabular, selected && styles.weekNumOn]}>{dayNum}</Text>
              <View style={[styles.weekTeamDot, { backgroundColor: teamDayDotColor(pct) }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function HrWeekPresenceStrip({
  weekDates,
  workDate,
  presence,
}: {
  weekDates: string[];
  workDate: string;
  presence: WeekDayPresence[];
}) {
  const presentCount = presence.filter((p) => p === 'present' || p === 'half').length;
  return (
    <View style={styles.presenceStrip}>
      <Text style={styles.presenceMeta}>
        Last 7d · <Text style={[styles.presenceMetaBold, tabular]}>{presentCount}/7</Text> in
      </Text>
      <View style={styles.presenceDots}>
        {presence.map((p, i) => {
          const sel = weekDates[i] === workDate;
          return (
            <View key={weekDates[i]} style={[styles.presenceCell, sel && styles.presenceCellSel]}>
              <View style={[styles.presenceDot, { backgroundColor: presenceDotColor(p) }]} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function HrAttendanceAppBar({
  search,
  onSearchChange,
  filterBadge,
  onOpenFilters,
}: {
  search: string;
  onSearchChange: (q: string) => void;
  filterBadge: number;
  onOpenFilters: () => void;
}) {
  return (
    <View style={styles.appBar}>
      <View style={styles.appBarRow}>
        <View style={styles.searchBox}>
          <MfgIcon name="search" size={20} color={B.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Search name or code…"
            placeholderTextColor={B.muted}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          onPress={onOpenFilters}
          style={styles.filterBtn}
          accessibilityRole="button"
          accessibilityLabel="Filters"
        >
          <MfgIcon name="filter" size={22} color={filterBadge ? B.greenDark : B.ink} />
          {filterBadge > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{filterBadge > 9 ? '9+' : filterBadge}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

export function HrAttendanceDayHero({
  mode,
  onModeChange,
  workDate,
  weekDates,
  todayYmd,
  dayPresentPct,
  selectedDayPct,
  isToday,
  onSelectDate,
  onShiftWeek,
  onJumpToday,
  workforceScope,
  onWorkforceScope,
  rosterCount,
  present,
  absent,
  unmarked,
  facePending,
  statusFilter,
  onStatusFilter,
  canEdit,
  onMarkDay,
  onManualPunch,
}: {
  mode: 'day' | 'month';
  onModeChange: (m: 'day' | 'month') => void;
  workDate: string;
  weekDates: string[];
  todayYmd: string;
  dayPresentPct: number[];
  selectedDayPct: number;
  isToday: boolean;
  onSelectDate: (ymd: string) => void;
  onShiftWeek: (delta: number) => void;
  onJumpToday: () => void;
  workforceScope: HrWorkforceScope;
  onWorkforceScope: (s: HrWorkforceScope) => void;
  rosterCount: number;
  present: number;
  absent: number;
  unmarked: number;
  facePending: number;
  statusFilter: HrAttendanceStatusFilter;
  onStatusFilter: (f: HrAttendanceStatusFilter) => void;
  canEdit?: boolean;
  onMarkDay?: () => void;
  onManualPunch?: () => void;
}) {
  const statChips: {
    key: HrAttendanceStatusFilter;
    label: string;
    value: number;
    ink: string;
    soft: string;
    border: string;
  }[] = [
    { key: 'present', label: 'Present', value: present, ink: B.greenDark, soft: B.greenSoft, border: B.green },
    { key: 'absent', label: 'Absent', value: absent, ink: ABSENT.ink, soft: ABSENT.soft, border: ABSENT.border },
    { key: 'unmarked', label: 'Pending', value: unmarked, ink: B.muted, soft: B.track, border: B.line },
    { key: 'face', label: 'Face', value: facePending, ink: B.amber, soft: B.amberSoft, border: B.amber },
  ];

  const toggleFilter = (key: HrAttendanceStatusFilter) => {
    onStatusFilter(statusFilter === key ? 'all' : key);
  };

  return (
    <View style={styles.hero}>
      <View style={styles.heroTop}>
        <View style={styles.modeSeg}>
          {(['day', 'month'] as const).map((m) => {
            const on = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => onModeChange(m)}
                style={[styles.modeBtn, on && styles.modeBtnOn]}
              >
                <Text style={[styles.modeBtnText, on && styles.modeBtnTextOn]}>{m === 'day' ? 'Day' : 'Month'}</Text>
              </Pressable>
            );
          })}
        </View>
        {canEdit ? (
          <View style={styles.quickActions}>
            <Pressable onPress={onMarkDay} style={styles.quickLink} hitSlop={8}>
              <Text style={styles.quickLinkText}>Mark</Text>
            </Pressable>
            <Pressable onPress={onManualPunch} style={styles.quickLink} hitSlop={8}>
              <Text style={styles.quickLinkText}>Punch</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {mode === 'day' ? (
        <>
          <HrAttendanceWeekCalendar
            weekDates={weekDates}
            workDate={workDate}
            todayYmd={todayYmd}
            dayPresentPct={dayPresentPct}
            onSelectDate={onSelectDate}
            onShiftWeek={onShiftWeek}
            onJumpToday={onJumpToday}
            isTodaySelected={isToday}
          />
          <Text style={styles.selectedDayCaption}>
            Selected · <Text style={[styles.progressPct, tabular]}>{selectedDayPct}%</Text> present ·{' '}
            <Text style={[tabular, { fontWeight: '800', color: B.ink }]}>{present}</Text>/
            <Text style={[tabular, { color: B.muted }]}>{rosterCount}</Text>
          </Text>

          <View style={styles.scopeRow}>
            {SCOPE_TABS.map((tab) => {
              const on = workforceScope === tab.key;
              return (
                <Pressable
                  key={tab.key || 'all'}
                  onPress={() => onWorkforceScope(tab.key)}
                  style={[styles.scopeChip, on && styles.scopeChipOn]}
                >
                  <Text style={[styles.scopeChipText, on && styles.scopeChipTextOn]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.statRow}>
            {statChips.map((c) => {
              const on = statusFilter === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => toggleFilter(c.key)}
                  style={[
                    styles.statChip,
                    { backgroundColor: c.soft, borderColor: on ? c.ink : c.border },
                    on && styles.statChipOn,
                  ]}
                >
                  <Text style={[styles.statValue, tabular, { color: c.ink }]}>{c.value}</Text>
                  <Text style={[styles.statLabel, { color: c.ink }]} numberOfLines={1}>
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {statusFilter !== 'all' ? (
            <Pressable onPress={() => onStatusFilter('all')} style={styles.clearFilter}>
              <Text style={styles.clearFilterText}>Show all staff ×</Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.monthHint}>Tap a day to open the color-coded roster.</Text>
          <View style={styles.scopeRow}>
            {SCOPE_TABS.map((tab) => {
              const on = workforceScope === tab.key;
              return (
                <Pressable
                  key={tab.key || 'all'}
                  onPress={() => onWorkforceScope(tab.key)}
                  style={[styles.scopeChip, on && styles.scopeChipOn]}
                >
                  <Text style={[styles.scopeChipText, on && styles.scopeChipTextOn]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

export function matchesAttendanceStatusFilter(
  row: AttendanceRosterRow,
  filter: HrAttendanceStatusFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'face') return row.faceStatus === 'PENDING';
  if (filter === 'unmarked') return row.status === 'NOT_MARKED';
  if (filter === 'absent') return row.status === 'ABSENT';
  if (filter === 'present') {
    return row.status === 'PRESENT' || row.status === 'ON_DUTY' || row.status === 'HALF_DAY';
  }
  return true;
}

function rowVisual(status: AttendanceRosterRow['status']) {
  if (status === 'PRESENT' || status === 'ON_DUTY') {
    return { bg: B.greenSoft, border: B.green, ink: B.greenDark };
  }
  if (status === 'HALF_DAY') {
    return { bg: B.amberSoft, border: B.amber, ink: B.amber };
  }
  if (status === 'ABSENT') {
    return { bg: ABSENT.soft, border: ABSENT.ink, ink: ABSENT.ink };
  }
  if (status === 'NOT_MARKED') {
    return { bg: B.surface, border: B.line, ink: B.muted };
  }
  return { bg: B.track, border: B.slate, ink: B.slate };
}

function statusLabel(status: AttendanceRosterRow['status']): string {
  if (status === 'NOT_MARKED') return 'Not marked';
  return STATUS_LABEL[status as AttendanceStatus] ?? status;
}

export function HrAttendanceRosterList({
  rows,
  workDate,
  weekDates,
  onPressRow,
}: {
  rows: AttendanceRosterRow[];
  workDate: string;
  weekDates: string[];
  onPressRow: (row: AttendanceRosterRow) => void;
}) {
  return (
    <View style={styles.list}>
      {rows.map((r) => {
        const vis = rowVisual(r.status);
        const punchLine = [
          r.checkInLabel ? `In ${r.checkInLabel}` : null,
          r.checkOutLabel ? `Out ${r.checkOutLabel}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
        const meta = [r.employeeCode, r.placement, r.outlet, punchLine].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={r.employeeId}
            onPress={() => onPressRow(r)}
            style={[styles.rosterCard, { backgroundColor: vis.bg, borderLeftColor: vis.border }]}
          >
            <View style={styles.rowMain}>
              {r.punchPhotoUrl || r.photoUrl ? (
                <Image
                  source={{ uri: resolvePublicUrl(r.punchPhotoUrl ?? r.photoUrl) }}
                  style={[styles.thumb, { borderColor: vis.border }]}
                />
              ) : (
                <View style={[styles.thumbFallback, { borderColor: vis.border }]}>
                  <Text style={[styles.thumbInitial, { color: vis.ink }]}>{r.fullName[0]?.toUpperCase() ?? '?'}</Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {r.fullName}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {meta}
                </Text>
                {r.weekPresence && r.weekPresence.length === 7 ? (
                  <HrWeekPresenceStrip weekDates={weekDates} workDate={workDate} presence={r.weekPresence} />
                ) : null}
                {r.faceStatus === 'PENDING' ? (
                  <Text style={styles.faceWarn}>Face needs HR approval</Text>
                ) : null}
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.statusTag, { color: vis.ink }]}>{statusLabel(r.status)}</Text>
                {r.checkInLabel ? (
                  <Text style={[styles.timeTag, tabular, { color: vis.ink }]}>{r.checkInLabel}</Text>
                ) : null}
                <MfgIcon name="chevron-right" size={18} color={B.muted} />
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HrAttendanceDetailSheet({
  visible,
  row,
  canEdit,
  canReviewFace,
  onClose,
  onMark,
  onManualPunch,
  onFaceEnroll,
  onApproveFace,
  onRejectFace,
}: {
  visible: boolean;
  row: AttendanceRosterRow | null;
  canEdit: boolean;
  canReviewFace: boolean;
  onClose: () => void;
  onMark: () => void;
  onManualPunch: () => void;
  onFaceEnroll: () => void;
  onApproveFace: () => void;
  onRejectFace: () => void;
}) {
  if (!row) return null;
  const faceUri = resolvePublicUrl(row.punchPhotoUrl ?? row.photoUrl);
  const vis = rowVisual(row.status);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={row.fullName}
      sub={`${row.employeeCode}${row.outlet ? ` · ${row.outlet}` : ''}`}
    >
      {faceUri ? (
        <Image source={{ uri: faceUri }} style={styles.detailPhoto} accessibilityLabel="Face attendance photo" />
      ) : (
        <View style={styles.detailPhotoEmpty}>
          <MfgIcon name="person" size={40} color={B.muted} />
          <Text style={styles.detailPhotoHint}>No face photo for this day</Text>
        </View>
      )}
      <View style={[styles.detailStatusBar, { backgroundColor: vis.bg, borderColor: vis.border }]}>
        <Text style={[styles.detailStatusText, { color: vis.ink }]}>{statusLabel(row.status)}</Text>
      </View>
      <View style={styles.detailStats}>
        {row.checkInLabel ? (
          <Text style={styles.detailStatLine}>
            Check-in: <Text style={[styles.detailStatBold, tabular]}>{row.checkInLabel}</Text>
          </Text>
        ) : null}
        {row.checkOutLabel ? (
          <Text style={styles.detailStatLine}>
            Check-out: <Text style={[styles.detailStatBold, tabular]}>{row.checkOutLabel}</Text>
          </Text>
        ) : null}
        {row.punchSource ? (
          <Text style={styles.detailStatLine}>
            Source: <Text style={styles.detailStatBold}>{row.punchSource}</Text>
          </Text>
        ) : null}
        {row.notes ? <Text style={styles.detailNotes}>{row.notes}</Text> : null}
      </View>

      {row.faceStatus === 'PENDING' && canReviewFace && row.pendingFaceEnrollmentId ? (
        <View style={styles.approveBox}>
          <Text style={styles.approveTitle}>HR face approval required</Text>
          <Text style={styles.approveSub}>Approve before staff can use face check-in at branch.</Text>
          <View style={styles.approveRow}>
            <Btn kind="secondary" label="Reject" onPress={onRejectFace} />
            <Btn kind="primary" label="Approve face" onPress={onApproveFace} />
          </View>
        </View>
      ) : null}

      {canEdit ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Btn kind="primary" label="Mark / edit day" onPress={onMark} />
          <Btn kind="secondary" label="Manual punch" onPress={onManualPunch} />
          <Btn kind="secondary" label="Face enroll / re-enroll" onPress={onFaceEnroll} />
        </View>
      ) : null}
      <View style={{ height: 24 }} />
    </BottomSheet>
  );
}

export function isAttendanceWorkDateToday(workDate: string): boolean {
  return workDate.slice(0, 10) === todayIso().slice(0, 10);
}

const styles = StyleSheet.create({
  appBar: {
    backgroundColor: B.surface,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: B.line,
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 3 },
    }),
  },
  appBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: B.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: B.ink, paddingVertical: 8 },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.bg,
    borderWidth: 1,
    borderColor: B.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: B.green,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: { fontSize: 10, fontWeight: '800', color: B.onGreen },
  hero: {
    backgroundColor: B.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: B.line,
    padding: 12,
    marginBottom: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modeSeg: {
    flexDirection: 'row',
    backgroundColor: B.bg,
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: B.line,
  },
  modeBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10 },
  modeBtnOn: { backgroundColor: B.green },
  modeBtnText: { fontSize: 13, fontWeight: '700', color: B.muted },
  modeBtnTextOn: { color: B.onGreen },
  quickActions: { flexDirection: 'row', gap: 12 },
  quickLink: { paddingVertical: 4, paddingHorizontal: 2 },
  quickLinkText: { fontSize: 14, fontWeight: '800', color: B.greenDark },
  weekCal: { marginBottom: 8 },
  weekCalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  weekCalNav: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  weekCalNavText: { fontSize: 22, fontWeight: '300', color: B.greenDark },
  weekCalTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  weekCalTitle: { fontSize: 14, fontWeight: '800', color: B.ink },
  weekTodayLink: { fontSize: 12, fontWeight: '800', color: B.greenDark },
  weekRow: { flexDirection: 'row', gap: 4 },
  weekCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: B.bg,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  weekCellOn: {
    backgroundColor: B.green,
    borderColor: B.greenDark,
  },
  weekCellToday: {
    borderColor: B.greenSoft,
    borderWidth: 1,
  },
  weekDow: { fontSize: 10, fontWeight: '700', color: B.muted, textTransform: 'uppercase' },
  weekDowOn: { color: 'rgba(255,255,255,0.85)' },
  weekNum: { fontSize: 15, fontWeight: '800', color: B.ink, marginTop: 2 },
  weekNumOn: { color: B.onGreen },
  weekTeamDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 4,
  },
  selectedDayCaption: {
    fontSize: 12,
    color: B.muted,
    textAlign: 'center',
    marginBottom: 10,
  },
  progressPct: { fontWeight: '800', color: B.greenDark },
  scopeRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.bg,
  },
  scopeChipOn: { backgroundColor: B.greenSoft, borderColor: B.green },
  scopeChipText: { fontSize: 12, fontWeight: '700', color: B.muted },
  scopeChipTextOn: { color: B.greenDark },
  statRow: { flexDirection: 'row', gap: 6 },
  statChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  statChipOn: { borderWidth: 2 },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  clearFilter: { alignSelf: 'center', marginTop: 8, paddingVertical: 4 },
  clearFilterText: { fontSize: 12, fontWeight: '700', color: B.greenDark },
  monthHint: { fontSize: 13, color: B.muted, marginBottom: 10, lineHeight: 18 },
  list: { gap: 8 },
  rosterCard: {
    borderRadius: 16,
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: B.line,
  },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: B.surface,
    borderWidth: 2,
  },
  thumbFallback: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: B.surface,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbInitial: { fontSize: 17, fontWeight: '800' },
  rowTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  rowSub: { fontSize: 12, color: B.muted, marginTop: 2, lineHeight: 16 },
  presenceStrip: { marginTop: 8, gap: 4 },
  presenceMeta: { fontSize: 10, fontWeight: '700', color: B.muted },
  presenceMetaBold: { color: B.greenDark, fontWeight: '800' },
  presenceDots: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  presenceCell: {
    flex: 1,
    height: 14,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presenceCellSel: {
    borderWidth: 1,
    borderColor: B.greenDark,
  },
  presenceDot: { width: 8, height: 8, borderRadius: 4 },
  faceWarn: { fontSize: 11, fontWeight: '700', color: B.amber, marginTop: 4 },
  rowRight: { alignItems: 'flex-end', gap: 2, maxWidth: 88 },
  statusTag: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  timeTag: { fontSize: 13, fontWeight: '700' },
  detailPhoto: {
    width: '100%',
    height: 220,
    borderRadius: 16,
    backgroundColor: B.line,
    marginBottom: 12,
  },
  detailPhotoEmpty: {
    height: 120,
    borderRadius: 16,
    backgroundColor: B.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    gap: 8,
  },
  detailPhotoHint: { fontSize: 13, color: B.muted },
  detailStatusBar: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 12,
  },
  detailStatusText: { fontSize: 13, fontWeight: '800' },
  detailStats: { marginBottom: 12 },
  detailStatLine: { fontSize: 14, color: B.muted, marginBottom: 6 },
  detailStatBold: { fontWeight: '800', color: B.ink },
  detailNotes: { fontSize: 13, color: B.muted, fontStyle: 'italic', marginTop: 4 },
  approveBox: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: B.amberSoft,
    borderWidth: 1,
    borderColor: B.amber,
    marginBottom: 8,
  },
  approveTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  approveSub: { fontSize: 13, color: B.muted, marginTop: 4, marginBottom: 10 },
  approveRow: { flexDirection: 'row', gap: 8 },
});
