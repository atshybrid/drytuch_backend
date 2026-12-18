// Data contract. Map existing branch-operations (tools/service + hygiene) APIs in ONE adapter. Do not rename fields.
export type Category = 'Tools & service' | 'Hygiene';
export type Frequency = 'Daily' | 'Weekly' | 'Monthly';
export type OpsTask = { id: string; name: string; category: Category; frequency: Frequency; everyDays: number; dueTime?: string; checklist?: string[]; icon: 'spray' | 'tv' | 'generator' | 'bike' | 'sim' | 'other' };
//   name Title case ("Farm & shop cleaning", fix "FARM & SHOP CLAENING"). dueTime "10:00" only for Daily tasks (time-based). everyDays = 1 | 7 | 30.
export type OpsLog = { id: string; taskId: string; date: string; time: string; by: string; photoCount: number; photoUris?: string[]; checklistDone?: number; amount?: number; note?: string }; // date "2026-10-27"
export type OpsData = { branchCode: string; todayISO: string; nowHHmm: string; monthLabel: string; tasks: OpsTask[]; logs: OpsLog[] };   // logs = all logs of the current month PLUS the latest log before the month for each task
export type SaveLog = { taskId: string; photoUris: string[]; checklistDone?: number; amount?: number; note?: string };           // server stamps date/time/by
