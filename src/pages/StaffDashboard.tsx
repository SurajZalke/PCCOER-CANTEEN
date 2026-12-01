import type { ComponentProps } from 'react';
import { AdminDashboardView } from '../components/AdminDashboardView.tsx';

export type StaffDashboardProps = ComponentProps<typeof AdminDashboardView>;

export function StaffDashboard(props: StaffDashboardProps) {
  return <AdminDashboardView {...props} />;
}
