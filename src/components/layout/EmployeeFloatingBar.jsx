import React, { useEffect, useRef, useState } from 'react';
import { Users, Edit2 } from 'lucide-react';
import { useApp, useHoveredEmpId } from '../../contexts/AppContext.jsx';
import { cx, isPromotedGrade, getPromotedBgClass, getRemarkBgClass, isTempRemark, calculateAge } from '../../utils/helpers.js';
import { EmployeeInfoBadge } from '../ui/CommonUI.jsx';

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

  const hasBlockingModal = Object.entries(modals || {}).some(
    ([key, m]) => key !== 'recruitmentSim' && Boolean(m?.isOpen)
  );
  const hasBlockingOverlay = Boolean(contextMenu) || hasBlockingModal;

  const selEmp = (!hasBlockingModal && selectedEmp)
    ? (employees.find(e => e.id === selectedEmp.id) || null)
    : null;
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
  const nextSk = (displayEmp.nextSkills || []).join('、');
  const nextYd = nextSk ? `${nextYs}年(${nextSk})` : `${nextYs}年`;
  const nextAge = calculateAge(displayEmp.birthDate, targetYear);

  const isCurrUnassigned = !displayEmp.currentDeptId || displayEmp.currentDeptId === 'unassigned';
  const isNextRetired = displayEmp.departmentId === 'retired';
  const isNextUnassigned = !displayEmp.departmentId || displayEmp.departmentId === 'unassigned';
  const hasNextAssignment = !isNextRetired && !isNextUnassigned;

  const currYd = (isCurrUnassigned && !ys && !sk) ? '' : yd;

  const currNoteText = displayEmp.currentEmploymentType || '';
  const currRemarkBg = getRemarkBgClass(currNoteText);
  const isCurrTemp = isTempRemark(currNoteText);

  const nextNoteText = displayEmp.nextEmploymentType || '';
  const nextRemarkBg = getRemarkBgClass(nextNoteText);
  const isNextTemp = isTempRemark(nextNoteText);

  const isPromoted = hasNextAssignment && isPromotedGrade(displayEmp.currentGrade, displayEmp.nextGrade);
  const promoBg = isPromoted ? getPromotedBgClass(displayEmp.nextGrade) : '';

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
      <div className="w-[min(980px,calc(95vw-48px))] flex flex-col">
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
          className="bg-white text-black rounded-[4px] overflow-hidden flex flex-col shadow-inner font-sans border border-slate-300"
        >
          <div className="bg-white flex items-center gap-2 px-2.5 py-1">
            <span className="w-11 shrink-0 text-[11px] font-bold text-slate-700">今年度:</span>
            <span className="flex-[1.2] min-w-[6rem] truncate text-[11px] font-bold border-r border-slate-300 pr-2 text-slate-900" title={currDeptStr}>
              {currDeptStr}
            </span>
            <span className="w-[5.5rem] shrink-0 truncate text-[11px] font-bold text-black" title={displayEmp.currentTitle || ''}>
              {displayEmp.currentTitle || ''}
            </span>
            <div
              className={cx(
                "flex-1 min-w-[6.5rem] max-w-[11rem] flex items-center gap-1 text-[14px] font-bold text-black",
                isCurrTemp && "bg-slate-300 px-1.5 -my-1 py-1 self-stretch"
              )}
              title={displayEmp.name}
            >
              <span className="truncate">{displayEmp.name}</span>
              <EmployeeInfoBadge emp={displayEmp} />
            </div>
            <span className="w-[8.25rem] shrink-0 truncate text-[11px] text-center font-bold text-black" title={displayEmp.currentGrade || ''}>
              {displayEmp.currentGrade || ''}
            </span>
            <span className="w-10 shrink-0 text-[12px] text-right font-bold text-black" title={dispAge !== '' ? `${dispAge}歳` : ''}>
              {dispAge !== '' ? `${dispAge}歳` : ''}
            </span>
            <span
              className={cx(
                "w-[5.5rem] shrink-0 text-[12px] text-right font-bold truncate text-black",
                currYd && ys >= 3 && "bg-rose-300 px-1 rounded"
              )}
              title={currYd}
            >
              {currYd}
            </span>
            <div
              className={cx(
                "w-[7.5rem] shrink-0 text-[11px] text-black font-bold text-left ml-1 flex items-center",
                isCurrTemp && "bg-slate-300 px-1.5 -my-1 py-1 self-stretch"
              )}
              title={currNoteText}
            >
              <span className={cx("truncate max-w-full inline-block", (!isCurrTemp && currRemarkBg) ? `${currRemarkBg} px-1 rounded` : "w-full block")}>
                {currNoteText}
              </span>
            </div>
          </div>

          <div className="bg-slate-50 border-t border-slate-300 flex items-center gap-2 px-2.5 py-1">
            <span className="w-11 shrink-0 text-[11px] font-bold text-[#065084]">来年度:</span>
            <span
              className={cx(
                "flex-[1.2] min-w-[6rem] truncate text-[11px] font-bold border-r border-slate-300 pr-2",
                isNextRetired ? "text-slate-700" : isNextUnassigned ? "text-orange-700" : "text-[#065084]"
              )}
              title={nextDeptStr}
            >
              {nextDeptStr}
            </span>
            <span
              className={cx(
                "w-[5.5rem] shrink-0 truncate text-[11px] font-bold text-black",
                promoBg && `${promoBg} px-1 rounded-sm`
              )}
              title={hasNextAssignment ? (displayEmp.nextTitle || '') : ''}
            >
              {hasNextAssignment ? (displayEmp.nextTitle || '') : ''}
            </span>
            <div
              className={cx(
                "flex-1 min-w-[6.5rem] max-w-[11rem] flex items-center gap-1 text-[14px] font-bold text-black",
                promoBg ? `${promoBg} px-1 rounded-sm` : (!isNextRetired && isNextTemp ? "bg-slate-300 px-1.5 -my-1 py-1 self-stretch" : "")
              )}
              title={displayEmp.name}
            >
              <span className="truncate">{displayEmp.name}</span>
              <EmployeeInfoBadge emp={displayEmp} />
            </div>
            <span
              className={cx(
                "w-[8.25rem] shrink-0 truncate text-[11px] text-center font-bold text-black",
                promoBg && `${promoBg} px-1 rounded-sm`
              )}
              title={hasNextAssignment ? (displayEmp.nextGrade || '') : ''}
            >
              {hasNextAssignment ? (displayEmp.nextGrade || '') : ''}
            </span>
            <span
              className={cx(
                "w-10 shrink-0 text-[12px] text-right font-bold text-black",
                promoBg && `${promoBg} px-1 rounded-sm`
              )}
              title={nextAge !== '' ? `${nextAge}歳` : ''}
            >
              {nextAge !== '' ? `${nextAge}歳` : ''}
            </span>
            <span
              className={cx(
                "w-[5.5rem] shrink-0 text-[12px] text-right font-bold truncate text-black",
                hasNextAssignment && nextYs >= 3 && "bg-rose-300 px-1 rounded"
              )}
              title={hasNextAssignment ? nextYd : ''}
            >
              {hasNextAssignment ? nextYd : ''}
            </span>
            <div
              className={cx(
                "w-[7.5rem] shrink-0 text-[11px] text-black font-bold text-left ml-1 flex items-center",
                !isNextRetired && isNextTemp && "bg-slate-300 px-1.5 -my-1 py-1 self-stretch"
              )}
              title={!isNextRetired ? nextNoteText : ''}
            >
              <span className={cx("truncate max-w-full inline-block", (!isNextRetired && !isNextTemp && nextRemarkBg) ? `${nextRemarkBg} px-1 rounded` : "w-full block")}>
                {!isNextRetired ? nextNoteText : ''}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
