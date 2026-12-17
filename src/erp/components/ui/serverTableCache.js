/** Rows array inside a typical paginated API body cached by useServerTable. */
export function listRows(body) {
  if (!body) return [];
  if (Array.isArray(body.data)) return body.data;
  return body.data?.items || body.items || [];
}

function withRows(body, rows) {
  const delta = rows.length - listRows(body).length;
  const next = { ...body };
  if (Array.isArray(body.data)) next.data = rows;
  else if (body.data && typeof body.data === 'object') next.data = { ...body.data, items: rows };
  else next.data = rows;

  if (body.pagination) {
    const total = body.pagination.total ?? listRows(body).length;
    next.pagination = { ...body.pagination, total: Math.max(0, total + delta) };
  }
  if (body.meta) {
    const total = body.meta.total ?? listRows(body).length;
    next.meta = { ...body.meta, total: Math.max(0, total + delta) };
  }
  return next;
}

function bumpStatusSummary(meta, status, delta) {
  if (!meta?.summary || !status || !delta) return meta;
  const key = String(status).toLowerCase();
  if (!(key in meta.summary)) return meta;
  return {
    ...meta,
    summary: {
      ...meta.summary,
      [key]: Math.max(0, (meta.summary[key] || 0) + delta),
    },
  };
}

/** True when a list query's status filter would include `matchStatus` (empty filter = all). */
export function matchesListQuery(queryKey, { page = 1, status } = {}) {
  const q = queryKey?.[1];
  if (!q || q.page !== page) return false;
  if (status == null) return true;
  const filterStatus = q.status ?? '';
  if (!filterStatus) return true;
  return filterStatus === status;
}

/** Prepend a row to matching server-table caches (gallery-delete style instant UI). */
export function prependServerRow(queryClient, listKey, row, opts = {}) {
  const status = row.status ?? opts.status ?? 'pending';
  queryClient.setQueriesData({
    queryKey: [listKey],
    predicate: ({ queryKey }) => matchesListQuery(queryKey, { page: opts.page ?? 1, status: opts.matchStatus ?? status }),
  }, (current) => {
    if (!current || !row?.id) return current;
    const rows = listRows(current);
    if (rows.some((item) => item.id === row.id)) return current;
    let meta = bumpStatusSummary(current.meta, status, 1);
    if (meta && current.meta?.total != null) {
      meta = { ...meta, total: (meta.total ?? current.meta.total) + 1 };
    }
    return withRows({ ...current, ...(meta ? { meta } : {}) }, [row, ...rows]);
  });
}

/** Merge fields into a row that is already in list caches. */
export function patchServerRow(queryClient, listKey, id, patch) {
  if (!id) return;
  queryClient.setQueriesData({ queryKey: [listKey] }, (current) => {
    if (!current) return current;
    const rows = listRows(current);
    const index = rows.findIndex((item) => item.id === id);
    if (index < 0) return current;
    const next = [...rows];
    const prevStatus = next[index].status;
    next[index] = { ...next[index], ...patch };
    let meta = current.meta;
    const nextStatus = patch.status;
    if (meta?.summary && nextStatus && prevStatus !== nextStatus) {
      meta = bumpStatusSummary(meta, prevStatus, -1);
      meta = bumpStatusSummary(meta, nextStatus, 1);
    }
    return withRows({ ...current, ...(meta ? { meta } : {}) }, next);
  });
}

/** Force pinned rows to the top of page-1 caches after a refetch (avoids stale-refetch races). */
function pinRowsOnPageOne(queryClient, listKey, rows, opts = {}) {
  const pins = (Array.isArray(rows) ? rows : [rows]).filter((row) => row?.id);
  if (!pins.length) return;
  const pinIds = new Set(pins.map((p) => p.id));
  for (const row of pins) {
    const matchStatus = opts.matchStatus ?? row.status ?? 'pending';
    queryClient.setQueriesData({
      queryKey: [listKey],
      predicate: ({ queryKey }) => matchesListQuery(queryKey, { page: opts.page ?? 1, status: matchStatus }),
    }, (current) => {
      if (!current) return current;
      const rest = listRows(current).filter((item) => !pinIds.has(item.id));
      return withRows(current, [...pins, ...rest]);
    });
  }
}

/**
 * Invalidate and refetch active list queries after a mutation.
 * Optional `pinRows` are re-applied after refetch so optimistic rows are not lost to stale responses.
 */
export async function refreshServerTable(queryClient, listKey, opts = {}) {
  const { pinRows, pinOptions, patchId, patch } = opts;
  const pins = pinRows ? (Array.isArray(pinRows) ? pinRows : [pinRows]).filter((r) => r?.id) : [];

  await queryClient.cancelQueries({ queryKey: [listKey] });
  if (pins.length) {
    for (const row of pins) prependServerRow(queryClient, listKey, row, pinOptions);
  }
  if (patchId && patch) patchServerRow(queryClient, listKey, patchId, patch);

  await queryClient.invalidateQueries({ queryKey: [listKey], refetchType: 'none' });
  await queryClient.refetchQueries({ queryKey: [listKey], type: 'active' });

  if (pins.length) pinRowsOnPageOne(queryClient, listKey, pins, pinOptions);
  if (patchId && patch) patchServerRow(queryClient, listKey, patchId, patch);
}