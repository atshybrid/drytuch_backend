import { BadRequestException } from '@nestjs/common';

function parseHmToMinutes(hm: string): number {
  const raw = hm.trim();
  const [h, m] = raw.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 21 * 60 + 30;
  return h * 60 + m;
}

/** IST instant when the employee shift ends for a given work date. */
export function shiftEndInstantIst(
  workDate: string,
  endTime: string,
  startTime?: string | null,
): Date {
  const endHm = (endTime ?? '21:30').trim();
  const end = new Date(`${workDate}T${endHm.length === 5 ? endHm : '21:30'}:00+05:30`);
  if (startTime) {
    const startMin = parseHmToMinutes(startTime);
    const endMin = parseHmToMinutes(endHm);
    if (endMin <= startMin) {
      return new Date(end.getTime() + 24 * 3600 * 1000);
    }
  }
  return end;
}

export function formatIstHm(d: Date): string {
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function assertCheckoutNotBeforeShiftEnd(
  punchedAt: Date,
  workDate: string,
  endTime: string,
  startTime?: string | null,
): void {
  const shiftEnd = shiftEndInstantIst(workDate, endTime, startTime);
  if (punchedAt.getTime() < shiftEnd.getTime()) {
    throw new BadRequestException(
      `Check-out is allowed only after shift end (${formatIstHm(shiftEnd)} IST). Close counter and try again later, or ask your manager if this was a mistake.`,
    );
  }
}
