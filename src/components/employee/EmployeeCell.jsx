import React from 'react';
import { AlertCircle, ArrowUp, ArrowDown, Edit2, X } from 'lucide-react';
import { useApp, useIsEmpHovered } from '../../contexts/AppContext.jsx';
import { cx, isPromotedGrade, getPromotedBgClass, getRemarkBgClass, isTempRemark, calculateAge } from '../../utils/helpers.js';
import { EmployeeInfoBadge } from '../ui/CommonUI.jsx';

export const EmployeeCell = ({ emp, isNext, isEmpty, onClick, isPost, moveProps, isConflict, isIncreased, placement }) => {
  const { filterLevel, isPickingMode, pickingActionMode, targetYear, openModal, mutations, hoverStore, lastAssignedEmpIds, selectedEmp, showContextMenu } = useApp();
  const isHovered = useIsEmpHovered(emp?.id);
  const isSelected = !!(selectedEmp && emp && selectedEmp.id === emp.id);
  const isJustPlaced = !!(isNext && emp && lastAssignedEmpIds?.includes(emp.id));
  
  if (isEmpty || !emp) {
    const emptyBgClass = isNext 
      ? cx("bg-checkerboard border-slate-300 shadow-[inset_0_-1px_0_#94a3b8]", isPickingMode ? "ring-2 ring-inset ring-amber-400/50 hover:ring-amber-400" : "hover:border-slate-400")
      : "bg-slate-50 border-slate-200 cursor-default";

    return (
      <div 
        onClick={isNext ? onClick : undefined} 
        className={cx(
          "flex-1 flex items-center justify-center px-2 py-0 font-bold text-[11px] transition-colors duration-100 border-dashed overflow-hidden relative",
          (isPost && filterLevel === 0) && !isNext ? "border-r border-sky-400" : "border-r",
          emptyBgClass,
          isNext ? "cursor-pointer" : "",
          isNext && isIncreased && "border-b-[3px] !border-b-blue-600 border-solid"
        )}
        title={isNext ? (isPickingMode ? "選択中の職員をここに配置します" : "ここへ配置する職員を選択します") : ""}
      >
        {!isNext ? '' : (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded shadow-sm z-10 bg-amber-100 text-black font-bold border border-amber-200">
            {isPickingMode ? '+ ここに配置' : '未配置'}
          </span>
        )}
      </div>
    );
  }
  
  const ys = isNext ? emp.nextYears : emp.currentYears; 
  const sk = (isNext ? emp.nextSkills : emp.currentSkills || []).join('、'); 
  const yd = sk ? `${ys}年(${sk})` : `${ys}年`;
  const age = calculateAge(emp.birthDate, isNext ? targetYear : targetYear - 1);
  const showUnassign = emp && emp.departmentId !== 'unassigned';
  const noteText = isNext ? emp.nextEmploymentType : emp.currentEmploymentType;
  const remarkBg = getRemarkBgClass(noteText);

  const isFutureUnassigned = !isNext && emp.departmentId === 'unassigned';
  const isFutureRetired = !isNext && emp.departmentId === 'retired';

  const defaultBorder = (isPost && filterLevel === 0) ? "border-sky-400" : "border-slate-500";
  const defaultBg = (isPost && filterLevel === 0) ? (isNext ? "bg-sky-100" : "bg-sky-50") : (isNext ? "bg-slate-50" : "bg-white");

  const borderClass = isConflict 
    ? "border-2 border-rose-500 z-10 shadow-[0_0_5px_rgba(225,29,72,0.4)]" 
    : isFutureUnassigned 
      ? "border-[3px] border-dashed border-orange-400" 
      : isFutureRetired 
        ? "border-[3px] border-dotted border-black" 
        : `border-r ${defaultBorder}`;
        
  const isTemp = isTempRemark(noteText);
  const bgClass = isConflict 
    ? "bg-rose-50" 
    : isFutureUnassigned 
      ? "bg-orange-50" 
      : isFutureRetired 
        ? "bg-slate-100" 
        : defaultBg;

  const isPromoted = isNext && emp && isPromotedGrade(emp.currentGrade, emp.nextGrade);
  const promoBg = isPromoted ? getPromotedBgClass(emp.nextGrade) : "";

  const pickingCellClass = isPickingMode && isNext
    ? pickingActionMode === 'swap'
      ? "hover:ring-2 hover:ring-inset hover:ring-indigo-500 bg-indigo-50/70 z-10"
      : pickingActionMode === 'chain'
        ? "hover:ring-2 hover:ring-inset hover:ring-fuchsia-500 bg-fuchsia-50/70 z-10"
        : "hover:ring-2 hover:ring-inset hover:ring-amber-500 bg-amber-50 z-10"
    : "";

  const cellTitle = isPickingMode && isNext
    ? pickingActionMode === 'swap'
      ? "クリックして選択中の職員と来年度の配置を入れ替えます"
      : pickingActionMode === 'chain'
        ? "クリックして選択中の職員をここに配置し、この職員を続けて選択します（玉突き）"
        : "選択中の職員をここに配置します"
    : "";

  const cellClasses = cx(
    "flex-1 flex items-center px-2 py-1 gap-2 relative group/emp cursor-pointer",
    borderClass,
    isSelected ? "ring-2 ring-inset ring-[#0F828C] bg-[#0F828C]/10 z-10" : 
    isPickingMode && isNext ? pickingCellClass : 
    isHovered ? "bg-yellow-200 z-20 shadow-md" : 
    bgClass,
    isJustPlaced && "animate-slot-placed",
    isNext && isIncreased && "border-b-[3px] !border-b-blue-600"
  );

  return (
    <div 
      onClick={onClick} 
      onContextMenu={(e) => {
        if (emp) {
          showContextMenu(e, 'employee', { emp, isNext, moveProps, placement });
        }
      }}
      onMouseEnter={() => hoverStore?.setHoveredId(emp.id)} 
      onMouseMove={() => { if (!isHovered) hoverStore?.setHoveredId(emp.id); }}
      onMouseLeave={() => hoverStore?.clearHoveredIdIfMatch(emp.id)} 
      className={cellClasses} 
      title={cellTitle}
    >
      <div className={cx("emp-col-title shrink-0 truncate text-[11px] font-bold", isConflict ? "text-rose-700" : "text-black", promoBg ? `${promoBg} px-1 rounded-sm` : "")} title={isNext ? emp.nextTitle : emp.currentTitle}>
        {isNext ? emp.nextTitle : emp.currentTitle}
      </div>
      
      <div className={cx("emp-col-name flex items-center gap-1 text-[14px] font-bold", isConflict ? "text-rose-700" : "text-black", promoBg ? `${promoBg} px-1 rounded-sm` : (isTemp ? "bg-slate-300 px-1.5 -my-1 py-1 self-stretch" : ""))} title={emp.name}>
        {isConflict && <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" title="この枠に定員を超えて配置されています" />}
        <span className="truncate">{emp.name}</span>
        <EmployeeInfoBadge emp={emp} />
      </div>
      
      <div className={cx("emp-col-grade shrink-0 truncate text-[11px] text-center font-bold", isConflict ? "text-rose-700" : "text-black", promoBg ? `${promoBg} px-1 rounded-sm` : "")} title={isNext ? emp.nextGrade : emp.currentGrade}>
        {isNext ? emp.nextGrade : emp.currentGrade}
      </div>
      
      <div className={cx("w-10 text-[12px] text-right shrink-0 font-bold", isConflict ? "text-rose-700" : "text-black", promoBg ? `${promoBg} px-1 rounded-sm` : "")} title={`${age}歳`}>{age !== '' ? `${age}歳` : ''}</div>
      
      <div className={cx("emp-col-years text-[12px] text-right font-bold truncate shrink-0 text-black", ys >= 3 ? "bg-rose-300 px-1 rounded" : "")} title={yd}>
        {yd}
      </div>
      
      <div className={cx("emp-col-note text-[11px] text-black font-bold text-left shrink-0 ml-1 relative group/note flex items-center", isTemp && "bg-slate-300 px-1.5 -my-1 py-1 self-stretch")}>
        <span className={cx("truncate max-w-full inline-block", (!isTemp && remarkBg) ? `${remarkBg} px-1 rounded` : "w-full block")}>{noteText}</span>
        {noteText && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-max max-w-[200px] bg-slate-800 text-white text-[11px] p-2 rounded shadow-lg opacity-0 group-hover/note:opacity-100 pointer-events-none transition-opacity z-[100] whitespace-pre-wrap break-words">
            {noteText}
            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
          </div>
        )}
      </div>
      
      {!isPickingMode && (
        <div className={cx("absolute top-1/2 -translate-y-1/2 right-1 flex gap-0.5 z-30 bg-slate-400/60 p-1 rounded-lg transition-opacity", isHovered ? "opacity-100" : "opacity-0 pointer-events-none")}>
          {moveProps && (moveProps.onMoveUp || moveProps.onMoveDown) && (
            <>
              <button 
                onClick={(e) => { if(moveProps.onMoveUp) { e.stopPropagation(); moveProps.onMoveUp(); } }} 
                className={cx("p-1 rounded text-white transition-colors", moveProps.onMoveUp ? "hover:bg-slate-500/70" : "invisible")} 
                title={moveProps.onMoveUp ? "上に移動" : ""}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={(e) => { if(moveProps.onMoveDown) { e.stopPropagation(); moveProps.onMoveDown(); } }} 
                className={cx("p-1 rounded text-white transition-colors", moveProps.onMoveDown ? "hover:bg-slate-500/70" : "invisible")} 
                title={moveProps.onMoveDown ? "下に移動" : ""}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button 
            onClick={(e) => { e.stopPropagation(); openModal('emp', emp); }} 
            className="p-1 rounded text-white hover:bg-slate-500/70 transition-colors" 
            title="職員情報を編集"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          {showUnassign && (
            <button 
              onClick={(e) => { e.stopPropagation(); mutations.unassignEmployee(emp.id, false); }} 
              className="p-1 rounded text-white hover:bg-rose-500/80 transition-colors" 
              title={emp.departmentId === 'retired' ? "退職・転出を取り消して未配置に戻す" : "来年度の配置を未配置に戻す"}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
