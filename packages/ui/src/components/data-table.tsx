'use client';

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox } from 'lucide-react';
import { Button } from './button';
import { Skeleton } from './skeleton';
import { cn } from '../lib/utils';

/**
 * Per-column presentation, supplied through `columnDef.meta`.
 *
 * A table that must fit the viewport needs to say how its width is shared out;
 * without that, intrinsic sizing lets one long cell push the trailing columns
 * (typically Actions) past the right edge, reachable only by scrolling.
 */
export interface DataTableColumnMeta {
  /** Column width under `layout="fixed"`, e.g. '32%' or '140px'. */
  width?: string;
  /** Extra classes on the `<td>`. */
  className?: string;
  /** Extra classes on the `<th>`. */
  headerClassName?: string;
  /**
   * Pin the column to the right edge, so it stays visible if the table still
   * has to scroll (very narrow window, zoomed-in browser).
   */
  stickyRight?: boolean;
  /** Let this column's content wrap instead of the table-wide nowrap. */
  wrap?: boolean;
}

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  loading?: boolean;
  emptyMessage?: string;
  pageSize?: number;
  stickyHeader?: boolean;
  /**
   * `'fixed'` applies `table-layout: fixed` and honours `meta.width`, so the
   * columns divide the available width instead of being sized by their content.
   * Default `'auto'` keeps every existing call site unchanged.
   */
  layout?: 'auto' | 'fixed';
  /** Called with the row's original data when a row is clicked. */
  onRowClick?: (row: TData) => void;
  /**
   * Total rows matching the query on the server, not just the rows in `data`.
   *
   * Supplying this switches the table to server-driven paging. Without it the
   * table paginates whatever slice it was handed, which is wrong whenever the
   * caller fetched a fixed page: the customers and inventory screens request
   * limit: 50 and render at pageSize 10, so the table showed "Page 1 of 5" and
   * rows 51+ were simply unreachable, with no control that could ever load them.
   */
  rowCount?: number;
  /** Current zero-based page, when the server owns paging. */
  pageIndex?: number;
  /** Called when the user pages. Required for server-driven paging to do anything. */
  onPageChange?: (pageIndex: number) => void;
  /** Called when the user sorts, so the server can re-query. */
  onSortingChange?: (sorting: SortingState) => void;
  /** Controlled sort state (e.g. read from the URL). Omit to keep it internal. */
  sorting?: SortingState;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  loading,
  emptyMessage = 'No results found.',
  pageSize = 10,
  stickyHeader = false,
  layout = 'auto',
  onRowClick,
  rowCount,
  pageIndex: controlledPageIndex,
  onPageChange,
  onSortingChange,
  sorting: controlledSorting,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setSorting] = useState<SortingState>([]);
  const sorting = controlledSorting ?? internalSorting;
  // Server-driven only when the caller tells us the real total. Everything
  // else keeps the previous client-side behaviour, so existing call sites are
  // unaffected until they opt in.
  const serverSide = rowCount !== undefined;

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    // A client paginator over a server-fetched slice paginates the slice, not
    // the result set — which is why rows past the fetch limit were unreachable.
    ...(serverSide
      ? { manualPagination: true, manualSorting: true, rowCount }
      : { getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel() }),
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      setSorting(next);
      onSortingChange?.(next);
    },
    onPaginationChange: (updater) => {
      if (!serverSide) return;
      const current = { pageIndex: controlledPageIndex ?? 0, pageSize };
      const next = typeof updater === 'function' ? updater(current) : updater;
      if (next.pageIndex !== current.pageIndex) onPageChange?.(next.pageIndex);
    },
    state: {
      sorting,
      ...(serverSide ? { pagination: { pageIndex: controlledPageIndex ?? 0, pageSize } } : {}),
    },
    ...(serverSide ? {} : { initialState: { pagination: { pageSize } } }),
  });

  if (loading) {
    return (
      <div className="overflow-hidden rounded-card border border-black/[0.06] bg-card shadow-soft">
        <div className="border-b border-black/[0.06] bg-muted/40 px-4 py-3">
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="divide-y divide-black/[0.05]">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3.5">
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-4 w-1/6" />
              <Skeleton className="h-4 w-1/5" />
              <Skeleton className="ml-auto h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const rows = table.getRowModel().rows;
  const { pageIndex } = table.getState().pagination;
  // The server's total when it owns paging; otherwise the rows we were handed.
  const total = rowCount ?? data.length;
  const firstRow = total === 0 ? 0 : pageIndex * table.getState().pagination.pageSize + 1;
  const lastRow = Math.min((pageIndex + 1) * table.getState().pagination.pageSize, total);

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-card border border-black/[0.06] bg-card shadow-soft">
        <div className="kj-scroll overflow-x-auto">
          <table
            className={cn(
              'w-full caption-bottom border-collapse text-body-sm',
              layout === 'fixed' && 'table-fixed',
            )}
          >
            {layout === 'fixed' ? (
              <colgroup>
                {table.getVisibleLeafColumns().map((column) => (
                  <col
                    key={column.id}
                    style={{ width: (column.columnDef.meta as DataTableColumnMeta | undefined)?.width }}
                  />
                ))}
              </colgroup>
            ) : null}
            <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-black/[0.06] bg-muted/50">
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const meta = header.column.columnDef.meta as DataTableColumnMeta | undefined;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : undefined
                        }
                        className={cn(
                          'h-11 whitespace-nowrap px-4 text-left align-middle text-xs font-semibold uppercase tracking-wide text-muted-foreground',
                          meta?.stickyRight && 'sticky right-0 z-20 bg-muted/50',
                          meta?.headerClassName,
                        )}
                      >
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="-mx-1 flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-foreground"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === 'asc' ? (
                              <ArrowUp className="h-3 w-3 text-foreground" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="h-3 w-3 text-foreground" />
                            ) : (
                              <ChevronsUpDown className="h-3 w-3 opacity-40" />
                            )}
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {rows.length ? (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      'group/row transition-colors hover:bg-muted/40',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      // Cells do not wrap by default: at 1280px a nine-column
                      // order table was folding dates and names onto three
                      // lines, which tripled row height and made the list
                      // unscannable. A column that needs to wrap or truncate
                      // opts in via `meta.wrap` / `meta.className`.
                      const meta = cell.column.columnDef.meta as DataTableColumnMeta | undefined;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-4 py-2.5 align-middle',
                            meta?.wrap ? 'whitespace-normal' : 'whitespace-nowrap',
                            // Pinned cells need the row background, or the
                            // scrolled-under content shows through them.
                            meta?.stickyRight &&
                              'sticky right-0 z-10 bg-card transition-colors group-hover/row:bg-muted/40',
                            meta?.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-14 text-center">
                    <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Inbox className="h-5 w-5" />
                    </span>
                    <p className="text-body-sm text-muted-foreground">{emptyMessage}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Showing <span className="font-medium text-foreground">{firstRow}</span>–
            <span className="font-medium text-foreground">{lastRow}</span> of{' '}
            <span className="font-medium text-foreground">{total}</span>
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <span className="px-1 text-xs text-muted-foreground">
              Page {pageIndex + 1} of {table.getPageCount()}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
