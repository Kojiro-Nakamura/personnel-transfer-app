import React, { useState, useMemo, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, FolderOpen, List, DownloadCloud, FileCode, X } from 'lucide-react';
import { recalcNextYearsAndSkills, sortEmployeeList } from '../../utils/helpers.js';
import {
  PINNED_WIDTH,
  HEADER_HEIGHT,
  ROW_HEIGHT_COMPACT,
  ROW_HEIGHT_PROMO,
  OVERSCAN_ROWS,
  OVERSCAN_COLS,
  buildDeptLookup,
  buildColumnsAndGroups,
  computeHistoryYears,
  mergeImportHistoryYears,
  hasAnyPromoData,
  sortBulkEmployees,
  findStartIndex,
  findEndIndex
} from './bulkEdit/bulkEditColumns.js';
import {
  downloadBulkTemplate,
  exportBulkCSV,
  parseBulkCSVFile
} from './bulkEdit/bulkEditCsv.js';
import { BulkEditHeader } from './bulkEdit/BulkEditHeader.jsx';
import { BulkEditRow } from './bulkEdit/BulkEditRow.jsx';

const BulkEditModalContent = ({ onClose, onSave, onExportList, employees, departments, targetYear }) => {
  const [localDepts, setLocalDepts] = useState(() => JSON.parse(JSON.stringify(departments)));
  const [localEmps, setLocalEmps] = useState(() => {
    const mapped = employees.map(e => ({
      ...e,
      currentSkillsStr: (e.currentSkills || []).join('、'),
      nextSkillsStr: (e.nextSkills || []).join('、')
    }));
    return sortEmployeeList(mapped, targetYear);
  });
  const [baseHistoryYears, setBaseHistoryYears] = useState(() =>
    computeHistoryYears(employees, null, targetYear)
  );
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deletedIds, setDeletedIds] = useState(() => new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [importData, setImportData] = useState(null);
  const [alertMessage, setAlertMessage] = useState('');

  const [editingCell, setEditingCell] = useState(null);
  const [hoveredSelect, setHoveredSelect] = useState(null);
  const [tooltip, setTooltip] = useState(null);

  const scrollRef = useRef(null);
  const viewportRef = useRef({ width: 1200, height: 700 });
  const rafRef = useRef(null);
  const isScrollingRef = useRef(false);
  const scrollIdleTimerRef = useRef(null);
  const newSeqRef = useRef(1);

  const historyYears = useMemo(
    () => mergeImportHistoryYears(baseHistoryYears, importData, targetYear),
    [baseHistoryYears, importData, targetYear]
  );

  const deptLookup = useMemo(() => buildDeptLookup(localDepts), [localDepts]);

  const gridLayout = useMemo(
    () => buildColumnsAndGroups(historyYears, targetYear),
    [historyYears, targetYear]
  );

  const rowMetrics = useMemo(() => {
    const len = localEmps.length;
    const tops = new Array(len);
    const heights = new Array(len);
    const rowIndexById = new Map();
    let top = 0;
    for (let i = 0; i < len; i++) {
      const emp = localEmps[i];
      const h = hasAnyPromoData(emp) ? ROW_HEIGHT_PROMO : ROW_HEIGHT_COMPACT;
      tops[i] = top;
      heights[i] = h;
      rowIndexById.set(emp.id, i);
      top += h;
    }
    return { tops, heights, totalBodyHeight: top, rowIndexById };
  }, [localEmps]);

  const [visibleRange, setVisibleRange] = useState(() => ({
    startRow: 0,
    endRow: Math.min(Math.max(0, employees.length - 1), 25),
    startCol: 0,
    endCol: Math.min(Math.max(0, gridLayout.colLefts.length - 1), 16)
  }));

  const computeVisibleRange = useCallback(() => {
    const el = scrollRef.current;
    const scrollTop = el ? el.scrollTop : 0;
    const scrollLeft = el ? el.scrollLeft : 0;
    const vw = viewportRef.current.width || (el ? el.clientWidth : 1200);
    const vh = viewportRef.current.height || (el ? el.clientHeight : 700);

    const rowCount = rowMetrics.tops.length;
    let startRow = 0;
    let endRow = -1;
    if (rowCount > 0) {
      const bodyTop = Math.max(0, scrollTop);
      const bodyBottom = Math.max(1, scrollTop + Math.max(1, vh - HEADER_HEIGHT));
      const rawStart = findStartIndex(rowMetrics.tops, bodyTop);
      const rawEnd = findEndIndex(rowMetrics.tops, bodyBottom);
      startRow = Math.max(0, rawStart - OVERSCAN_ROWS);
      endRow = Math.min(rowCount - 1, Math.max(rawStart, rawEnd) + OVERSCAN_ROWS);
    }

    const colCount = gridLayout.colLefts.length;
    let startCol = 0;
    let endCol = -1;
    if (colCount > 0) {
      const viewLeft = scrollLeft + PINNED_WIDTH;
      const viewRight = Math.max(viewLeft + 1, scrollLeft + vw);
      const rawStartCol = findStartIndex(gridLayout.colLefts, viewLeft);
      const rawEndCol = findEndIndex(gridLayout.colLefts, viewRight);
      startCol = Math.max(0, rawStartCol - OVERSCAN_COLS);
      endCol = Math.min(colCount - 1, Math.max(rawStartCol, rawEndCol) + OVERSCAN_COLS);
    }

    setVisibleRange((prev) => {
      if (
        prev.startRow === startRow &&
        prev.endRow === endRow &&
        prev.startCol === startCol &&
        prev.endCol === endCol
      ) {
        return prev;
      }
      return { startRow, endRow, startCol, endCol };
    });
  }, [rowMetrics.tops, gridLayout.colLefts]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    viewportRef.current = {
      width: el.clientWidth || 1200,
      height: el.clientHeight || 700
    };
    computeVisibleRange();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        viewportRef.current = {
          width: entry.contentRect.width || el.clientWidth || 1200,
          height: entry.contentRect.height || el.clientHeight || 700
        };
        computeVisibleRange();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [computeVisibleRange]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (!isScrollingRef.current) {
      isScrollingRef.current = true;
      setTooltip(prev => (prev ? null : prev));
      setHoveredSelect(prev => (prev ? null : prev));
    }
    if (scrollIdleTimerRef.current) {
      clearTimeout(scrollIdleTimerRef.current);
    }
    scrollIdleTimerRef.current = setTimeout(() => {
      isScrollingRef.current = false;
      scrollIdleTimerRef.current = null;
    }, 120);

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        computeVisibleRange();
      });
    }
  }, [computeVisibleRange]);

  const ensureCellVisible = useCallback((rowIdx, colKey) => {
    const el = scrollRef.current;
    if (!el || rowIdx < 0 || rowIdx >= rowMetrics.tops.length) return;

    const rowTop = rowMetrics.tops[rowIdx];
    const rowBottom = rowTop + rowMetrics.heights[rowIdx];
    const bodyViewHeight = Math.max(40, el.clientHeight - HEADER_HEIGHT);

    if (rowTop < el.scrollTop) {
      el.scrollTop = rowTop;
    } else if (rowBottom > el.scrollTop + bodyViewHeight) {
      el.scrollTop = Math.max(0, rowBottom - bodyViewHeight);
    }

    if (colKey !== 'name') {
      const col = gridLayout.colByKey.get(colKey);
      if (col) {
        const colLeft = col.left;
        const colRight = col.left + col.width;
        const visibleLeft = el.scrollLeft + PINNED_WIDTH;
        const visibleRight = el.scrollLeft + el.clientWidth;
        if (colLeft < visibleLeft) {
          el.scrollLeft = Math.max(0, colLeft - PINNED_WIDTH);
        } else if (colRight > visibleRight) {
          el.scrollLeft = Math.max(0, colRight - el.clientWidth);
        }
      }
    }

    computeVisibleRange();
  }, [rowMetrics.tops, rowMetrics.heights, gridLayout.colByKey, computeVisibleRange]);

  const handleActivateCell = useCallback((empId, colKey, opts = {}) => {
    setTooltip(prev => (prev ? null : prev));
    setEditingCell({
      empId,
      colKey,
      autoOpen: Boolean(opts.autoOpen),
      placementTarget: opts.placementTarget || null
    });
  }, []);

  const handleDeactivateCell = useCallback((empId, colKey) => {
    setEditingCell(prev => (prev && prev.empId === empId && prev.colKey === colKey ? null : prev));
  }, []);

  const handleHoverSelect = useCallback((empId, colKey) => {
    if (isScrollingRef.current) return;
    setHoveredSelect(prev => (prev && prev.empId === empId && prev.colKey === colKey ? prev : { empId, colKey }));
  }, []);

  const handleClearHoverSelect = useCallback((empId, colKey) => {
    setHoveredSelect(prev => (prev && prev.empId === empId && prev.colKey === colKey ? null : prev));
  }, []);

  const handleShowTooltip = useCallback((text, rect) => {
    if (isScrollingRef.current || !text || !rect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const showBelow = rect.top < 110;
    const minLeft = Math.min(132, vw / 2);
    const maxLeft = Math.max(minLeft, vw - 132);
    const left = Math.min(Math.max(minLeft, rect.left + rect.width / 2), maxLeft);
    const top = showBelow ? Math.min(vh - 12, rect.bottom + 6) : Math.max(12, rect.top - 6);
    setTooltip({ text, left, top, showBelow });
  }, []);

  const handleHideTooltip = useCallback(() => {
    setTooltip(prev => (prev ? null : prev));
  }, []);

  const handleFieldChange = useCallback((id, key, val) => {
    setLocalEmps(prev => prev.map(e => {
      if (e.id !== id) return e;
      if (e[key] === val) return e;
      const updated = { ...e, [key]: val };
      if (key === 'currentGrade' || key === 'nextGrade' || key === 'currentYears' || key === 'currentSkillsStr') {
        const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
        updated.nextYears = nextYears;
        updated.nextSkillsStr = nextSkills.join('、');
      }
      return updated;
    }));
  }, []);

  const handlePlacementChange = useCallback((id, isNext, v) => {
    setLocalEmps(prev => prev.map(e => {
      if (e.id !== id) return e;
      const updated = isNext
        ? { ...e, departmentId: v.deptId, postId: v.postId, groupId: v.groupId, groupPostId: v.groupPostId }
        : { ...e, currentDeptId: v.deptId, currentPostId: v.postId, currentGroupId: v.groupId, currentGroupPostId: v.groupPostId };
      const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
      return { ...updated, nextYears, nextSkillsStr: nextSkills.join('、') };
    }));
  }, []);

  const handleHistoryChange = useCallback((id, year, val) => {
    setLocalEmps(prev => prev.map(e => {
      if (e.id !== id) return e;
      const newHistory = [...(e.history || [])];
      const histIdx = newHistory.findIndex(h => Number(h.year) === Number(year));
      if (histIdx >= 0) {
        newHistory[histIdx] = { ...newHistory[histIdx], department: val };
      } else {
        newHistory.push({ year: Number(year), department: val });
      }
      return { ...e, history: newHistory };
    }));
  }, []);

  const handleNavigateCell = useCallback((empId, colKey, dir) => {
    const rowIdx = rowMetrics.rowIndexById.get(empId);
    const keys = gridLayout.editableColKeys;
    const colIdx = keys.indexOf(colKey);
    if (rowIdx === undefined || colIdx === -1) {
      setEditingCell(null);
      return;
    }

    let nextRow = rowIdx;
    let nextColKey = colKey;

    if (dir === 'down') {
      if (rowIdx + 1 >= localEmps.length) {
        setEditingCell(null);
        return;
      }
      nextRow = rowIdx + 1;
    } else if (dir === 'next') {
      if (colIdx + 1 < keys.length) {
        nextColKey = keys[colIdx + 1];
      } else if (rowIdx + 1 < localEmps.length) {
        nextRow = rowIdx + 1;
        nextColKey = keys[0];
      } else {
        setEditingCell(null);
        return;
      }
    } else if (dir === 'prev') {
      if (colIdx - 1 >= 0) {
        nextColKey = keys[colIdx - 1];
      } else if (rowIdx - 1 >= 0) {
        nextRow = rowIdx - 1;
        nextColKey = keys[keys.length - 1];
      } else {
        setEditingCell(null);
        return;
      }
    }

    const targetEmp = localEmps[nextRow];
    if (!targetEmp) {
      setEditingCell(null);
      return;
    }

    let placementTarget = null;
    if (nextColKey === 'currentPlacement' || nextColKey === 'nextPlacement') {
      if (dir === 'prev') {
        const dId = nextColKey === 'nextPlacement' ? targetEmp.departmentId : targetEmp.currentDeptId;
        const subDisabled = !dId || dId === 'unassigned' || dId === 'retired';
        placementTarget = subDisabled ? 'dept' : 'sub';
      } else {
        placementTarget = 'dept';
      }
    }

    ensureCellVisible(nextRow, nextColKey);
    setEditingCell({
      empId: targetEmp.id,
      colKey: nextColKey,
      autoOpen: false,
      placementTarget
    });
  }, [rowMetrics.rowIndexById, gridLayout.editableColKeys, localEmps, ensureCellVisible]);

  const handleSort = useCallback((sortKey) => {
    if (!sortKey) return;
    const dir = (sortConfig.key === sortKey && sortConfig.direction === 'desc') ? 'asc' : 'desc';
    const nextConfig = { key: sortKey, direction: dir };
    setEditingCell(null);
    setHoveredSelect(null);
    setTooltip(null);
    setSortConfig(nextConfig);
    setLocalEmps(currEmps => sortBulkEmployees(currEmps, nextConfig, targetYear, deptLookup));
  }, [sortConfig, targetYear, deptLookup]);

  const handleToggleSelectAll = useCallback((checked) => {
    if (checked) {
      setSelectedIds(new Set(localEmps.map(emp => emp.id)));
    } else {
      setSelectedIds(new Set());
    }
  }, [localEmps]);

  const handleToggleSelect = useCallback((empId, checked) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(empId);
      else next.delete(empId);
      return next;
    });
  }, []);

  const handleAddEmployee = useCallback(() => {
    const newId = `new-emp-${Date.now()}-${newSeqRef.current++}`;
    const newEmp = {
      id: newId,
      employeeNumber: '', name: '', birthDate: '', education: '', hireDate: '', note: '',
      currentDeptId: 'unassigned', currentPostId: null, currentGroupId: null, currentGroupPostId: null,
      currentTitle: '', currentGrade: '', currentYears: 0, currentSkillsStr: '', currentEmploymentType: '', currentExclude: '',
      departmentId: 'unassigned', postId: null, groupId: null, groupPostId: null,
      nextTitle: '', nextGrade: '', nextYears: 1, nextSkillsStr: '', nextEmploymentType: '', nextExclude: '',
      orderCurrent: Date.now(), orderNext: Date.now(), isNew: true
    };
    setLocalEmps(prev => [newEmp, ...prev]);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
      scrollRef.current.scrollLeft = 0;
    }
    setEditingCell({ empId: newId, colKey: 'name', autoOpen: false, placementTarget: null });
  }, []);

  const handleImportCSV = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const target = e.target;
    try {
      const result = await parseBulkCSVFile(file, localEmps, localDepts);
      if (result.error) {
        setAlertMessage(result.error);
      } else {
        setImportData(result);
      }
    } finally {
      target.value = '';
    }
  };

  const handleApplyImport = () => {
    if (!importData) return;
    const updMap = new Map(importData.updates.map(u => [u.id, u]));
    const nextEmps = [
      ...importData.additions,
      ...localEmps.map(e => updMap.has(e.id) ? updMap.get(e.id) : e)
    ];
    setLocalDepts(importData.depts);
    setLocalEmps(nextEmps);
    setBaseHistoryYears(computeHistoryYears(nextEmps, null, targetYear));
    setImportData(null);
  };

  const handleConfirmDelete = () => {
    setDeletedIds(prev => new Set([...prev, ...selectedIds]));
    setLocalEmps(prev => prev.filter(e => !selectedIds.has(e.id)));
    setSelectedIds(new Set());
    setEditingCell(null);
    setConfirmDeleteOpen(false);
  };

  const handleSave = () => {
    const ps = (s) => (s || '').split(',').reduce((a, x) => a.concat(x.split('、')), []).map(x => x.trim()).filter(Boolean);
    const updates = [];
    const additions = [];

    localEmps.forEach(e => {
      const copy = {
        ...e,
        currentYears: Number(e.currentYears),
        nextYears: Number(e.nextYears),
        currentSkills: ps(e.currentSkillsStr),
        nextSkills: ps(e.nextSkillsStr)
      };
      delete copy.currentSkillsStr;
      delete copy.nextSkillsStr;

      if (copy.isNew) {
        delete copy.isNew;
        copy.id = copy.id.replace('new-', 'emp-');
        additions.push(copy);
      } else {
        updates.push(copy);
      }
    });

    onSave(updates, Array.from(deletedIds), additions, localDepts);
  };

  const visibleRows = [];
  if (localEmps.length > 0 && visibleRange.startRow <= visibleRange.endRow) {
    const end = Math.min(visibleRange.endRow, localEmps.length - 1);
    for (let idx = visibleRange.startRow; idx <= end; idx++) {
      const emp = localEmps[idx];
      const isEditingRow = editingCell && editingCell.empId === emp.id;
      const isHoveredSelectRow = hoveredSelect && hoveredSelect.empId === emp.id;
      visibleRows.push(
        <BulkEditRow
          key={emp.id}
          emp={emp}
          rowTop={rowMetrics.tops[idx]}
          rowHeight={rowMetrics.heights[idx]}
          totalWidth={gridLayout.totalWidth}
          scrollableCols={gridLayout.scrollableCols}
          startCol={visibleRange.startCol}
          endCol={visibleRange.endCol}
          isSelected={selectedIds.has(emp.id)}
          editingCol={isEditingRow ? editingCell.colKey : null}
          editingAutoOpen={isEditingRow ? editingCell.autoOpen : false}
          editingTarget={isEditingRow ? editingCell.placementTarget : null}
          hoveredSelectCol={isHoveredSelectRow ? hoveredSelect.colKey : null}
          targetYear={targetYear}
          departments={localDepts}
          deptLookup={deptLookup}
          onToggleSelect={handleToggleSelect}
          onActivateCell={handleActivateCell}
          onDeactivateCell={handleDeactivateCell}
          onHoverSelect={handleHoverSelect}
          onClearHoverSelect={handleClearHoverSelect}
          onFieldChange={handleFieldChange}
          onPlacementChange={handlePlacementChange}
          onHistoryChange={handleHistoryChange}
          onNavigateCell={handleNavigateCell}
          onShowTooltip={handleShowTooltip}
          onHideTooltip={handleHideTooltip}
        />
      );
    }
  }

  return (
    <div className="fixed inset-0 bg-slate-900/55 flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-4 max-w-[98vw] w-full shadow-xl border-t-4 border-[#0F828C] h-[94vh] max-h-[98vh] flex flex-col relative overflow-hidden">

        {alertMessage && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center z-[300] backdrop-blur-sm">
            <div className="bg-white p-6 rounded-lg shadow-xl border-t-4 border-rose-500 max-w-sm w-full">
              <div className="flex items-center gap-2 mb-4 text-rose-600">
                <AlertCircle className="w-6 h-6" />
                <h4 className="font-bold text-lg">エラー</h4>
              </div>
              <p className="text-sm mb-6">{alertMessage}</p>
              <div className="flex justify-end">
                <button onClick={() => setAlertMessage('')} className="px-4 py-2 bg-slate-200 rounded font-bold" title="閉じる">閉じる</button>
              </div>
            </div>
          </div>
        )}

        {importData && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center z-[300] backdrop-blur-sm">
            <div className="bg-white p-6 rounded-lg shadow-xl border-t-4 border-[#0F828C] max-w-sm w-full">
              <div className="flex items-center gap-2 mb-4 text-[#0F828C]">
                <FolderOpen className="w-6 h-6" />
                <h4 className="font-bold text-lg">CSV読込確認</h4>
              </div>
              <p className="text-sm mb-6 leading-relaxed">
                {importData.updates.length > 0 && <span>既存の職員 <strong>{importData.updates.length}</strong> 名を更新します。<br /></span>}
                {importData.additions.length > 0 && <span>新しい職員 <strong>{importData.additions.length}</strong> 名を追加します。<br /></span>}
                よろしいですか？
              </p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setImportData(null)} className="px-4 py-2 border rounded font-bold" title="キャンセルして閉じる">キャンセル</button>
                <button
                  onClick={handleApplyImport}
                  className="px-4 py-2 bg-[#0F828C] text-white rounded font-bold"
                  title="読み込んだデータを反映する"
                >
                  反映する
                </button>
              </div>
            </div>
          </div>
        )}

        {confirmDeleteOpen && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center z-[300] backdrop-blur-sm">
            <div className="bg-white p-6 rounded-lg shadow-xl border-t-4 border-rose-500 max-w-sm w-full">
              <div className="flex items-center gap-2 mb-4 text-rose-600">
                <AlertCircle className="w-6 h-6" />
                <h4 className="font-bold text-lg">削除の確認</h4>
              </div>
              <p className="text-sm mb-6">
                選択した {selectedIds.size} 名を削除しますか？<br />
                <span className="text-xs text-slate-500">（保存するまで確定しません）</span>
              </p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setConfirmDeleteOpen(false)} className="px-4 py-2 border rounded font-bold" title="キャンセルして閉じる">キャンセル</button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 bg-rose-500 text-white rounded font-bold"
                  title="選択した職員を完全に削除する"
                >
                  削除する
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-between items-center mb-3 border-b pb-2 shrink-0">
          <div className="flex items-center gap-2">
            <List className="w-5 h-5 text-[#0F828C]" />
            <h3 className="text-base font-bold">職員一括編集</h3>
            <button
              onClick={handleAddEmployee}
              className="ml-4 px-3 py-1 bg-sky-100 text-sky-700 rounded text-xs font-bold"
              title="一覧の一番上に新しい職員の行を追加します"
            >
              職員追加
            </button>
            <label className="ml-2 px-3 py-1 bg-amber-100 text-amber-700 rounded text-xs font-bold cursor-pointer" title="CSVファイルから職員データをまとめて追加します">
              CSV読込<input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
            </label>
            <button
              onClick={() => exportBulkCSV(localEmps, localDepts, historyYears, targetYear)}
              className="ml-2 px-3 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-bold flex items-center gap-1 border border-indigo-200 hover:bg-indigo-200 transition-colors"
              title="現在の編集内容をCSV形式で保存します"
            >
              <DownloadCloud className="w-3.5 h-3.5" />CSV保存
            </button>
            <button
              onClick={() => downloadBulkTemplate(historyYears)}
              className="ml-2 px-3 py-1 bg-slate-100 text-slate-700 rounded text-xs font-bold flex items-center gap-1 border border-slate-300 hover:bg-slate-200 transition-colors"
              title="インポート用のCSVひな型をダウンロードします"
            >
              <DownloadCloud className="w-3.5 h-3.5" />ひな型DL
            </button>
            {selectedIds.size > 0 && (
              <button
                onClick={() => setConfirmDeleteOpen(true)}
                className="ml-2 px-3 py-1 bg-rose-100 text-rose-700 rounded text-xs font-bold transition-colors"
                title="チェックを入れた職員を一覧から削除します"
              >
                選択削除
              </button>
            )}
            <button
              onClick={onExportList}
              className="ml-2 px-3 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-bold flex items-center gap-1 border border-emerald-200 hover:bg-emerald-200 transition-colors"
              title="現在の職員一覧をファイルとして保存する"
            >
              <FileCode className="w-3.5 h-3.5" />職員一覧
            </button>
          </div>
          <button onClick={onClose} title="閉じる"><X className="w-4 h-4" /></button>
        </div>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="overflow-auto overscroll-contain flex-1 border border-slate-300 rounded shadow-inner bg-white relative"
        >
          <div
            style={{
              width: gridLayout.totalWidth,
              height: HEADER_HEIGHT + rowMetrics.totalBodyHeight,
              position: 'relative'
            }}
          >
            <BulkEditHeader
              groups={gridLayout.groups}
              scrollableCols={gridLayout.scrollableCols}
              startCol={visibleRange.startCol}
              endCol={visibleRange.endCol}
              totalWidth={gridLayout.totalWidth}
              sortConfig={sortConfig}
              onSort={handleSort}
              allSelected={localEmps.length > 0 && selectedIds.size === localEmps.length}
              onToggleSelectAll={handleToggleSelectAll}
            />

            <div
              style={{
                position: 'relative',
                width: gridLayout.totalWidth,
                height: rowMetrics.totalBodyHeight
              }}
            >
              {visibleRows}
            </div>
          </div>

          <datalist id="exclude-list-bulk">
            {['事務職', '技術職', '短時間'].map(o => <option key={o} value={o} />)}
          </datalist>
        </div>

        <div className="mt-3 pt-3 border-t flex justify-between items-center shrink-0">
          <div className="text-[11px] text-slate-500">
            全 {localEmps.length} 名
            {deletedIds.size > 0 && <span className="ml-3 text-rose-500 font-bold">（うち {deletedIds.size} 名削除予定）</span>}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-1.5 border rounded text-sm" title="変更を破棄して閉じる">キャンセル</button>
            <button onClick={handleSave} className="px-5 py-1.5 bg-[#0F828C] text-white rounded text-sm font-bold" title="すべての変更を保存して閉じる">一括保存</button>
          </div>
        </div>

        {tooltip && typeof document !== 'undefined' && createPortal(
          <div
            style={{
              position: 'fixed',
              left: `${tooltip.left}px`,
              top: `${tooltip.top}px`,
              transform: tooltip.showBelow ? 'translateX(-50%)' : 'translate(-50%, -100%)'
            }}
            className="z-[9990] max-w-[240px] bg-slate-800 text-white text-[11px] px-2.5 py-1.5 rounded shadow-xl pointer-events-none whitespace-pre-wrap break-words"
          >
            {tooltip.text}
          </div>,
          document.body
        )}

      </div>
    </div>
  );
};

export const BulkEditModal = (props) => {
  if (!props.isOpen) return null;
  return <BulkEditModalContent {...props} />;
};
