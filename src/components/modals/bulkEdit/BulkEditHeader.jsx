import React from 'react';
import { cx } from '../../../utils/helpers.js';
import {
  SELECT_COL_WIDTH,
  NAME_COL_WIDTH,
  PINNED_WIDTH,
  GROUP_HEADER_HEIGHT,
  COL_HEADER_HEIGHT,
  HEADER_HEIGHT
} from './bulkEditColumns.js';

const SortIndicator = ({ isSorted, direction }) => (
  <span
    className={cx(
      'text-[10px] shrink-0 leading-none',
      isSorted ? 'opacity-100 text-[#0F828C]' : 'opacity-0 group-hover/th:opacity-30'
    )}
  >
    {isSorted ? (direction === 'asc' ? '▲' : '▼') : '▼'}
  </span>
);

export const BulkEditHeader = React.memo(({
  groups,
  scrollableCols,
  startCol,
  endCol,
  totalWidth,
  sortConfig,
  onSort,
  allSelected,
  onToggleSelectAll
}) => {
  const visibleCols = startCol <= endCol ? scrollableCols.slice(startCol, endCol + 1) : [];

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        width: totalWidth,
        height: HEADER_HEIGHT,
        zIndex: 30
      }}
      className="bg-slate-100 text-[11px] select-none shrink-0"
    >
      {/* 固定左コーナー（チェックボックス + 氏名） */}
      <div
        style={{
          position: 'sticky',
          left: 0,
          width: PINNED_WIDTH,
          height: HEADER_HEIGHT,
          zIndex: 50
        }}
        className="bg-slate-200 border-r-2 border-slate-300 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)] flex flex-col"
      >
        {/* 上段：グループ行 */}
        <div
          style={{ height: GROUP_HEADER_HEIGHT }}
          className="flex items-stretch border-b border-slate-300 bg-slate-200 font-bold text-slate-800"
        >
          <div style={{ width: SELECT_COL_WIDTH }} className="shrink-0 border-r border-slate-300/70" />
          <div
            style={{ width: NAME_COL_WIDTH }}
            className="shrink-0 flex items-center justify-center px-2"
          >
            氏名
          </div>
        </div>

        {/* 下段：列ヘッダー行 */}
        <div
          style={{ height: COL_HEADER_HEIGHT }}
          className="flex items-stretch border-b border-slate-300 bg-slate-200 font-semibold text-slate-700"
        >
          <div
            style={{ width: SELECT_COL_WIDTH }}
            className="shrink-0 flex items-center justify-center border-r border-slate-300/70"
            title="すべて選択/解除"
          >
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => onToggleSelectAll(e.target.checked)}
              className="cursor-pointer"
              aria-label="すべて選択または解除"
            />
          </div>
          <div
            onClick={() => onSort('name')}
            style={{ width: NAME_COL_WIDTH }}
            className="shrink-0 flex items-center justify-between px-2 cursor-pointer hover:brightness-95 group/th bg-slate-200"
            title="「氏名」で並び替える"
          >
            <span className="truncate font-semibold text-slate-800">氏名</span>
            <SortIndicator
              isSorted={sortConfig.key === 'name'}
              direction={sortConfig.direction}
            />
          </div>
        </div>
      </div>

      {/* スクロール側 上段：グループヘッダー */}
      {groups.map((group) => (
        <div
          key={group.key}
          style={{
            position: 'absolute',
            top: 0,
            left: group.left,
            width: group.width,
            height: GROUP_HEADER_HEIGHT,
            zIndex: 10
          }}
          className={cx(
            'flex items-center justify-center px-2 font-bold border-b border-slate-300 whitespace-nowrap',
            group.className
          )}
        >
          {group.label}
        </div>
      ))}

      {/* スクロール側 下段：列ヘッダー（水平仮想化） */}
      {visibleCols.map((col) => {
        const isSortable = Boolean(col.sortKey);
        const isSorted = isSortable && sortConfig.key === col.sortKey;
        return (
          <div
            key={col.key}
            onClick={isSortable ? () => onSort(col.sortKey) : undefined}
            style={{
              position: 'absolute',
              top: GROUP_HEADER_HEIGHT,
              left: col.left,
              width: col.width,
              height: COL_HEADER_HEIGHT,
              zIndex: 10
            }}
            className={cx(
              'flex items-center justify-center gap-0.5 px-1 border-b border-slate-300 font-semibold text-slate-700 overflow-hidden',
              col.groupEnd ? 'border-r border-slate-300' : 'border-r border-slate-200',
              col.headerBg || 'bg-slate-100',
              isSortable && 'cursor-pointer hover:brightness-95 group/th'
            )}
            title={isSortable ? `「${col.label}」で並び替える` : col.label}
          >
            <span
              className={cx(
                'text-center',
                col.multiLineHeader
                  ? 'whitespace-normal leading-[1.1] text-[10px]'
                  : 'truncate'
              )}
            >
              {col.label}
            </span>
            {isSortable && (
              <SortIndicator isSorted={isSorted} direction={sortConfig.direction} />
            )}
          </div>
        );
      })}
    </div>
  );
});
