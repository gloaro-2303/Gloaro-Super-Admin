/**
 * Page a notification opens in the web app. Links saved by the server under /app/ are used as
 * they are; otherwise the category, then the title/text, picks the module. Returns null when nothing fits.
 */
const CATEGORY_ROUTES = [
  [/homework/, '/app/homework'],
  [/staff[-_ ]?leave/, '/app/staff-leave/my'],
  [/student[-_ ]?leave|leave/, '/app/leave-management'],
  [/staff[-_ ]?attendance|attendance/, '/app/attendance'],
  [/fee/, '/app/fees'],
  [/timetable/, '/app/timetable/my'],
  [/payroll|payslip/, '/app/payroll/my-payslips'],
  [/library/, '/app/library'],
  [/study/, '/app/study-materials'],
  [/remark/, '/app/remarks/staff'],
  [/result|exam|mark/, '/app/results/my'],
  [/holiday|calendar/, '/app/school-calendar'],
  [/circular/, '/app/circulars'],
  [/event/, '/app/circular-events'],
  [/notice|broadcast|announce/, '/app/notice-board'],
  [/cultural|extra/, '/app/extra-curricular'],
];

export function resolveNotificationRoute(note) {
  const link = typeof note?.link === 'string' ? note.link.trim() : '';
  if (link.startsWith('/app/')) return link;
  // Category first, then words in the title / text (e.g. category "Academics", title "Homework …").
  for (const text of [note?.category, `${note?.title || ''} ${note?.body || ''}`]) {
    const lower = String(text || '').toLowerCase();
    const hit = lower.trim() && CATEGORY_ROUTES.find(([pattern]) => pattern.test(lower));
    if (hit) return hit[1];
  }
  return null;
}
