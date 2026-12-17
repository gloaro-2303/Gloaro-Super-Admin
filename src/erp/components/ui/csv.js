import { useCallback, useState } from 'react';

/** Plain value of a column for a row (accessor fn, accessor key, or key). */
export function cellValue(row, column) {
  if (typeof column.exportValue === 'function') return column.exportValue(row);
  if (typeof column.accessor === 'function') return column.accessor(row);
  const path = column.accessor || column.key;
  return String(path).split('.').reduce((node, key) => (node == null ? node : node[key]), row);
}

function escapeCsv(value) {
  if (value == null) return '';
  const text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV text for rows using the table's column config (columns with export:false are skipped). */
export function toCsv(rows, columns) {
  const cols = columns.filter((column) => column.export !== false && (column.header || column.key));
  const head = cols.map((column) => escapeCsv(typeof column.header === 'string' ? column.header : column.key)).join(',');
  const body = rows.map((row) => cols.map((column) => escapeCsv(cellValue(row, column))).join(','));
  return [head, ...body].join('\r\n');
}

export function downloadText(text, filename, type = 'text/csv;charset=utf-8') {
  const blob = new Blob(['﻿', text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Export hook. `fetchAll()` (optional) returns every matching row from the
 * server (for paginated tables); otherwise the `rows` passed to exportCsv are used.
 *
 *   const { exportCsv, exporting } = useCsvExport({ columns, filename: 'students.csv', fetchAll });
 */
export function useCsvExport({ columns, filename = 'export.csv', fetchAll } = {}) {
  const [exporting, setExporting] = useState(false);
  const exportCsv = useCallback(async (rows = []) => {
    setExporting(true);
    try {
      const data = fetchAll ? await fetchAll() : rows;
      downloadText(toCsv(data, columns), filename);
      return data.length;
    } finally {
      setExporting(false);
    }
  }, [columns, filename, fetchAll]);
  return { exportCsv, exporting };
}
