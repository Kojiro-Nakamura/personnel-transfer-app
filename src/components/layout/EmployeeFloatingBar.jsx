import React, { useEffect, useRef, useState } from 'react';
import { Users, Edit2 } from 'lucide-react';
import { useApp, useHoveredEmpId } from '../../contexts/AppContext.jsx';
import { cx, getRemarkBgClass, calculateAge } from '../../utils/helpers.js';

export const EmployeeFloatingBar = () => {
  const {
    selectedEmp,
    pickingActionMode,
    setPickingActionMode,
    employees,
    departments,
    targetYear,
    openModal,
    cancelSelection,
    modals,
    contextMenu
  } = useApp();
  const hoveredEmpId = useHoveredEmpId();

  const hasBlockingOverlay = Boolean(contextMenu) || Object.entries(modals || {}).some(
    ([key, m]) => key !== 'recruitmentSim' && Boolean(m?.isOpen)
  );

  const selEmp = selectedEmp ? employees.find(e => e.id === selectedEmp.id) || null : null;
  const rawHoveredEmp = (!selEmp && !hasBlockingOverlay && hoveredEmpId)
    ? (employees.find(e => e.id === hoveredEmpId) || null)
    : null;

  const [retainedHoverId, setRetainedHoverId] = useState(null);
  const hideTimerRef = useRef(null);
  const prevHadSelectedRef = useRef(false);

  useEffect(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (selEmp) {
      setRetainedHoverId(null);
      prevHadSelectedRef.current = true;
      return;
    }

    if (hasBlockingOverlay) {
      setRetainedHoverId(null);
      prevHadSelectedRef.current = false;
      return;
    }

    if (rawHoveredEmp) {
      setRetainedHoverId(rawHoveredEmp.id);
      prevHadSelectedRef.current = false;
      return;
    }

    if (prevHadSelectedRef.current) {
      prevHadSelectedRef.current = false;
      setRetainedHoverId(null);
      return;
    }

    hideTimerRef.current = setTimeout(() => {
      setRetainedHoverId(null);
      hideTimerRef.current = null;
    }, 65);

    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [selEmp, rawHoveredEmp, hasBlockingOverlay]);

  const effectiveHoverEmp = (!selEmp && !hasBlockingOverlay)
    ? (rawHoveredEmp || (retainedHoverId ? employees.find(e => e.id === retainedHoverId) || null : null))
    : null;

  const displayEmp = selEmp || effectiveHoverEmp;
  if (!displayEmp) return null;

  const isSelectedMode = Boolean(selEmp);

  const ys = displayEmp.currentYears;
  const sk = (displayEmp.currentSkills || []).join('、');
  const yd = sk ? `${ys}年(${sk})` : `${ys}年`;
  const dispAge = calculateAge(displayEmp.birthDate, targetYear - 1);

  const nextYs = displayEmp.nextYears;
  const nextSk = (displayEmp.nextSkills || []).join('＋');
  const nextYd = nextSk ? `${nextYs}年(${nextSk})` : `${nextYs}年`;
  const nextAge = calculateAge(displayEmp.birthDate, targetYear);

  const getAssignStr = (dId, gId, isNext) => {
    if (dId === 'retired') return '退職';
    if (!dId || dId === 'unassigned') return '未配置';
    const nDept = departments.find(d => d.id === dId);
    const nGroup = nDept && gId ? (nDept.groups || []).find(g => g.id === gId) : null;
    const d = nDept ? (isNext ? (nDept.nextName || nDept.name) : nDept.name) : '';
    const g = nGroup ? (isNext ? (nGroup.nextName || nGroup.name) : nGroup.name) : '';

    if (d === 'システム用ダミー') return '未配置';
    let finalName = '';
    if (d) finalName += d;
    if (g) finalName += (finalName ? ' ' : '') + g;
    return finalName || '未定';
  };

  let currDeptStr = getAssignStr(displayEmp.currentDeptId, displayEmp.currentGroupId, false);
  const nextDeptStr = getAssignStr(displayEmp.departmentId, displayEmp.groupId, true);

  // Fallback for older formats or missing data
  if (!displayEmp.currentDeptId && displayEmp.history) {
    const currHist = displayEmp.history.find(h => h.year === (targetYear - 1));
    if (currHist && currHist.department) {
      currDeptStr = currHist.department;
    }
  }

  const pickingGuideText =
    pickingActionMode === 'swap'
      ? '入れ替え先の職員枠（来年度・右列）または未配置カードをクリックしてください'
      : pickingActionMode === 'chain'
        ? '押し出す配置先の職員枠（来年度・右列）をクリックすると、元の職員を続けて掴みます'
        : '来年度の配属先の枠をクリックしてください';

  return (
    <div
      id="app-floating-bar"
      data-floating-mode={isSelectedMode ? 'selected' : 'hover'}
      className={cx(
        "fixed left-1/2 -translate-x-1/2 bg-[#0F828C] text-white z-[150] floating-bar-shell",
        isSelectedMode ? "floating-bar-expanded" : "floating-bar-preview"
      )}
    >
      <div className="w-[min(820px,calc(95vw-52px))] flex flex-col">
        <div
          className={cx("floating-bar-header-grid", isSelectedMode && "is-open")}
          aria-hidden={!isSelectedMode}
          inert={!isSelectedMode}
        >
          <div className="overflow-hidden min-h-0">
            <div className="flex justify-between items-center gap-3 flex-wrap pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <Users className="w-5 h-5 text-amber-200 shrink-0" />
                <span className="font-bold text-[13px] text-slate-50">{pickingGuideText}</span>
                <div className="flex items-center bg-black/20 rounded-lg p-0.5 border border-white/25 ml-1 shrink-0" role="group" aria-label="配置モード">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPickingActionMode('assign'); }}
                    className={cx(
                      "px-2 py-0.5 rounded text-[11px] font-bold transition-colors",
                      pickingActionMode === 'assign' ? "bg-white text-[#0F828C] shadow-sm" : "text-white/85 hover:text-white"
                    )}
                    title="選択した職員をそのまま配置します"
                  >
                    通常配置
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPickingActionMode('swap'); }}
                    className={cx(
                      "px-2 py-0.5 rounded text-[11px] font-bold transition-colors",
                      pickingActionMode === 'swap' ? "bg-indigo-500 text-white shadow-sm" : "text-white/85 hover:text-white"
                    )}
                    title="別の職員の枠をクリックして2人の来年度配置を入れ替えます"
                  >
                    入れ替え
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPickingActionMode('chain'); }}
                    className={cx(
                      "px-2 py-0.5 rounded text-[11px] font-bold transition-colors",
                      pickingActionMode === 'chain' ? "bg-fuchsia-500 text-white shadow-sm" : "text-white/85 hover:text-white"
                    )}
                    title="別職員の枠へ配置し、押し出された職員を続けて掴みます（玉突き異動）"
                  >
                    玉突き
                  </button>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); openModal('emp', displayEmp); }}
                  className="bg-sky-600 hover:bg-sky-500 text-white px-3 py-1 ml-1 rounded text-[11px] font-bold transition-colors flex items-center shadow-sm border border-sky-400"
                  title="職員の情報を編集"
                >
                  <Edit2 className="w-3.5 h-3.5 mr-1" />
                  職員情報を編集
                </button>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={cancelSelection}
                  className="bg-white text-[#0F828C] hover:bg-slate-100 px-4 py-1.5 rounded-full text-xs font-bold transition-colors shadow"
                  title="職員の選択をキャンセルする"
                >
                  キャンセル
                </button>
              </div>
            </div>
          </div>
        </div>

        <div
          data-floating-card="true"
          className="bg-white text-slate-900 rounded-[4px] px-3 py-2 flex flex-col gap-1 shadow-inner text-[11px]"
        >
          <div className="flex items-center gap-3 font-bold text-sm text-[#065084] border-b pb-1 mb-1 border-slate-200">
            <span className="truncate flex-1" title={displayEmp.name}>{displayEmp.name}</span>
          </div>
          <div className="flex flex-col gap-0.5 text-slate-700">
            <div className="flex gap-2 items-center">
              <span className="w-10 shrink-0 font-bold">今年度:</span>
              <span className="flex-1 truncate" title={`${currDeptStr}`}>{currDeptStr}</span>
              <span className="w-24 shrink-0 truncate" title={displayEmp.currentTitle || '未定'}>{displayEmp.currentTitle || '未定'}</span>
              <span className="w-28 shrink-0 truncate" title={displayEmp.currentGrade || ''}>{displayEmp.currentGrade || ''}</span>
              <span className={cx("w-20 shrink-0 text-right font-medium", ys >= 3 ? "text-rose-700 bg-rose-100 px-1 rounded" : "")} title={yd}>{yd}</span>
              <span className="w-10 shrink-0 text-right" title={dispAge !== '' ? `${dispAge}歳` : ''}>{dispAge !== '' ? `${dispAge}歳` : ''}</span>
              <span className="w-32 shrink-0 truncate ml-1" title={displayEmp.currentEmploymentType || ''}><span className={cx(getRemarkBgClass(displayEmp.currentEmploymentType) ? `${getRemarkBgClass(displayEmp.currentEmploymentType)} text-black px-1 rounded` : "")}>{displayEmp.currentEmploymentType || ''}</span></span>
            </div>
            <div className="flex gap-2 items-center text-blue-700">
              <span className="w-10 shrink-0 font-bold">来年度:</span>
              <span className="flex-1 truncate" title={`${nextDeptStr}`}>{nextDeptStr}</span>
              {displayEmp.departmentId === 'retired' ? (
                <React.Fragment>
                  <span className="w-24 shrink-0 truncate"></span>
                  <span className="w-28 shrink-0 truncate"></span>
                  <span className="w-20 shrink-0 text-right font-medium"></span>
                  <span className="w-10 shrink-0 text-right" title={nextAge !== '' ? `${nextAge}歳` : ''}>{nextAge !== '' ? `${nextAge}歳` : ''}</span>
                  <span className="w-32 shrink-0 truncate ml-1"></span>
                </React.Fragment>
              ) : (!displayEmp.departmentId || displayEmp.departmentId === 'unassigned') ? (
                <React.Fragment>
                  <span className="w-24 shrink-0 truncate"></span>
                  <span className="w-28 shrink-0 truncate"></span>
                  <span className="w-20 shrink-0 text-right font-medium"></span>
                  <span className="w-10 shrink-0 text-right" title={nextAge !== '' ? `${nextAge}歳` : ''}>{nextAge !== '' ? `${nextAge}歳` : ''}</span>
                  <span className="w-32 shrink-0 truncate ml-1" title={displayEmp.nextEmploymentType || ''}><span className={cx(getRemarkBgClass(displayEmp.nextEmploymentType) ? `${getRemarkBgClass(displayEmp.nextEmploymentType)} text-black px-1 rounded` : "")}>{displayEmp.nextEmploymentType || ''}</span></span>
                </React.Fragment>
              ) : (
                <React.Fragment>
                  <span className="w-24 shrink-0 truncate" title={displayEmp.nextTitle || '未定'}>{displayEmp.nextTitle || '未定'}</span>
                  <span className="w-28 shrink-0 truncate" title={displayEmp.nextGrade || ''}>{displayEmp.nextGrade || ''}</span>
                  <span className={cx("w-20 shrink-0 text-right font-medium", nextYs >= 3 ? "text-rose-700 bg-rose-100 px-1 rounded" : "")} title={nextYd}>{nextYd}</span>
                  <span className="w-10 shrink-0 text-right" title={nextAge !== '' ? `${nextAge}歳` : ''}>{nextAge !== '' ? `${nextAge}歳` : ''}</span>
                  <span className="w-32 shrink-0 truncate ml-1" title={displayEmp.nextEmploymentType || ''}><span className={cx(getRemarkBgClass(displayEmp.nextEmploymentType) ? `${getRemarkBgClass(displayEmp.nextEmploymentType)} text-black px-1 rounded` : "")}>{displayEmp.nextEmploymentType || ''}</span></span>
                </React.Fragment>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
