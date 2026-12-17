import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { api, errorMessage } from '../../api';
import { Button } from './Button';

const FORMATS = {
  xlsx: { label: 'Excel', icon: FileSpreadsheet },
  pdf: { label: 'PDF', icon: FileText },
};

function clean(params) {
  return Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v !== undefined && v !== null));
}

/** The server error body arrives as a Blob when responseType is 'blob'; read its message. */
async function blobError(error) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = typeof data.text === 'function'
        ? await data.text()
        : await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsText(data); });
      const json = JSON.parse(text);
      if (json?.message) return json.message;
    } catch { /* not JSON */ }
  }
  return errorMessage(error);
}

/**
 * Download a server-generated file (xlsx / pdf). `url` is an /api/v1 path; `format` is sent as
 * ?format= unless `formatInPath` (the url already names the file, e.g. /students/export.pdf).
 */
export async function downloadExport(url, { params, format, formatInPath = false, filename } = {}) {
  const response = await api.get(url, { params: clean(formatInPath ? params : { ...(params || {}), format }), responseType: 'blob' });
  const disposition = response.headers?.['content-disposition'] || '';
  const name = disposition.match(/filename="?([^";]+)"?/)?.[1] || filename || `export.${format || 'pdf'}`;
  const href = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  return name;
}

/**
 * Excel / PDF buttons placed next to an existing CSV / Print button.
 *   <ExportButtons url="/hr/employees/export" params={filters} />                     -> ?format=xlsx|pdf
 *   <ExportButtons urls={{ xlsx: '/x/export.xlsx', pdf: '/x/export.pdf' }} params={filters} />
 */
export function ExportButtons({ url, urls, params, formats = ['xlsx', 'pdf'], labels = {}, size = 'md', variant = 'secondary', filename, disabled, className }) {
  const [busy, setBusy] = useState(null);
  async function run(format) {
    setBusy(format);
    try {
      const target = urls?.[format] || url;
      await downloadExport(target, { params, format, formatInPath: Boolean(urls?.[format]), filename: filename ? `${filename}.${format}` : undefined });
    } catch (error) {
      toast.error(await blobError(error));
    } finally {
      setBusy(null);
    }
  }
  return (
    <span className={className ? `inline-flex flex-wrap gap-2 ${className}` : 'inline-flex flex-wrap gap-2'}>
      {formats.map((format) => {
        const meta = FORMATS[format] || FORMATS.xlsx;
        return (
          <Button key={format} variant={variant} size={size} icon={meta.icon} loading={busy === format} disabled={disabled || (busy && busy !== format)} onClick={() => run(format)}>
            {labels[format] || meta.label}
          </Button>
        );
      })}
    </span>
  );
}
