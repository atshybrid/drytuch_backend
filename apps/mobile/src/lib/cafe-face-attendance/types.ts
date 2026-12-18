export type CafeFaceCaptureResult = {
  uri: string;
  name: string;
  type: string;
  livenessOk: boolean;
  /** Future: on-device 1:1 score before API */
  localMatchScore?: number;
  provider: 'expo-motion' | 'faceaisdk' | 'image-picker';
};

export type CafeFaceAttendanceProvider = {
  readonly id: string;
  captureForPunch(args: { punchType: 'CHECK_IN' | 'CHECK_OUT' }): Promise<CafeFaceCaptureResult>;
};
