import type { MobileCardField } from '@/components/mobile/MobileDataCard';
import type { Employee } from './employee.types';

export function employeeMobileFields(employee: Employee): MobileCardField[] {
  return [
    { label: 'Shift', value: employee.shift?.name ?? '—' },
    {
      label: 'Attendance',
      value: '—',
    },
  ];
}

export function employeeStatusChip(employee: Employee) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-bold ${
        employee.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500'
      }`}
    >
      {employee.isActive ? 'Active' : 'Inactive'}
    </span>
  );
}
