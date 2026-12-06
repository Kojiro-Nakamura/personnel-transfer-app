import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { UserPlus, X, ArrowUp, ArrowDown } from 'lucide-react';
import { useApp } from '../../contexts/AppContext.jsx';
import { cx, getGradeLevel, getPlacementName, calculateAge } from '../../utils/helpers.js';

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
