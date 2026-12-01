import type { ComponentProps } from 'react';
import { StudentHomeView } from '../components/StudentHomeView.tsx';

export type StudentDashboardProps = ComponentProps<typeof StudentHomeView>;

export function StudentDashboard(props: StudentDashboardProps) {
  return <StudentHomeView {...props} />;
}
