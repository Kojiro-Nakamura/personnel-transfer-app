import React, { useState, useMemo, useEffect, useCallback, useRef, createContext, useContext } from 'react';
import { 
  Users, Building2, UserPlus, CornerDownRight, Layers, Award, AlertCircle, 
  UserMinus, Edit2, Trash2, X, Plus, FolderPlus, Undo, Redo, 
  FolderOpen, Download, ChevronsRight, Copy, ZoomIn, ZoomOut, ArrowUp, ArrowDown, ChevronDown, ChevronRight, ChevronUp,
  ChevronsUp, ChevronsDown, Filter, Table, List, FileText, DownloadCloud, MessageSquare, MessageSquareText, Search
} from 'lucide-react';
import { useApp, AppProvider, useIsEmpHovered } from '../../contexts/AppContext.jsx';
import { cx, getGradeLevel, isPromotedGrade, getPromotedBgClass, getPromotedBgColorCode, isTempRemark, calculateAge, parseJapaneseDate, parseCSVRow, getPairs, getCounts, formatCountText, generateGradeSummary, filterDirects, calcNextSkills, calcOrder, clearPlacement, createMoveProps, downloadFile, traverseOrgTree, getPlacementName } from '../../utils/helpers.js';
import { GRADE_OPTIONS, STORAGE_KEY, GRADE_LEVELS } from '../../constants/config.js';
import { INITIAL_DEPARTMENTS, INITIAL_EMPLOYEES } from '../../constants/initialData.js';


import { EmployeeCell } from '../employee/EmployeeComponents.jsx';
import { CommentButton, EmployeeInfoBadge } from '../ui/CommonUI.jsx';
export const SidebarCard = ({ emp, isRetired, onClick, onMoveUp, onMoveDown }) => {
  const { selectedEmp, isPickingMode, pickingActionMode, hoverStore, targetYear, openModal, mutations } = useApp();
  const isHovered = useIsEmpHovered(emp?.id);
  const isSelected = !!(selectedEmp && emp && selectedEmp.id === emp.id);
  
  const isTemp = isTempRemark(emp.nextEmploymentType || emp.currentEmploymentType);
  const defaultBorder = isRetired ? "border-[3px] border-dotted border-slate-800" : "border-[3px] border-dashed border-orange-400";
  const defaultBg = isRetired ? "bg-slate-50" : "bg-orange-50/50";

  const currentAge = calculateAge(emp.birthDate, targetYear - 1);

  return (
    <div 
      onClick={onClick} 
      onMouseEnter={() => hoverStore?.setHoveredId(emp.id)} 
      onMouseMove={() => { if (!isHovered) hoverStore?.setHoveredId(emp.id); }}
      onMouseLeave={() => hoverStore?.clearHoveredIdIfMatch(emp.id)} 
      className={cx(
        "rounded px-1.5 py-1 flex items-center justify-between relative group/side cursor-pointer",
        isSelected ? cx(defaultBorder, "ring-2 ring-inset ring-[#0F828C] bg-[#0F828C]/10") : 
        isPickingMode && !isSelected ? (
          pickingActionMode === 'swap'
            ? "hover:ring-2 hover:ring-inset hover:ring-indigo-500 bg-indigo-50/70 border-[3px] border-solid border-indigo-300"
            : "hover:ring-2 hover:ring-inset hover:ring-amber-500 bg-white border-[3px] border-solid border-slate-300"
        ) : 
        cx(defaultBorder, isHovered ? "bg-yellow-200 z-20 shadow-md transform -translate-y-0.5" : defaultBg)
      )} 
      title={isPickingMode && !isSelected && pickingActionMode === 'swap' ? `${emp.name}（クリックして配置を入れ替え）` : emp.name}
    >
      <div className="flex items-center gap-1 flex-1 min-w-0 pr-1">
        <span className={cx("font-bold text-[11.5px] truncate shrink-0 max-w-[65%]", isRetired ? "text-slate-900" : "text-[#320A6B]", isTemp && "bg-slate-300 px-1 -my-1 py-1")} title={emp.name}>
          {emp.name}
        </span>
        <EmployeeInfoBadge emp={emp} />
        <span className="text-[9px] text-black truncate flex-1 min-w-0" title={emp.currentTitle || '新採'}>
          {emp.currentTitle || '新採'}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0 z-20">
        {!isPickingMode && (
          <div className={cx("flex gap-0.5 bg-slate-400/80 p-0.5 rounded-lg shadow mr-1 transition-opacity", isHovered ? "opacity-100" : "opacity-0 pointer-events-none")}>
            <button 
              onClick={(e) => { if (onMoveUp) { e.stopPropagation(); onMoveUp(); } }} 
              className={cx("p-0.5 rounded text-white transition-colors", onMoveUp ? "hover:bg-slate-500/70" : "invisible")} 
              title={onMoveUp ? "上に移動" : ""}
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button 
              onClick={(e) => { if (onMoveDown) { e.stopPropagation(); onMoveDown(); } }} 
              className={cx("p-0.5 rounded text-white transition-colors", onMoveDown ? "hover:bg-slate-500/70" : "invisible")} 
              title={onMoveDown ? "下に移動" : ""}
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); openModal('emp', emp); }} 
              className="p-0.5 rounded text-white hover:bg-slate-500/70 transition-colors" 
              title="職員情報を編集"
            >
              <Edit2 className="w-3 h-3" />
            </button>
            {isRetired && (
              <button 
                onClick={(e) => { e.stopPropagation(); mutations.unassignEmployee(emp.id, false); }} 
                className="p-0.5 rounded text-white hover:bg-rose-500/80 transition-colors" 
                title="未配置に戻す"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
        <span className="text-[9.5px] text-black shrink-0 mr-1" title={currentAge !== '' ? `${currentAge}歳` : ''}>
          {currentAge !== '' ? `${currentAge}歳` : ''}
        </span>
        <div onClick={e => e.stopPropagation()}>
          <CommentButton targetId={`side-${emp.id}`} tooltipPos="bottom-right" hoverClass="group-hover/side:opacity-100" isHovered={isHovered} />
        </div>
      </div>
    </div>
  );
};

export const AppSidebar = () => {
  const { nextMap, departments, targetYear, isPickingMode, handleCellClick, mutations, hoverStore } = useApp();
  const [unassignedQuery, setUnassignedQuery] = useState('');
  const [unassignedGrade, setUnassignedGrade] = useState('');
  const [unassignedSort, setUnassignedSort] = useState('manual');

  const deptOrderMap = useMemo(() => {
    const map = new Map();
    let idx = 0;
    (departments || []).forEach(d => {
      if (d.type === 'regular') {
        map.set(d.id, idx++);
      }
    });
    map.set('unassigned', 9000);
    map.set('retired', 9999);
    return map;
  }, [departments]);

  const filteredUnassigned = useMemo(() => {
    const base = nextMap.unassigned || [];
    const q = unassignedQuery.trim().toLowerCase();

    const filtered = base.filter(emp => {
      const effectiveGrade = emp.nextGrade || emp.currentGrade || '';
      if (unassignedGrade === '__NONE__') {
        if (effectiveGrade !== '') return false;
      } else if (unassignedGrade) {
        if (effectiveGrade !== unassignedGrade) return false;
      }

      if (q) {
        const currPlace = getPlacementName(emp.currentDeptId, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, departments || []);
        const hay = `${emp.name || ''} ${emp.furigana || ''} ${emp.currentTitle || ''} ${emp.currentGrade || ''} ${emp.nextGrade || ''} ${currPlace} ${emp.note || ''} ${emp.desiredAssignment || ''} ${emp.specialCircumstances || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (unassignedSort === 'manual') return filtered;

    const [sortKey, sortDir] = unassignedSort.split(':');
    const dirMul = sortDir === 'desc' ? -1 : 1;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'grade') {
        const gA = (a.nextGrade || a.currentGrade) ? getGradeLevel(a.nextGrade || a.currentGrade) : 0;
        const gB = (b.nextGrade || b.currentGrade) ? getGradeLevel(b.nextGrade || b.currentGrade) : 0;
        cmp = gA - gB;
        if (cmp === 0) {
          const ageA = calculateAge(a.birthDate, targetYear - 1);
          const ageB = calculateAge(b.birthDate, targetYear - 1);
          cmp = (ageA === '' ? -1 : Number(ageA)) - (ageB === '' ? -1 : Number(ageB));
        }
      } else if (sortKey === 'age') {
        const ageA = calculateAge(a.birthDate, targetYear - 1);
        const ageB = calculateAge(b.birthDate, targetYear - 1);
        const hasA = ageA !== '' && !isNaN(ageA);
        const hasB = ageB !== '' && !isNaN(ageB);
        if (!hasA && !hasB) cmp = 0;
        else if (!hasA) return 1;
        else if (!hasB) return -1;
        else cmp = Number(ageA) - Number(ageB);
      } else if (sortKey === 'dept') {
        const ordA = deptOrderMap.has(a.currentDeptId) ? deptOrderMap.get(a.currentDeptId) : 9500;
        const ordB = deptOrderMap.has(b.currentDeptId) ? deptOrderMap.get(b.currentDeptId) : 9500;
        cmp = ordA - ordB;
        if (cmp === 0) cmp = (a.orderCurrent || 0) - (b.orderCurrent || 0);
      } else if (sortKey === 'name') {
        const nameA = a.furigana || a.name || '';
        const nameB = b.furigana || b.name || '';
        cmp = nameA.localeCompare(nameB, 'ja');
      }
      if (cmp !== 0) return cmp * dirMul;
      return (a.furigana || a.name || '').localeCompare(b.furigana || b.name || '', 'ja');
    });
  }, [nextMap.unassigned, unassignedQuery, unassignedGrade, unassignedSort, departments, deptOrderMap, targetYear]);

  const totalUnassigned = (nextMap.unassigned || []).length;
  const isUnassignedFiltered = !!(unassignedQuery.trim() || unassignedGrade);
  const canReorderUnassigned = unassignedSort === 'manual' && !isUnassignedFiltered;
  const activeGradeColor = unassignedGrade && unassignedGrade !== '__NONE__' ? getPromotedBgColorCode(unassignedGrade) : '';

  return (
    <div className="w-full md:w-[300px] flex flex-col gap-2 shrink-0 h-full">
      <div 
        className={cx("bg-white rounded shadow-sm border border-slate-400 flex flex-col flex-1 border-t-4 border-amber-500 overflow-hidden", isPickingMode && "ring-2 ring-amber-400 ring-offset-1 cursor-pointer")}
        onClick={() => { if (isPickingMode) handleCellClick(null, false, 'unassigned', null, null, null); }}
        title={isPickingMode ? "選択中の職員を「未配置」にします" : ""}
      >
        <div className="bg-slate-100 p-2 border-b border-slate-400 font-bold text-xs flex justify-between items-center shrink-0 group/sideheader">
          <div className="flex items-center gap-1.5 text-slate-900">
            <AlertCircle className="w-4 h-4 text-amber-600" />未配置・保留
          </div>
          <CommentButton targetId="side-unassigned-header" tooltipPos="bottom-right" hoverClass="group-hover/sideheader:opacity-100" />
        </div>
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-2 py-1 bg-slate-100 text-[10px] font-bold text-slate-600 border-b border-slate-300 shrink-0 flex items-center justify-between gap-1 cursor-default"
        >
          <span>
            来年度の未配置 ({isUnassignedFiltered ? `${filteredUnassigned.length}/${totalUnassigned}` : totalUnassigned})
          </span>
          <select
            value={unassignedSort}
            onChange={(e) => setUnassignedSort(e.target.value)}
            className="text-[10px] bg-white border border-slate-300 rounded px-1 py-0.5 text-slate-700 font-medium outline-none cursor-pointer"
            title="未配置一覧の並び順"
            aria-label="未配置一覧の並び順"
          >
            <option value="manual">手動順</option>
            <option value="grade:desc">級(高い順)</option>
            <option value="grade:asc">級(低い順)</option>
            <option value="age:desc">年齢(高い順)</option>
            <option value="age:asc">年齢(低い順)</option>
            <option value="dept:asc">元所属順</option>
            <option value="name:asc">氏名順</option>
          </select>
        </div>
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-1.5 py-1 bg-slate-50 border-b border-slate-200 flex items-center gap-1 shrink-0 cursor-default"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-3 h-3 text-slate-400 absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={unassignedQuery}
              onChange={(e) => setUnassignedQuery(e.target.value)}
              placeholder="氏名・所属・希望検索"
              aria-label="未配置職員を検索"
              className="w-full pl-5 pr-5 py-0.5 text-[10.5px] bg-white border border-slate-300 rounded outline-none focus:ring-1 focus:ring-amber-500 text-slate-800 placeholder:text-slate-400"
            />
            {unassignedQuery && (
              <button
                type="button"
                onClick={() => setUnassignedQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                title="検索をクリア"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <select
            value={unassignedGrade}
            onChange={(e) => setUnassignedGrade(e.target.value)}
            style={activeGradeColor ? { backgroundColor: activeGradeColor } : undefined}
            className={cx(
              "text-[10px] border border-slate-300 rounded px-1 py-0.5 outline-none font-bold max-w-[96px] truncate cursor-pointer",
              activeGradeColor ? "text-slate-900" : "bg-white text-slate-700"
            )}
            title="級で絞り込み"
            aria-label="未配置職員を級で絞り込み"
          >
            <option value="">全級</option>
            {GRADE_OPTIONS.filter(g => g !== '').map(g => (
              <option key={g} value={g}>{g}</option>
            ))}
            <option value="__NONE__">一般・級なし</option>
          </select>
        </div>
        <div onScroll={() => hoverStore?.markScrolling()} className={cx("flex-1 overflow-y-auto p-1 flex flex-col gap-0.5", isPickingMode ? "bg-amber-50" : "bg-slate-50")}>
           {totalUnassigned > 0 && filteredUnassigned.length === 0 ? (
             <div className="py-6 px-2 text-center text-[11px] text-slate-500 flex flex-col items-center gap-2">
               <span>条件に一致する職員はいません</span>
               <button
                 type="button"
                 onClick={(e) => {
                   e.stopPropagation();
                   setUnassignedQuery('');
                   setUnassignedGrade('');
                 }}
                 className="px-2 py-0.5 text-[10px] font-bold bg-white border border-slate-300 rounded hover:bg-slate-100 text-slate-700"
               >
                 フィルタをリセット
               </button>
             </div>
           ) : (
             filteredUnassigned.map((emp, i, arr) => (
               <SidebarCard 
                 key={emp.id} 
                 emp={emp} 
                 isRetired={false} 
                 onClick={(e) => { e.stopPropagation(); handleCellClick(emp.id, false, 'unassigned', null, null, null); }} 
                 onMoveUp={canReorderUnassigned && i > 0 ? () => mutations.moveEmployee(emp.id, false, 'up') : null}
                 onMoveDown={canReorderUnassigned && i < arr.length - 1 ? () => mutations.moveEmployee(emp.id, false, 'down') : null}
               />
             ))
           )}
        </div>
      </div>
      
      <div 
        className={cx("bg-white rounded shadow-sm border border-slate-400 flex flex-col flex-1 border-t-4 border-rose-500 overflow-hidden", isPickingMode && "ring-2 ring-rose-400 ring-offset-1 cursor-pointer")}
        onClick={() => { if (isPickingMode) handleCellClick(null, false, 'retired', null, null, null); }}
        title={isPickingMode ? "選択中の職員を「退職・転出」にします" : ""}
      >
         <div className="bg-slate-100 p-2 border-b border-slate-400 font-bold text-xs flex justify-between items-center shrink-0 group/sideheader">
           <div className="flex items-center gap-1.5 text-slate-900">
             <UserMinus className="w-4 h-4 text-rose-600" />退職・転出
           </div>
           <CommentButton targetId="side-retired-header" tooltipPos="bottom-right" hoverClass="group-hover/sideheader:opacity-100" />
         </div>
        <div className="px-2 py-1 bg-slate-100 text-[10px] font-bold text-slate-600 border-b border-slate-300 shrink-0">来年度の退職 ({nextMap.retired.length})</div>
        <div onScroll={() => hoverStore?.markScrolling()} className={cx("flex-1 overflow-y-auto p-1 flex flex-col gap-0.5", isPickingMode ? "bg-rose-50" : "bg-slate-50")}>
          {nextMap.retired.map((emp, i, arr) => (
            <SidebarCard 
              key={emp.id} 
              emp={emp} 
              isRetired={true} 
              onClick={(e) => { e.stopPropagation(); handleCellClick(emp.id, false, 'retired', null, null, null); }} 
              onMoveUp={i > 0 ? () => mutations.moveEmployee(emp.id, false, 'up') : null}
              onMoveDown={i < arr.length - 1 ? () => mutations.moveEmployee(emp.id, false, 'down') : null}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
