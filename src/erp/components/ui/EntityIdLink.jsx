import { Link } from 'react-router-dom';
import { cx } from './cx';

/** Profile destinations used across list screens. */
export const employeeProfilePath = (id) => (id ? `/app/employees/${id}` : null);
export const studentProfilePath = (id) => (id ? `/app/student-admission/students/${id}` : null);

const linkClass = 'font-semibold text-primary hover:text-primary-700 hover:underline';

/**
 * Blue clickable ID that opens the entity detail page.
 * Stops row-click bubbling so DataTable `onRowClick` still works for other cells.
 */
export function EntityIdLink({
  to,
  children,
  className,
  title,
  stopPropagation = true,
}) {
  const label = children == null || children === '' ? null : children;
  if (!to || label == null) {
    return <span className={cx('text-ink-muted', className)}>{label ?? '—'}</span>;
  }
  return (
    <Link
      to={to}
      title={title}
      className={cx(linkClass, className)}
      onClick={stopPropagation ? (event) => event.stopPropagation() : undefined}
    >
      {label}
    </Link>
  );
}

/** Employee / staff ID → `/app/employees/:id`. Prefers `staffId` when the row is not the staff record. */
export function EmployeeIdLink({
  id,
  staffId,
  children,
  className,
  title = 'Open employee profile',
  stopPropagation = true,
}) {
  return (
    <EntityIdLink
      to={employeeProfilePath(staffId || id)}
      className={className}
      title={title}
      stopPropagation={stopPropagation}
    >
      {children}
    </EntityIdLink>
  );
}

/** Student admission / student ID → `/app/student-admission/students/:id`. Prefers `studentId` on attendance rows. */
export function StudentIdLink({
  id,
  studentId,
  children,
  className,
  title = 'Open student profile',
  stopPropagation = true,
}) {
  return (
    <EntityIdLink
      to={studentProfilePath(studentId || id)}
      className={className}
      title={title}
      stopPropagation={stopPropagation}
    >
      {children}
    </EntityIdLink>
  );
}

/** DataTable column for employeeNo / Emp ID. Uses `staffId || id` unless `idKey` is set. */
export function employeeIdColumn({
  key = 'employeeNo',
  header = 'Employee ID',
  sortable = false,
  idKey,
  ...rest
} = {}) {
  return {
    key,
    header,
    sortable,
    render: (row) => (
      <EmployeeIdLink id={idKey ? row[idKey] : (row.staffId || row.id)}>
        {row[key] || row.employeeNo || '—'}
      </EmployeeIdLink>
    ),
    exportValue: (row) => row[key] || row.employeeNo || '',
    ...rest,
  };
}

/** DataTable column for admissionNo / Admn. No. Uses `studentId || id` unless `idKey` is set. */
export function studentIdColumn({
  key = 'admissionNo',
  header = 'Admission No',
  sortable = false,
  idKey,
  ...rest
} = {}) {
  return {
    key,
    header,
    sortable,
    render: (row) => (
      <StudentIdLink id={idKey ? row[idKey] : (row.studentId || row.id)}>
        {row[key] || row.admissionNo || '—'}
      </StudentIdLink>
    ),
    exportValue: (row) => row[key] || row.admissionNo || '',
    ...rest,
  };
}
