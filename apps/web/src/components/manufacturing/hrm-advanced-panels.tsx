'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Check, MapPin, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { captureSelfieWithLiveness } from '@/lib/face-attendance';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';
import { FaceEnrollmentReviewActions } from '@/features/manufacturing/attendance/face-enrollment-review-actions';

const DOC_TYPES = ['AADHAAR', 'PAN', 'PHOTO', 'OFFER_LETTER', 'AGREEMENT', 'EXPERIENCE_CERTIFICATE', 'OTHER'];

function toastApiError(e: unknown, fallback = 'Request failed') {
  if (e instanceof ApiError) toast.error(e.message);
  else if (e instanceof Error) toast.error(e.message);
  else toast.error(fallback);
}

export function mapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

async function readGps() {
  const pos = await new Promise<GeolocationPosition>((res, rej) =>
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 15000 }),
  );
  return {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracyM: pos.coords.accuracy,
  };
}

type Emp = { id: string; fullName: string; employeeCode?: string };

export function HrmEmployeeExtras({
  employeeId,
  detail,
}: {
  employeeId: string;
  detail?: Record<string, unknown>;
}) {
  const qc = useQueryClient();
  const [docForm, setDocForm] = useState({ docType: 'AADHAAR', title: '' });
  const [expForm, setExpForm] = useState({ companyName: '', roleTitle: '', fromDate: '', toDate: '' });
  const [advanceForm, setAdvanceForm] = useState({
    amount: '',
    reason: '',
    recoveryMode: 'AUTO_CAP',
    monthlyRecoveryAmount: '',
    interestRatePctMonthly: '',
  });
  const [deductionForm, setDeductionForm] = useState({
    amount: '',
    reason: '',
    deductionType: 'FINE',
    schedule: 'ONE_TIME',
    monthlyAmount: '',
  });
  const fileRef = useRef<HTMLInputElement>(null);

  const addDoc = useMutation({
    mutationFn: async (file: File) => {
      const up = await manufacturingApi.uploadHrmDocument(file);
      return manufacturingApi.addEmployeeDocument(employeeId, {
        docType: docForm.docType,
        title: docForm.title || file.name,
        fileUrl: up.url,
        fileName: up.fileName,
      });
    },
    onSuccess: () => {
      toast.success('Document uploaded');
      setDocForm({ docType: 'AADHAAR', title: '' });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
    onError: (e) => toastApiError(e, 'Upload failed'),
  });

  const addExp = useMutation({
    mutationFn: () => manufacturingApi.addEmployeeExperience(employeeId, expForm),
    onSuccess: () => {
      toast.success('Experience added');
      setExpForm({ companyName: '', roleTitle: '', fromDate: '', toDate: '' });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
  });

  const addAdvance = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmAdvance({
        employeeId,
        amount: Number(advanceForm.amount),
        reason: advanceForm.reason,
        recoveryMode: advanceForm.recoveryMode,
        monthlyRecoveryAmount:
          advanceForm.recoveryMode === 'FIXED_MONTHLY'
            ? Number(advanceForm.monthlyRecoveryAmount)
            : undefined,
        interestRatePctMonthly:
          advanceForm.interestRatePctMonthly !== ''
            ? Number(advanceForm.interestRatePctMonthly)
            : undefined,
      }),
    onSuccess: () => {
      toast.success('Advance recorded');
      setAdvanceForm({
        amount: '',
        reason: '',
        recoveryMode: 'AUTO_CAP',
        monthlyRecoveryAmount: '',
        interestRatePctMonthly: '',
      });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-advances'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-preview'] });
    },
  });

  const addFine = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmDeduction({
        employeeId,
        deductionType: deductionForm.deductionType,
        amount: Number(deductionForm.amount),
        reason: deductionForm.reason,
        schedule: deductionForm.deductionType === 'FINE' ? 'ONE_TIME' : deductionForm.schedule,
        monthlyAmount:
          deductionForm.schedule === 'MONTHLY' && deductionForm.deductionType !== 'FINE'
            ? Number(deductionForm.monthlyAmount)
            : undefined,
      }),
    onSuccess: () => {
      toast.success('Deduction recorded');
      setDeductionForm({
        amount: '',
        reason: '',
        deductionType: 'FINE',
        schedule: 'ONE_TIME',
        monthlyAmount: '',
      });
      qc.invalidateQueries({ queryKey: ['mfg-employee', employeeId] });
    },
  });

  const documents = (detail?.documents as { id: string; title: string; docType: string; fileUrl: string }[]) ?? [];
  const experiences = (detail?.experiences as { id: string; companyName: string; roleTitle: string }[]) ?? [];
  const balances = (detail?.leaveBalances as { remaining: number; leaveType: { code: string; name: string } }[]) ?? [];
  const advances =
    (detail?.advances as Array<{
      amount: number;
      recoveredAmount: number;
      reason?: string;
      recoveryMode?: string;
      interestRatePctMonthly?: number;
      outstanding?: number;
    }>) ?? [];
  const deductions =
    (detail?.deductions as Array<{
      amount: number;
      reason?: string;
      deductionType: string;
      schedule?: string;
      monthlyAmount?: number;
    }>) ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-2 border-t pt-4 mt-4">
      <MfgCard className="space-y-3">
        <h4 className="font-semibold text-sm">Documents</h4>
        <div className="grid gap-2 sm:grid-cols-2">
          <MfgSelect value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}>
            {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </MfgSelect>
          <MfgInput placeholder="Title" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} />
        </div>
        <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) addDoc.mutate(f);
          e.target.value = '';
        }} />
        <MfgBtn size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={addDoc.isPending}>
          Upload document
        </MfgBtn>
        <ul className="text-xs space-y-1 max-h-32 overflow-y-auto">
          {documents.map((d) => (
            <li key={d.id}>
              <a href={d.fileUrl} target="_blank" rel="noreferrer" className="text-amber-700 underline">{d.docType}: {d.title}</a>
            </li>
          ))}
        </ul>
      </MfgCard>

      <MfgCard className="space-y-3">
        <h4 className="font-semibold text-sm">Experience</h4>
        <MfgInput placeholder="Company" value={expForm.companyName} onChange={(e) => setExpForm({ ...expForm, companyName: e.target.value })} />
        <MfgInput placeholder="Role" value={expForm.roleTitle} onChange={(e) => setExpForm({ ...expForm, roleTitle: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <MfgInput type="date" value={expForm.fromDate} onChange={(e) => setExpForm({ ...expForm, fromDate: e.target.value })} />
          <MfgInput type="date" value={expForm.toDate} onChange={(e) => setExpForm({ ...expForm, toDate: e.target.value })} />
        </div>
        <MfgBtn size="sm" onClick={() => addExp.mutate()} disabled={!expForm.companyName || !expForm.roleTitle}>Add experience</MfgBtn>
        <ul className="text-xs space-y-1">
          {experiences.map((x) => <li key={x.id}>{x.roleTitle} @ {x.companyName}</li>)}
        </ul>
      </MfgCard>

      <MfgCard className="space-y-3">
        <h4 className="font-semibold text-sm">Leave balance (this year)</h4>
        <ul className="text-xs space-y-1">
          {balances.map((b, i) => (
            <li key={i}>{b.leaveType.name}: {Number(b.remaining)} days left</li>
          ))}
          {balances.length === 0 && <li className="text-stone-400">No balance yet</li>}
        </ul>
      </MfgCard>

      <MfgCard className="space-y-3">
        <h4 className="font-semibold text-sm">Salary advance</h4>
        <MfgInput type="number" placeholder="Amount ₹" value={advanceForm.amount} onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })} />
        <MfgField label="Recovery">
          <MfgSelect
            value={advanceForm.recoveryMode}
            onChange={(e) => setAdvanceForm({ ...advanceForm, recoveryMode: e.target.value })}
          >
            <option value="AUTO_CAP">Auto — up to 30% of earned basic</option>
            <option value="FIXED_MONTHLY">Fixed monthly EMI</option>
            <option value="ONE_TIME">One-time — full balance next payroll</option>
          </MfgSelect>
        </MfgField>
        {advanceForm.recoveryMode === 'FIXED_MONTHLY' ? (
          <MfgInput
            type="number"
            placeholder="Monthly EMI ₹"
            value={advanceForm.monthlyRecoveryAmount}
            onChange={(e) => setAdvanceForm({ ...advanceForm, monthlyRecoveryAmount: e.target.value })}
          />
        ) : null}
        <MfgInput
          type="number"
          placeholder="Interest % / month on outstanding (optional)"
          value={advanceForm.interestRatePctMonthly}
          onChange={(e) => setAdvanceForm({ ...advanceForm, interestRatePctMonthly: e.target.value })}
        />
        <MfgInput placeholder="Reason" value={advanceForm.reason} onChange={(e) => setAdvanceForm({ ...advanceForm, reason: e.target.value })} />
        <MfgBtn size="sm" onClick={() => addAdvance.mutate()} disabled={!advanceForm.amount}>Record advance</MfgBtn>
        <ul className="text-xs space-y-1">
          {advances.map((a, i) => (
            <li key={i}>
              {formatInr(Number(a.amount))} — out {formatInr(Number((a as { outstanding?: number }).outstanding ?? 0))}{' '}
              · {String(a.recoveryMode ?? 'AUTO_CAP').replace('_', ' ')}
              {Number(a.interestRatePctMonthly ?? 0) > 0 ? ` · ${a.interestRatePctMonthly}% int.` : ''}
            </li>
          ))}
        </ul>
      </MfgCard>

      <MfgCard className="space-y-3 lg:col-span-2">
        <h4 className="font-semibold text-sm">Fines / deductions</h4>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <MfgSelect
            value={deductionForm.deductionType}
            onChange={(e) => setDeductionForm({ ...deductionForm, deductionType: e.target.value })}
          >
            <option value="FINE">Fine (one-time)</option>
            <option value="OTHER">Other deduction</option>
          </MfgSelect>
          {deductionForm.deductionType !== 'FINE' ? (
            <MfgSelect
              value={deductionForm.schedule}
              onChange={(e) => setDeductionForm({ ...deductionForm, schedule: e.target.value })}
            >
              <option value="ONE_TIME">One-time</option>
              <option value="MONTHLY">Monthly EMI</option>
            </MfgSelect>
          ) : null}
          <MfgInput type="number" placeholder="Total amount ₹" value={deductionForm.amount} onChange={(e) => setDeductionForm({ ...deductionForm, amount: e.target.value })} />
          {deductionForm.schedule === 'MONTHLY' && deductionForm.deductionType !== 'FINE' ? (
            <MfgInput
              type="number"
              placeholder="Per month ₹"
              value={deductionForm.monthlyAmount}
              onChange={(e) => setDeductionForm({ ...deductionForm, monthlyAmount: e.target.value })}
            />
          ) : null}
          <MfgInput placeholder="Reason" value={deductionForm.reason} onChange={(e) => setDeductionForm({ ...deductionForm, reason: e.target.value })} />
          <MfgBtn size="sm" onClick={() => addFine.mutate()} disabled={!deductionForm.amount}>Add</MfgBtn>
        </div>
        <ul className="text-xs space-y-1">
          {deductions.map((d, i) => (
            <li key={i}>
              {d.deductionType}: {formatInr(Number(d.amount))}
              {d.schedule === 'MONTHLY' ? ` (${formatInr(Number(d.monthlyAmount ?? 0))}/mo)` : ''} — {d.reason}
            </li>
          ))}
        </ul>
      </MfgCard>
    </div>
  );
}

export { HrmLeaveTab } from '@/features/manufacturing/hrm/hrm-leave-desk';

export { HrmExitDesk as HrmExitTab } from '@/features/manufacturing/hrm/hrm-exit-desk';

export function HrmFaceEnroll({
  employeeId,
  onEnrolled,
}: {
  employeeId: string;
  onEnrolled?: () => void;
}) {
  const qc = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const enrollQ = useQuery({
    queryKey: ['mfg-face-enroll', employeeId],
    queryFn: () => manufacturingApi.hrmFaceEnrollment(employeeId),
  });
  const enrolled = (enrollQ.data as { enrollment?: { id?: string; status?: string }; punchReady?: boolean })
    ?.enrollment;
  const status = enrolled?.status;
  const pendingEnrollmentId = status === 'PENDING' && enrolled?.id ? String(enrolled.id) : null;
  const statusLine =
    status === 'ACTIVE'
      ? '✓ Active — employee can punch with face'
      : status === 'PENDING'
        ? 'Pending HR approval (from mobile self-enroll)'
        : status === 'REJECTED'
          ? 'Last photo rejected — capture a new face'
          : 'Not enrolled — required before face check-in';

  const enroll = useMutation({
    mutationFn: async () => {
      const video = videoRef.current;
      if (!video) throw new Error('Open camera first');
      const { dataUrl } = await captureSelfieWithLiveness(video);
      const blob = await fetch(dataUrl).then((r) => r.blob());
      const up = await manufacturingApi.uploadHrmDocument(new File([blob], 'face.jpg', { type: 'image/jpeg' }));
      return manufacturingApi.hrmEnrollFace(employeeId, up.url);
    },
    onSuccess: (data) => {
      const msg = (data as { message?: string })?.message;
      toast.success(msg ?? 'Face saved — attendance enabled');
      stream?.getTracks().forEach((t) => t.stop());
      setStream(null);
      enrollQ.refetch();
      qc.invalidateQueries({ queryKey: ['mfg-face-pending'] });
      qc.invalidateQueries({ queryKey: ['mfg-employees'] });
      qc.invalidateQueries({ queryKey: ['mfg-employees-all-stats'] });
      onEnrolled?.();
    },
    onError: (e) => toastApiError(e, 'Enrollment failed'),
  });

  const startCamera = async () => {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    setStream(s);
    if (videoRef.current) {
      videoRef.current.srcObject = s;
      await videoRef.current.play();
    }
  };

  const enrollLabel =
    status === 'ACTIVE' ? 'Re-enroll face' : status === 'PENDING' ? 'Replace & activate (HR)' : 'Enroll face';

  return (
    <MfgCard className="space-y-2">
      <h4 className="font-semibold text-sm">Face enrollment</h4>
      <p className="text-xs text-stone-600">{statusLine}</p>
      {pendingEnrollmentId ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 space-y-2">
          <p className="text-xs font-semibold text-amber-950">Mobile self-enroll — approve or reject</p>
          <FaceEnrollmentReviewActions
            enrollmentId={pendingEnrollmentId}
            compact
            onDone={() => void enrollQ.refetch()}
          />
        </div>
      ) : null}
      <video ref={videoRef} className="w-full rounded-xl bg-stone-900 aspect-[3/4] max-h-72 object-cover" playsInline muted />
      <div className="flex flex-wrap gap-2">
        {!stream ? (
          <MfgBtn size="sm" variant="secondary" onClick={startCamera}>
            <Camera className="h-4 w-4 mr-1 inline" />
            Open camera
          </MfgBtn>
        ) : (
          <MfgBtn size="sm" onClick={() => enroll.mutate()} disabled={enroll.isPending}>
            {enroll.isPending ? 'Saving…' : enrollLabel}
          </MfgBtn>
        )}
      </div>
    </MfgCard>
  );
}

export function HrmSelfieCheckIn({
  employeeId,
  onDone,
}: {
  employeeId: string;
  onDone?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const checkIn = useMutation({
    mutationFn: async () => {
      if (!preview) throw new Error('Capture photo first');
      const gps = await readGps();
      const blob = await fetch(preview).then((r) => r.blob());
      const file = new File([blob], 'checkin.jpg', { type: 'image/jpeg' });
      const up = await manufacturingApi.uploadHrmDocument(file);
      return manufacturingApi.hrmAttendancePunch({
        employeeId,
        punchType: 'CHECK_IN',
        punchSource: 'WEB',
        photoUrl: up.url,
        latitude: gps.latitude,
        longitude: gps.longitude,
      });
    },
    onSuccess: () => {
      toast.success('Selfie check-in recorded');
      stopCamera();
      onDone?.();
    },
    onError: (e) => {
      if (e instanceof GeolocationPositionError) toast.error('Enable GPS location for factory check-in');
      else toastApiError(e, 'Check-in failed');
    },
  });

  const startCamera = async () => {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    setStream(s);
    if (videoRef.current) {
      videoRef.current.srcObject = s;
      await videoRef.current.play();
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };

  const capture = async () => {
    const v = videoRef.current;
    if (!v) return;
    setCapturing(true);
    try {
      const { dataUrl } = await captureSelfieWithLiveness(v);
      setPreview(dataUrl);
      stopCamera();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Capture failed');
    } finally {
      setCapturing(false);
    }
  };

  return (
    <MfgCard className="space-y-3">
      <h4 className="font-semibold text-sm flex items-center gap-2"><Camera size={16} /> Factory selfie check-in</h4>
      <p className="text-xs text-stone-500">
        Free face match + GPS + liveness (blink/move). ₹0 cloud API — runs on your server.
      </p>
      {!preview ? (
        <>
          <video ref={videoRef} className="w-full max-w-xs rounded-lg bg-stone-900 aspect-video" playsInline muted />
          <canvas ref={canvasRef} className="hidden" />
          <div className="flex gap-2">
            {!stream ? (
              <MfgBtn size="sm" variant="secondary" onClick={startCamera}>Open camera</MfgBtn>
            ) : (
              <MfgBtn size="sm" onClick={capture} disabled={capturing}>{capturing ? 'Checking…' : 'Capture'}</MfgBtn>
            )}
          </div>
        </>
      ) : (
        <>
          <img src={preview} alt="Check-in" className="w-full max-w-xs rounded-lg" />
          <div className="flex gap-2">
            <MfgBtn size="sm" onClick={() => checkIn.mutate()} disabled={checkIn.isPending}>Submit check-in</MfgBtn>
            <MfgBtn size="sm" variant="ghost" onClick={() => setPreview(null)}>Retake</MfgBtn>
          </div>
        </>
      )}
    </MfgCard>
  );
}

export function HrmPayrollAdvanceDeductionDesk({
  employees,
  canManage,
}: {
  employees: Emp[];
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [advanceForm, setAdvanceForm] = useState({
    employeeId: '',
    amount: '',
    reason: '',
    recoveryMode: 'AUTO_CAP',
    monthlyRecoveryAmount: '',
    interestRatePctMonthly: '',
  });
  const [deductionForm, setDeductionForm] = useState({
    employeeId: '',
    amount: '',
    reason: '',
    deductionType: 'OTHER',
    schedule: 'ONE_TIME',
    monthlyAmount: '',
  });

  const addAdvance = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmAdvance({
        employeeId: advanceForm.employeeId,
        amount: Number(advanceForm.amount),
        reason: advanceForm.reason,
        recoveryMode: advanceForm.recoveryMode,
        monthlyRecoveryAmount:
          advanceForm.recoveryMode === 'FIXED_MONTHLY'
            ? Number(advanceForm.monthlyRecoveryAmount)
            : undefined,
        interestRatePctMonthly:
          advanceForm.interestRatePctMonthly !== ''
            ? Number(advanceForm.interestRatePctMonthly)
            : undefined,
      }),
    onSuccess: () => {
      toast.success('Advance saved — refresh preview');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-preview'] });
      setAdvanceForm({
        employeeId: advanceForm.employeeId,
        amount: '',
        reason: '',
        recoveryMode: 'AUTO_CAP',
        monthlyRecoveryAmount: '',
        interestRatePctMonthly: '',
      });
    },
    onError: (e) => toastApiError(e),
  });

  const addDeduction = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmDeduction({
        employeeId: deductionForm.employeeId,
        deductionType: deductionForm.deductionType,
        amount: Number(deductionForm.amount),
        reason: deductionForm.reason,
        schedule: deductionForm.schedule,
        monthlyAmount:
          deductionForm.schedule === 'MONTHLY' ? Number(deductionForm.monthlyAmount) : undefined,
      }),
    onSuccess: () => {
      toast.success('Deduction saved — refresh preview');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-preview'] });
      setDeductionForm({
        employeeId: deductionForm.employeeId,
        amount: '',
        reason: '',
        deductionType: 'OTHER',
        schedule: 'ONE_TIME',
        monthlyAmount: '',
      });
    },
    onError: (e) => toastApiError(e),
  });

  if (!canManage) return null;

  return (
    <MfgCard className="space-y-4">
      <h2 className="font-bold text-stone-900">Advances & scheduled deductions</h2>
      <p className="text-xs text-stone-500">
        Record salary advance (with EMI or one-time recovery) and optional monthly interest. Other deductions can be
        one-time or monthly EMI — payroll preview picks them up automatically.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-stone-200 p-3">
          <h3 className="text-sm font-semibold">Salary advance</h3>
          <MfgField label="Employee">
            <MfgSelect
              value={advanceForm.employeeId}
              onChange={(e) => setAdvanceForm({ ...advanceForm, employeeId: e.target.value })}
            >
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} {e.employeeCode ? `(${e.employeeCode})` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgInput
            type="number"
            placeholder="Amount ₹"
            value={advanceForm.amount}
            onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })}
          />
          <MfgSelect
            value={advanceForm.recoveryMode}
            onChange={(e) => setAdvanceForm({ ...advanceForm, recoveryMode: e.target.value })}
          >
            <option value="AUTO_CAP">Auto — max 30% of earned basic</option>
            <option value="FIXED_MONTHLY">Fixed monthly EMI</option>
            <option value="ONE_TIME">Recover full balance next run</option>
          </MfgSelect>
          {advanceForm.recoveryMode === 'FIXED_MONTHLY' ? (
            <MfgInput
              type="number"
              placeholder="EMI per month ₹"
              value={advanceForm.monthlyRecoveryAmount}
              onChange={(e) => setAdvanceForm({ ...advanceForm, monthlyRecoveryAmount: e.target.value })}
            />
          ) : null}
          <MfgInput
            type="number"
            placeholder="Interest % / month (optional)"
            value={advanceForm.interestRatePctMonthly}
            onChange={(e) => setAdvanceForm({ ...advanceForm, interestRatePctMonthly: e.target.value })}
          />
          <MfgInput
            placeholder="Reason"
            value={advanceForm.reason}
            onChange={(e) => setAdvanceForm({ ...advanceForm, reason: e.target.value })}
          />
          <MfgBtn
            size="sm"
            disabled={!advanceForm.employeeId || !advanceForm.amount || addAdvance.isPending}
            onClick={() => addAdvance.mutate()}
          >
            Record advance
          </MfgBtn>
        </div>
        <div className="space-y-2 rounded-xl border border-stone-200 p-3">
          <h3 className="text-sm font-semibold">Other deduction</h3>
          <MfgField label="Employee">
            <MfgSelect
              value={deductionForm.employeeId}
              onChange={(e) => setDeductionForm({ ...deductionForm, employeeId: e.target.value })}
            >
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} {e.employeeCode ? `(${e.employeeCode})` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgSelect
            value={deductionForm.schedule}
            onChange={(e) => setDeductionForm({ ...deductionForm, schedule: e.target.value })}
          >
            <option value="ONE_TIME">One-time (full in next payroll)</option>
            <option value="MONTHLY">Monthly EMI until cleared</option>
          </MfgSelect>
          <MfgInput
            type="number"
            placeholder="Total ₹"
            value={deductionForm.amount}
            onChange={(e) => setDeductionForm({ ...deductionForm, amount: e.target.value })}
          />
          {deductionForm.schedule === 'MONTHLY' ? (
            <MfgInput
              type="number"
              placeholder="Per month ₹"
              value={deductionForm.monthlyAmount}
              onChange={(e) => setDeductionForm({ ...deductionForm, monthlyAmount: e.target.value })}
            />
          ) : null}
          <MfgInput
            placeholder="Reason"
            value={deductionForm.reason}
            onChange={(e) => setDeductionForm({ ...deductionForm, reason: e.target.value })}
          />
          <MfgBtn
            size="sm"
            disabled={!deductionForm.employeeId || !deductionForm.amount || addDeduction.isPending}
            onClick={() => addDeduction.mutate()}
          >
            Add deduction
          </MfgBtn>
        </div>
      </div>
    </MfgCard>
  );
}

export function HrmPayrollLineEditor({
  runId,
  lines,
  status,
  showTds = false,
}: {
  runId: string;
  lines: Record<string, unknown>[];
  status: string;
  showTds?: boolean;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({
    incentives: '',
    branchIncentive: '',
    tdsDeduction: '',
    fineDeduction: '',
    advanceRecovery: '',
    advanceInterest: '',
    otherDeduction: '',
    manualAdjustment: '',
    incentiveNotes: '',
    lineNotes: '',
  });

  const save = useMutation({
    mutationFn: (lineId: string) =>
      manufacturingApi.updateHrmPayrollLine(runId, lineId, {
        incentives: form.incentives !== '' ? Number(form.incentives) : undefined,
        branchIncentive: form.branchIncentive !== '' ? Number(form.branchIncentive) : undefined,
        tdsDeduction: showTds && form.tdsDeduction !== '' ? Number(form.tdsDeduction) : undefined,
        fineDeduction: form.fineDeduction !== '' ? Number(form.fineDeduction) : undefined,
        advanceRecovery: form.advanceRecovery !== '' ? Number(form.advanceRecovery) : undefined,
        advanceInterest: form.advanceInterest !== '' ? Number(form.advanceInterest) : undefined,
        otherDeduction: form.otherDeduction !== '' ? Number(form.otherDeduction) : undefined,
        manualAdjustment: form.manualAdjustment !== '' ? Number(form.manualAdjustment) : undefined,
        incentiveNotes: form.incentiveNotes || undefined,
        lineNotes: form.lineNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Line updated');
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-runs'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-run', runId] });
    },
  });

  if (status !== 'DRAFT') return null;

  return (
    <MfgCard padding="sm" className="overflow-x-auto mt-4">
      <h3 className="font-semibold mb-2">Edit draft payroll lines</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-2xs uppercase text-stone-500 border-b">
            <th className="py-2 pr-3">Employee</th>
            <th className="py-2 pr-3">Other inc.</th>
            <th className="py-2 pr-3">Branch inc.</th>
            {showTds ? <th className="py-2 pr-3">TDS</th> : null}
            <th className="py-2 pr-3">Fine</th>
            <th className="py-2 pr-3">Advance</th>
            <th className="py-2 pr-3">Int.</th>
            <th className="py-2 pr-3">Other</th>
            <th className="py-2 pr-3">Manual ±</th>
            <th className="py-2 pr-3">Net</th>
            <th className="py-2">Edit</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id as string} className="border-b border-stone-100">
              <td className="py-2 pr-3">{(l.employee as { fullName?: string })?.fullName}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.incentives))}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.branchIncentive ?? 0))}</td>
              {showTds ? <td className="py-2 pr-3">{formatInr(Number(l.tdsDeduction ?? 0))}</td> : null}
              <td className="py-2 pr-3">{formatInr(Number(l.fineDeduction ?? 0))}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.advanceRecovery ?? 0))}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.advanceInterest ?? 0))}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.otherDeduction ?? 0))}</td>
              <td className="py-2 pr-3">{formatInr(Number(l.manualAdjustment ?? 0))}</td>
              <td className="py-2 pr-3 font-medium">{formatInr(Number(l.netPay))}</td>
              <td className="py-2">
                {editing === l.id ? (
                  <div className="flex flex-col gap-1 min-w-[200px]">
                    <MfgInput type="number" placeholder="Other incentives" value={form.incentives} onChange={(e) => setForm({ ...form, incentives: e.target.value })} />
                    <MfgInput type="number" placeholder="Branch incentive" value={form.branchIncentive} onChange={(e) => setForm({ ...form, branchIncentive: e.target.value })} />
                    {showTds ? (
                      <MfgInput type="number" placeholder="TDS" value={form.tdsDeduction} onChange={(e) => setForm({ ...form, tdsDeduction: e.target.value })} />
                    ) : null}
                    <MfgInput type="number" placeholder="Fine" value={form.fineDeduction} onChange={(e) => setForm({ ...form, fineDeduction: e.target.value })} />
                    <MfgInput type="number" placeholder="Advance recovery" value={form.advanceRecovery} onChange={(e) => setForm({ ...form, advanceRecovery: e.target.value })} />
                    <MfgInput type="number" placeholder="Advance interest" value={form.advanceInterest} onChange={(e) => setForm({ ...form, advanceInterest: e.target.value })} />
                    <MfgInput type="number" placeholder="Other deduction" value={form.otherDeduction} onChange={(e) => setForm({ ...form, otherDeduction: e.target.value })} />
                    <MfgInput type="number" placeholder="Manual adjust (+/−)" value={form.manualAdjustment} onChange={(e) => setForm({ ...form, manualAdjustment: e.target.value })} />
                    <MfgInput placeholder="Incentive notes" value={form.incentiveNotes} onChange={(e) => setForm({ ...form, incentiveNotes: e.target.value })} />
                    <MfgInput placeholder="Line notes" value={form.lineNotes} onChange={(e) => setForm({ ...form, lineNotes: e.target.value })} />
                    <MfgBtn size="sm" onClick={() => save.mutate(l.id as string)}>Save</MfgBtn>
                  </div>
                ) : (
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditing(l.id as string);
                      setForm({
                        incentives: String(l.incentives ?? ''),
                        branchIncentive: String(l.branchIncentive ?? ''),
                        tdsDeduction: String(l.tdsDeduction ?? ''),
                        fineDeduction: String(l.fineDeduction ?? ''),
                        advanceRecovery: String(l.advanceRecovery ?? ''),
                        advanceInterest: String(l.advanceInterest ?? ''),
                        otherDeduction: String(l.otherDeduction ?? ''),
                        manualAdjustment: String(l.manualAdjustment ?? ''),
                        incentiveNotes: String(l.incentiveNotes ?? ''),
                        lineNotes: String(l.lineNotes ?? ''),
                      });
                    }}
                  >
                    Edit
                  </MfgBtn>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </MfgCard>
  );
}

export function HrmFieldRoutePanel({
  employeeId,
  from,
  to,
}: {
  employeeId: string;
  from: string;
  to: string;
}) {
  const qc = useQueryClient();
  const [visitNote, setVisitNote] = useState('');

  const routesQ = useQuery({
    queryKey: ['mfg-hrm-field-routes', employeeId, from, to],
    queryFn: () => manufacturingApi.hrmFieldRoutes(from, to, employeeId),
    enabled: !!employeeId,
  });

  const pings = (routesQ.data?.pings ?? []) as Array<{
    id: string;
    recordedAt: string;
    latitude: number;
    longitude: number;
    visitNote?: string;
    pingType?: string;
  }>;

  const ping = useMutation({
    mutationFn: async (pingType: 'CHECK_IN' | 'VISIT' | 'CHECK_OUT') => {
      const gps = await readGps();
      return manufacturingApi.fieldRoutePing({
        employeeId,
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyM: gps.accuracyM,
        visitNote: visitNote || undefined,
        pingType,
      });
    },
    onSuccess: () => {
      toast.success('Route point saved');
      setVisitNote('');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-field-routes'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
    },
    onError: (e) => {
      if (e instanceof GeolocationPositionError) toast.error('Enable GPS for sales route tracking');
      else toastApiError(e, 'Route ping failed');
    },
  });

  return (
    <MfgCard className="space-y-3">
      <h4 className="font-semibold text-sm flex items-center gap-2"><MapPin size={16} /> Sales / field route</h4>
      <p className="text-xs text-stone-500">Multiple GPS pings per day — check-in, shop visits, check-out.</p>
      <MfgInput placeholder="Visit note (shop name, area…)" value={visitNote} onChange={(e) => setVisitNote(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <MfgBtn size="sm" variant="secondary" onClick={() => ping.mutate('CHECK_IN')} disabled={ping.isPending}>Route start</MfgBtn>
        <MfgBtn size="sm" onClick={() => ping.mutate('VISIT')} disabled={ping.isPending}>Visit ping</MfgBtn>
        <MfgBtn size="sm" variant="ghost" onClick={() => ping.mutate('CHECK_OUT')} disabled={ping.isPending}>Route end</MfgBtn>
      </div>
      <ul className="space-y-2 text-sm max-h-48 overflow-y-auto">
        {pings.map((p) => (
          <li key={p.id} className="flex justify-between gap-2 border-b border-stone-50 py-1">
            <span>
              <span className="text-2xs uppercase text-amber-800 bg-amber-50 px-1 rounded">{p.pingType ?? 'VISIT'}</span>
              {' '}{new Date(p.recordedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              {p.visitNote ? <span className="text-stone-500"> · {p.visitNote}</span> : null}
            </span>
            <a href={mapsUrl(p.latitude, p.longitude)} target="_blank" rel="noreferrer" className="text-amber-700 text-xs underline shrink-0">Map</a>
          </li>
        ))}
        {!pings.length && <li className="text-stone-400 text-xs">No route pings in this period</li>}
      </ul>
    </MfgCard>
  );
}

export function HrmFactoryGeoConfig({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const geoQ = useQuery({ queryKey: ['mfg-hrm-geo'], queryFn: () => manufacturingApi.hrmGeoConfig() });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: () => manufacturingApi.settings() });
  const cfg = (geoQ.data?.hrmConfig ?? {}) as Record<string, unknown>;
  const [form, setForm] = useState({
    factoryLatitude: '',
    factoryLongitude: '',
    geofenceRadiusMeters: '200',
    requireGeofenceForFactoryCheckIn: false,
  });

  useEffect(() => {
    if (cfg.factoryLatitude != null) {
      setForm({
        factoryLatitude: String(cfg.factoryLatitude),
        factoryLongitude: String(cfg.factoryLongitude ?? ''),
        geofenceRadiusMeters: String(cfg.geofenceRadiusMeters ?? 200),
        requireGeofenceForFactoryCheckIn: Boolean(cfg.requireGeofenceForFactoryCheckIn),
      });
    }
  }, [cfg.factoryLatitude, cfg.factoryLongitude, cfg.geofenceRadiusMeters, cfg.requireGeofenceForFactoryCheckIn]);

  const save = useMutation({
    mutationFn: async () => {
      const existing = (settingsQ.data as { settings?: Record<string, unknown> })?.settings ?? {};
      const prevHrm = (existing.hrmConfig as Record<string, unknown>) ?? {};
      const hrmConfig = {
        ...prevHrm,
        factoryLatitude: form.factoryLatitude ? Number(form.factoryLatitude) : undefined,
        factoryLongitude: form.factoryLongitude ? Number(form.factoryLongitude) : undefined,
        geofenceRadiusMeters: form.geofenceRadiusMeters ? Number(form.geofenceRadiusMeters) : 200,
        requireGeofenceForFactoryCheckIn: form.requireGeofenceForFactoryCheckIn,
      };
      return manufacturingApi.updateSettings({ ...existing, hrmConfig });
    },
    onSuccess: () => {
      toast.success('Factory GPS saved');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-geo'] });
      qc.invalidateQueries({ queryKey: ['mfg-settings'] });
    },
    onError: (e) => toastApiError(e),
  });

  const useMyLocation = async () => {
    try {
      const gps = await readGps();
      setForm((f) => ({
        ...f,
        factoryLatitude: String(gps.latitude),
        factoryLongitude: String(gps.longitude),
      }));
      toast.success('Factory location captured');
    } catch {
      toast.error('Enable GPS to capture factory location');
    }
  };

  if (!canManage) return null;

  return (
    <MfgCard className="lg:col-span-3">
      <h3 className="font-semibold mb-2">Factory GPS & geofence</h3>
      <p className="text-xs text-stone-500 mb-3">Plant employees must be within radius for selfie check-in when geofence is enabled.</p>
      <div className="grid gap-3 sm:grid-cols-4 items-end">
        <MfgField label="Factory latitude">
          <MfgInput value={form.factoryLatitude} onChange={(e) => setForm({ ...form, factoryLatitude: e.target.value })} placeholder="17.3850" />
        </MfgField>
        <MfgField label="Factory longitude">
          <MfgInput value={form.factoryLongitude} onChange={(e) => setForm({ ...form, factoryLongitude: e.target.value })} placeholder="78.4867" />
        </MfgField>
        <MfgField label="Radius (meters)">
          <MfgInput type="number" value={form.geofenceRadiusMeters} onChange={(e) => setForm({ ...form, geofenceRadiusMeters: e.target.value })} />
        </MfgField>
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.requireGeofenceForFactoryCheckIn}
              onChange={(e) => setForm({ ...form, requireGeofenceForFactoryCheckIn: e.target.checked })}
            />
            Enforce geofence on selfie check-in
          </label>
          <div className="flex gap-2">
            <MfgBtn size="sm" variant="secondary" onClick={useMyLocation}>Use my GPS</MfgBtn>
            <MfgBtn size="sm" onClick={() => save.mutate()} disabled={save.isPending}>Save</MfgBtn>
          </div>
        </div>
      </div>
    </MfgCard>
  );
}

export function HrmAttendanceOpsPanel({
  from,
  to,
  employeeId,
  canManage,
}: {
  from: string;
  to: string;
  employeeId?: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const punchesQ = useQuery({
    queryKey: ['mfg-hrm-punches', from, to, employeeId],
    queryFn: () => manufacturingApi.hrmAttendancePunches(from, to, employeeId),
  });
  const flagsQ = useQuery({
    queryKey: ['mfg-hrm-flags'],
    queryFn: () => manufacturingApi.hrmAttendanceFlags(false),
    enabled: canManage,
  });
  const sitesQ = useQuery({
    queryKey: ['mfg-hrm-work-sites'],
    queryFn: () => manufacturingApi.hrmWorkSites(),
    enabled: canManage,
  });

  const punches = (punchesQ.data?.punches ?? []) as Array<{
    id: string;
    punchedAt: string;
    punchType: string;
    punchSource: string;
    confidenceScore?: number;
    livenessScore?: number;
    latitude?: number;
    longitude?: number;
    employee?: { fullName?: string };
    workSite?: { name?: string };
  }>;

  const flags = (flagsQ.data as {
    flags?: Array<{
      id: string;
      flagType: string;
      message: string;
      severity: string;
      metadata?: Record<string, unknown>;
      employee?: { fullName?: string };
    }>;
  })?.flags ?? [];
  const sites = (sitesQ.data as { sites?: Array<{ id: string; name: string; siteType: string; code: string }> })?.sites ?? [];

  const reviewFlag = useMutation({
    mutationFn: (id: string) => manufacturingApi.hrmReviewAttendanceFlag(id),
    onSuccess: () => {
      toast.success('Flag reviewed');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-flags'] });
    },
    onError: (e) => toastApiError(e),
  });

  const reviewHrVerify = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      manufacturingApi.hrmReviewHrVerifyAttendanceFlag(id, { decision }),
    onSuccess: (_, v) => {
      toast.success(v.decision === 'APPROVED' ? 'Attendance approved' : 'Request rejected');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-flags'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-punches'] });
    },
    onError: (e) => toastApiError(e),
  });

  const [siteForm, setSiteForm] = useState({ code: '', name: '', siteType: 'STALL' });
  const addSite = useMutation({
    mutationFn: () => manufacturingApi.createHrmWorkSite(siteForm),
    onSuccess: () => {
      toast.success('Work site added');
      setSiteForm({ code: '', name: '', siteType: 'STALL' });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-work-sites'] });
    },
    onError: (e) => toastApiError(e),
  });

  return (
    <div className="space-y-4">
      <MfgCard padding="sm" className="overflow-x-auto">
        <h3 className="font-semibold mb-2">Attendance punches (audit trail)</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b">
              <th className="py-2 pr-3">Time</th>
              <th className="py-2 pr-3">Employee</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 pr-3">Confidence</th>
              <th className="py-2 pr-3">Site</th>
            </tr>
          </thead>
          <tbody>
            {punches.map((p) => (
              <tr key={p.id} className="border-b border-stone-50">
                <td className="py-2 pr-3">{new Date(p.punchedAt).toLocaleString('en-IN')}</td>
                <td className="py-2 pr-3">{p.employee?.fullName}</td>
                <td className="py-2 pr-3">{p.punchType}</td>
                <td className="py-2 pr-3">{p.punchSource}</td>
                <td className="py-2 pr-3">
                  {p.confidenceScore != null ? `${(p.confidenceScore * 100).toFixed(0)}%` : '—'}
                </td>
                <td className="py-2 pr-3">{p.workSite?.name ?? '—'}</td>
              </tr>
            ))}
            {!punches.length && (
              <tr><td colSpan={6} className="py-4 text-stone-400 text-center">No punches in period</td></tr>
            )}
          </tbody>
        </table>
      </MfgCard>

      {canManage && (
        <>
          <MfgCard>
            <h3 className="font-semibold mb-2">Anomaly flags (human review)</h3>
            <ul className="space-y-2 text-sm">
              {flags.map((f) => (
                <li key={f.id} className="flex flex-col sm:flex-row sm:justify-between gap-2 border-b border-stone-50 py-2">
                  <span>
                    <span className="text-2xs uppercase bg-red-50 text-red-800 px-1 rounded">{f.severity}</span>
                    {f.employee?.fullName ? ` ${f.employee.fullName} · ` : ' '}
                    {f.message}
                    {f.flagType === 'PUNCH_HR_VERIFY_PENDING' && typeof f.metadata?.photoUrl === 'string' ? (
                      <a
                        href={f.metadata.photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-xs text-emerald-700 underline"
                      >
                        View photo
                      </a>
                    ) : null}
                  </span>
                  {f.flagType === 'PUNCH_HR_VERIFY_PENDING' ? (
                    <span className="flex gap-2 shrink-0">
                      <MfgBtn
                        size="sm"
                        onClick={() => reviewHrVerify.mutate({ id: f.id, decision: 'APPROVED' })}
                        disabled={reviewHrVerify.isPending}
                      >
                        Approve punch
                      </MfgBtn>
                      <MfgBtn
                        size="sm"
                        variant="ghost"
                        onClick={() => reviewHrVerify.mutate({ id: f.id, decision: 'REJECTED' })}
                        disabled={reviewHrVerify.isPending}
                      >
                        Reject
                      </MfgBtn>
                    </span>
                  ) : (
                    <MfgBtn size="sm" variant="ghost" onClick={() => reviewFlag.mutate(f.id)}>Review</MfgBtn>
                  )}
                </li>
              ))}
              {!flags.length && <li className="text-stone-400">No open flags</li>}
            </ul>
          </MfgCard>

          <MfgCard>
            <h3 className="font-semibold mb-2">Work sites (factory / stall / event)</h3>
            <div className="grid gap-2 sm:grid-cols-4 mb-3">
              <MfgInput placeholder="Code" value={siteForm.code} onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })} />
              <MfgInput placeholder="Name" value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} />
              <MfgSelect value={siteForm.siteType} onChange={(e) => setSiteForm({ ...siteForm, siteType: e.target.value })}>
                <option value="FACTORY">Factory</option>
                <option value="STALL">Stall</option>
                <option value="EVENT">Event</option>
                <option value="WAREHOUSE">Warehouse</option>
                <option value="OFFICE">Office</option>
              </MfgSelect>
              <MfgBtn size="sm" onClick={() => addSite.mutate()} disabled={!siteForm.code || !siteForm.name}>Add site</MfgBtn>
            </div>
            <ul className="text-sm space-y-1">
              {sites.map((s) => (
                <li key={s.id}>{s.name} <span className="text-stone-400">({s.siteType}) · {s.code}</span></li>
              ))}
            </ul>
          </MfgCard>
        </>
      )}
    </div>
  );
}
