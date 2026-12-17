// Shared UI kit. Import from 'src/components/ui' (see MODULE_CONVENTIONS.md).
export { cx } from './cx';
export { Button, IconButton, buttonClasses, BUTTON_VARIANTS, BUTTON_SIZES } from './Button';
export { Badge, StatusPill, STATUS_TONES, humanize } from './Badge';
export { Card, StatCard } from './Card';
export { KpiTile } from './KpiTile';
export { CountUp, useCountUp, parseCountable } from './CountUp';
export {
  Spinner, Skeleton, SkeletonRows, PageSkeleton, EmptyState, ErrorState, messageOf,
  SchoolLoadingAnimation, PageLoadingState, useLoadingPhase,
} from './Feedback';
export { Modal, ConfirmDialog, Drawer, useFocusTrap } from './Modal';
export {
  Tabs, NavPills, ShellTabsProvider, ShellTabsSlot, useHideShellTabs,
} from './Tabs';
export {
  PageHeader, Breadcrumbs, FilterBar, FilterSelect, FilterInput,
} from './Layout';
export { Pagination, pageWindow } from './Pagination';
export {
  DataTable, useServerTable, useDebouncedValue, applyClientTable,
} from './DataTable';
export {
  listRows, prependServerRow, patchServerRow, refreshServerTable,
} from './serverTableCache';
export {
  toCsv, downloadText, useCsvExport, cellValue,
} from './csv';
export {
  Form, FormActions, FormError, FormField, useFieldIds, useZodForm, useAsyncOptions,
  TextInput, Textarea, Select, MultiSelect, DatePicker, TimePicker, Checkbox, RadioGroup,
  FileUpload, validateFiles, matchesAccept, formatBytes, inputClasses,
} from './Form';
export { PermissionGate, useCan } from './PermissionGate';
export { useFilters } from './useFilters';
export { idByName, useLinkedFilters } from './useLinkedFilters';
export { StoreToasts, useNotify } from './StoreToasts';
export { ExportButtons, downloadExport } from './ExportButtons';
export {
  EntityIdLink,
  EmployeeIdLink,
  StudentIdLink,
  employeeIdColumn,
  studentIdColumn,
  employeeProfilePath,
  studentProfilePath,
} from './EntityIdLink';
