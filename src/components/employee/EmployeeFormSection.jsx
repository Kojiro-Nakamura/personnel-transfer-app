import React from 'react';
import { useApp } from '../../contexts/AppContext.jsx';
import { cx, isPromotedGrade, getPromotedBgClass, getRemarkBgClass, recalcNextYearsAndSkills } from '../../utils/helpers.js';
import { GRADE_OPTIONS, GRADE_TO_PROMO_KEY } from '../../constants/config.js';
import { FormInput, FormSelect, PlacementSelector } from '../ui/CommonUI.jsx';
import { RemarkInput } from '../ui/RemarkInput.jsx';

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
      const promoKey = GRADE_TO_PROMO_KEY[v];
      if (promoKey) {
        updates[promoKey] = `${targetYear}-04-01`;
      }
    }
    const nextFd = { ...fd, ...updates };
    const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
    setFd({ ...nextFd, nextYears, nextSkillsStr: nextSkills.join('、') });
  };

  return (
    <div className={cx("p-1.5 rounded border flex flex-col", isCurrent ? "bg-slate-50 border-slate-200" : "bg-blue-50/50 border-blue-200")}>
      <div className="flex justify-between items-center mb-1 border-b pb-0.5">
        <h4 className={cx("font-bold text-xs", isCurrent ? "text-slate-900" : "text-[#02213d]")}>{title}</h4>
        {isCurrent && setEditCurrent && (
          <label className="flex items-center gap-1 text-[11px] cursor-pointer" title="今年度のデータを直接編集する">
            <input type="checkbox" checked={editCurrent} onChange={(e) => setEditCurrent(e.target.checked)} className="cursor-pointer"/>
            <span className={editCurrent ? "text-slate-900 font-bold" : "text-slate-400"}>今年度を編集</span>
          </label>
        )}
      </div>
      <div className="relative flex-1">
        {isCurrent && disabled && <div className="absolute inset-0 z-10 bg-slate-50/50 cursor-not-allowed" />}
        <div className="space-y-1">
          <div className="flex flex-wrap xl:flex-nowrap gap-1 items-end">
            <div className="flex-1 min-w-[240px]">
              <label className={cx("block text-[10px] leading-tight mb-0.5", disabled ? "text-slate-400" : "text-slate-600")}>配置先</label>
              <PlacementSelector className="flex h-[26px] gap-1" disabled={disabled} deptId={fd[pd]} postId={fd[pp]} groupId={fd[pg]} groupPostId={fd[pgp]} departments={departments} isNext={!isCurrent} onChange={v => {
                const nextFd = { ...fd, [pd]: v.deptId, [pp]: v.postId, [pg]: v.groupId, [pgp]: v.groupPostId };
                const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
                setFd({ ...nextFd, nextYears, nextSkillsStr: nextSkills.join('、') });
              }} />
            </div>
            <FormInput compact label="職名" disabled={disabled} value={fd[`${p}Title`]} onChange={v => setFd({...fd, [`${p}Title`]: v})} className="w-[108px] 2xl:w-[132px] shrink-0" />
            <FormSelect compact label="級" disabled={disabled} value={fd[`${p}Grade`]} onChange={handleGradeChange} options={GRADE_OPTIONS} className="w-[148px] 2xl:w-[164px] shrink-0" selectClassName={promoBg} />
          </div>
          <div className="flex flex-wrap xl:flex-nowrap gap-1 items-end">
            <FormInput compact label="年数" type="number" disabled={disabled} value={fd[`${p}Years`]} onChange={v => {
              const nextFd = { ...fd, [`${p}Years`]: v };
              if (isCurrent) {
                const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
                nextFd.nextYears = nextYears;
                nextFd.nextSkillsStr = nextSkills.join('、');
              }
              setFd(nextFd);
            }} className="w-[54px] shrink-0" />
            <FormInput compact label="年数詳細" disabled={disabled} placeholder="派1+治1、1+1など" value={fd[`${p}SkillsStr`]} onChange={v => {
              const nextFd = { ...fd, [`${p}SkillsStr`]: v };
              if (isCurrent) {
                const { nextYears, nextSkills } = recalcNextYearsAndSkills(nextFd);
                nextFd.nextYears = nextYears;
                nextFd.nextSkillsStr = nextSkills.join('、');
              }
              setFd(nextFd);
            }} className="flex-1 min-w-[110px]" />
            <RemarkInput compact label="備考" disabled={disabled} placeholder="臨任No.1、役職定年No.1など" value={fd[`${p}EmploymentType`]} onChange={v => setFd({...fd, [`${p}EmploymentType`]: v})} className="flex-[1.3] min-w-[130px]" inputClassName={getRemarkBgClass(fd[`${p}EmploymentType`])} />
            <RemarkInput compact label="他カウント除外" disabled={disabled} placeholder="事務職など" value={fd[`${p}Exclude`]} onChange={v => setFd({...fd, [`${p}Exclude`]: v})} candidates={["事務職", "技術職", "短時間"]} menuTitle="候補" className="w-[104px] 2xl:w-[116px] shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
};
