'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ScanFace } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { captureSelfieWithLiveness } from '@/lib/face-attendance';
import { ApiError } from '@/lib/api/client';

type Props = {
  employeeId: string;
  punchType: 'CHECK_IN' | 'CHECK_OUT';
  onSuccess: () => void;
};

export function AttendanceFacePunch({ employeeId, punchType, onSuccess }: Props) {
  const qc = useQueryClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<'enroll' | 'punch'>('punch');

  const enrollQ = useQuery({
    queryKey: ['mfg-face-enroll', employeeId],
    queryFn: () => manufacturingApi.hrmFaceEnrollment(employeeId),
  });
  const enrollPayload = enrollQ.data as {
    enrollment?: { status?: string };
    punchReady?: boolean;
  };
  const enrollStatus = enrollPayload?.enrollment?.status;
  const punchReady = enrollPayload?.punchReady === true || enrollStatus === 'ACTIVE';
  const pendingApproval = enrollStatus === 'PENDING';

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
      toast.success(msg ?? 'Face saved');
      stopCamera();
      enrollQ.refetch();
      qc.invalidateQueries({ queryKey: ['mfg-face-pending'] });
      setMode('punch');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Enrollment failed'),
  });

  const punch = useMutation({
    mutationFn: async () => {
      const video = videoRef.current;
      if (!video) throw new Error('Open camera first');
      const { dataUrl, hasFace, livenessOk } = await captureSelfieWithLiveness(video);
      if (!hasFace || !livenessOk) throw new Error('Face not detected — look at the camera');
      const blob = await fetch(dataUrl).then((r) => r.blob());
      const up = await manufacturingApi.uploadHrmDocument(new File([blob], 'punch.jpg', { type: 'image/jpeg' }));
      let latitude: number | undefined;
      let longitude: number | undefined;
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) =>
          navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000 }),
        );
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      } catch {
        /* optional GPS */
      }
      return manufacturingApi.hrmAttendancePunch({
        employeeId,
        punchType,
        punchSource: 'MOBILE',
        photoUrl: up.url,
        latitude,
        longitude,
      });
    },
    onSuccess: () => {
      toast.success(punchType === 'CHECK_IN' ? 'Face check-in recorded' : 'Face check-out recorded');
      stopCamera();
      setSheetOpen(false);
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att-today', employeeId] });
      onSuccess();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Punch failed'),
  });

  const openSheet = async () => {
    setMode(punchReady ? 'punch' : 'enroll');
    setSheetOpen(true);
    await startCamera();
  };

  const closeSheet = () => {
    stopCamera();
    setSheetOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void openSheet()}
        className="flex w-full min-h-12 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 text-sm font-semibold text-emerald-900"
      >
        <ScanFace size={18} />
        {pendingApproval ? 'Face pending HR approval' : punchReady ? 'Face attendance' : 'Enroll face & attend'}
      </button>

      <MobileBottomSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={mode === 'enroll' ? 'Enroll your face' : punchType === 'CHECK_IN' ? 'Face check-in' : 'Face check-out'}
        footer={
          <button
            type="button"
            disabled={!stream || enroll.isPending || punch.isPending}
            onClick={() => (mode === 'enroll' ? enroll.mutate() : punch.mutate())}
            className="flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-50"
          >
            <Camera size={16} />
            {mode === 'enroll' ? 'Save face' : 'Capture & punch'}
          </button>
        }
      >
        <div className="space-y-3 pb-2">
          <p className="text-xs text-stone-500">
            {mode === 'enroll'
              ? 'One-time setup. Hold still and blink when prompted.'
              : 'Look at the camera — we verify your face before recording punch.'}
          </p>
          <video ref={videoRef} className="w-full rounded-2xl bg-stone-900 aspect-[3/4] object-cover" playsInline muted />
          {!stream ? (
            <button type="button" onClick={() => void startCamera()} className="w-full min-h-10 rounded-xl border border-stone-200 text-sm font-semibold">
              Open camera
            </button>
          ) : null}
        </div>
      </MobileBottomSheet>
    </>
  );
}
