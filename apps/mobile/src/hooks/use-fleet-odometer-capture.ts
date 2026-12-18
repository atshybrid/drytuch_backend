import { useCallback, useState } from 'react';
import {
  type FleetOdometerReadingType,
  fleetOdometerBusyMessage,
  fleetOdometerRunOcr,
  fleetOdometerSaveReading,
  fleetOdometerScanErrorMessage,
  type FleetOdometerBusyPhase,
} from '../lib/fleet-odometer-capture-service';

type Params = {
  vehicleId: string;
  retailBranchId: string;
  logDate: string;
  readingType: FleetOdometerReadingType;
  lastKnownKm: number;
  onSaved: (km: number) => void;
};

export function useFleetOdometerCapture({
  vehicleId,
  retailBranchId,
  logDate,
  readingType,
  lastKnownKm,
  onSaved,
}: Params) {
  const [busyPhase, setBusyPhase] = useState<FleetOdometerBusyPhase>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [status, setStatus] = useState('Point camera at odometer — tap Scan odometer when ready');
  const [candidates, setCandidates] = useState<number[]>([]);
  const [selectedKm, setSelectedKm] = useState<number | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrEngine, setOcrEngine] = useState<string | undefined>();
  const [canRetry, setCanRetry] = useState(false);

  const working = busyPhase !== null;

  const saveReading = useCallback(async () => {
    if (!photoUri || selectedKm == null || selectedKm <= 0 || working) return;
    setBusyPhase('save');
    setStatus(`Saving ${selectedKm.toLocaleString('en-IN')} km…`);
    try {
      const savedKm = await fleetOdometerSaveReading({
        photoUri,
        vehicleId,
        retailBranchId,
        logDate,
        readingType,
        selectedKm,
        liveOcrText: ocrText,
      });
      setBusyPhase(null);
      onSaved(savedKm);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Save failed — fix selection or scan again');
      setBusyPhase(null);
      setCanRetry(true);
    }
  }, [
    photoUri,
    selectedKm,
    working,
    vehicleId,
    retailBranchId,
    logDate,
    readingType,
    ocrText,
    onSaved,
  ]);

  const processPhoto = useCallback(
    async (uri: string) => {
      setPhotoUri(uri);
      setBusyPhase('ocr');
      setStatus('Reading digits on device (ML Kit)…');
      setCandidates([]);
      setSelectedKm(null);
      setOcrText('');
      setOcrEngine(undefined);
      setCanRetry(false);

      try {
        const { text, candidates: found, hint, engine } = await fleetOdometerRunOcr(uri, lastKnownKm);
        setOcrText(text);
        setCandidates(found);
        setOcrEngine(engine);

        if (!found.length) {
          const preview = text.slice(0, 48);
          const noKmMsg = text
            ? 'No km in scan (' + preview + ') - scan again'
            : 'No digits detected - scan again';
          setStatus(hint ?? noKmMsg);
          setBusyPhase(null);
          setCanRetry(true);
          return;
        }

        setSelectedKm(found[0]);
        setStatus('Select the correct km, then tap Save reading');
        setBusyPhase(null);
      } catch (e) {
        setStatus(fleetOdometerScanErrorMessage(e));
        setBusyPhase(null);
        setCanRetry(true);
      }
    },
    [lastKnownKm],
  );

  const captureAndRead = useCallback(
    async (takeSnapshot: () => Promise<string | null>) => {
      if (working) return;
      setBusyPhase('capture');
      setStatus('Capturing…');
      setCanRetry(false);

      try {
        const uri = await takeSnapshot();
        if (!uri) {
          setStatus('Capture failed — try again');
          setBusyPhase(null);
          setCanRetry(true);
          return;
        }
        await processPhoto(uri);
      } catch {
        setBusyPhase(null);
        setCanRetry(true);
      }
    },
    [processPhoto, working],
  );

  const resetForRescan = useCallback(() => {
    if (working) return;
    setPhotoUri(null);
    setCandidates([]);
    setSelectedKm(null);
    setOcrText('');
    setOcrEngine(undefined);
    setCanRetry(false);
    setStatus('Point camera at odometer — tap Scan odometer when ready');
  }, [working]);

  const blockingModal = busyPhase === 'capture' || busyPhase === 'ocr';
  const saving = busyPhase === 'save';

  return {
    working,
    busyPhase,
    blockingModal,
    saving,
    busyMessage: fleetOdometerBusyMessage(busyPhase),
    photoUri,
    status,
    candidates,
    selectedKm,
    setSelectedKm,
    ocrText,
    ocrEngine,
    canRetry,
    captureAndRead,
    saveReading: () => void saveReading(),
    resetForRescan,
  };
}
