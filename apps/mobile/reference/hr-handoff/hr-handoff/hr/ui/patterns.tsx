import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { B } from '../theme';
import { Avatar, Btn, Card, EmptyState, Hint, Pill, Row, RowGroup, PageHeader, Section, Tone } from './primitives';
import { ConfirmSheet, Field, FormSheet, toast } from './sheets';

/**
 * ApprovalCard: leave, correction, face enrolment, flag, movement, new staff. One card, different content.
 * Left amber bar = waiting for you. Locked = show reason pill instead of buttons (never hide the card).
 * To add a new approval type: build its `lines` and `warn`, pass the two handlers. Do NOT make a new card component.
 */
export function ApprovalCard({ icon, avatar, title, lines, warn, status, locked, approveLabel = 'Approve', rejectLabel = 'Decline', onApprove, onReject }: { icon?: React.ReactNode; avatar?: string; title: string; lines: string[]; warn?: string; status?: { tone: Tone; text: string }; locked?: string; approveLabel?: string; rejectLabel?: string; onApprove: () => void; onReject: () => void }) {
  return (
    <Card style={{ borderLeftWidth: status ? 0 : 4, borderLeftColor: B.amber }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Avatar label={avatar} icon={icon} size={44} />
        <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: B.ink }}>{title}</Text>{lines.map((l, i) => <Text key={i} style={{ color: B.muted, fontSize: 12 }}>{l}</Text>)}{warn && !status ? <View style={{ marginTop: 6, alignSelf: 'flex-start' }}><Pill tone="warn">{warn}</Pill></View> : null}</View></View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
        {status ? <Pill tone={status.tone}>{status.text}</Pill> : locked ? <Pill tone="mute">{locked}</Pill> : <><View style={{ flex: 1 }}><Btn label={rejectLabel} onPress={onReject} /></View><View style={{ flex: 2 }}><Btn kind="primary" label={approveLabel} onPress={onApprove} /></View></>}
      </View></Card>);
}

/**
 * MasterListPage: Departments, Designations, Shifts, Work sites, Leave types (and any future master).
 * Add = FormSheet. Tap row = same FormSheet prefilled + Remove (ConfirmSheet). Server error shows inline in the sheet.
 */
export function MasterListPage<T extends { id: string }>({ title, items, rowTitle, rowSub, fields, onSave, onRemove, note, onBack }: { title: string; items: T[]; rowTitle: (x: T) => string; rowSub?: (x: T) => string; fields: (x?: T) => Field[]; onSave: (v: Record<string, string>, x?: T) => Promise<string | void>; onRemove: (x: T) => Promise<void>; note?: string; onBack: () => void }) {
  const [edit, setEdit] = useState<T | 'new' | null>(null); const [rm, setRm] = useState<T | null>(null);
  const cur = edit && edit !== 'new' ? edit : undefined;
  return (
    <View>
      <PageHeader title={title} sub={`${items.length} set up`} onBack={onBack} action={<Btn kind="primary" label="Add" onPress={() => setEdit('new')} />} />
      {items.length ? <RowGroup>{items.map(x => <Row key={x.id} title={rowTitle(x)} sub={rowSub?.(x)} chevron onPress={() => setEdit(x)} />)}</RowGroup> : <EmptyState title="Nothing yet" body="Tap Add to create the first one." />}
      {note ? <Hint>{note}</Hint> : null}
      {edit ? <FormSheet visible title={cur ? 'Edit' : 'Add'} fields={fields(cur)} cta="Save" onClose={() => setEdit(null)}
        onSubmit={async v => { const e = await onSave(v, cur); if (typeof e === 'string') return e; setEdit(null); toast('Saved'); }}
        footer={cur ? <Btn kind="caution" label="Remove" onPress={() => { setRm(cur); setEdit(null); }} /> : undefined} /> : null}
      {rm ? <ConfirmSheet visible title={`Remove ${rowTitle(rm)}?`} sub="The server may refuse if employees still use it." label="Slide to remove" onClose={() => setRm(null)} onConfirm={async () => { try { await onRemove(rm); toast('Removed'); } catch (e: any) { toast(e?.message ?? 'Could not remove'); } }} /> : null}
    </View>);
}
