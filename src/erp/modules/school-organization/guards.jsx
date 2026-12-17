import { useAuth } from '../../auth';
import { ErrorState } from '../../components/ui';

export function OrganizationOnly({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'school-super-admin') {
    return (
      <ErrorState
        title="Organization administration is not available for this account"
        error="This area is only for School Super Admin."
      />
    );
  }
  return children;
}

export function PlatformOnly({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'super-admin') {
    return (
      <ErrorState
        title="Platform organization tools are not available for this account"
        error="This area is only for platform administrators."
      />
    );
  }
  return children;
}
