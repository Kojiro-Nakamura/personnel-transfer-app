import React, { useState, useMemo, useEffect, useCallback, useRef, createContext, useContext } from 'react';
import { 
  Users, Building2, UserPlus, CornerDownRight, Layers, Award, AlertCircle, 
  UserMinus, Edit2, Trash2, X, Plus, FolderPlus, Undo, Redo, 
  FolderOpen, Download, ChevronsRight, Copy, ZoomIn, ZoomOut, ArrowUp, ArrowDown, ArrowRight, ChevronDown, ChevronRight, ChevronUp,
  ChevronsUp, ChevronsDown, Filter, Table, List, FileText, DownloadCloud, MessageSquare, MessageSquareText, Wand2
} from 'lucide-react';
import { useApp, AppProvider, useIsEmpHovered } from '../../contexts/AppContext.jsx';
import { ErrorBoundary } from '../ErrorBoundary';
import { cx, getGradeLevel, isPromotedGrade, getPromotedBgClass, getPromotedBorderClass, getPromotedBgColorCode, getRemarkBgClass, isTempRemark, calculateAge, parseJapaneseDate, parseCSVRow, getPairs, getCounts, formatCountText, generateGradeSummary, filterDirects, calcNextSkills, recalcNextYearsAndSkills, calcOrder, clearPlacement, createMoveProps, downloadFile, traverseOrgTree, getPlacementName, getEraFormattedYear, calculateServiceYears, getEraSuffix, parsePromoDate, formatServiceYearsText } from '../../utils/helpers.js';
import { GRADE_OPTIONS, STORAGE_KEY, GRADE_LEVELS } from '../../constants/config.js';
import { INITIAL_DEPARTMENTS, INITIAL_EMPLOYEES } from '../../constants/initialData.js';
import { autoFixEmployees } from '../../utils/validation.js';

import { CommentButton, EmployeeInfoBadge, FormInput, FormInputWithList, FormSelect, PlacementSelector } from '../ui/CommonUI.jsx';
import { RemarkInput } from '../ui/RemarkInput.jsx';
export const EmployeeCell = ({ emp, isNext, isEmpty, onClick, isPost, moveProps, isConflict, hasPeer, isIncreased, placement }) => {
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

export const EmployeeRow = ({ isFirst, titleIcon, titleText, onTitleEdit, onTitleDelete, onMoveUp, onMoveDown, currentEmp, nextEmp, onCurrentClick, onNextClick, isIndent = false, isPost = false, currentMove, nextMove, currConflict, nextConflict, rowAnchorId, placement }) => {
  const { filterLevel, showContextMenu } = useApp();
  const applyPostStyle = isPost && filterLevel === 0;
  const isNewlyAssigned = !currentEmp && !!nextEmp;
  
  return (
  <div className={cx("flex border-b relative group/row", applyPostStyle ? "border-sky-400 bg-sky-50" : "border-slate-500 hover:bg-slate-50")}>
    <div 
      onContextMenu={(e) => {
        if (isPost && (onTitleEdit || onTitleDelete || onMoveUp || onMoveDown)) {
          showContextMenu(e, 'post', {
            deptId: placement?.dId ?? null,
            postId: placement?.pId ?? null,
            groupId: placement?.gId ?? null,
            groupPostId: placement?.gpId ?? null,
            postName: titleText,
            onTitleEdit,
            onTitleDelete,
            onMoveUp,
            onMoveDown,
          });
        }
      }}
      className={cx("w-[140px] px-2 py-1.5 border-r flex items-center shrink-0 relative", applyPostStyle ? "border-sky-400 bg-sky-100 border-l-4 border-l-sky-600" : "border-slate-500 bg-slate-50 border-l-4 border-l-transparent")}
    >
      <div className="flex items-center gap-1.5 truncate w-full" title={titleText}>
        {isIndent && isFirst && <CornerDownRight className="w-3 h-3 text-slate-400 ml-4 shrink-0" />}
        {isFirst && titleIcon}
        {isFirst && <span className={cx("text-[11px] font-bold truncate", applyPostStyle ? "text-sky-900" : "text-slate-900")}>{titleText}</span>}
      </div>
      
      {isFirst && (onTitleEdit || onTitleDelete || (isPost && (onMoveUp || onMoveDown))) && (
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex gap-0.5 opacity-0 group-hover/row:opacity-100 z-30 bg-slate-400/60 p-1 rounded-lg">
          {isPost && (onMoveUp || onMoveDown) && (
            <>
              <button 
                onClick={onMoveUp} 
                className={cx("p-1 rounded text-white transition-colors", onMoveUp ? "hover:bg-slate-500/70" : "invisible")} 
                title={onMoveUp ? "上に移動" : ""}
              >
                <ArrowUp className="w-3.5 h-3.5"/>
              </button>
              <button 
                onClick={onMoveDown} 
                className={cx("p-1 rounded text-white transition-colors", onMoveDown ? "hover:bg-slate-500/70" : "invisible")} 
                title={onMoveDown ? "下に移動" : ""}
              >
                <ArrowDown className="w-3.5 h-3.5"/>
              </button>
            </>
          )}
          {onTitleEdit && (
            <button 
              onClick={onTitleEdit} 
              className="p-1 rounded text-white hover:bg-slate-500/70 transition-colors" 
              title="名前を編集"
            >
              <Edit2 className="w-3.5 h-3.5"/>
            </button>
          )}
          {onTitleDelete && (
            <button 
              onClick={onTitleDelete} 
              className="p-1 rounded text-white hover:bg-rose-500/80 transition-colors" 
              title="削除"
            >
              <Trash2 className="w-3.5 h-3.5"/>
            </button>
          )}
        </div>
      )}
    </div>
    
    <EmployeeCell 
      emp={currentEmp} 
      isNext={false} 
      isEmpty={!currentEmp} 
      onClick={onCurrentClick} 
      isPost={isPost} 
      moveProps={currentMove} 
      isConflict={currConflict} 
      hasPeer={!!nextEmp} 
      placement={placement}
    />
    
    <EmployeeCell 
      emp={nextEmp} 
      isNext={true} 
      isEmpty={!nextEmp} 
      onClick={onNextClick} 
      isPost={isPost} 
      moveProps={nextMove} 
      isConflict={nextConflict} 
      hasPeer={!!currentEmp} 
      isIncreased={isNewlyAssigned} 
      placement={placement}
    />
    
      <div className={cx("w-[40px] border-l border-slate-500 flex items-center justify-center shrink-0 bg-white/50 z-20", applyPostStyle ? "border-sky-400" : "border-slate-500")}>
      {isFirst && <CommentButton targetId={rowAnchorId} tooltipPos="left" />}
    </div>
    </div>
  );
};

const GRADE_TO_PROMO_KEY = {
  "係長級(主査)": "promoYearChief",
  "補佐級I(主任)": "promoYearAssistant1",
  "補佐級II(班長)": "promoYearAssistant2",
  "補佐級III(補佐兼班長)": "promoYearAssistant3",
  "課長級": "promoYearSecHead",
  "所属長級": "promoYearDivHead",
  "次長級": "promoYearDeputyHead",
  "部長級": "promoYearDeptHead"
};

export const EmployeeFormSection = ({ title, isCurrent, disabled, fd, setFd, departments, editCurrent, setEditCurrent }) => {
  const { targetYear } = useApp();
  const p = isCurrent ? 'current' : 'next'; 
  const pd = isCurrent ? 'currentDeptId' : 'departmentId'; 
  const pp = isCurrent ? 'currentPostId' : 'postId'; 
  const pg = isCurrent ? 'currentGroupId' : 'groupId'; 
  const pgp = isCurrent ? 'currentGroupPostId' : 'groupPostId';

  const isPromoted = !isCurrent && isPromotedGrade(fd.currentGrade, fd.nextGrade);
  const promoBg = isPromoted ? getPromotedBgClass(fd.nextGrade) : '';

  const handleGradeChange = (v) => {
    let updates = { [`${p}Grade`]: v };
    if (!isCurrent && isPromotedGrade(fd.currentGrade, v)) {
      const gradeToPromoKey = {
        "係長級(主査)": "promoYearChief",
        "補佐級I(主任)": "promoYearAssistant1",
        "補佐級II(班長)": "promoYearAssistant2",
        "補佐級III(補佐兼班長)": "promoYearAssistant3",
        "課長級": "promoYearSecHead",
        "所属長級": "promoYearDivHead",
        "次長級": "promoYearDeputyHead",
        "部長級": "promoYearDeptHead"
      };
      const promoKey = gradeToPromoKey[v];
      if (promoKey) {
        updates[promoKey] = `${targetYear}-04-01`;
      }
    }
    const nextFd = { ...fd, ...updates };
    const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
    setFd({ ...nextFd, nextYears, nextSkillsStr: nextSkills.join('、') });
  };

  return (
    <div className={cx("p-2 rounded border flex flex-col", isCurrent ? "bg-slate-50 border-slate-200" : "bg-blue-50/50 border-blue-200")}>
      <div className="flex justify-between items-center mb-1.5 border-b pb-1">
        <h4 className={cx("font-bold text-[13px]", isCurrent ? "text-slate-900" : "text-[#02213d]")}>{title}</h4>
        {isCurrent && setEditCurrent && (
          <label className="flex items-center gap-1 text-xs cursor-pointer" title="今年度のデータを直接編集する">
            <input type="checkbox" checked={editCurrent} onChange={(e) => setEditCurrent(e.target.checked)} className="cursor-pointer"/>
            <span className={editCurrent ? "text-slate-900 font-bold" : "text-slate-400"}>今年度を編集</span>
          </label>
        )}
      </div>
      <div className="relative flex-1">
        {isCurrent && disabled && <div className="absolute inset-0 z-10 bg-slate-50/50 cursor-not-allowed" />}
        <div className="space-y-1">
          <div>
            <label className="block text-xs mb-1">配置先</label>
            <PlacementSelector disabled={disabled} deptId={fd[pd]} postId={fd[pp]} groupId={fd[pg]} groupPostId={fd[pgp]} departments={departments} isNext={!isCurrent} onChange={v => {
              const nextFd = { ...fd, [pd]: v.deptId, [pp]: v.postId, [pg]: v.groupId, [pgp]: v.groupPostId };
              const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
              setFd({ ...nextFd, nextYears, nextSkillsStr: nextSkills.join('、') });
            }} />
          </div>
          <div className="flex gap-1">
            <FormInput label="職名" disabled={disabled} value={fd[`${p}Title`]} onChange={v => setFd({...fd, [`${p}Title`]: v})} className="flex-1" />
            <FormSelect label="級" disabled={disabled} value={fd[`${p}Grade`]} onChange={handleGradeChange} options={GRADE_OPTIONS} className="w-[140px]" selectClassName={promoBg} />
          </div>
          <div className="flex gap-1">
            <FormInput label="年数" type="number" disabled={disabled} value={fd[`${p}Years`]} onChange={v => {
              const nextFd = { ...fd, [`${p}Years`]: v };
              if (isCurrent) {
                const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
                nextFd.nextYears = nextYears;
                nextFd.nextSkillsStr = nextSkills.join('、');
              }
              setFd(nextFd);
            }} className="w-16" />
            <FormInput label="年数詳細" disabled={disabled} placeholder="派1+治1、1+1など" value={fd[`${p}SkillsStr`]} onChange={v => {
              const nextFd = { ...fd, [`${p}SkillsStr`]: v };
              if (isCurrent) {
                const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
                nextFd.nextYears = nextYears;
                nextFd.nextSkillsStr = nextSkills.join('、');
              }
              setFd(nextFd);
            }} className="flex-1" />
          </div>
          <div className="flex gap-1">
            <RemarkInput label="備考" disabled={disabled} placeholder="臨任No.1、役職定年No.1など" value={fd[`${p}EmploymentType`]} onChange={v => setFd({...fd, [`${p}EmploymentType`]: v})} className="flex-1" inputClassName={getRemarkBgClass(fd[`${p}EmploymentType`])} />
            <RemarkInput label="他カウント除外" disabled={disabled} placeholder="事務職など" value={fd[`${p}Exclude`]} onChange={v => setFd({...fd, [`${p}Exclude`]: v})} candidates={["事務職", "技術職", "短時間"]} menuTitle="候補" className="w-24" />
          </div>
        </div>
      </div>
    </div>
  );
};
const DateInput = ({ label, value, onChange, bgClass, borderClass, targetYear, birthDate }) => {
  const activeBorder = (value && borderClass) ? `border-2 ${borderClass}` : "border border-slate-300";
  
  const handleDateChange = (e) => {
    onChange(e.target.value);
  };
  
  const getYearPart = (val) => {
    if (!val) return '';
    const str = String(val);
    const parts = str.split('-');
    const y = parts[0];
    const era = getEraSuffix(y);
    if (parts.length >= 3 && !(parts[1] === '04' && parts[2] === '01')) {
       return `(${era})`;
    }
    return `(${era})`;
  };
  
  const handleBlur = (e) => {
    const val = e.target.value;
    if (val) {
       const parsed = parsePromoDate(val);
       if (parsed) {
         onChange(parsed);
       }
    }
  };
  
  return (
    <div className="flex flex-col w-full">
      <span className="text-[11px] font-bold text-slate-600 mb-1">{label}</span>
      <div className={cx("flex flex-col justify-center h-[34px] w-full px-1.5 py-0.5 rounded shadow-inner focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 cursor-text overflow-hidden", activeBorder, bgClass || "bg-white")}>
        <input 
          type="text" 
          placeholder="YYYY-MM-DD"
          value={value || ''} 
          onChange={handleDateChange} 
          onBlur={handleBlur}
          className={`w-full outline-none bg-transparent placeholder-slate-300 text-[12px] font-bold tracking-tight ${value && String(value).length >= 10 && !String(value).endsWith('-04-01') ? 'text-rose-600 text-outline-white' : 'text-slate-900'}`} 
        />
        <div className="flex items-center justify-between mt-[-2px] min-h-[14px]">
          {value ? (
            (() => {
              const isNonAprilFirst = value && String(value).length >= 10 && !String(value).endsWith('-04-01');
              const subColor = isNonAprilFirst ? 'text-rose-600 text-outline-white' : 'text-slate-500';
              const vYear = parseInt(String(value).substring(0, 4));
              const age = (birthDate && !isNaN(vYear)) ? calculateAge(birthDate, vYear) : null;
              return (
                <>
                  <span className={`text-[9px] ${subColor} font-bold tracking-tighter pointer-events-none select-none`}>
                    {getYearPart(value)}
                  </span>
                  <span className={`text-[9px] ${subColor} font-bold tracking-tighter pointer-events-none select-none whitespace-nowrap`}>
                    {age !== null && !isNaN(age) ? `${age}歳` : ''}
                  </span>
                </>
              );
            })()
          ) : (
            <span className="text-[9px] min-h-[14px]"></span>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmployeeModal = ({ isOpen, onClose, onSave, onDelete, initialData, departments }) => {
  const def = { employeeNumber: '', name: '', birthDate: '', education: '', hireDate: '', note: '', currentDeptId: 'unassigned', currentPostId: null, currentGroupId: null, currentGroupPostId: null, currentTitle: '', currentGrade: '', currentYears: 0, currentSkillsStr: '', currentEmploymentType: '', currentExclude: '', departmentId: 'unassigned', postId: null, groupId: null, groupPostId: null, nextTitle: '', nextGrade: '', nextYears: 1, nextSkillsStr: '', nextEmploymentType: '', nextExclude: '', promoYearDeptHead: '', promoYearDeputyHead: '', promoYearDivHead: '', promoYearSecHead: '', promoYearAssistant3: '', promoYearAssistant2: '', promoYearAssistant1: '', promoYearChief: '' };
  const { targetYear } = useApp();
  const [fd, setFd] = useState(def); 
  const [baseSnapshot, setBaseSnapshot] = useState(null);
  const [editCurrent, setEditCurrent] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  
  const getEraStr = (dateStr) => {
    if (!dateStr) return '';
    const match = String(dateStr).match(/^(\d{4})/);
    if (!match) return '';
    const y = parseInt(match[1], 10);
    const eraFormatted = getEraFormattedYear(y);
    const eraMatch = eraFormatted.match(/\((.*?)\)/);
    return eraMatch ? `(${eraMatch[1]})` : '';
  };

  const normalizeData = useCallback((obj) => {
    const ps = (s) => (s || '').split(',').reduce((a, x) => a.concat(x.split('、')), []).map(x => x.trim()).filter(Boolean);
    const d = { 
      ...def,
      ...obj, 
      currentYears: Number(obj.currentYears || 0), 
      nextYears: Number(obj.nextYears || 0), 
      currentSkills: ps(obj.currentSkillsStr), 
      nextSkills: ps(obj.nextSkillsStr) 
    }; 
    delete d.currentSkillsStr; 
    delete d.nextSkillsStr; 
    return d;
  }, []);
  
  useEffect(() => { 
    if (isOpen) { 
      const initFd = initialData ? { 
        ...def,
        ...initialData, 
        currentSkillsStr: (initialData.currentSkills || []).join('、'), 
        nextSkillsStr: (initialData.nextSkills || []).join('、') 
      } : def;
      setFd(initFd); 
      setBaseSnapshot(JSON.stringify(normalizeData(initFd)));
      setEditCurrent(!initialData); 
      setConfirmDeleteOpen(false);
      setConfirmSaveOpen(false);
    } 
  }, [isOpen, initialData, normalizeData]);

  const isPromoted = isPromotedGrade(fd.currentGrade, fd.nextGrade);
  const promoBg = isPromoted ? getPromotedBgClass(fd.nextGrade) : "";
  const activePromoKey = isPromoted ? GRADE_TO_PROMO_KEY[fd.nextGrade] : null;

  React.useEffect(() => {
    if (!isOpen) return;
    
    let shouldUpdate = false;
    let updates = {};

    if (isPromoted && activePromoKey) {
      if (!fd[activePromoKey]) {
        updates[activePromoKey] = String(targetYear);
        shouldUpdate = true;
      }
    } else if (!isPromoted) {
      const pKeys = ['promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];
      pKeys.forEach(k => {
        if (fd[k] === String(targetYear) || fd[k] === targetYear) {
          updates[k] = '';
          shouldUpdate = true;
        }
      });
    }

    if (shouldUpdate) {
      setFd(prev => ({ ...prev, ...updates }));
    }
  }, [isOpen, isPromoted, activePromoKey, targetYear, fd]);

  const applyDateParsing = useCallback((obj) => {
    const next = { ...obj };
    const dateKeys = ['birthDate', 'hireDate', 'promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];
    dateKeys.forEach(k => {
      if (next[k]) {
        const parsed = parsePromoDate(next[k]);
        if (parsed) next[k] = parsed;
      }
    });
    return next;
  }, []);

  const save = useCallback((overrideFd) => { 
    const rawFd = (overrideFd && overrideFd.name !== undefined) ? overrideFd : fd;
    const targetFd = applyDateParsing(rawFd);
    const d = normalizeData(targetFd);
    onSave(d); 
    onClose(); 
  }, [fd, applyDateParsing, normalizeData, onSave, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (confirmDeleteOpen) {
          setConfirmDeleteOpen(false);
        } else if (confirmSaveOpen) {
          setConfirmSaveOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'Enter') {
        if (confirmDeleteOpen) return;
        if (confirmSaveOpen) {
          e.preventDefault();
          e.stopPropagation();
          save();
          return;
        }
        const tag = e.target?.tagName?.toLowerCase();
        if (tag === 'button' || tag === 'textarea') return;
        e.preventDefault();
        e.stopPropagation();

        // Sync active input and apply date formatting if needed before comparing
        const currentFd = applyDateParsing(fd);
        setFd(currentFd);
        if (tag === 'input' && typeof e.target.blur === 'function') {
          e.target.blur();
        }
        const currSnapshot = JSON.stringify(normalizeData(currentFd));
        const hasChanges = baseSnapshot !== null && currSnapshot !== baseSnapshot;
        if (hasChanges) {
          setConfirmSaveOpen(true);
        } else {
          save(currentFd);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, confirmDeleteOpen, confirmSaveOpen, fd, baseSnapshot, applyDateParsing, normalizeData, save]);
  
  if (!isOpen) return null;

  const handleAutoFix = () => {
    const ps = (s) => (s || '').split(',').reduce((a, x) => a.concat(x.split('、')), []).map(x => x.trim()).filter(Boolean); 
    const tempEmp = {
      ...fd,
      currentYears: Number(fd.currentYears),
      nextYears: Number(fd.nextYears),
      currentSkills: ps(fd.currentSkillsStr),
      nextSkills: ps(fd.nextSkillsStr)
    };
    
    const { newEmps, fixes } = autoFixEmployees([tempEmp], targetYear, departments);
    
    if (fixes.length === 0) {
      alert('自動修正が必要な矛盾箇所は見つかりませんでした。');
      return;
    }

    const fixedEmp = newEmps[0];
    const fixList = fixes[0].message.split(' / ');
    const actualFixes = fixList.filter(msg => !msg.includes('手動で修正してください'));
    const manualChecks = fixList.filter(msg => msg.includes('手動で修正してください'));

    let alertMsg = '';
    if (actualFixes.length > 0) {
      alertMsg += `以下の項目を自動修正しました:\n・${actualFixes.join('\n・')}\n\n`;
    }
    if (manualChecks.length > 0) {
      alertMsg += `【要確認事項】\n・${manualChecks.join('\n・')}`;
    }
    
    setFd({
      ...fd,
      ...fixedEmp,
      currentSkillsStr: (fixedEmp.currentSkills || []).join('、'),
      nextSkillsStr: (fixedEmp.nextSkills || []).join('、')
    });

    alert(alertMsg.trim());
  };




  const pKeys = ['hire', 'promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];
  
  // Find index of last filled
  let lastFilledIdx = 0;
  for (let i = pKeys.length - 1; i >= 0; i--) {
    const val = pKeys[i] === 'hire' ? (fd.hireDate ? parseInt(String(fd.hireDate).substring(0,4)) : NaN) : parseInt(fd[pKeys[i]]);
    if (!isNaN(val)) {
      lastFilledIdx = i;
      break;
    }
  }

  const ArrowDiff = ({ currentKey }) => {
    let currentIdx = pKeys.indexOf(currentKey);
    if (currentIdx === -1) {
      // It's the final dummy arrow after DeptHead
      currentIdx = pKeys.length; 
    }

    if (currentIdx <= lastFilledIdx) {
      // Normal arrow between filled
      const currentY = pKeys[currentIdx] === 'hire' ? fd.hireDate : fd[pKeys[currentIdx]];
      if (!currentY) {
        return (
          <div className="flex flex-col items-center justify-end h-full pb-1">
            <ChevronRight className="w-4 h-4 text-slate-300 mb-1" />
          </div>
        );
      }

      let prevY = '';
      for (let i = currentIdx - 1; i >= 0; i--) {
        const y = pKeys[i] === 'hire' ? fd.hireDate : fd[pKeys[i]];
        if (y) { prevY = y; break; }
      }
      
      let diffStr = null;
      if (currentY && prevY) {
        diffStr = calculateServiceYears(prevY, currentY, true);
      }

      return (
        <div className="flex flex-col items-center justify-end h-full pb-1">
          <span className={cx("text-[10px] font-bold text-emerald-600 px-1 rounded mb-0.5 whitespace-nowrap", currentKey === activePromoKey && promoBg ? promoBg : "bg-emerald-50")}>{diffStr ? formatServiceYearsText(diffStr) : '1年目'}</span>
          <ChevronRight className="w-4 h-4 text-emerald-500" />
        </div>
      );
    } else if (currentIdx === lastFilledIdx + 1) {
      // Final "来年度まで" arrow
      const lastY = pKeys[lastFilledIdx] === 'hire' ? fd.hireDate : fd[pKeys[lastFilledIdx]];
      let diffStr = null;
      if (lastY) {
        diffStr = calculateServiceYears(lastY, targetYear, true);
      }

      return (
        <div className="flex flex-col items-center justify-end h-full pb-1">
          <span className="text-[9px] font-bold text-blue-600 leading-tight whitespace-nowrap">来年度</span>
          <span className={cx("text-[10px] font-bold text-blue-700 px-1 rounded border border-blue-200 mb-0.5 whitespace-nowrap", currentKey === activePromoKey && promoBg ? promoBg : "bg-blue-100")}>{diffStr ? formatServiceYearsText(diffStr) : '1年目'}</span>
          <ChevronRight className="w-4 h-4 text-blue-500" />
        </div>
      );
    } else {
      // Empty gray arrow
      if (currentKey === 'finalArrow') {
        return <div className="flex flex-col items-center justify-end h-full pb-1"></div>;
      }
      return (
        <div className="flex flex-col items-center justify-end h-full pb-1">
          <ChevronRight className="w-4 h-4 text-slate-300 mb-1" />
        </div>
      );
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-5 max-w-4xl w-full shadow-xl border-t-4 border-[#065084] max-h-[90vh] flex flex-col animate-in zoom-in-95">
        <ErrorBoundary>
          <div className="flex justify-between items-center mb-4 border-b pb-2">
          <div>
            <h3 className="text-xl font-bold text-[#065084]">職員情報編集</h3>
            <p className="text-sm text-slate-500 mt-1">
              基本情報やスキル、異動案（現行・新）を編集します。
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleAutoFix}
              className="bg-blue-100 hover:bg-blue-200 text-blue-700 text-sm font-bold py-2 px-4 rounded shadow-sm flex items-center gap-1.5 transition-colors"
              title="来年度の級と「昇進年数と経過年数」「履歴」があっていない場合、および配置が変わっていない場合の経過年数の間違いを自動修正します"
            >
              <Wand2 className="w-4 h-4" />
              自動修正
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        <div className="space-y-2 overflow-y-auto flex-1 pr-2 pb-1">
          <div className="flex flex-col gap-1 w-full">
            <div className="flex gap-1 w-full">
              <FormInput label="職員番号" value={fd.employeeNumber} onChange={v => setFd({...fd, employeeNumber: v})} className="w-[75px] shrink-0" />
              <FormInput label="氏名" value={fd.name} onChange={v => setFd({...fd, name: v})} className="w-[100px] flex-1 min-w-0" />
              <FormInput label="フリガナ" value={fd.furigana} onChange={v => setFd({...fd, furigana: v})} className="w-[100px] flex-1 min-w-0" />
              <FormSelect label="性別" options={['', '男', '女']} value={fd.gender || ''} onChange={v => setFd({...fd, gender: v})} className="w-[50px] shrink-0" />
              <FormInput label={`生年月日${getEraStr(fd.birthDate)}${fd.birthDate ? ` (R${targetYear - 2018 - 1}年齢:${calculateAge(fd.birthDate, targetYear - 1)}歳)` : ''}`} type="text" placeholder="YYYY-MM-DD" value={fd.birthDate} onChange={v => setFd({...fd, birthDate: v})} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) setFd({...fd, birthDate: p}); }} className="w-[200px] shrink-0" />
              <FormInput label="学歴" value={fd.education} onChange={v => setFd({...fd, education: v})} className="w-[80px] shrink-0" />
            </div>
            <div className="flex gap-1 w-full">
              <FormInput label={`採用年月${getEraStr(fd.hireDate)}`} type="text" placeholder="YYYY-MM-DD" value={fd.hireDate} onChange={v => setFd({...fd, hireDate: v})} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) setFd({...fd, hireDate: p}); }} className="w-[130px] shrink-0" />
              <FormInput label="特記事項" value={fd.note || ""} onChange={v => setFd({...fd, note: v})} className="flex-1 min-w-0" />
            </div>
            <div className="flex gap-1 w-full">
              <FormInput label="配属希望" value={fd.desiredAssignment || ""} onChange={v => setFd({...fd, desiredAssignment: v})} className="flex-1 min-w-0" />
            </div>
            <div className="flex gap-1 w-full">
              <FormInput label="特殊事情" value={fd.specialCircumstances || ""} onChange={v => setFd({...fd, specialCircumstances: v})} className="flex-1 min-w-0" />
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-2 my-1.5">
            <EmployeeFormSection title={`今年度（現行）${getEraFormattedYear(targetYear - 1)}${fd.birthDate && calculateAge(fd.birthDate, targetYear - 1) !== null && !isNaN(calculateAge(fd.birthDate, targetYear - 1)) ? ` ${calculateAge(fd.birthDate, targetYear - 1)}歳` : ''}`} isCurrent={true} disabled={!editCurrent} fd={fd} setFd={setFd} departments={departments} editCurrent={editCurrent} setEditCurrent={setEditCurrent} />
            <EmployeeFormSection title={`来年度（新組織）${getEraFormattedYear(targetYear)}${fd.birthDate && calculateAge(fd.birthDate, targetYear) !== null && !isNaN(calculateAge(fd.birthDate, targetYear)) ? ` ${calculateAge(fd.birthDate, targetYear)}歳` : ''}`} isCurrent={false} disabled={false} fd={fd} setFd={setFd} departments={departments} />
          </div>

          <div className="border border-slate-300 rounded p-2.5 mb-3 bg-slate-50/50">
            <h4 className="font-bold text-sm text-slate-900 mb-2 flex items-center gap-2">
              昇進年度と経過年数
            </h4>
            <div className="grid grid-cols-[110px_1fr_110px_1fr_110px_1fr_110px_1fr_110px_1fr] gap-y-3 items-end justify-items-center">
              {/* Top Row */}
              <div className="flex flex-col w-full shrink-0">
                <span className="text-[11px] font-bold text-slate-600 mb-1">採用</span>
                <div className="px-1 py-1 bg-slate-200 text-slate-900 rounded text-xs font-bold shadow-inner border border-slate-300 h-[34px] flex flex-col justify-center leading-tight tracking-tighter overflow-hidden">
                  {fd.hireDate ? (() => {
                    const hYear = parseInt(String(fd.hireDate).substring(0, 4));
                    const isNonAprilFirst = String(fd.hireDate).length >= 10 && !String(fd.hireDate).endsWith('-04-01');
                    const textClass = isNonAprilFirst ? 'text-rose-600 text-outline-white' : '';
                    const displayStr = String(fd.hireDate);
                    const hAge = (fd.birthDate && !isNaN(hYear)) ? calculateAge(fd.birthDate, hYear) : null;
                    return (
                      <div className={`flex flex-col items-center justify-center w-full ${textClass}`}>
                        <div className="flex items-baseline justify-center w-full truncate">
                          <span>{displayStr}</span>
                        </div>
                        <div className="flex items-baseline justify-center mt-[-1px] w-full truncate">
                          <span className={`text-[10px] font-bold ${isNonAprilFirst ? 'text-rose-600 text-outline-white' : 'text-slate-500'}`}>({getEraSuffix(hYear)})</span>
                          {hAge !== null && !isNaN(hAge) && (
                            <span className={`ml-1 text-[10px] font-bold ${isNonAprilFirst ? 'text-rose-600 text-outline-white' : 'text-slate-500'}`}>{hAge}歳</span>
                          )}
                        </div>
                      </div>
                    );
                  })() : '----'}
                </div>
              </div>
              <ArrowDiff currentKey="promoYearChief" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="係長級(主査)" value={fd.promoYearChief} onChange={v => setFd({...fd, promoYearChief: v})} bgClass={activePromoKey === "promoYearChief" ? promoBg : ""} borderClass={getPromotedBorderClass("係長級(主査)")} />
              <ArrowDiff currentKey="promoYearAssistant1" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="補佐級I(主任)" value={fd.promoYearAssistant1} onChange={v => setFd({...fd, promoYearAssistant1: v})} bgClass={activePromoKey === "promoYearAssistant1" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級I(主任)")} />
              <ArrowDiff currentKey="promoYearAssistant2" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="補佐級II(班長)" value={fd.promoYearAssistant2} onChange={v => setFd({...fd, promoYearAssistant2: v})} bgClass={activePromoKey === "promoYearAssistant2" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級II(班長)")} />
              <ArrowDiff currentKey="promoYearAssistant3" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="補佐級III" value={fd.promoYearAssistant3} onChange={v => setFd({...fd, promoYearAssistant3: v})} bgClass={activePromoKey === "promoYearAssistant3" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級III(補佐兼班長)")} />
              <div className="w-full opacity-0 pointer-events-none"></div>

              {/* Bottom Row */}
              <div className="w-full opacity-0 pointer-events-none"></div>
              <ArrowDiff currentKey="promoYearSecHead" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="課長級" value={fd.promoYearSecHead} onChange={v => setFd({...fd, promoYearSecHead: v})} bgClass={activePromoKey === "promoYearSecHead" ? promoBg : ""} borderClass={getPromotedBorderClass("課長級")} />
              <ArrowDiff currentKey="promoYearDivHead" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="所属長級" value={fd.promoYearDivHead} onChange={v => setFd({...fd, promoYearDivHead: v})} bgClass={activePromoKey === "promoYearDivHead" ? promoBg : ""} borderClass={getPromotedBorderClass("所属長級")} />
              <ArrowDiff currentKey="promoYearDeputyHead" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="次長級" value={fd.promoYearDeputyHead} onChange={v => setFd({...fd, promoYearDeputyHead: v})} bgClass={activePromoKey === "promoYearDeputyHead" ? promoBg : ""} borderClass={getPromotedBorderClass("次長級")} />
              <ArrowDiff currentKey="promoYearDeptHead" />
              <DateInput birthDate={fd.birthDate} targetYear={targetYear} label="部長級" value={fd.promoYearDeptHead} onChange={v => setFd({...fd, promoYearDeptHead: v})} bgClass={activePromoKey === "promoYearDeptHead" ? promoBg : ""} borderClass={getPromotedBorderClass("部長級")} />
              <ArrowDiff currentKey="finalArrow" />
            </div>
          </div>

          <div className="border border-slate-300 rounded p-1.5 mt-1.5 bg-slate-50/50">
            <h4 className="font-bold text-sm text-slate-900 mb-2">履歴</h4>
            <div className="grid grid-cols-5 gap-y-1 gap-x-3 pl-3 pr-1">
              {(() => {
                const baseHistory = [...(fd.history || [])].filter(h => h.department && h.department.trim() !== '').sort((a, b) => a.year - b.year);
                const nextDeptStr = getPlacementName(fd.departmentId, fd.postId, fd.groupId, fd.groupPostId, departments);
                const displayHistory = [...baseHistory];
                if (nextDeptStr && nextDeptStr !== ' / 課直属' && nextDeptStr !== '未配置') {
                  if (!displayHistory.find(h => h.year === targetYear)) {
                    displayHistory.push({ year: targetYear, department: nextDeptStr, isNext: true });
                  }
                }


                const getPromoYear = (dateStr) => {
                  if (!dateStr) return null;
                  const y = parseInt(String(dateStr).substring(0, 4));
                  return isNaN(y) ? null : y;
                };

                const promoYearMap = {};
                if (fd.promoYearChief) promoYearMap[getPromoYear(fd.promoYearChief)] = "係長級(主査)";
                if (fd.promoYearAssistant1) promoYearMap[getPromoYear(fd.promoYearAssistant1)] = "補佐級I(主任)";
                if (fd.promoYearAssistant2) promoYearMap[getPromoYear(fd.promoYearAssistant2)] = "補佐級II(班長)";
                if (fd.promoYearAssistant3) promoYearMap[getPromoYear(fd.promoYearAssistant3)] = "補佐級III(補佐兼班長)";
                if (fd.promoYearSecHead) promoYearMap[getPromoYear(fd.promoYearSecHead)] = "課長級";
                if (fd.promoYearDivHead) promoYearMap[getPromoYear(fd.promoYearDivHead)] = "所属長級";
                if (fd.promoYearDeputyHead) promoYearMap[getPromoYear(fd.promoYearDeputyHead)] = "次長級";
                if (fd.promoYearDeptHead) promoYearMap[getPromoYear(fd.promoYearDeptHead)] = "部長級";

                return displayHistory.length > 0 ? displayHistory.map((h, i, arr) => {
                  const dept = h.department || '-';
                  let isChange = false;
                  if (i === 0) {
                    isChange = true;
                  } else {
                    const olderH = arr[i - 1];
                    const olderDept = olderH ? (olderH.department || '-') : '-';
                    if (dept !== '-' && dept !== olderDept) {
                      isChange = true;
                    }
                  }

                  const histAge = (fd.birthDate && !isNaN(h.year)) ? calculateAge(fd.birthDate, h.year) : null;
                  const isLastInRow = (i + 1) % 5 === 0;
                  const isLast = i === arr.length - 1;
                  const isRowStart = i % 5 === 0 && i !== 0;
                  const promoGradeForYear = promoYearMap[h.year];
                  
                  let cellBg = "bg-white";
                  if (h.isNext && isPromoted) {
                    cellBg = promoBg;
                  } else if (promoGradeForYear) {
                    cellBg = getPromotedBgClass(promoGradeForYear);
                  } else if (h.year === getPromoYear(fd.hireDate)) {
                    cellBg = "bg-slate-200";
                  }
                  
                  const histBorderClass = promoGradeForYear ? `border-2 ${getPromotedBorderClass(promoGradeForYear)}` : "border border-slate-300";
                  
                  return (
                    <div key={i} className={cx("relative flex flex-col px-2 py-1 rounded shadow-sm w-full min-w-0", histBorderClass, cellBg)} title={h.department || '-'}>
                      {isRowStart && (
                        <ChevronRight className="absolute -left-[16px] top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      )}
                      <span className="text-[10px] text-slate-500 font-bold border-b w-full pb-0.5 mb-0.5 whitespace-nowrap text-center">
                        {h.year} ({getEraSuffix(h.year)})
                        {histAge !== null && !isNaN(histAge) && <span className="ml-0.5 text-[9px]">{histAge}歳</span>}
                        {h.isNext && <span className="ml-1 text-[9px] text-[#02213d] font-bold">(予定)</span>}
                      </span>
                      <span className={cx("text-[11px] text-left truncate w-full", isChange ? "font-bold italic text-slate-900" : "font-normal text-slate-900")}>
                        {h.department || '-'}
                      </span>
                      {!isLast && !isLastInRow && (
                        <ChevronRight className="absolute -right-[18px] top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  );
                }) : <span className="text-sm text-slate-500">履歴情報はありません</span>;
              })()}
            </div>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t flex justify-between items-center">
          <div>
            {initialData && onDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="px-4 py-2 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-bold text-sm flex items-center gap-1.5 transition-colors"
                title="この職員を削除する"
              >
                <Trash2 className="w-4 h-4" />
                職員を削除
              </button>
            )}
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="px-5 py-2 border rounded hover:bg-slate-50 transition-colors" title="変更を破棄して閉じる">キャンセル</button>
            <button type="button" onClick={() => save()} className="px-6 py-2 bg-[#065084] hover:bg-[#05406a] text-white rounded font-bold transition-colors" title="職員情報を保存する">保存</button>
          </div>
        </div>

        {/* 職員削除の確認ダイアログ */}
        {confirmDeleteOpen && (
          <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
            <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-2xl border-t-4 border-rose-600 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-2 mb-3 text-rose-600">
                <AlertCircle className="w-6 h-6 shrink-0" />
                <h4 className="text-lg font-bold">職員削除の確認</h4>
              </div>
              <p className="text-slate-700 text-sm mb-2 leading-relaxed">
                「<span className="font-bold text-slate-900">{fd.name || initialData?.name || '(氏名未入力)'}</span>」さんの職員データを完全に削除しますか？
              </p>
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded p-2.5 mb-5">
                ※削除すると、今年度・来年度の配置および履歴データから除外されます。
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                  autoFocus
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteOpen(false);
                    onDelete(initialData.id);
                    onClose();
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded text-sm font-bold transition-colors shadow"
                >
                  削除する
                </button>
              </div>
            </div>
          </div>
        )}

        {/* エンターキー押下時の変更保存確認ダイアログ */}
        {confirmSaveOpen && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
            <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-2xl border-t-4 border-[#065084] animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-2 mb-3 text-[#065084]">
                <AlertCircle className="w-6 h-6 shrink-0" />
                <h4 className="text-lg font-bold">変更の保存確認</h4>
              </div>
              <p className="text-slate-700 text-sm mb-6 leading-relaxed">
                職員情報に変更があります。変更内容を保存しますか？
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmSaveOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  編集に戻る
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSaveOpen(false);
                    save();
                  }}
                  className="px-5 py-2 bg-[#065084] hover:bg-[#05406a] text-white rounded text-sm font-bold transition-colors shadow"
                  autoFocus
                >
                  保存する (Enter)
                </button>
              </div>
            </div>
          </div>
        )}
        </ErrorBoundary>
      </div>
    </div>
  );
};


