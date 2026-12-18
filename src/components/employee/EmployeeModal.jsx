import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, Trash2, X, ChevronRight, Wand2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext.jsx';
import { ErrorBoundary } from '../ErrorBoundary';
import { cx, isPromotedGrade, getPromotedBgClass, getPromotedBorderClass, calculateAge, getPlacementName, getEraFormattedYear, calculateServiceYears, getEraSuffix, parsePromoDate, formatServiceYearsText } from '../../utils/helpers.js';
import { GRADE_TO_PROMO_KEY } from '../../constants/config.js';
import { autoFixEmployees } from '../../utils/validation.js';
import { FormInput, FormSelect } from '../ui/CommonUI.jsx';
import { EmployeeFormSection } from './EmployeeFormSection.jsx';

const DEFAULT_EMPLOYEE_FORM = {
  employeeNumber: '', name: '', birthDate: '', education: '', hireDate: '', note: '',
  currentDeptId: 'unassigned', currentPostId: null, currentGroupId: null, currentGroupPostId: null,
  currentTitle: '', currentGrade: '', currentYears: 0, currentSkillsStr: '', currentEmploymentType: '', currentExclude: '',
  departmentId: 'unassigned', postId: null, groupId: null, groupPostId: null,
  nextTitle: '', nextGrade: '', nextYears: 1, nextSkillsStr: '', nextEmploymentType: '', nextExclude: '',
  promoYearDeptHead: '', promoYearDeputyHead: '', promoYearDivHead: '', promoYearSecHead: '',
  promoYearAssistant3: '', promoYearAssistant2: '', promoYearAssistant1: '', promoYearChief: ''
};

const DateInput = ({ label, value, onChange, bgClass, borderClass, birthDate }) => {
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
      <span className="text-[10px] leading-tight font-bold text-slate-600 mb-0.5 truncate" title={label}>{label}</span>
      <div className={cx("flex flex-col justify-center h-[32px] w-full px-1.5 py-0.5 rounded shadow-inner focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 cursor-text overflow-hidden", activeBorder, bgClass || "bg-white")}>
        <input 
          type="text" 
          placeholder="YYYY-MM-DD"
          value={value || ''} 
          onChange={handleDateChange} 
          onBlur={handleBlur}
          className={`w-full outline-none bg-transparent placeholder-slate-300 text-[11px] leading-tight font-bold tracking-tight ${value && String(value).length >= 10 && !String(value).endsWith('-04-01') ? 'text-rose-600 text-outline-white' : 'text-slate-900'}`} 
        />
        <div className="flex items-center justify-between mt-[-1px] min-h-[12px]">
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
            <span className="text-[9px] min-h-[12px]"></span>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmployeeModal = ({ isOpen, onClose, onSave, onDelete, initialData, departments }) => {
  const { targetYear } = useApp();
  const [fd, setFd] = useState(DEFAULT_EMPLOYEE_FORM); 
  const [baseSnapshot, setBaseSnapshot] = useState(null);
  const [editCurrent, setEditCurrent] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const bodyRef = useRef(null);
  const [bodyWidth, setBodyWidth] = useState(() => (
    typeof window !== 'undefined'
      ? Math.max(320, Math.min(window.innerWidth * 0.97, 1760) - 36)
      : 1400
  ));
  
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
      ...DEFAULT_EMPLOYEE_FORM,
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
        ...DEFAULT_EMPLOYEE_FORM,
        ...initialData, 
        currentSkillsStr: (initialData.currentSkills || []).join('、'), 
        nextSkillsStr: (initialData.nextSkills || []).join('、') 
      } : DEFAULT_EMPLOYEE_FORM;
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

  useEffect(() => {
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

  useEffect(() => {
    if (!isOpen) return;
    const el = bodyRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = Math.round(el.clientWidth);
      if (nextWidth > 0) {
        setBodyWidth(prev => (prev === nextWidth ? prev : nextWidth));
      }
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(() => {
      updateWidth();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen]);
  
  if (!isOpen) return null;

  const isSingleRowPromo = bodyWidth >= 1160;
  const historyCols = bodyWidth >= 1420 ? 10 : bodyWidth >= 1240 ? 9 : bodyWidth >= 1060 ? 8 : bodyWidth >= 880 ? 7 : bodyWidth >= 720 ? 6 : 5;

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
  
  let lastFilledIdx = 0;
  for (let i = pKeys.length - 1; i >= 0; i--) {
    const val = pKeys[i] === 'hire' ? (fd.hireDate ? parseInt(String(fd.hireDate).substring(0,4)) : NaN) : parseInt(fd[pKeys[i]]);
    if (!isNaN(val)) {
      lastFilledIdx = i;
      break;
    }
  }
  const showFinalArrow = lastFilledIdx === pKeys.length - 1;

  const ArrowDiff = ({ currentKey }) => {
    let currentIdx = pKeys.indexOf(currentKey);
    if (currentIdx === -1) {
      currentIdx = pKeys.length; 
    }

    if (currentIdx <= lastFilledIdx) {
      const currentY = pKeys[currentIdx] === 'hire' ? fd.hireDate : fd[pKeys[currentIdx]];
      if (!currentY) {
        return (
          <div className="flex flex-col items-center justify-end h-full pb-0.5">
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 mb-0.5" />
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
        <div className="flex flex-col items-center justify-end h-full pb-0.5">
          <span className={cx("text-[10px] leading-tight font-bold text-emerald-600 px-1 rounded mb-0.5 whitespace-nowrap", currentKey === activePromoKey && promoBg ? promoBg : "bg-emerald-50")}>{diffStr ? formatServiceYearsText(diffStr) : '1年目'}</span>
          <ChevronRight className="w-3.5 h-3.5 text-emerald-500" />
        </div>
      );
    } else if (currentIdx === lastFilledIdx + 1) {
      const lastY = pKeys[lastFilledIdx] === 'hire' ? fd.hireDate : fd[pKeys[lastFilledIdx]];
      let diffStr = null;
      if (lastY) {
        diffStr = calculateServiceYears(lastY, targetYear, true);
      }

      return (
        <div className="flex flex-col items-center justify-end h-full pb-0.5">
          <span className="text-[9px] leading-none font-bold text-blue-600 whitespace-nowrap">来年度</span>
          <span className={cx("text-[10px] leading-tight font-bold text-blue-700 px-1 rounded border border-blue-200 mb-0.5 whitespace-nowrap", currentKey === activePromoKey && promoBg ? promoBg : "bg-blue-100")}>{diffStr ? formatServiceYearsText(diffStr) : '1年目'}</span>
          <ChevronRight className="w-3.5 h-3.5 text-blue-500" />
        </div>
      );
    } else {
      if (currentKey === 'finalArrow') {
        return <div className="flex flex-col items-center justify-end h-full pb-0.5"></div>;
      }
      return (
        <div className="flex flex-col items-center justify-end h-full pb-0.5">
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 mb-0.5" />
        </div>
      );
    }
  };

  const hireCard = (
    <div className="flex flex-col w-full shrink-0">
      <span className="text-[10px] leading-tight font-bold text-slate-600 mb-0.5 truncate" title="採用">採用</span>
      <div className="px-1 py-0.5 bg-slate-200 text-slate-900 rounded text-[11px] leading-tight font-bold shadow-inner border border-slate-300 h-[32px] flex flex-col justify-center tracking-tighter overflow-hidden">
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
                <span className={`text-[9px] font-bold ${isNonAprilFirst ? 'text-rose-600 text-outline-white' : 'text-slate-500'}`}>({getEraSuffix(hYear)})</span>
                {hAge !== null && !isNaN(hAge) && (
                  <span className={`ml-1 text-[9px] font-bold ${isNonAprilFirst ? 'text-rose-600 text-outline-white' : 'text-slate-500'}`}>{hAge}歳</span>
                )}
              </div>
            </div>
          );
        })() : '----'}
      </div>
    </div>
  );

  const chiefCard = <DateInput birthDate={fd.birthDate} label="係長級(主査)" value={fd.promoYearChief} onChange={v => setFd({...fd, promoYearChief: v})} bgClass={activePromoKey === "promoYearChief" ? promoBg : ""} borderClass={getPromotedBorderClass("係長級(主査)")} />;
  const assistant1Card = <DateInput birthDate={fd.birthDate} label="補佐級I(主任)" value={fd.promoYearAssistant1} onChange={v => setFd({...fd, promoYearAssistant1: v})} bgClass={activePromoKey === "promoYearAssistant1" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級I(主任)")} />;
  const assistant2Card = <DateInput birthDate={fd.birthDate} label="補佐級II(班長)" value={fd.promoYearAssistant2} onChange={v => setFd({...fd, promoYearAssistant2: v})} bgClass={activePromoKey === "promoYearAssistant2" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級II(班長)")} />;
  const assistant3Card = <DateInput birthDate={fd.birthDate} label="補佐級III" value={fd.promoYearAssistant3} onChange={v => setFd({...fd, promoYearAssistant3: v})} bgClass={activePromoKey === "promoYearAssistant3" ? promoBg : ""} borderClass={getPromotedBorderClass("補佐級III(補佐兼班長)")} />;
  const secHeadCard = <DateInput birthDate={fd.birthDate} label="課長級" value={fd.promoYearSecHead} onChange={v => setFd({...fd, promoYearSecHead: v})} bgClass={activePromoKey === "promoYearSecHead" ? promoBg : ""} borderClass={getPromotedBorderClass("課長級")} />;
  const divHeadCard = <DateInput birthDate={fd.birthDate} label="所属長級" value={fd.promoYearDivHead} onChange={v => setFd({...fd, promoYearDivHead: v})} bgClass={activePromoKey === "promoYearDivHead" ? promoBg : ""} borderClass={getPromotedBorderClass("所属長級")} />;
  const deputyHeadCard = <DateInput birthDate={fd.birthDate} label="次長級" value={fd.promoYearDeputyHead} onChange={v => setFd({...fd, promoYearDeputyHead: v})} bgClass={activePromoKey === "promoYearDeputyHead" ? promoBg : ""} borderClass={getPromotedBorderClass("次長級")} />;
  const deptHeadCard = <DateInput birthDate={fd.birthDate} label="部長級" value={fd.promoYearDeptHead} onChange={v => setFd({...fd, promoYearDeptHead: v})} bgClass={activePromoKey === "promoYearDeptHead" ? promoBg : ""} borderClass={getPromotedBorderClass("部長級")} />;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-2 sm:p-3 animate-in">
      <div className="bg-white rounded-lg px-4 py-2.5 w-[min(97vw,1760px)] shadow-xl border-t-4 border-[#065084] max-h-[96vh] flex flex-col animate-in zoom-in-95">
        <ErrorBoundary>
          <div className="flex justify-between items-center gap-3 mb-1.5 border-b pb-1.5 shrink-0">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h3 className="text-base font-bold text-[#065084] shrink-0">職員情報編集</h3>
            <p className="text-xs text-slate-500 truncate hidden sm:block">
              基本情報やスキル、異動案（現行・新）を編集します。
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleAutoFix}
              className="bg-blue-100 hover:bg-blue-200 text-blue-700 text-xs font-bold py-1 px-3 rounded shadow-sm flex items-center gap-1 transition-colors"
              title="来年度の級と「昇進年数と経過年数」「履歴」があっていない場合、および配置が変わっていない場合の経過年数の間違いを自動修正します"
            >
              <Wand2 className="w-3.5 h-3.5" />
              自動修正
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        
        <div ref={bodyRef} className="space-y-1.5 overflow-y-auto flex-1 min-h-0 pr-0.5 pb-0.5">
          <div className="flex flex-col gap-1 w-full">
            <div className="flex flex-wrap xl:flex-nowrap gap-1.5 w-full">
              <FormInput compact label="職員番号" value={fd.employeeNumber} onChange={v => setFd({...fd, employeeNumber: v})} className="w-[72px] shrink-0" />
              <FormInput compact label="氏名" value={fd.name} onChange={v => setFd({...fd, name: v})} className="w-[130px] xl:w-[155px] shrink-0" />
              <FormInput compact label="フリガナ" value={fd.furigana} onChange={v => setFd({...fd, furigana: v})} className="w-[140px] xl:w-[175px] shrink-0" />
              <FormSelect compact label="性別" options={['', '男', '女']} value={fd.gender || ''} onChange={v => setFd({...fd, gender: v})} className="w-[52px] shrink-0" />
              <FormInput compact label={`生年月日${getEraStr(fd.birthDate)}${fd.birthDate ? ` (R${targetYear - 2018 - 1}年齢:${calculateAge(fd.birthDate, targetYear - 1)}歳)` : ''}`} type="text" placeholder="YYYY-MM-DD" value={fd.birthDate} onChange={v => setFd({...fd, birthDate: v})} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) setFd({...fd, birthDate: p}); }} className="w-[195px] shrink-0" />
              <FormInput compact label="学歴" value={fd.education} onChange={v => setFd({...fd, education: v})} className="w-[100px] xl:w-[115px] shrink-0" />
              <FormInput compact label={`採用年月${getEraStr(fd.hireDate)}`} type="text" placeholder="YYYY-MM-DD" value={fd.hireDate} onChange={v => setFd({...fd, hireDate: v})} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) setFd({...fd, hireDate: p}); }} className="w-[132px] shrink-0" />
              <FormInput compact label="特記事項" value={fd.note || ""} onChange={v => setFd({...fd, note: v})} className="flex-1 min-w-[200px]" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
              <FormInput compact label="配属希望" value={fd.desiredAssignment || ""} onChange={v => setFd({...fd, desiredAssignment: v})} className="min-w-0" />
              <FormInput compact label="特殊事情" value={fd.specialCircumstances || ""} onChange={v => setFd({...fd, specialCircumstances: v})} className="min-w-0" />
            </div>
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            <EmployeeFormSection title={`今年度（現行）${getEraFormattedYear(targetYear - 1)}${fd.birthDate && calculateAge(fd.birthDate, targetYear - 1) !== null && !isNaN(calculateAge(fd.birthDate, targetYear - 1)) ? ` ${calculateAge(fd.birthDate, targetYear - 1)}歳` : ''}`} isCurrent={true} disabled={!editCurrent} fd={fd} setFd={setFd} departments={departments} editCurrent={editCurrent} setEditCurrent={setEditCurrent} />
            <EmployeeFormSection title={`来年度（新組織）${getEraFormattedYear(targetYear)}${fd.birthDate && calculateAge(fd.birthDate, targetYear) !== null && !isNaN(calculateAge(fd.birthDate, targetYear)) ? ` ${calculateAge(fd.birthDate, targetYear)}歳` : ''}`} isCurrent={false} disabled={false} fd={fd} setFd={setFd} departments={departments} />
          </div>

          <div className="border border-slate-300 rounded px-2 py-1.5 bg-slate-50/50">
            <h4 className="font-bold text-xs text-slate-900 mb-1 flex items-center gap-2">
              昇進年度と経過年数
            </h4>
            {isSingleRowPromo ? (
              <div
                className="grid gap-y-1.5 items-end justify-items-center"
                style={{
                  gridTemplateColumns: showFinalArrow
                    ? 'repeat(9, minmax(88px, 2.2fr) minmax(40px, 1fr))'
                    : 'minmax(88px, 2.2fr) repeat(8, minmax(40px, 1fr) minmax(88px, 2.2fr))'
                }}
              >
                {hireCard}
                <ArrowDiff currentKey="promoYearChief" />
                {chiefCard}
                <ArrowDiff currentKey="promoYearAssistant1" />
                {assistant1Card}
                <ArrowDiff currentKey="promoYearAssistant2" />
                {assistant2Card}
                <ArrowDiff currentKey="promoYearAssistant3" />
                {assistant3Card}
                <ArrowDiff currentKey="promoYearSecHead" />
                {secHeadCard}
                <ArrowDiff currentKey="promoYearDivHead" />
                {divHeadCard}
                <ArrowDiff currentKey="promoYearDeputyHead" />
                {deputyHeadCard}
                <ArrowDiff currentKey="promoYearDeptHead" />
                {deptHeadCard}
                {showFinalArrow && <ArrowDiff currentKey="finalArrow" />}
              </div>
            ) : (
              <div className="grid grid-cols-[110px_1fr_110px_1fr_110px_1fr_110px_1fr_110px_1fr] gap-y-2 items-end justify-items-center">
                {hireCard}
                <ArrowDiff currentKey="promoYearChief" />
                {chiefCard}
                <ArrowDiff currentKey="promoYearAssistant1" />
                {assistant1Card}
                <ArrowDiff currentKey="promoYearAssistant2" />
                {assistant2Card}
                <ArrowDiff currentKey="promoYearAssistant3" />
                {assistant3Card}
                <div className="w-full opacity-0 pointer-events-none"></div>

                <div className="w-full opacity-0 pointer-events-none"></div>
                <ArrowDiff currentKey="promoYearSecHead" />
                {secHeadCard}
                <ArrowDiff currentKey="promoYearDivHead" />
                {divHeadCard}
                <ArrowDiff currentKey="promoYearDeputyHead" />
                {deputyHeadCard}
                <ArrowDiff currentKey="promoYearDeptHead" />
                {deptHeadCard}
                <ArrowDiff currentKey="finalArrow" />
              </div>
            )}
          </div>

          <div className="border border-slate-300 rounded px-2 py-1.5 bg-slate-50/50">
            <h4 className="font-bold text-xs text-slate-900 mb-1">履歴</h4>
            <div
              className="grid gap-y-1 gap-x-3 pl-3.5 pr-0.5"
              style={{ gridTemplateColumns: `repeat(${historyCols}, minmax(0, 1fr))` }}
            >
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
                  const isLastInRow = (i + 1) % historyCols === 0;
                  const isLast = i === arr.length - 1;
                  const isRowStart = i % historyCols === 0 && i !== 0;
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
                    <div key={i} className={cx("relative flex flex-col px-1.5 py-0.5 rounded shadow-sm w-full min-w-0", histBorderClass, cellBg)} title={h.department || '-'}>
                      {isRowStart && (
                        <ChevronRight className="absolute -left-[14px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span className="text-[10px] leading-tight text-slate-500 font-bold border-b w-full pb-[1px] mb-[1px] whitespace-nowrap text-center truncate">
                        {h.year} ({getEraSuffix(h.year)})
                        {histAge !== null && !isNaN(histAge) && <span className="ml-0.5 text-[9px]">{histAge}歳</span>}
                        {h.isNext && <span className="ml-1 text-[9px] text-[#02213d] font-bold">(予定)</span>}
                      </span>
                      <span className={cx("text-[11px] leading-tight text-left truncate w-full", isChange ? "font-bold italic text-slate-900" : "font-normal text-slate-900")}>
                        {h.department || '-'}
                      </span>
                      {!isLast && !isLastInRow && (
                        <ChevronRight className="absolute -right-[13px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                  );
                }) : <span className="col-span-full text-xs text-slate-500">履歴情報はありません</span>;
              })()}
            </div>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t flex justify-between items-center shrink-0">
          <div>
            {initialData && onDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="px-3.5 py-1.5 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-bold text-xs flex items-center gap-1.5 transition-colors"
                title="この職員を削除する"
              >
                <Trash2 className="w-4 h-4" />
                職員を削除
              </button>
            )}
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="px-4 py-1.5 border rounded text-sm hover:bg-slate-50 transition-colors" title="変更を破棄して閉じる">キャンセル</button>
            <button type="button" onClick={() => save()} className="px-5 py-1.5 bg-[#065084] hover:bg-[#05406a] text-white rounded text-sm font-bold transition-colors" title="職員情報を保存する">保存</button>
          </div>
        </div>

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
