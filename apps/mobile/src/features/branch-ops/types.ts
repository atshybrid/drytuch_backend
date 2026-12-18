export type Category = 'Tools & service' | 'Hygiene';
export type Frequency = 'Daily' | 'Weekly' | 'Monthly';
export type OpsTask = {
  id: string;
  name: string;
  category: Category;
  frequency: Frequency;
  everyDays: number;
  dueTime?: string;
  checklist?: string[];
  icon: 'spray' | 'tv' | 'generator' | 'bike' | 'sim' | 'other';
  requiresPhoto?: boolean;
  requiresAmount?: boolean;
};
export type OpsLog = {
  id: string;
  taskId: string;
  date: string;
  time: string;
  by: string;
  photoCount: number;
  photoUris?: string[];
  checklistDone?: number;
  amount?: number;
  note?: string;
};
export type OpsData = {
  branchCode: string;
  todayISO: string;
  nowHHmm: string;
  monthLabel: string;
  tasks: OpsTask[];
  logs: OpsLog[];
};
export type SaveLog = {
  taskId: string;
  photoUris: string[];
  checklistDone?: number;
  amount?: number;
  note?: string;
};
