import React, { useMemo, useRef, useEffect } from 'react';
import { cx, getEmpCurrentYears, getRemarkBgClass, parsePromoDate } from '../../../utils/helpers.js';
import { PlacementSelector } from '../../ui/CommonUI.jsx';
import { RemarkCellInput } from '../../ui/RemarkInput.jsx';
import {
  SELECT_COL_WIDTH,
  NAME_COL_WIDTH,
  PINNED_WIDTH,
  computePromoMeta,
  formatPlacementDisplay,
  formatTargetYearHistory
} from './bulkEditColumns.js';

const INPUT_CLS = 'w-full h-full border-none bg-white outline-none focus:ring-1 focus:ring-inset focus:ring-[#0F828C] px-1.5 py-1 text-[11px] placeholder:text-slate-400';

const ActiveTextInput = ({
  value,
  placeholder,
  listId,
  align = 'center',
  className = '',
  onChange,
  onCommitAndBlur,
  onKeyDown
}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // Ignore selection errors on unsupported input types
      }
    }
  }, []);

  return (
    <input
      ref={ref}
      type="text"
      list={listId}
      value={value || ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onCommitAndBlur(e.target.value)}
      onKeyDown={(e) => onKeyDown(e, ref.current?.value ?? value ?? '')}
      className={cx(
        INPUT_CLS,
        align === 'left' ? 'text-left' : 'text-center',
        className
      )}
    />
  );
};

const ActiveSelectInput = ({
  value,
  options,
  isEditing,
  autoOpen,
  onActivate,
  onChange,
  onBlur,
  onMouseLeaveIdle,
  onKeyDown
}) => {
  const ref = useRef(null);

  useEffect(() => {
    if (!isEditing) return;
    const el = ref.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus();
    }
    if (autoOpen && typeof el.showPicker === 'function') {
      try {
        el.showPicker();
      } catch {
        // Ignore if browser blocks showPicker
      }
    }
  }, [isEditing, autoOpen]);

  return (
    <select
      ref={ref}
      value={value || ''}
      onMouseDown={onActivate}
      onFocus={onActivate}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      onMouseLeave={() => {
        if (!isEditing) onMouseLeaveIdle();
      }}
      onKeyDown={onKeyDown}
      className="w-full h-full border-none bg-transparent outline-none focus:ring-1 focus:ring-inset focus:ring-[#0F828C] px-1 text-[11px] text-center cursor-pointer"
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
};

export const BulkEditRow = React.memo(({
  emp,
  rowTop,
  rowHeight,
  totalWidth,
  scrollableCols,
  startCol,
  endCol,
  isSelected,
  editingCol,
  editingAutoOpen,
  editingTarget,
  hoveredSelectCol,
  targetYear,
  departments,
  deptLookup,
  onToggleSelect,
  onActivateCell,
  onDeactivateCell,
  onHoverSelect,
  onClearHoverSelect,
  onFieldChange,
  onPlacementChange,
  onHistoryChange,
  onNavigateCell,
  onShowTooltip,
  onHideTooltip
}) => {
  const promoMeta = useMemo(() => computePromoMeta(emp, targetYear), [emp, targetYear]);

  const historyByYear = useMemo(() => {
    const map = new Map();
    const hist = emp.history;
    if (hist && hist.length > 0) {
      for (let i = 0; i < hist.length; i++) {
        const h = hist[i];
        map.set(Number(h.year), h.department || '');
      }
    }
    return map;
  }, [emp.history]);

  const rowBgClass = isSelected
    ? 'bg-emerald-50'
    : emp.isNew
      ? 'bg-sky-50'
      : 'bg-white hover:bg-slate-50';

  const pinnedBgClass = isSelected
    ? 'bg-emerald-50'
    : emp.isNew
      ? 'bg-sky-50'
      : 'bg-white group-hover:bg-slate-50';

  const visibleCols = startCol <= endCol ? scrollableCols.slice(startCol, endCol + 1) : [];

  const handleTextKeyDown = (e, col, currentVal) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (col.kind === 'date' || col.kind === 'promo') {
        const parsed = parsePromoDate(currentVal);
        if (parsed && parsed !== currentVal) {
          onFieldChange(emp.id, col.key, parsed);
        }
      }
      onNavigateCell(emp.id, col.key, e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (col.kind === 'date' || col.kind === 'promo') {
        const parsed = parsePromoDate(currentVal);
        if (parsed && parsed !== currentVal) {
          onFieldChange(emp.id, col.key, parsed);
        }
      }
      onNavigateCell(emp.id, col.key, 'down');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onDeactivateCell(emp.id, col.key);
    }
  };

  const handleSelectKeyDown = (e, colKey) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      onNavigateCell(emp.id, colKey, e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onDeactivateCell(emp.id, colKey);
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        top: rowTop,
        left: 0,
        width: totalWidth,
        height: rowHeight
      }}
      className={cx('border-b border-slate-200 group text-[11px]', rowBgClass)}
    >
      {/* 固定左列（チェックボックス + 氏名） */}
      <div
        style={{
          position: 'sticky',
          left: 0,
          width: PINNED_WIDTH,
          height: '100%',
          zIndex: 20,
          display: 'flex',
          flexShrink: 0
        }}
        className={cx(
          'border-r-2 border-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.16)]',
          pinnedBgClass
        )}
      >
        <div
          style={{ width: SELECT_COL_WIDTH }}
          className="shrink-0 h-full flex items-center justify-center border-r border-slate-200"
          title="選択する"
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) => onToggleSelect(emp.id, e.target.checked)}
            className="cursor-pointer"
          />
        </div>
        <div
          style={{ width: NAME_COL_WIDTH }}
          className="shrink-0 h-full overflow-hidden"
        >
          {editingCol === 'name' ? (
            <ActiveTextInput
              value={emp.name || ''}
              align="left"
              className="font-bold text-slate-800 px-2"
              onChange={(val) => onFieldChange(emp.id, 'name', val)}
              onCommitAndBlur={() => onDeactivateCell(emp.id, 'name')}
              onKeyDown={(e, val) => handleTextKeyDown(e, { key: 'name', kind: 'text' }, val)}
            />
          ) : (
            <div
              onClick={() => onActivateCell(emp.id, 'name')}
              className="w-full h-full flex items-center px-2 font-bold text-slate-800 truncate cursor-text"
            >
              {emp.name || ''}
            </div>
          )}
        </div>
      </div>

      {/* 水平仮想化されたスクロール列 */}
      {visibleCols.map((col) => {
        const isEditing = editingCol === col.key;
        const isHoveredSelect = hoveredSelectCol === col.key;
        const cellBorder = col.groupEnd ? 'border-r border-slate-300' : 'border-r border-slate-200';
        const baseCellStyle = {
          position: 'absolute',
          top: 0,
          left: col.left,
          width: col.width,
          height: '100%',
          overflow: 'hidden'
        };

        if (col.kind === 'text' || col.kind === 'date' || col.kind === 'exclude') {
          const val = emp[col.key] || '';
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg)}
              onMouseEnter={
                col.hasTooltip && val && !isEditing
                  ? (e) => onShowTooltip(val, e.currentTarget.getBoundingClientRect())
                  : undefined
              }
              onMouseLeave={col.hasTooltip ? onHideTooltip : undefined}
            >
              {isEditing ? (
                <ActiveTextInput
                  value={val}
                  placeholder={col.placeholder}
                  listId={col.listId}
                  align={col.align}
                  onChange={(v) => onFieldChange(emp.id, col.key, v)}
                  onCommitAndBlur={(v) => {
                    if (col.kind === 'date') {
                      const p = parsePromoDate(v);
                      if (p && p !== v) onFieldChange(emp.id, col.key, p);
                    }
                    onDeactivateCell(emp.id, col.key);
                  }}
                  onKeyDown={(e, v) => handleTextKeyDown(e, col, v)}
                />
              ) : (
                <div
                  onClick={() => {
                    if (col.hasTooltip) onHideTooltip();
                    onActivateCell(emp.id, col.key);
                  }}
                  className={cx(
                    'w-full h-full flex items-center px-1.5 cursor-text',
                    col.align === 'left' ? 'justify-start text-left' : 'justify-center text-center'
                  )}
                >
                  {val ? (
                    <span className="truncate w-full text-slate-800">{val}</span>
                  ) : col.placeholder ? (
                    <span className="truncate w-full text-slate-400">{col.placeholder}</span>
                  ) : null}
                </div>
              )}
            </div>
          );
        }

        if (col.kind === 'select') {
          const val = emp[col.key] || '';
          const shouldMountSelect = isEditing || isHoveredSelect;
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg)}
              onMouseEnter={() => {
                if (!shouldMountSelect) onHoverSelect(emp.id, col.key);
              }}
            >
              {shouldMountSelect ? (
                <ActiveSelectInput
                  value={val}
                  options={col.options}
                  isEditing={isEditing}
                  autoOpen={isEditing && editingAutoOpen}
                  onActivate={() => {
                    if (!isEditing) onActivateCell(emp.id, col.key);
                  }}
                  onChange={(v) => onFieldChange(emp.id, col.key, v)}
                  onBlur={() => onDeactivateCell(emp.id, col.key)}
                  onMouseLeaveIdle={() => onClearHoverSelect(emp.id, col.key)}
                  onKeyDown={(e) => handleSelectKeyDown(e, col.key)}
                />
              ) : (
                <div
                  onClick={() => onActivateCell(emp.id, col.key, { autoOpen: true })}
                  className="w-full h-full flex items-center justify-between px-1.5 cursor-pointer"
                >
                  <span className="truncate flex-1 text-center text-slate-800">{val}</span>
                  <span className="text-[9px] text-slate-400 shrink-0 ml-0.5 leading-none">▾</span>
                </div>
              )}
            </div>
          );
        }

        if (col.kind === 'placement') {
          const dId = col.isNext ? emp.departmentId : emp.currentDeptId;
          const pId = col.isNext ? emp.postId : emp.currentPostId;
          const gId = col.isNext ? emp.groupId : emp.currentGroupId;
          const gpId = col.isNext ? emp.groupPostId : emp.currentGroupPostId;
          const shouldMountPlacement = isEditing || isHoveredSelect;

          if (shouldMountPlacement) {
            const subDisabled = !dId || dId === 'unassigned' || dId === 'retired';
            return (
              <div
                key={col.key}
                style={baseCellStyle}
                className={cx(cellBorder, col.cellBg, 'p-1 flex items-center')}
                onMouseLeave={() => {
                  if (!isEditing) onClearHoverSelect(emp.id, col.key);
                }}
              >
                <PlacementSelector
                  className="flex h-[26px] gap-1 w-full"
                  deptId={dId}
                  postId={pId}
                  groupId={gId}
                  groupPostId={gpId}
                  departments={departments}
                  deptMap={deptLookup.deptById}
                  isNext={col.isNext}
                  autoFocusTarget={isEditing ? (editingTarget || 'dept') : null}
                  autoOpen={isEditing && editingAutoOpen}
                  onFocusAny={() => {
                    if (!isEditing) onActivateCell(emp.id, col.key);
                  }}
                  onBlurContainer={() => onDeactivateCell(emp.id, col.key)}
                  onKeyDownDept={(e) => {
                    if (e.key === 'Tab') {
                      if (e.shiftKey) {
                        e.preventDefault();
                        onNavigateCell(emp.id, col.key, 'prev');
                      } else if (subDisabled) {
                        e.preventDefault();
                        onNavigateCell(emp.id, col.key, 'next');
                      }
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      onDeactivateCell(emp.id, col.key);
                    }
                  }}
                  onKeyDownSub={(e) => {
                    if (e.key === 'Tab' && !e.shiftKey) {
                      e.preventDefault();
                      onNavigateCell(emp.id, col.key, 'next');
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      onDeactivateCell(emp.id, col.key);
                    }
                  }}
                  onChange={(v) => onPlacementChange(emp.id, col.isNext, v)}
                />
              </div>
            );
          }

          const { deptLabel, subLabel, subDisabled } = formatPlacementDisplay(
            deptLookup,
            dId,
            pId,
            gId,
            gpId,
            col.isNext
          );
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg, 'p-1 flex items-center')}
              onMouseEnter={() => onHoverSelect(emp.id, col.key)}
            >
              <div className="flex h-[26px] gap-1 w-full">
                <div
                  onClick={() =>
                    onActivateCell(emp.id, col.key, { autoOpen: true, placementTarget: 'dept' })
                  }
                  className="w-1/2 px-1 border border-slate-300 rounded text-xs bg-white flex items-center justify-between overflow-hidden cursor-pointer"
                >
                  <span className="truncate text-slate-800">{deptLabel}</span>
                  <span className="text-[9px] text-slate-400 shrink-0 ml-0.5 leading-none">▾</span>
                </div>
                <div
                  onClick={() =>
                    onActivateCell(emp.id, col.key, {
                      autoOpen: true,
                      placementTarget: subDisabled ? 'dept' : 'sub'
                    })
                  }
                  className={cx(
                    'w-1/2 px-1 border border-slate-300 rounded text-xs flex items-center justify-between overflow-hidden',
                    subDisabled
                      ? 'bg-slate-100 text-slate-500 cursor-default'
                      : 'bg-white text-slate-800 cursor-pointer'
                  )}
                >
                  <span className="truncate">{subLabel}</span>
                  <span className="text-[9px] text-slate-400 shrink-0 ml-0.5 leading-none">▾</span>
                </div>
              </div>
            </div>
          );
        }

        if (col.kind === 'years') {
          const ysVal = getEmpCurrentYears(
            emp,
            col.isNext ? targetYear : targetYear - 1,
            col.isNext
          );
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg, 'flex items-center justify-center px-1')}
            >
              <span className="text-slate-600 font-medium text-xs">{ysVal}</span>
            </div>
          );
        }

        if (col.kind === 'remark') {
          const val = emp[col.key] || '';
          const bgClass = getRemarkBgClass(val);
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg)}
            >
              {isEditing ? (
                <RemarkCellInput
                  value={val}
                  onChange={(v) => onFieldChange(emp.id, col.key, v)}
                  placeholder={col.placeholder}
                  className="w-full h-full border-none bg-transparent outline-none focus:ring-1 focus:ring-inset focus:ring-[#0F828C] px-1.5 py-1 text-[11px] text-center placeholder:text-slate-400"
                  autoFocus
                  initialOpen={editingAutoOpen}
                  onBlurCell={() => onDeactivateCell(emp.id, col.key)}
                  onKeyDown={(e) => handleTextKeyDown(e, col, val)}
                />
              ) : (
                <div
                  onClick={() => onActivateCell(emp.id, col.key, { autoOpen: false })}
                  className={cx(
                    'relative w-full h-full flex items-center justify-center px-1.5 pr-5 cursor-text',
                    bgClass
                  )}
                >
                  {val ? (
                    <span className="truncate w-full text-center text-slate-800">{val}</span>
                  ) : (
                    <span className="truncate w-full text-center text-slate-400">
                      {col.placeholder}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onActivateCell(emp.id, col.key, { autoOpen: true });
                    }}
                    tabIndex={-1}
                    className="absolute right-1 text-slate-500 hover:text-slate-800 text-[9px] leading-none p-0.5 rounded cursor-pointer"
                    title="候補一覧から選択"
                  >
                    ▼
                  </button>
                </div>
              )}
            </div>
          );
        }

        if (col.kind === 'promoHireYear') {
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg, 'flex items-center justify-center px-1')}
            >
              <span className="text-slate-700 text-xs">{promoMeta.hireYear}</span>
            </div>
          );
        }

        if (col.kind === 'promo') {
          const val = emp[col.key] || '';
          const diff = promoMeta.diffs[col.key];
          const era = promoMeta.eras[col.key];

          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg, 'px-0.5 py-0.5')}
            >
              <div className="flex flex-col items-center justify-center h-full gap-0 overflow-hidden">
                {diff !== null && (
                  <div className="flex flex-row items-center text-[10px] font-bold text-emerald-600 bg-emerald-50 px-0.5 rounded-sm border border-emerald-100 shadow-sm shrink-0 leading-none whitespace-nowrap mb-0.5">
                    {diff + 1}年目<span className="ml-0.5 text-emerald-500">›</span>
                  </div>
                )}
                {isEditing ? (
                  <div className="w-[105px] h-[18px] shrink-0">
                    <ActiveTextInput
                      value={val}
                      placeholder={col.placeholder}
                      className="!px-0.5 !py-0 leading-tight"
                      onChange={(v) => onFieldChange(emp.id, col.key, v)}
                      onCommitAndBlur={(v) => {
                        const p = parsePromoDate(v);
                        if (p && p !== v) onFieldChange(emp.id, col.key, p);
                        onDeactivateCell(emp.id, col.key);
                      }}
                      onKeyDown={(e, v) => handleTextKeyDown(e, col, v)}
                    />
                  </div>
                ) : (
                  <div
                    onClick={() => onActivateCell(emp.id, col.key)}
                    className="w-[105px] h-[18px] shrink-0 flex items-center justify-center px-0.5 cursor-text truncate"
                  >
                    {val ? (
                      <span className="text-slate-800 truncate">{val}</span>
                    ) : (
                      <span className="text-slate-400">YYYY-MM-DD</span>
                    )}
                  </div>
                )}
                {val && (
                  <span className="text-[9px] text-slate-500 font-bold tracking-tighter shrink-0 select-none leading-none">
                    ({era})
                  </span>
                )}
              </div>
            </div>
          );
        }

        if (col.kind === 'promoNextDiff') {
          const { finalDiff } = promoMeta;
          return (
            <div
              key={col.key}
              style={baseCellStyle}
              className={cx(cellBorder, col.cellBg, 'p-0.5 flex items-center justify-start')}
            >
              {finalDiff !== null ? (
                <div className="flex flex-row items-center text-[10px] font-bold text-blue-600 bg-blue-50 px-1 rounded-sm border border-blue-200 shadow-sm shrink-0 leading-none whitespace-nowrap">
                  <span className="mr-0.5 text-blue-500">›</span>
                  {finalDiff >= 0 ? finalDiff : 0}年目
                </div>
              ) : (
                <span className="text-slate-300 text-xs px-1 select-none">›</span>
              )}
            </div>
          );
        }

        // history column
        const histVal = col.isTargetYear
          ? formatTargetYearHistory(deptLookup, emp)
          : (historyByYear.get(col.year) || '');

        return (
          <div
            key={col.key}
            style={baseCellStyle}
            className={cx(cellBorder, col.cellBg, 'p-1')}
            onMouseEnter={
              histVal && !isEditing
                ? (e) => onShowTooltip(histVal, e.currentTarget.getBoundingClientRect())
                : undefined
            }
            onMouseLeave={onHideTooltip}
          >
            {col.isTargetYear ? (
              <div className="w-full h-full flex items-center justify-center px-1 text-slate-600 text-center cursor-default">
                <span className="truncate w-full">{histVal}</span>
              </div>
            ) : isEditing ? (
              <ActiveTextInput
                value={histVal}
                className="px-1"
                onChange={(v) => onHistoryChange(emp.id, col.year, v)}
                onCommitAndBlur={() => onDeactivateCell(emp.id, col.key)}
                onKeyDown={(e, v) => handleTextKeyDown(e, col, v)}
              />
            ) : (
              <div
                onClick={() => {
                  onHideTooltip();
                  onActivateCell(emp.id, col.key);
                }}
                className="w-full h-full flex items-center justify-center px-1 cursor-text"
              >
                <span className="truncate w-full text-center text-slate-800">{histVal}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
