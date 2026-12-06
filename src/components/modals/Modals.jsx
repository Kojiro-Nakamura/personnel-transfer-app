import React, { useState, useMemo, useEffect, useCallback, useRef, createContext, useContext } from 'react';
import { 
  Users, Building2, UserPlus, CornerDownRight, Layers, Award, AlertCircle, 
  UserMinus, Edit2, Trash2, X, Plus, FolderPlus, Undo, Redo, 
  FolderOpen, Download, ChevronsRight, Copy, ZoomIn, ZoomOut, ArrowUp, ArrowDown, ChevronDown, ChevronRight, ChevronUp,
  ChevronsUp, ChevronsDown, Filter, Table, List, FileText, DownloadCloud, FileCode, MessageSquare, MessageSquareText
} from 'lucide-react';
import { useApp, AppProvider } from '../../contexts/AppContext.jsx';
import { cx, getGradeLevel, parseJapaneseDate, parseCSVRow, calcOrder, isPromotedGrade, calcNextSkills, recalcNextYearsAndSkills, getEraSuffix, getEmpCurrentYears, getPairs, getCounts, formatCountText, generateGradeSummary, filterDirects, clearPlacement, createMoveProps, downloadFile, traverseOrgTree, getPlacementName, calculateAge, parsePromoDate, getEraFormattedYear, sortEmployeeList } from '../../utils/helpers.js';
import { GRADE_OPTIONS, STORAGE_KEY, GRADE_LEVELS, REMARK_CANDIDATES } from '../../constants/config.js';
import { INITIAL_DEPARTMENTS, INITIAL_EMPLOYEES } from '../../constants/initialData.js';


import { FormInput, FormInputWithList, FormSelect, PlacementSelector } from '../ui/CommonUI.jsx';
import { RemarkCellInput } from '../ui/RemarkInput.jsx';
import { EmployeeFormSection, EmployeeRow, EmployeeCell } from '../employee/EmployeeComponents.jsx';
export const NoteEditModal = ({ isOpen, onClose, onSave, data }) => {
  const [text, setText] = useState('');
  useEffect(() => { if (isOpen) setText(data?.text || ''); }, [isOpen, data]);
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
      <div className="bg-white rounded-lg p-5 max-w-sm w-full shadow-xl animate-in fade-in zoom-in duration-200 border-t-4 border-sky-500">
        <div className="flex items-center gap-2 mb-3 text-sky-600">
          <MessageSquareText className="w-5 h-5" />
          <h3 className="text-base font-bold">コメントを編集</h3>
        </div>
        <textarea 
          value={text} 
          onChange={e => setText(e.target.value)} 
          className="w-full border border-slate-300 rounded p-3 text-sm outline-none focus:ring-2 focus:ring-sky-500 min-h-[120px] resize-y" 
          placeholder="コメントを入力..."
          autoFocus
        />
        <div className="mt-4 flex justify-between items-center">
          {data?.text ? (
            <button 
              onClick={() => { onSave(''); onClose(); }} 
              className="text-xs text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1" 
              title="コメントを削除する"
            >
              <Trash2 className="w-3.5 h-3.5"/>削除
            </button>
          ) : <div></div>}
          <div className="flex gap-2">
            <button 
              onClick={onClose} 
              className="px-4 py-1.5 border rounded text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors" 
              title="変更を破棄して閉じる"
            >
              キャンセル
            </button>
            <button 
              onClick={() => { onSave(text); onClose(); }} 
              className="px-5 py-1.5 bg-sky-500 text-white rounded text-sm font-bold hover:bg-sky-600 transition-colors shadow" 
              title="コメントを保存する"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EmployeeSelectModal = ({ isOpen, onClose, onSelect, targetPlacement, employees, departments }) => {
  const { targetYear } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('unassigned');
  const [sortConfig, setSortConfig] = useState({ key: 'default', dir: 'asc' });

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setFilterType('unassigned');
      setSortConfig({ key: 'default', dir: 'asc' });
    }
  }, [isOpen]);
  
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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

  const deptById = useMemo(() => {
    const map = new Map();
    (departments || []).forEach(d => map.set(d.id, d));
    return map;
  }, [departments]);

  const getCurrInfo = useCallback((emp) => {
    const d = deptById.get(emp.currentDeptId);
    if (!d) return '未配置・退職など';
    return `${d.name} ${emp.currentTitle || ''}`.trim();
  }, [deptById]);

  const handleHeaderSort = (key) => {
    const defaultDescKeys = ['grade', 'age', 'years'];
    const isDescFirst = defaultDescKeys.includes(key);
    setSortConfig(prev => {
      if (prev.key !== key) {
        return { key, dir: isDescFirst ? 'desc' : 'asc' };
      }
      if (isDescFirst) {
        return prev.dir === 'desc' ? { key, dir: 'asc' } : { key: 'default', dir: 'asc' };
      }
      return prev.dir === 'asc' ? { key, dir: 'desc' } : { key: 'default', dir: 'asc' };
    });
  };

  const filteredAndSortedEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (employees || []).filter(emp => {
      if (filterType === 'unassigned' && emp.departmentId !== 'unassigned') return false;
      if (q) {
        const hay = `${emp.name || ''} ${emp.furigana || ''} ${getCurrInfo(emp)} ${emp.currentGrade || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortConfig.key === 'default') return list;

    const dirMul = sortConfig.dir === 'asc' ? 1 : -1;
    const getStatusRank = (emp) => {
      if (emp.departmentId === 'unassigned') return 0;
      if (emp.departmentId === 'retired') return 2;
      return 1;
    };

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortConfig.key === 'dept') {
        const ordA = deptOrderMap.has(a.currentDeptId) ? deptOrderMap.get(a.currentDeptId) : 9500;
        const ordB = deptOrderMap.has(b.currentDeptId) ? deptOrderMap.get(b.currentDeptId) : 9500;
        cmp = ordA - ordB;
        if (cmp === 0) cmp = (a.orderCurrent || 0) - (b.orderCurrent || 0);
      } else if (sortConfig.key === 'name') {
        const nameA = a.furigana || a.name || '';
        const nameB = b.furigana || b.name || '';
        cmp = nameA.localeCompare(nameB, 'ja');
      } else if (sortConfig.key === 'grade') {
        const gA = a.currentGrade ? getGradeLevel(a.currentGrade) : 0;
        const gB = b.currentGrade ? getGradeLevel(b.currentGrade) : 0;
        cmp = gA - gB;
        if (cmp === 0) {
          const ageA = calculateAge(a.birthDate, targetYear - 1);
          const ageB = calculateAge(b.birthDate, targetYear - 1);
          cmp = (ageA === '' ? -1 : Number(ageA)) - (ageB === '' ? -1 : Number(ageB));
        }
      } else if (sortConfig.key === 'age') {
        const ageA = calculateAge(a.birthDate, targetYear - 1);
        const ageB = calculateAge(b.birthDate, targetYear - 1);
        const hasA = ageA !== '' && !isNaN(ageA);
        const hasB = ageB !== '' && !isNaN(ageB);
        if (!hasA && !hasB) cmp = 0;
        else if (!hasA) return 1;
        else if (!hasB) return -1;
        else cmp = Number(ageA) - Number(ageB);
      } else if (sortConfig.key === 'years') {
        cmp = (Number(a.currentYears) || 0) - (Number(b.currentYears) || 0);
      } else if (sortConfig.key === 'status') {
        cmp = getStatusRank(a) - getStatusRank(b);
      }

      if (cmp !== 0) return cmp * dirMul;
      return (a.furigana || a.name || '').localeCompare(b.furigana || b.name || '', 'ja');
    });
  }, [employees, filterType, searchQuery, sortConfig, deptOrderMap, getCurrInfo, targetYear]);

  if (!isOpen || !targetPlacement) return null;

  const placementName = getPlacementName(
    targetPlacement.dId, 
    targetPlacement.pId, 
    targetPlacement.gId, 
    targetPlacement.gpId, 
    departments
  );

  const sortSelectValue = sortConfig.key === 'default' ? 'default' : `${sortConfig.key}:${sortConfig.dir}`;
  const handleSortSelectChange = (val) => {
    if (val === 'default') {
      setSortConfig({ key: 'default', dir: 'asc' });
    } else {
      const [key, dir] = val.split(':');
      setSortConfig({ key, dir });
    }
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <span className="text-[9px] text-slate-400 ml-0.5 opacity-60">⇅</span>;
    return sortConfig.dir === 'asc'
      ? <ArrowUp className="w-3 h-3 inline ml-0.5 text-[#0F828C]" />
      : <ArrowDown className="w-3 h-3 inline ml-0.5 text-[#0F828C]" />;
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-[200] p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-4 border-b border-slate-200 shrink-0">
          <div className="flex justify-between items-start mb-3">
            <div className="flex items-center gap-2 text-[#320A6B]">
              <UserPlus className="w-6 h-6" />
              <h2 className="text-lg font-bold">配置する職員を選択</h2>
            </div>
            <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded-full text-slate-400 transition-colors" title="閉じる">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center bg-cyan-50 text-cyan-800 px-3 py-1.5 rounded text-sm font-bold border border-cyan-100">
              配置先: {placementName}
            </div>
            <span className="text-xs font-bold text-slate-500">
              該当: {filteredAndSortedEmployees.length}名
            </span>
          </div>
        </div>
        
        <div className="p-3 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-2 items-center shrink-0">
          <input 
            type="text" 
            placeholder="氏名・フリガナ・所属で検索..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="flex-1 min-w-[160px] border border-[#0F828C] rounded shadow-sm px-3 py-1.5 outline-none focus:ring-2 focus:ring-[#0F828C]/30 text-sm"
          />
          <select 
            value={filterType} 
            onChange={e => setFilterType(e.target.value)}
            className="border border-slate-300 rounded shadow-sm px-2.5 py-1.5 outline-none bg-white font-bold text-xs text-slate-700"
            title="表示対象の絞り込み"
          >
            <option value="unassigned">未配置のみ表示</option>
            <option value="all">全職員を表示</option>
          </select>
          <select
            value={sortSelectValue}
            onChange={e => handleSortSelectChange(e.target.value)}
            className={cx(
              "border rounded shadow-sm px-2.5 py-1.5 outline-none font-bold text-xs cursor-pointer",
              sortConfig.key !== 'default'
                ? "border-[#0F828C] bg-cyan-50 text-[#0F828C]"
                : "border-slate-300 bg-white text-slate-700"
            )}
            title="一覧の並び順を切り替え"
          >
            <option value="default">並び順: 標準</option>
            <option value="grade:desc">級（高い順）</option>
            <option value="grade:asc">級（低い順）</option>
            <option value="dept:asc">所属（組織順）</option>
            <option value="dept:desc">所属（逆順）</option>
            <option value="years:desc">現年数（長い順）</option>
            <option value="years:asc">現年数（短い順）</option>
            <option value="age:desc">年齢（高い順）</option>
            <option value="age:asc">年齢（低い順）</option>
            <option value="name:asc">氏名（五十音順）</option>
            <option value="status:asc">来年度状態（未配置優先）</option>
          </select>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col bg-white">
          <div className="flex items-center px-4 py-1.5 gap-2 bg-slate-100 border-b border-slate-300 text-[10px] font-bold text-slate-600 shrink-0 select-none">
            <button type="button" onClick={() => handleHeaderSort('dept')} className={cx("w-44 text-left flex items-center hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'dept' && "text-[#0F828C]")} title="所属（組織順）でソート">
              <span>今年度（現行）の配置・職名</span>{renderSortIcon('dept')}
            </button>
            <button type="button" onClick={() => handleHeaderSort('name')} className={cx("flex-1 text-left flex items-center hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'name' && "text-[#0F828C]")} title="氏名（五十音順）でソート">
              <span>氏名</span>{renderSortIcon('name')}
            </button>
            <button type="button" onClick={() => handleHeaderSort('grade')} className={cx("w-20 text-center flex items-center justify-center hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'grade' && "text-[#0F828C]")} title="級でソート">
              <span>級</span>{renderSortIcon('grade')}
            </button>
            <button type="button" onClick={() => handleHeaderSort('age')} className={cx("w-12 text-right flex items-center justify-end hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'age' && "text-[#0F828C]")} title="年齢でソート">
              <span>年齢</span>{renderSortIcon('age')}
            </button>
            <button type="button" onClick={() => handleHeaderSort('years')} className={cx("w-16 text-right flex items-center justify-end hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'years' && "text-[#0F828C]")} title="現年数でソート">
              <span>現年数</span>{renderSortIcon('years')}
            </button>
            <button type="button" onClick={() => handleHeaderSort('status')} className={cx("w-16 text-center flex items-center justify-center hover:text-[#0F828C] transition-colors cursor-pointer", sortConfig.key === 'status' && "text-[#0F828C]")} title="来年度状態でソート">
              <span>来年度状態</span>{renderSortIcon('status')}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredAndSortedEmployees.length === 0 ? (
              <div className="text-center text-slate-400 py-10 font-bold">該当する職員がいません</div>
            ) : (
              <div className="flex flex-col">
                {filteredAndSortedEmployees.map(emp => {
                  const isUnassigned = emp.departmentId === 'unassigned';
                  const isRetired = emp.departmentId === 'retired';
                  const ys = emp.currentYears;
                  const sk = (emp.currentSkills || []).join('、');
                  const yd = sk ? `${ys}年(${sk})` : `${ys}年`;
                  const age = calculateAge(emp.birthDate, targetYear - 1);
                  
                  return (
                    <div 
                      key={emp.id} 
                      onClick={() => { onSelect(emp.id, targetPlacement); onClose(); }}
                      className="flex items-center px-4 py-2 gap-2 border-b border-slate-100 hover:bg-amber-50 cursor-pointer transition-colors group"
                      title={`${emp.name} をこの枠に配置する`}
                    >
                      <div className="w-44 truncate text-[11px] text-slate-700 group-hover:text-amber-800 transition-colors" title={getCurrInfo(emp)}>
                        {getCurrInfo(emp)}
                      </div>
                      <div className="flex-1 truncate text-[13px] font-bold text-[#065084]" title={emp.name}>
                        {emp.name}
                      </div>
                      <div className="w-20 truncate text-[11px] text-slate-800 text-center" title={emp.currentGrade || ''}>
                        {emp.currentGrade}
                      </div>
                      <div className="w-12 text-[11px] text-slate-800 text-right">
                        {age !== '' ? `${age}歳` : ''}
                      </div>
                      <div className={cx("w-16 text-[11px] text-right font-medium truncate shrink-0", ys >= 3 ? "text-rose-700 bg-rose-100 px-1 rounded" : "text-slate-800")} title={yd}>
                        {yd}
                      </div>
                      <div className="w-16 text-center shrink-0">
                        {isUnassigned ? (
                          <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[10px] font-bold border border-amber-300">未配置</span>
                        ) : isRetired ? (
                          <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-bold border border-slate-300">退職・転出</span>
                        ) : (
                          <span className="text-[10px] text-slate-600">配置済</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const FileSaveModal = ({ isOpen, onClose, onSave, defaultName, extension, options, showCountToggle, defaultShowCount }) => {
  const [fileName, setFileName] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('');
  const [showCount, setShowCount] = useState(defaultShowCount ?? true);
  
  useEffect(() => { 
    if (isOpen) { 
      setFileName(defaultName || ''); 
      setShowCount(defaultShowCount ?? true);
      if (options && options.length > 0) {
         const savedFormat = localStorage.getItem('jinjian_app_last_export_format');
         if (savedFormat && options.some(o => o.value === savedFormat)) {
           setSelectedFormat(savedFormat);
         } else {
           setSelectedFormat(options[0].value); // Default to the first option
         }
      }
    } 
  }, [isOpen, defaultName, options]);
  
  if (!isOpen) return null;
  
  const currentExt = options ? options.find(o => o.value === selectedFormat)?.ext : extension;
  
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-sm shadow-xl border-t-4 border-[#0F828C] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4">保存ファイル名の設定</h3>
        <div className="space-y-4">
          {options && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">ファイル形式</label>
              <div className="flex gap-4 p-2 bg-slate-50 rounded border border-slate-200">
                 {options.map(o => (
                   <label key={o.value} className="flex items-center gap-1.5 cursor-pointer text-sm font-medium">
                     <input type="radio" name="fileFormat" value={o.value} checked={selectedFormat === o.value} onChange={() => setSelectedFormat(o.value)} className="w-4 h-4 text-[#0F828C]" />
                     {o.label}
                   </label>
                 ))}
              </div>
            </div>
          )}
          <FormInput 
            label={`ファイル名 (${currentExt || ''}は自動で付与されます)`} 
            value={fileName} 
            onChange={setFileName} 
            autoFocus 
          />
          {showCountToggle && (
            <div className="pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                <input 
                  type="checkbox" 
                  checked={showCount} 
                  onChange={(e) => setShowCount(e.target.checked)} 
                  className="w-4 h-4 text-[#0F828C] rounded border-slate-300"
                />
                部署・班名の横に人数カウント（例：16うち臨2+他1→15うち臨2+他0）を出力する
              </label>
            </div>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded text-sm font-medium" 
            title="キャンセルして閉じる"
          >
            キャンセル
          </button>
          <button 
            onClick={() => { 
              if (selectedFormat) {
                localStorage.setItem('jinjian_app_last_export_format', selectedFormat);
              }
              const extToUse = currentExt || '';
              const finalName = fileName.endsWith(extToUse) ? fileName : `${fileName}${extToUse}`;
              onSave(finalName, selectedFormat, showCount); 
              onClose(); 
            }} 
            disabled={!fileName.trim()} 
            className="px-4 py-2 bg-[#0F828C] text-white rounded text-sm font-bold active:scale-95 transition-transform" 
            title="ファイルとして保存する"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
};

export const NameEditModal = ({ isOpen, onClose, onSave, title, data }) => {
  const [name, setName] = useState(''); 
  const [nextName, setNextName] = useState('');
  
  useEffect(() => { 
    if (isOpen) { 
      setName(data?.name || ''); 
      setNextName(data?.nextName || ''); 
    } 
  }, [isOpen, data]);
  
  if (!isOpen) return null;
  
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-sm shadow-xl border-t-4 border-[#0F828C] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4">{title}</h3>
        <div className="space-y-4">
          <FormInput label="今年度の名称" value={name} onChange={setName} autoFocus />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              来年度の名称 <span className="text-xs text-slate-400">(変更がある場合)</span>
            </label>
            <input 
              type="text" 
              value={nextName} 
              onChange={e => setNextName(e.target.value)} 
              className="w-full border border-slate-300 rounded p-2 text-sm" 
              placeholder="同じなら空欄" 
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded text-sm font-medium" 
            title="キャンセルして閉じる"
          >
            キャンセル
          </button>
          <button 
            onClick={() => { onSave({ name, nextName }); onClose(); }} 
            disabled={!name.trim()} 
            className="px-4 py-2 bg-[#0F828C] text-white rounded text-sm font-bold" 
            title="変更を保存する"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
};

export const DeleteConfirmModal = ({ isOpen, onClose, onConfirm, data }) => {
  if (!isOpen || !data) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-xl border-t-4 border-rose-500 animate-in zoom-in-95">
        <div className="flex items-center gap-2 mb-4 text-rose-600">
          <AlertCircle className="w-6 h-6" />
          <h3 className="text-lg font-bold">削除の確認</h3>
        </div>
        <p className="text-slate-700 text-sm mb-6">
          「<span className="font-bold">{data.title}</span>」を削除しますか？<br/>
          {data.type === 'plan' ? (
            <span className="text-xs text-rose-600">※この案のデータは完全に削除され、「元に戻す」で復元できません。</span>
          ) : (
            data.type !== 'emp' && <span className="text-xs text-rose-600">※配置職員は「未配置」に戻ります。</span>
          )}
        </p>
        <div className="flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded text-sm font-medium" 
            title="キャンセルして閉じる"
          >
            キャンセル
          </button>
          <button 
            onClick={() => { onConfirm(data); onClose(); }} 
            className="px-4 py-2 bg-rose-500 text-white rounded text-sm font-bold" 
            title="完全に削除する"
          >
            削除する
          </button>
        </div>
      </div>
    </div>
  );
};

export const TitleChangeConfirmModal = ({ isOpen, onClose, onConfirm, data }) => {
  if (!isOpen || !data) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
      <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-xl border-t-4 border-blue-500 animate-in fade-in zoom-in duration-200">
        <div className="flex items-center gap-2 mb-4 text-blue-600">
          <AlertCircle className="w-6 h-6" />
          <h3 className="text-lg font-bold">職名の変更確認</h3>
        </div>
        <p className="text-slate-700 text-sm mb-6 leading-relaxed">
          <span className="font-bold text-[#320A6B]">{data.empName}</span> さんの職名を<br />
          「<span className="font-bold text-slate-500">{data.oldTitle || '(なし)'}</span>」から「<span className="font-bold text-blue-600">{data.newTitle}</span>」に変更しますか？
        </p>
        <div className="flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded font-bold text-slate-600 hover:bg-slate-50 transition-colors" 
            title="職名はそのままで配置する"
          >
            いいえ
          </button>
          <button 
            onClick={() => { onConfirm(data.empId, data.newTitle); onClose(); }} 
            className="px-4 py-2 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 transition-colors shadow" 
            title="職名も変更して配置する"
          >
            はい（変更する）
          </button>
        </div>
      </div>
    </div>
  );
};


export const BulkEditModal = ({ isOpen, onClose, onSave, onExportList, employees, departments, targetYear }) => {
  const [localEmps, setLocalEmps] = useState([]); 
  const [localDepts, setLocalDepts] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [selectedIds, setSelectedIds] = useState(new Set()); 
  const [deletedIds, setDeletedIds] = useState(new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false); 
  const [importData, setImportData] = useState(null); 
  const [alertMessage, setAlertMessage] = useState('');
  const historyYears = useMemo(() => {
    let min = new Date().getFullYear();
    let max = min + 1;
    let hasHistory = false;
    
    const allEmps = [...(localEmps || [])];
    if (importData) {
      if (importData.additions) allEmps.push(...importData.additions);
      if (importData.updates) allEmps.push(...importData.updates);
    }
    
    allEmps.forEach(emp => {
      if (emp.history && emp.history.length > 0) {
        hasHistory = true;
        emp.history.forEach(h => {
          if (h.year < min) min = h.year;
          if (h.year > max) max = h.year;
        });
      }
    });
    
    if (targetYear) {
      hasHistory = true;
      if (targetYear < min) min = targetYear;
      if (targetYear > max) max = targetYear;
    }

    if (!hasHistory) {
      min = new Date().getFullYear() - 5;
    }
    
    return Array.from({ length: max - min + 1 }, (_, i) => min + i);
  }, [localEmps, importData]);

  useEffect(() => { 
    if (isOpen) {
      setLocalEmps(employees.map(e => ({ 
        ...e, 
        currentSkillsStr: (e.currentSkills || []).join('、'), 
        nextSkillsStr: (e.nextSkills || []).join('、') 
      })));
      setLocalDepts(JSON.parse(JSON.stringify(departments))); 
      setSortConfig({ key: null, direction: 'asc' }); 
      setSelectedIds(new Set()); 
      setDeletedIds(new Set()); 
      setConfirmDeleteOpen(false); 
      setImportData(null); 
      setAlertMessage('');
    } else {
      setLocalEmps([]);
    }
  }, [isOpen, employees, departments]);

  const sortedEmps = useMemo(() => {
    const getHistStr = (emp, year) => {
      if (year === targetYear) {
        const nDept = departments.find(d => d.id === emp.departmentId);
        if (!nDept || nDept.id === 'unassigned' || nDept.id === 'retired') return '';
        let s = nDept.name;
        if (emp.postId) {
          const p = (nDept.posts || []).find(p => p.id === emp.postId);
          if (p) s += '（' + p.name + '）';
        } else if (emp.groupId) {
          const g = (nDept.groups || []).find(g => g.id === emp.groupId);
          if (g) {
            s += ' ' + g.name;
            if (emp.groupPostId) {
              const gp = (g.posts || []).find(p => p.id === emp.groupPostId);
              if (gp) s += '（' + gp.name + '）';
            }
          }
        }
        return s;
      } else {
        const h = (emp.history || []).find(h => h.year === year);
        return h ? h.department : '';
      }
    };

    let items = [...localEmps];
    if (sortConfig.key) {
      items.sort((a, b) => {
        let av = a[sortConfig.key] || ''; 
        let bv = b[sortConfig.key] || '';
        
        if (sortConfig.key.startsWith('hist_')) {
          const year = parseInt(sortConfig.key.replace('hist_', ''));
          av = getHistStr(a, year);
          bv = getHistStr(b, year);
        } else if (sortConfig.key === 'currentGrade' || sortConfig.key === 'nextGrade') {
          av = getGradeLevel(av);
          bv = getGradeLevel(bv);
        } else if (sortConfig.key.includes('Years') || ['promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'].includes(sortConfig.key)) { 
          av = Number(av) || 0; 
          bv = Number(bv) || 0; 
        }

        if (av < bv) return sortConfig.direction === 'asc' ? -1 : 1;
        if (av > bv) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    } else {
      items = sortEmployeeList(items, targetYear);
    }
    return items;
  }, [localEmps, sortConfig, targetYear]);

  if (!isOpen) return null;
  const handleDownloadTemplate = () => {
    const headers = [
      "職員番号", "性別", "氏名", "フリガナ", "生年月日", "最終学歴", "採用年月日", "特記事項", "配属希望", "特殊事情", 
      "【今年度】部署名", "【今年度】ポスト・班名", "【今年度】班内ポスト名", "【今年度】職名", "【今年度】級", "【今年度】年数", "【今年度】詳細", "【今年度】備考", "【今年度】他カウント除外",
      "【来年度】部署名", "【来年度】ポスト・班名", "【来年度】班内ポスト名", "【来年度】職名", "【来年度】級", "【来年度】年数", "【来年度】詳細", "【来年度】備考", "【来年度】他カウント除外",
      "【昇進年度】係長級(主査)", "【昇進年度】補佐級I(主任)", "【昇進年度】補佐級II(班長)", "【昇進年度】補佐級III", "【昇進年度】課長級", "【昇進年度】所属長級", "【昇進年度】次長級", "【昇進年度】部長級",
      ...historyYears.map(y => getEraFormattedYear(y))
    ].join(',');
    const sampleRow = `000001,男,和歌山 太郎,ワカヤマ タロウ,S60.01.01,和歌山大学,H20.04.01,特になし,企画課,介護,森林整備課,緑化推進班,班長,班長,補佐級II(班長),1,1,,技術職,森林整備課,緑化推進班,班長,班長,補佐級II(班長),2,1+1,,技術職,2015,2018,2022,,,,,` + historyYears.map(y => ',').join('');
    const content = "\uFEFF" + headers + "\n" + sampleRow + "\n";
    downloadFile(content, 'text/csv;charset=utf-8;', '職員一括編集_ひな型.csv');
  };

  const handleExportCSV = () => {
    const headers = [
      "職員番号", "性別", "氏名", "フリガナ", "生年月日", "最終学歴", "採用年月日", "特記事項", "配属希望", "特殊事情", 
      "【今年度】部署名", "【今年度】ポスト・班名", "【今年度】班内ポスト名", "【今年度】職名", "【今年度】級", "【今年度】年数", "【今年度】詳細", "【今年度】備考", "【今年度】他カウント除外",
      "【来年度】部署名", "【来年度】ポスト・班名", "【来年度】班内ポスト名", "【来年度】職名", "【来年度】級", "【来年度】年数", "【来年度】詳細", "【来年度】備考", "【来年度】他カウント除外",
      "【昇進年度】係長級(主査)", "【昇進年度】補佐級I(主任)", "【昇進年度】補佐級II(班長)", "【昇進年度】補佐級III", "【昇進年度】課長級", "【昇進年度】所属長級", "【昇進年度】次長級", "【昇進年度】部長級",
      ...historyYears.map(y => getEraFormattedYear(y))
    ];
    const dMap = new Map(localDepts.map(d => [d.id, d]));
    
    const rows = sortedEmps.map(emp => {
      let cDName = '', cPName = '', cGpName = '';
      const cDept = dMap.get(emp.currentDeptId);
      if (cDept) {
        cDName = cDept.name;
        if (emp.currentPostId) {
          const pst = (cDept.posts || []).find(p => p.id === emp.currentPostId);
          if (pst) cPName = pst.name;
        } else if (emp.currentGroupId) {
          const grp = (cDept.groups || []).find(g => g.id === emp.currentGroupId);
          if (grp) {
            cPName = grp.name;
            if (emp.currentGroupPostId) {
              const gpst = (grp.posts || []).find(p => p.id === emp.currentGroupPostId);
              if (gpst) cGpName = gpst.name;
            }
          }
        }
      }

      let nDName = '', nPName = '', nGpName = '';
      const nDept = dMap.get(emp.departmentId);
      if (nDept) {
        nDName = nDept.name;
        if (emp.postId) {
          const pst = (nDept.posts || []).find(p => p.id === emp.postId);
          if (pst) nPName = pst.name;
        } else if (emp.groupId) {
          const grp = (nDept.groups || []).find(g => g.id === emp.groupId);
          if (grp) {
            nPName = grp.name;
            if (emp.groupPostId) {
              const gpst = (grp.posts || []).find(p => p.id === emp.groupPostId);
              if (gpst) nGpName = gpst.name;
            }
          }
        }
      }
      
      const row = [
        emp.employeeNumber || '',
        emp.gender || '',
        emp.name || '',
        emp.furigana || '',
        emp.birthDate || '',
        emp.education || '',
        emp.hireDate || '',
        emp.note || '',
        emp.desiredAssignment || '',
        emp.specialCircumstances || '',
        cDName,
        cPName,
        cGpName,
        emp.currentTitle || '',
        emp.currentGrade || '',
        emp.currentYears || 0,
        emp.currentSkillsStr || '',
        emp.currentEmploymentType || '',
        emp.currentExclude || '',
        nDName,
        nPName,
        nGpName,
        emp.nextTitle || '',
        emp.nextGrade || '',
        emp.nextYears || 0,
        emp.nextSkillsStr || '',
        emp.nextEmploymentType || '',
        emp.nextExclude || ''
,
        emp.promoYearChief || '',
        emp.promoYearAssistant1 || '',
        emp.promoYearAssistant2 || '',
        emp.promoYearAssistant3 || '',
        emp.promoYearSecHead || '',
        emp.promoYearDivHead || '',
        emp.promoYearDeputyHead || '',
        emp.promoYearDeptHead || '',
        ...historyYears.map(year => {
          if (year === targetYear) {
              let histStr = '';
              const nDept = dMap.get(emp.departmentId);
              if (nDept && nDept.id !== 'unassigned' && nDept.id !== 'retired') {
                  histStr = nDept.name;
                  if (emp.postId) {
                    const p = (nDept.posts || []).find(p => p.id === emp.postId);
                    if (p) histStr += '（' + p.name + '）';
                  } else if (emp.groupId) {
                    const g = (nDept.groups || []).find(g => g.id === emp.groupId);
                    if (g) {
                      histStr += ' ' + g.name;
                      if (emp.groupPostId) {
                        const gp = (g.posts || []).find(p => p.id === emp.groupPostId);
                        if (gp) histStr += '（' + gp.name + '）';
                      }
                    }
                  }
              }
              return histStr;
          }
          const hist = (emp.history || []).find(h => h.year === year);
          return hist ? hist.department : '';
        })
      ];
      return row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',');
    });
    
    const content = "\uFEFF" + headers.join(',') + "\n" + rows.join("\n");
    downloadFile(content, 'text/csv;charset=utf-8;', '職員一括編集_データ.csv');
  };

  const handleImportCSV = async (e) => {
    const file = e.target.files[0]; 
    if (!file) return; 
    const target = e.target;
    
    try {
      const buffer = await file.arrayBuffer(); 
      let text = '';
      try { 
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); 
      } catch { 
        text = new TextDecoder('shift_jis').decode(buffer); 
      }
      
      const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n/).filter(line => line.trim() !== '');
      if (lines.length <= 1) { 
        setAlertMessage('データが空です。'); 
        return; 
      }
      
      const headerCols = parseCSVRow(lines[0]);
      
      const colMap = new Map();
      headerCols.forEach((col, i) => {
        let cleanCol = col.trim();
        if (cleanCol === '〇配属希望') cleanCol = '配属希望';
        if (cleanCol === '●特殊事情') cleanCol = '特殊事情';
        colMap.set(cleanCol, i);
      });

      const csvYearsMap = new Map();
      for (let k = 0; k < headerCols.length; k++) {
        const year = extractYearFromHeader(headerCols[k]);
        if (year && year >= 1900 && year <= 2100) {
          csvYearsMap.set(k, year);
        }
      }
      
      const nDepts = [...localDepts]; 
      const dMap = new Map(nDepts.map(d => [d.name, d])); 
      const adds = []; 
      const updates = [];
      const existingEmpMap = new Map(localEmps.filter(e => e.employeeNumber).map(e => [e.employeeNumber, e]));
      const existingEmpNameMap = new Map(localEmps.map(e => [e.name, e]));
      const genId = (p) => `${p}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const parsePlacement = (dName, pName, gPName) => {
        let dId = 'unassigned', pId = null, gId = null, gpId = null;
        if (dName) {
          let dept = dMap.get(dName); 
          if (!dept) { 
            dept = { id: genId('dept'), name: dName, type: 'regular', posts: [], groups: [] }; 
            dMap.set(dName, dept); 
            nDepts.push(dept); 
          }
          dId = dept.id;
          if (pName) {
            const isG = gPName || /(課|室|G|グループ|班|係|チーム|センター|チーム長|学生)$/.test(pName);
            if (isG) {
              let grp = dept.groups.find(g => g.name === pName);
              if (!grp) { grp = { id: genId('grp'), name: pName, posts: [] }; dept.groups.push(grp); }
              gId = grp.id;
              if (gPName) {
                let gp = grp.posts.find(p => p.name === gPName);
                if (!gp) { gp = { id: genId('gp'), name: gPName }; grp.posts.push(gp); }
                gpId = gp.id;
              }
            } else {
              let post = dept.posts.find(p => p.name === pName);
              if (!post) { post = { id: genId('post'), name: pName }; dept.posts.push(post); }
              pId = post.id;
            }
          }
        }
        return { dId, pId, gId, gpId };
      };

      const isVerticalFormat = colMap.has('年度') && colMap.has('配属先');

      if (isVerticalFormat) {
        // --- 縦持ち（構造）形式のパース ---
        const empGroups = new Map(); // empNum (or name) -> { empNum, empName, birth, hire, history: [] }

        for (let i = 1; i < lines.length; i++) {
          const cols = parseCSVRow(lines[i]);
          if (cols.length < 2) continue;
          
          const getVal = (key) => {
            const idx = colMap.get(key);
            return idx !== undefined && idx < cols.length ? cols[idx] : undefined;
          };

          const empNum = getVal('職員番号');
          const empName = getVal('氏名');
          if (!empNum && !empName) continue;
          
          const key = empNum || empName;
          if (!empGroups.has(key)) {
            empGroups.set(key, {
              employeeNumber: empNum,
              gender: getVal('性別'),
              name: empName,
              furigana: getVal('フリガナ'),
              birthDate: getVal('生年月日'),
              hireDate: getVal('採用年月日'),
              history: []
            });
          }
          
          const yearStr = getVal('年度');
          const deptName = getVal('配属先');
          if (yearStr && deptName) {
            const y = parseInt(yearStr, 10);
            if (!isNaN(y)) {
              empGroups.get(key).history.push({
                year: y,
                department: deptName
              });
            }
          }
        }

        // empGroupsを回して、既存データとマージ
        let i = 0;
        for (const [key, g] of empGroups.entries()) {
          i++;
          let targetEmp = existingEmpMap.get(g.employeeNumber);
          if (!targetEmp && g.name) targetEmp = existingEmpNameMap.get(g.name);

          const bDate = g.birthDate ? parseJapaneseDate(g.birthDate) : (targetEmp ? targetEmp.birthDate : '');
          const hDate = g.hireDate ? parseJapaneseDate(g.hireDate) : (targetEmp ? targetEmp.hireDate : '');

          g.history.forEach(h => {
            h.age = calculateAge(bDate, h.year);
            h.japaneseYear = getEraFormattedYear(h.year);
          });
          g.history.sort((a, b) => a.year - b.year);

          let newHistory = targetEmp && targetEmp.history ? [...targetEmp.history] : [];
          g.history.forEach(h => {
            const existingIdx = newHistory.findIndex(eh => eh.year === h.year);
            if (existingIdx >= 0) {
              newHistory[existingIdx] = h;
            } else {
              newHistory.push(h);
            }
          });
          newHistory.sort((a, b) => a.year - b.year);

          const newEmpData = {
            employeeNumber: g.employeeNumber !== undefined ? g.employeeNumber : (targetEmp ? targetEmp.employeeNumber : ''), 
            gender: g.gender !== undefined ? g.gender : (targetEmp ? targetEmp.gender : ''),
            name: g.name !== undefined ? g.name : (targetEmp ? targetEmp.name : ''), 
            furigana: g.furigana !== undefined ? g.furigana : (targetEmp ? targetEmp.furigana : ''), 
            birthDate: bDate,
            hireDate: hDate,
            history: newHistory
          };

          if (targetEmp) {
            updates.push({ ...targetEmp, ...newEmpData });
          } else {
            adds.push({ 
              ...newEmpData,
              id: genId('new-emp'), 
              orderCurrent: Date.now()+i, 
              orderNext: Date.now()+i, 
              isNew: true 
            });
          }
        }
      } else {
        // --- 従来の横持ち（一覧）形式のパース ---
        for (let i = 1; i < lines.length; i++) {
          const cols = parseCSVRow(lines[i]);
          if (cols.length < 2) continue;
          
          const getVal = (key) => {
            const idx = colMap.get(key);
            return idx !== undefined && idx < cols.length ? cols[idx] : undefined;
          };

          const empNum = getVal('職員番号');
          const empName = getVal('氏名');
          if (!empNum && !empName) continue;

          let targetEmp = existingEmpMap.get(empNum);
          if (!targetEmp) targetEmp = existingEmpNameMap.get(empName);

          // 基本情報の取得
          const furiganaStr = getVal('フリガナ');
          const genderStr = getVal('性別');
          const bStr = getVal('生年月日');
          const hStr = getVal('採用年月日');
          const edu = getVal('最終学歴');
          const note = getVal('特記事項');
          const desiredAssignment = getVal('配属希望');
          const specialCircumstances = getVal('特殊事情');

          // 今年度情報
          const cDName = getVal('【今年度】部署名');
          const cPName = getVal('【今年度】ポスト・班名');
          const cGPName = getVal('【今年度】班内ポスト名');
          const cTitle = getVal('【今年度】職名');
          const cGrade = getVal('【今年度】級');
          const cYsStr = getVal('【今年度】年数');
          const cSkStr = getVal('【今年度】詳細');
          const cNote = getVal('【今年度】備考');
          const cExclude = (getVal('【今年度】他カウント除外') ?? getVal('【今年度】カウント除外'));

          let currP = { dId: 'unassigned', pId: null, gId: null, gpId: null };
          if (cDName !== undefined || cPName !== undefined || cGPName !== undefined) {
            currP = parsePlacement(cDName, cPName, cGPName);
          } else if (targetEmp) {
            currP = { dId: targetEmp.currentDeptId, pId: targetEmp.currentPostId, gId: targetEmp.currentGroupId, gpId: targetEmp.currentGroupPostId };
          }

          // 来年度情報
          const nDName = getVal('【来年度】部署名');
          const nPName = getVal('【来年度】ポスト・班名');
          const nGPName = getVal('【来年度】班内ポスト名');
          const nTitle = getVal('【来年度】職名');
          const nGrade = getVal('【来年度】級');
          const nYsStr = getVal('【来年度】年数');
          const nSkStr = getVal('【来年度】詳細');
          const nNote = getVal('【来年度】備考');
          const nExclude = (getVal('【来年度】他カウント除外') ?? getVal('【来年度】カウント除外'));

          let nextP = { dId: 'unassigned', pId: null, gId: null, gpId: null };
          if (nDName !== undefined || nPName !== undefined || nGPName !== undefined) {
            nextP = parsePlacement(nDName, nPName, nGPName);
          } else if (targetEmp) {
            nextP = { dId: targetEmp.departmentId, pId: targetEmp.postId, gId: targetEmp.groupId, gpId: targetEmp.groupPostId };
          }

          // 昇進年度
          const pChief = getVal('【昇進年度】係長級(主査)');
          const pAss1 = getVal('【昇進年度】補佐級I(主任)');
          const pAss2 = getVal('【昇進年度】補佐級II(班長)');
          const pAss3 = getVal('【昇進年度】補佐級III');
          const pSec = getVal('【昇進年度】課長級');
          const pDiv = getVal('【昇進年度】所属長級');
          const pDep = getVal('【昇進年度】次長級');
          const pDept = getVal('【昇進年度】部長級');

          const newEmpData = {
            employeeNumber: empNum !== undefined ? empNum : (targetEmp ? targetEmp.employeeNumber : ''), 
            gender: genderStr !== undefined ? genderStr : (targetEmp ? targetEmp.gender : ''),
            name: empName !== undefined ? empName : (targetEmp ? targetEmp.name : ''), 
            furigana: furiganaStr !== undefined ? furiganaStr : (targetEmp ? targetEmp.furigana : ''), 
            birthDate: bStr !== undefined ? parseJapaneseDate(bStr) : (targetEmp ? targetEmp.birthDate : ''), 
            education: edu !== undefined ? edu : (targetEmp ? targetEmp.education : ''), 
            hireDate: hStr !== undefined ? parseJapaneseDate(hStr) : (targetEmp ? targetEmp.hireDate : ''), 
            note: note !== undefined ? note : (targetEmp ? targetEmp.note : ''), 
            desiredAssignment: desiredAssignment !== undefined ? desiredAssignment : (targetEmp ? targetEmp.desiredAssignment : ''),
            specialCircumstances: specialCircumstances !== undefined ? specialCircumstances : (targetEmp ? targetEmp.specialCircumstances : ''),
            currentDeptId: currP.dId, 
            currentPostId: currP.pId, 
            currentGroupId: currP.gId, 
            currentGroupPostId: currP.gpId, 
            currentTitle: cTitle !== undefined ? cTitle : (targetEmp ? targetEmp.currentTitle : ''), 
            currentGrade: cGrade !== undefined ? cGrade : (targetEmp ? targetEmp.currentGrade : ''), 
            currentYears: cYsStr !== undefined ? (parseInt(cYsStr, 10) || 0) : (targetEmp ? targetEmp.currentYears : 0), 
            currentSkillsStr: cSkStr !== undefined ? cSkStr : (targetEmp ? targetEmp.currentSkillsStr : ''), 
            currentEmploymentType: cNote !== undefined ? cNote : (targetEmp ? targetEmp.currentEmploymentType : ''), 
            currentExclude: cExclude !== undefined ? cExclude : (targetEmp ? targetEmp.currentExclude : ''), 
            departmentId: nextP.dId, 
            postId: nextP.pId, 
            groupId: nextP.gId, 
            groupPostId: nextP.gpId, 
            nextTitle: nTitle !== undefined ? nTitle : (targetEmp ? targetEmp.nextTitle : ''), 
            nextGrade: nGrade !== undefined ? nGrade : (targetEmp ? targetEmp.nextGrade : ''), 
            nextYears: nYsStr !== undefined ? (parseInt(nYsStr, 10) || 1) : (targetEmp ? targetEmp.nextYears : 1), 
            nextSkillsStr: nSkStr !== undefined ? nSkStr : (targetEmp ? targetEmp.nextSkillsStr : ''), 
            nextEmploymentType: nNote !== undefined ? nNote : (targetEmp ? targetEmp.nextEmploymentType : ''), 
            nextExclude: nExclude !== undefined ? nExclude : (targetEmp ? targetEmp.nextExclude : ''), 
            promoYearChief: pChief !== undefined ? parsePromoDate(pChief) : (targetEmp ? targetEmp.promoYearChief : ''),
            promoYearAssistant1: pAss1 !== undefined ? parsePromoDate(pAss1) : (targetEmp ? targetEmp.promoYearAssistant1 : ''),
            promoYearAssistant2: pAss2 !== undefined ? parsePromoDate(pAss2) : (targetEmp ? targetEmp.promoYearAssistant2 : ''),
            promoYearAssistant3: pAss3 !== undefined ? parsePromoDate(pAss3) : (targetEmp ? targetEmp.promoYearAssistant3 : ''),
            promoYearSecHead: pSec !== undefined ? parsePromoDate(pSec) : (targetEmp ? targetEmp.promoYearSecHead : ''),
            promoYearDivHead: pDiv !== undefined ? parsePromoDate(pDiv) : (targetEmp ? targetEmp.promoYearDivHead : ''),
            promoYearDeputyHead: pDep !== undefined ? parsePromoDate(pDep) : (targetEmp ? targetEmp.promoYearDeputyHead : ''),
            promoYearDeptHead: pDept !== undefined ? parsePromoDate(pDept) : (targetEmp ? targetEmp.promoYearDeptHead : ''),
          };

          if (csvYearsMap.size > 0) {
            let newHistory = targetEmp && targetEmp.history ? [...targetEmp.history] : [];
            for (let [k, year] of csvYearsMap.entries()) {
              if (k < cols.length) {
                const deptName = cols[k] || '';
                const age = calculateAge(newEmpData.birthDate, year);
                
                const existingIdx = newHistory.findIndex(h => h.year === year);
                if (deptName) {
                  if (existingIdx >= 0) {
                    newHistory[existingIdx] = { year, japaneseYear: getEraFormattedYear(year), age, department: deptName };
                  } else {
                    newHistory.push({ year, japaneseYear: getEraFormattedYear(year), age, department: deptName });
                  }
                }
              }
            }
            newHistory.sort((a, b) => a.year - b.year);
            newEmpData.history = newHistory;
          } else if (targetEmp && targetEmp.history) {
            newEmpData.history = targetEmp.history;
          } else {
            newEmpData.history = [];
          }

          if (targetEmp) {
            updates.push({ ...targetEmp, ...newEmpData });
          } else {
            adds.push({ 
              ...newEmpData,
              id: genId('new-emp'), 
              orderCurrent: Date.now()+i, 
              orderNext: Date.now()+i, 
              isNew: true 
            });
          }
        }
      }
      
      if (adds.length > 0 || updates.length > 0) {
        setImportData({ additions: adds, updates: updates, depts: nDepts }); 
      } else {
        setAlertMessage('読み込める職員が見つかりません。');
      }
    } catch(err) { 
      setAlertMessage('読み込みエラー: ' + err.message); 
    } finally { 
      target.value = ''; 
    }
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

  const inputCls = "w-full h-full border-none bg-transparent outline-none focus:ring-1 focus:ring-inset focus:ring-[#0F828C] px-2 py-1.5 text-[11px] placeholder:text-slate-400";
  
  const Th = ({ label, sortKey, className }) => (
    <th 
      onClick={() => { 
        let dir = 'desc'; 
        if (sortConfig.key === sortKey && sortConfig.direction === 'desc') dir = 'asc'; 
        setSortConfig({ key: sortKey, direction: dir }); 
      }} 
      className={cx(className, "cursor-pointer hover:brightness-95 transition-all select-none group/th relative")} 
      title={`「${label}」で並び替える`}
    >
      <div className="flex items-center gap-1">
        {label}
        <span className={cx("text-[10px]", sortConfig.key === sortKey ? "opacity-100 text-[#0F828C]" : "opacity-0 group-hover/th:opacity-30")}>
          {sortConfig.key === sortKey ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '▼'}
        </span>
      </div>
    </th>
  );

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-4 max-w-[98vw] w-full shadow-xl border-t-4 border-[#0F828C] max-h-[98vh] flex flex-col relative overflow-hidden animate-in zoom-in-95">
        
        {/* エラーメッセージ */}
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
        
        {/* CSVインポート確認 */}
        {importData && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center z-[300] backdrop-blur-sm">
            <div className="bg-white p-6 rounded-lg shadow-xl border-t-4 border-[#0F828C] max-w-sm w-full">
              <div className="flex items-center gap-2 mb-4 text-[#0F828C]">
                <FolderOpen className="w-6 h-6" />
                <h4 className="font-bold text-lg">CSV読込確認</h4>
              </div>
              <p className="text-sm mb-6 leading-relaxed">
                {importData.updates.length > 0 && <span>既存の職員 <strong>{importData.updates.length}</strong> 名を更新します。<br/></span>}
                {importData.additions.length > 0 && <span>新しい職員 <strong>{importData.additions.length}</strong> 名を追加します。<br/></span>}
                よろしいですか？
              </p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setImportData(null)} className="px-4 py-2 border rounded font-bold" title="キャンセルして閉じる">キャンセル</button>
                <button 
                  onClick={() => { 
                    setLocalDepts(importData.depts); 
                    setLocalEmps(prev => {
                      const updMap = new Map(importData.updates.map(u => [u.id, u]));
                      const next = prev.map(e => updMap.has(e.id) ? updMap.get(e.id) : e);
                      return [...importData.additions, ...next];
                    });
                    setImportData(null); 
                  }} 
                  className="px-4 py-2 bg-[#0F828C] text-white rounded font-bold" 
                  title="読み込んだデータを反映する"
                >
                  反映する
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* 削除確認 */}
        {confirmDeleteOpen && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center z-[300] backdrop-blur-sm">
            <div className="bg-white p-6 rounded-lg shadow-xl border-t-4 border-rose-500 max-w-sm w-full">
              <div className="flex items-center gap-2 mb-4 text-rose-600">
                <AlertCircle className="w-6 h-6" />
                <h4 className="font-bold text-lg">削除の確認</h4>
              </div>
              <p className="text-sm mb-6">
                選択した {selectedIds.size} 名を削除しますか？<br/>
                <span className="text-xs text-slate-500">（保存するまで確定しません）</span>
              </p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setConfirmDeleteOpen(false)} className="px-4 py-2 border rounded font-bold" title="キャンセルして閉じる">キャンセル</button>
                <button 
                  onClick={() => { 
                    setDeletedIds(prev => new Set([...prev, ...selectedIds])); 
                    setLocalEmps(prev => prev.filter(e => !selectedIds.has(e.id))); 
                    setSelectedIds(new Set()); 
                    setConfirmDeleteOpen(false); 
                  }} 
                  className="px-4 py-2 bg-rose-500 text-white rounded font-bold" 
                  title="選択した職員を完全に削除する"
                >
                  削除する
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ヘッダーツールバー */}
        <div className="flex justify-between items-center mb-3 border-b pb-2 shrink-0">
          <div className="flex items-center gap-2">
            <List className="w-5 h-5 text-[#0F828C]" />
            <h3 className="text-base font-bold">職員一括編集</h3>
            <button 
              onClick={() => { 
                setLocalEmps(prev => [{ 
                  id: `new-emp-${Date.now()}`, 
                  employeeNumber: '', name: '', birthDate: '', education: '', hireDate: '', note: '', 
                  currentDeptId: 'unassigned', currentPostId: null, currentGroupId: null, currentGroupPostId: null, 
                  currentTitle: '', currentGrade: '', currentYears: 0, currentSkillsStr: '', currentEmploymentType: '', currentExclude: '', 
                  departmentId: 'unassigned', postId: null, groupId: null, groupPostId: null, 
                  nextTitle: '', nextGrade: '', nextYears: 1, nextSkillsStr: '', nextEmploymentType: '', nextExclude: '', 
                  orderCurrent: Date.now(), orderNext: Date.now(), isNew: true 
                }, ...prev]); 
              }} 
              className="ml-4 px-3 py-1 bg-sky-100 text-sky-700 rounded text-xs font-bold" 
              title="一覧の一番上に新しい職員の行を追加します"
            >
              職員追加
            </button>
            <label className="ml-2 px-3 py-1 bg-amber-100 text-amber-700 rounded text-xs font-bold cursor-pointer" title="CSVファイルから職員データをまとめて追加します">
              CSV読込<input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
            </label>
            <button 
              onClick={handleExportCSV} 
              className="ml-2 px-3 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-bold flex items-center gap-1 border border-indigo-200 hover:bg-indigo-200 transition-colors" 
              title="現在の編集内容をCSV形式で保存します"
            >
              <DownloadCloud className="w-3.5 h-3.5" />CSV保存
            </button>
            <button 
              onClick={handleDownloadTemplate} 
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
        
        {/* テーブルエリア */}
        <div className="overflow-auto flex-1 border border-slate-300 rounded shadow-inner">
          <table className="w-full text-[11px] whitespace-nowrap min-w-max border-collapse">
            <thead className="bg-slate-100 sticky top-0 z-20">
              <tr>
                <th className="px-2 py-1 border-b border-slate-300 bg-slate-200 sticky left-0 z-40 w-8 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"></th>
                <th className="px-2 py-1 border-b border-r-2 border-slate-300 bg-slate-200 sticky left-8 z-30 min-w-[8rem] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)] text-center text-slate-800">氏名</th>
                <th colSpan="9" className="px-2 py-1 border-b border-r text-center bg-slate-200 text-slate-700">基本情報</th>
                <th colSpan="7" className="px-2 py-1 border-b border-r text-center bg-slate-100 text-slate-700">今年度</th>
                <th colSpan="7" className="px-2 py-1 border-b border-r text-center bg-blue-100/50 text-[#065084]">来年度</th>
                <th colSpan="10" className="px-2 py-1 border-b text-center bg-fuchsia-100/50 text-fuchsia-900">昇進年度 (西暦(和暦))</th>
                {historyYears.length > 0 && <th colSpan={historyYears.length} className="px-2 py-1 border-b border-l text-center bg-emerald-100/50 text-emerald-900">履歴</th>}
              </tr>
              <tr>
                <th className="px-2 py-1 border-b border-slate-300 bg-slate-200 sticky left-0 z-40 text-center shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]" title="すべて選択/解除">
                  <input 
                    type="checkbox" 
                    checked={sortedEmps.length > 0 && selectedIds.size === sortedEmps.length} 
                    onChange={(e) => { 
                      if (e.target.checked) setSelectedIds(new Set(sortedEmps.map(emp => emp.id))); 
                      else setSelectedIds(new Set()); 
                    }} 
                    className="cursor-pointer" 
                  />
                </th>
                <Th label="氏名" sortKey="name" className="px-2 py-1 border-b border-r-2 border-slate-300 bg-slate-200 sticky left-8 z-30 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)] text-left" />
                <Th label="フリガナ" sortKey="furigana" className="border-r" />
                <Th label="職員番号" sortKey="employeeNumber" className="border-r" />
                <Th label="性別" sortKey="gender" className="border-r" />
                <Th label="生年月日" sortKey="birthDate" className="border-r" />
                <Th label="最終学歴" sortKey="education" className="border-r" />
                <Th label="採用年月日" sortKey="hireDate" className="border-r" />
                <Th label="特記事項" sortKey="note" className="border-r" />
                <Th label="配属希望" sortKey="desiredAssignment" className="border-r" />
                <Th label="特殊事情" sortKey="specialCircumstances" className="border-r" />
                <Th label="配置先" sortKey="currentDeptId" className="bg-slate-100 border-r" />
                <Th label="職名" sortKey="currentTitle" className="bg-slate-100 border-r" />
                <Th label="級" sortKey="currentGrade" className="bg-slate-100 border-r" />
                <Th label="年数" sortKey="currentYears" className="bg-slate-100 border-r" />
                <Th label="詳細" sortKey="currentSkillsStr" className="bg-slate-100 border-r" />
                <Th label="備考" sortKey="currentEmploymentType" className="bg-slate-100 border-r" />
                <Th label="他カウント除外" sortKey="currentExclude" className="bg-slate-100 border-r" />
                <Th label="配置先" sortKey="departmentId" className="bg-blue-50/50 border-r" />
                <Th label="職名" sortKey="nextTitle" className="bg-blue-50/50 border-r" />
                <Th label="級" sortKey="nextGrade" className="bg-blue-50/50 border-r" />
                <Th label="年数" sortKey="nextYears" className="bg-blue-50/50 border-r" />
                <Th label="詳細" sortKey="nextSkillsStr" className="bg-blue-50/50 border-r" />
                <Th label="備考" sortKey="nextEmploymentType" className="bg-blue-50/50 border-r" />
                <Th label="他カウント除外" sortKey="nextExclude" className="bg-blue-50/50 border-r" />

                <Th label="採用" sortKey="hireDate" className="bg-fuchsia-50/50 border-l border-r w-[56px] min-w-[56px] whitespace-normal leading-tight" />
                <Th label="係長級(主査)" sortKey="promoYearChief" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="補佐級I(主任)" sortKey="promoYearAssistant1" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="補佐級II(班長)" sortKey="promoYearAssistant2" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="補佐級III" sortKey="promoYearAssistant3" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="課長級" sortKey="promoYearSecHead" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="所属長級" sortKey="promoYearDivHead" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="次長級" sortKey="promoYearDeputyHead" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="部長級" sortKey="promoYearDeptHead" className="bg-fuchsia-50/50 border-r w-[80px] min-w-[80px] whitespace-normal leading-tight" />
                <Th label="来年度" sortKey="" className="bg-fuchsia-50/50 border-r w-[56px] min-w-[56px] whitespace-normal leading-tight" />
                {historyYears.length > 0 && historyYears.map(year => (
                  <Th key={`hist-h-${year}`} label={getEraFormattedYear(year)} sortKey={`hist_${year}`} className="bg-emerald-50/50 border-l w-14 min-w-[56px] text-[10px]" />
                ))}

              </tr>
            </thead>
            <tbody>
              {sortedEmps.map((emp, empIdx) => {
                const isS = selectedIds.has(emp.id);
                const handleChange = (id, key, val) => setLocalEmps(prev => prev.map(e => {
                  if (e.id !== id) return e;
                  const updated = { ...e, [key]: val };
                  if (['currentGrade', 'nextGrade', 'currentYears', 'currentSkillsStr'].includes(key)) {
                    const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
                    updated.nextYears = nextYears;
                    updated.nextSkillsStr = nextSkills.join('、');
                  }
                  return updated;
                }));
                const handleHistoryChange = (id, year, val) => {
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
                };



  const getDiff = (emp, currentKey) => {
                  const pKeys = ['hireDate', 'promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];
                  const currentIdx = pKeys.indexOf(currentKey);
                  if (currentIdx <= 0) return null;
                  
                  const getYearFromStr = (str) => {
                    if (!str) return NaN;
                    return parseInt(String(str).split('-')[0], 10);
                  };

                  const currentY = getYearFromStr(emp[currentKey]);
                  if (isNaN(currentY)) return null;
                  
                  let prevY = NaN;
                  for (let i = currentIdx - 1; i >= 0; i--) {
                    const y = getYearFromStr(emp[pKeys[i]]);
                    if (!isNaN(y)) { prevY = y; break; }
                  }
                  
                  if (!isNaN(prevY)) {
                    const diff = currentY - prevY;
                    return diff >= 0 ? diff : 0;
                  }
                  return null;
                };

                const renderPromoCell = (emp, key, isFirst = false) => {
                  const diff = getDiff(emp, key);
                  return (
                    <td key={key} className={cx("bg-fuchsia-50/30 p-0.5 align-middle", isFirst ? "border-l" : "")}>
                      <div className="flex flex-col items-center justify-center gap-0 overflow-hidden">
                        {diff !== null && (
                          <div className="flex flex-row items-center text-[10px] font-bold text-emerald-600 bg-emerald-50 px-0.5 rounded-sm border border-emerald-100 shadow-sm shrink-0 leading-none whitespace-nowrap mb-0.5">
                            {diff + 1}年目<ChevronRight className="w-2.5 h-2.5 text-emerald-500" />
                          </div>
                        )}
                        <input type="text" placeholder="YYYY-MM-DD" value={emp[key]||''} onChange={e => handleChange(emp.id, key, e.target.value)} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) handleChange(emp.id, key, p); }} className={cx(inputCls, 'text-center !px-0.5 !w-[105px] shrink-0')} />
                        {emp[key] && <span className="text-[9px] text-slate-500 font-bold tracking-tighter shrink-0 select-none">({getEraSuffix(String(emp[key]).split('-')[0])})</span>}
                      </div>
                    </td>
                  );
                };
                
                const renderFinalDiffCell = (emp) => {
                  const pKeys = ['hireDate', 'promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];
                  let prevY = NaN;
                  for (let i = pKeys.length - 1; i >= 0; i--) {
                    const y = pKeys[i] === 'hireDate' ? (emp.hireDate ? parseInt(String(emp.hireDate).substring(0,4)) : NaN) : parseInt(emp[pKeys[i]] || 'NaN');
                    if (!isNaN(y)) { prevY = y; break; }
                  }
                  const diff = (!isNaN(prevY)) ? targetYear - prevY + 1 : null;
                  return (
                    <td className="bg-fuchsia-50/30 p-0.5 align-middle border-r">
                      <div className="flex flex-row items-center justify-start gap-0.5 h-full min-h-[26px] overflow-hidden">
                        {diff !== null && (
                          <div className="flex flex-row items-center text-[10px] font-bold text-blue-600 bg-blue-50 px-1 rounded-sm border border-blue-200 shadow-sm shrink-0 leading-none whitespace-nowrap">
                            <ChevronRight className="w-2.5 h-2.5 text-blue-500" />{diff >= 0 ? diff : 0}年目
                          </div>
                        )}
                        {diff === null && <ChevronRight className="w-2.5 h-2.5 text-slate-300 shrink-0" />}
                      </div>
                    </td>
                  );
                };

                return (
                  <tr key={emp.id} className={cx("border-b h-8 transition-colors group", isS ? "bg-emerald-50" : emp.isNew ? "bg-sky-50" : "bg-white hover:bg-slate-50")}>
                    <td className={cx("sticky left-0 z-20 text-center border-r border-slate-300 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]", isS ? "bg-emerald-50" : emp.isNew ? "bg-sky-50" : "bg-white group-hover:bg-slate-50")} title="選択する">
                      <input 
                        type="checkbox" 
                        checked={isS} 
                        onChange={(e) => { 
                          const n = new Set(selectedIds); 
                          if (e.target.checked) n.add(emp.id); 
                          else n.delete(emp.id); 
                          setSelectedIds(n); 
                        }} 
                        className="cursor-pointer" 
                      />
                    </td>
                    <td className={cx("sticky left-8 z-10 border-r-2 border-slate-300 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]", isS ? "bg-emerald-50" : emp.isNew ? "bg-sky-50" : "bg-white group-hover:bg-slate-50")}>
                      <input type="text" value={emp.name||''} onChange={e => handleChange(emp.id,'name',e.target.value)} className={cx(inputCls, "font-bold text-slate-800")} />
                    </td>
                    <td><input type="text" value={emp.furigana||''} onChange={e => handleChange(emp.id,'furigana',e.target.value)} className={cx(inputCls, 'text-left px-1')} /></td>
                    <td><input type="text" value={emp.employeeNumber||''} onChange={e => handleChange(emp.id,'employeeNumber',e.target.value)} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td>
                      <select value={emp.gender||''} onChange={e => handleChange(emp.id,'gender',e.target.value)} className={cx(inputCls, 'text-center px-1')}>
                        <option value=""></option>
                        <option value="男">男</option>
                        <option value="女">女</option>
                      </select>
                    </td>
                    <td><input type="text" placeholder="YYYY-MM-DD" value={emp.birthDate||''} onChange={e => handleChange(emp.id,'birthDate',e.target.value)} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) handleChange(emp.id, 'birthDate', p); }} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td><input type="text" value={emp.education||''} onChange={e => handleChange(emp.id,'education',e.target.value)} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td><input type="text" placeholder="YYYY-MM-DD" value={emp.hireDate||''} onChange={e => handleChange(emp.id,'hireDate',e.target.value)} onBlur={e => { const p = parsePromoDate(e.target.value); if(p) handleChange(emp.id, 'hireDate', p); }} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="border-r relative group/input">
                      <input type="text" value={emp.note||''} onChange={e => handleChange(emp.id,'note',e.target.value)} className={cx(inputCls, 'text-center px-1')} />
                      {emp.note && (
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-max max-w-[200px] bg-slate-800 text-white text-[11px] p-2 rounded shadow-lg opacity-0 group-hover/input:opacity-100 pointer-events-none transition-opacity z-[100] whitespace-pre-wrap break-words">
                          {emp.note}
                          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                        </div>
                      )}
                    </td>
                    <td className="border-r relative group/input">
                      <input type="text" value={emp.desiredAssignment||''} onChange={e => handleChange(emp.id,'desiredAssignment',e.target.value)} className={cx(inputCls, 'text-center px-1')} />
                      {emp.desiredAssignment && (
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-max max-w-[200px] bg-slate-800 text-white text-[11px] p-2 rounded shadow-lg opacity-0 group-hover/input:opacity-100 pointer-events-none transition-opacity z-[100] whitespace-pre-wrap break-words">
                          {emp.desiredAssignment}
                          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                        </div>
                      )}
                    </td>
                    <td className="border-r relative group/input">
                      <input type="text" value={emp.specialCircumstances||''} onChange={e => handleChange(emp.id,'specialCircumstances',e.target.value)} className={cx(inputCls, 'text-center px-1')} />
                      {emp.specialCircumstances && (
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-max max-w-[200px] bg-slate-800 text-white text-[11px] p-2 rounded shadow-lg opacity-0 group-hover/input:opacity-100 pointer-events-none transition-opacity z-[100] whitespace-pre-wrap break-words">
                          {emp.specialCircumstances}
                          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                        </div>
                      )}
                    </td>
                    <td className="bg-slate-50/30 p-1">
                      <PlacementSelector 
                        className="h-[26px] gap-1" 
                        deptId={emp.currentDeptId} postId={emp.currentPostId} groupId={emp.currentGroupId} groupPostId={emp.currentGroupPostId} 
                        departments={localDepts} isNext={false} 
                        onChange={v => setLocalEmps(prev => prev.map(e => {
                          if (e.id !== emp.id) return e;
                          const updated = { ...e, currentDeptId: v.deptId, currentPostId: v.postId, currentGroupId: v.groupId, currentGroupPostId: v.groupPostId };
                          const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
                          return { ...updated, nextYears, nextSkillsStr: nextSkills.join('、') };
                        }))} 
                      />
                    </td>
                    <td className="bg-slate-50/30"><input type="text" value={emp.currentTitle||''} onChange={e => handleChange(emp.id,'currentTitle',e.target.value)} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="bg-slate-50/30">
                      <select value={emp.currentGrade||''} onChange={e => handleChange(emp.id,'currentGrade',e.target.value)} className={cx(inputCls, 'text-center px-1')}>
                        {GRADE_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="bg-slate-50/30"><div className="text-center px-1 text-slate-600 font-medium text-xs">{getEmpCurrentYears(emp, targetYear - 1, false)}</div></td>
                    <td className="bg-slate-50/30"><input type="text" value={emp.currentSkillsStr||''} onChange={e => handleChange(emp.id,'currentSkillsStr',e.target.value)} placeholder="派1+治1、1+1など" className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="bg-slate-50/30">
                      <RemarkCellInput 
                        value={emp.currentEmploymentType||''} 
                        onChange={v => handleChange(emp.id,'currentEmploymentType', v)} 
                        placeholder="臨任No.1など" 
                        className={cx(inputCls, 'text-center px-1')} 
                        listId="remark-list-bulk"
                      />
                    </td>
                    <td className="bg-slate-50/30 border-r"><input type="text" list="exclude-list-bulk" value={emp.currentExclude||''} onChange={e => handleChange(emp.id,'currentExclude',e.target.value)} placeholder="事務職など" className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="bg-blue-50/30 p-1">
                      <PlacementSelector 
                        className="h-[26px] gap-1" 
                        deptId={emp.departmentId} postId={emp.postId} groupId={emp.groupId} groupPostId={emp.groupPostId} 
                        departments={localDepts} isNext={true} 
                        onChange={v => setLocalEmps(prev => prev.map(e => {
                          if (e.id !== emp.id) return e;
                          const updated = { ...e, departmentId: v.deptId, postId: v.postId, groupId: v.groupId, groupPostId: v.groupPostId };
                          const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
                          return { ...updated, nextYears, nextSkillsStr: nextSkills.join('、') };
                        }))} 
                      />
                    </td>
                    <td className="bg-blue-50/30"><input type="text" value={emp.nextTitle||''} onChange={e => handleChange(emp.id,'nextTitle',e.target.value)} className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="bg-blue-50/30">
                      <select value={emp.nextGrade||''} onChange={e => handleChange(emp.id,'nextGrade',e.target.value)} className={cx(inputCls, 'text-center px-1')}>
                        {GRADE_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="bg-blue-50/30"><div className="text-center px-1 text-slate-600 font-medium text-xs">{getEmpCurrentYears(emp, targetYear, true)}</div></td>
                    <td className="bg-blue-50/30"><input type="text" value={emp.nextSkillsStr||''} onChange={e => handleChange(emp.id,'nextSkillsStr',e.target.value)} placeholder="派1+治1、1+1など" className={cx(inputCls, 'text-center px-1')} /></td>
                    <td className="bg-blue-50/30">
                      <RemarkCellInput 
                        value={emp.nextEmploymentType||''} 
                        onChange={v => handleChange(emp.id,'nextEmploymentType', v)} 
                        placeholder="臨任No.1など" 
                        className={cx(inputCls, 'text-center px-1')} 
                        listId="remark-list-bulk"
                      />
                    </td>
                    <td className="bg-blue-50/30"><input type="text" list="exclude-list-bulk" value={emp.nextExclude||''} onChange={e => handleChange(emp.id,'nextExclude',e.target.value)} placeholder="事務職など" className={cx(inputCls, 'text-center px-1')} /></td>

                    <td className="bg-fuchsia-50/30 p-1 align-middle border-l border-r">
                      <div className="flex items-center justify-center h-full min-h-[26px] text-slate-700 text-xs">
                        {emp.hireDate ? String(emp.hireDate).substring(0,4) : ''}
                      </div>
                    </td>
                    {renderPromoCell(emp, 'promoYearChief', false)}
                    {renderPromoCell(emp, 'promoYearAssistant1')}
                    {renderPromoCell(emp, 'promoYearAssistant2')}
                    {renderPromoCell(emp, 'promoYearAssistant3')}
                    {renderPromoCell(emp, 'promoYearSecHead')}
                    {renderPromoCell(emp, 'promoYearDivHead')}
                    {renderPromoCell(emp, 'promoYearDeputyHead')}
                    {renderPromoCell(emp, 'promoYearDeptHead')}
                    {renderFinalDiffCell(emp)}
                    {historyYears.length > 0 && historyYears.map((year, yIdx) => {
                      let histStr = '';
                      if (year === targetYear) {
                          const nDept = localDepts.find(d => d.id === emp.departmentId);
                          if (nDept && nDept.id !== 'unassigned' && nDept.id !== 'retired') {
                              histStr = nDept.name;
                              if (emp.postId) {
                                const p = (nDept.posts || []).find(p => p.id === emp.postId);
                                if (p) histStr += '（' + p.name + '）';
                              } else if (emp.groupId) {
                                const g = (nDept.groups || []).find(g => g.id === emp.groupId);
                                if (g) {
                                  histStr += ' ' + g.name;
                                  if (emp.groupPostId) {
                                    const gp = (g.posts || []).find(p => p.id === emp.groupPostId);
                                    if (gp) histStr += '（' + gp.name + '）';
                                  }
                                }
                              }
                          }
                      } else {
                          const hist = (emp.history || []).find(h => Number(h.year) === Number(year));
                          histStr = hist ? hist.department : '';
                      }
                      
                      const isBottom = empIdx >= sortedEmps.length - 2;
                      const isRight = yIdx >= historyYears.length - 2;
                      return (
                        <td key={`hist-d-${year}`} className="bg-emerald-50/30 border-l p-1 min-w-[60px] w-[60px] relative group/hist">
                          {year === targetYear ? (
                             <input type="text" value={histStr} readOnly className={inputCls + " bg-transparent border-transparent text-slate-600 text-center cursor-default"} title="" />
                          ) : (
                             <input type="text" value={histStr} onChange={(e) => handleHistoryChange(emp.id, year, e.target.value)} className={inputCls + " focus:bg-white focus:ring-1 text-center"} title="" />
                          )}
                          {histStr && (
                            <div className={cx(
                                "absolute hidden group-hover/hist:block z-[999] bg-slate-800 text-white text-[11px] rounded py-1 px-2 whitespace-nowrap shadow-xl pointer-events-none",
                                isBottom ? "bottom-full mb-1" : "top-full mt-1",
                                isRight ? "right-0" : "left-1/2 -translate-x-1/2"
                            )}>
                              {histStr}
                              <div className={cx(
                                "absolute border-4 border-transparent",
                                isBottom ? "top-full border-t-slate-800" : "bottom-full border-b-slate-800",
                                isRight ? "right-4" : "left-1/2 -translate-x-1/2"
                              )}></div>
                            </div>
                          )}
                        </td>
                      );
                    })}

                  </tr>
                );
              })}
            </tbody>
          </table>
          <datalist id="exclude-list-bulk">
            {["事務職", "技術職", "短時間"].map(o => <option key={o} value={o} />)}
          </datalist>
          <datalist id="remark-list-bulk">
            {REMARK_CANDIDATES.map(o => <option key={o} value={o} />)}
          </datalist>
        </div>
        
        {/* フッター */}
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
        
      </div>
    </div>
  );
};





export const FileOpenModal = ({ isOpen, onClose, onLoadFile, onLoadData, onListSnapshots, onDeleteSnapshot }) => {
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen && onListSnapshots) {
      setLoading(true);
      onListSnapshots().then(data => {
        setSnapshots(data || []);
        setLoading(false);
      }).catch(err => {
        console.error(err);
        setLoading(false);
      });
    }
  }, [isOpen, onListSnapshots]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[200] p-4 backdrop-blur-sm animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-lg shadow-xl border-t-4 border-[#0F828C] flex flex-col max-h-[80vh] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4 flex items-center gap-2">
          <FolderOpen className="w-5 h-5 text-[#0F828C]" />
          ファイルを開く
        </h3>
        
        <div className="flex-1 overflow-y-auto mb-4 pr-2">
          <h4 className="font-bold text-sm text-slate-700 mb-2">ブラウザに保存されたデータ</h4>
          {loading ? (
            <div className="text-sm text-slate-500 py-4 text-center">読み込み中...</div>
          ) : snapshots.length === 0 ? (
            <div className="text-sm text-slate-500 py-4 text-center bg-slate-50 rounded border border-slate-200">
              保存されたデータはありません
            </div>
          ) : (
            <div className="space-y-2">
              {snapshots.map(snap => (
                <div key={snap.id} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg shadow-sm hover:border-[#0F828C] transition-colors group">
                  <div className="flex flex-col flex-1 min-w-0 mr-4 cursor-pointer" onClick={() => { onLoadData(snap.data, snap.name); onClose(); }}>
                    <div className="font-bold text-sm text-slate-800 truncate">{snap.name}</div>
                    <div className="text-xs text-slate-500">{new Date(snap.timestamp).toLocaleString()}</div>
                  </div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm("このデータを削除してもよろしいですか？")) {
                        onDeleteSnapshot(snap.id).then(() => {
                          setSnapshots(prev => prev.filter(s => s.id !== snap.id));
                        });
                      }
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                    title="削除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
          <div>
            <input 
              type="file" 
              accept=".json" 
              className="hidden" 
              ref={fileInputRef}
              onChange={(e) => { onLoadFile(e); onClose(); }} 
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded transition-colors flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              端末からファイルを選択...
            </button>
          </div>
          <button 
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-sm rounded transition-colors"
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
};
