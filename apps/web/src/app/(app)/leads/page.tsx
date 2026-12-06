import { Suspense } from 'react';
import { LeadsPage } from '@/features/leads/components/leads-page';

export default function LeadsRoute() {
  return (
    <Suspense>
      <LeadsPage />
    </Suspense>
  );
}
