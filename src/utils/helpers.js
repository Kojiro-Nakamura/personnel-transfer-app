import { GRADE_LEVELS, GRADE_TO_PROMO_KEY } from '../constants/config.js';
export const cx = (...classes) => classes.filter(Boolean).join(' ');
export const getGradeLevel = (grade) => GRADE_LEVELS[grade] || 1;

export const isPromotedGrade = (currGrade, nextGrade) => {
  const nextLvl = getGradeLevel(nextGrade);
  const currLvl = getGradeLevel(currGrade);
  return nextLvl > currLvl && nextLvl > 0;
};

export const getPromotedBgClass = (grade) => {
  switch (grade) {
    case "部長級": return "bg-purple-300";
    case "次長級": return "bg-red-400";
    case "所属長級": return "bg-orange-300";
    case "課長級": return "bg-yellow-300";
    case "補佐級III(補佐兼班長)": return "bg-sky-300";
    case "補佐級II(班長)": return "bg-emerald-300";
    case "補佐級I(主任)": return "bg-pink-300";
    case "係長級(主査)": return "bg-slate-300";
    case "一般": return "bg-indigo-200";
    default: return "";
  }
};

export const getPromotedBorderClass = (grade) => {
  switch (grade) {
    case "部長級": return "border-purple-400";
    case "次長級": return "border-red-400";
    case "所属長級": return "border-orange-400";
    case "課長級": return "border-yellow-400";
    case "補佐級III(補佐兼班長)": return "border-sky-400";
    case "補佐級II(班長)": return "border-emerald-400";
    case "補佐級I(主任)": return "border-pink-400";
    case "係長級(主査)": return "border-slate-400";
    case "一般": return "border-indigo-300";
    default: return "border-slate-300";
  }
};

export const getPromotedBgColorCode = (grade) => {
  switch (grade) {
    case "部長級": return "#d8b4fe";
    case "次長級": return "#f87171";
    case "所属長級": return "#fdba74";
    case "課長級": return "#fde047";
    case "補佐級III(補佐兼班長)": return "#7dd3fc";
    case "補佐級II(班長)": return "#6ee7b7";
    case "補佐級I(主任)": return "#f9a8d4";
    case "係長級(主査)": return "#cbd5e1";
    case "一般": return "#c7d2fe";
    default: return "";
  }
};

export const getRemarkBgClass = (remark) => {
  if (!remark) return '';
  const str = String(remark);
  if (str.includes('休職')) return 'bg-rose-300';
  if (str.includes('定年前再任短時') || str.includes('定年前') || str.includes('再任短') || str.includes('再短')) return 'bg-violet-300';
  if (str.includes('役職定年')) return 'bg-amber-300';
  if (str.includes('再任用') || str.includes('再フル')) return 'bg-orange-300';
  if (str.includes('育代')) return 'bg-fuchsia-300';
  if (str.includes('臨任') || str.includes('臨時')) return 'bg-slate-300';
  if (str.includes('新採')) return 'bg-cyan-300';
  return '';
};

export const calculateAge = (birthDate, targetYear) => { 
  if (!birthDate || isNaN(targetYear)) return ''; 
  const date = new Date(birthDate); 
  let age = targetYear - date.getFullYear(); 
  if (date.getMonth() + 1 > 4 || (date.getMonth() + 1 === 4 && date.getDate() > 1)) {
    age--; 
  }
  return age; 
};

export const parseJapaneseDate = (str) => {
  if (!str) return '';
  str = String(str).trim();
  // Remove any trailing text after a space (e.g. " R6 56歳")
  str = str.split(/[\s　]/)[0];
  // 全角英数字・記号を半角に変換
  str = str.replace(/[！-～]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0));

  // Try standard YYYY-MM-DD or YYYY/MM/DD or YYYY年MM月DD日
  const adMatch = str.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/);
  if (adMatch) {
    const [, y, m, d] = adMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Try Japanese Era matching: e.g. S60.1.1, S60/01/01, S60-1-1, 昭和60年1月1日
  const eraMatch = str.match(/^(M|T|S|H|R|明治|大正|昭和|平成|令和)(\d+|元)[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/i);
  if (eraMatch) {
    let [, era, yearStr, monthStr, dayStr] = eraMatch;
    let year = yearStr === '元' ? 1 : parseInt(yearStr, 10);
    
    if (era === '明治' || era.toUpperCase() === 'M') year += 1867;
    else if (era === '大正' || era.toUpperCase() === 'T') year += 1911;
    else if (era === '昭和' || era.toUpperCase() === 'S') year += 1925;
    else if (era === '平成' || era.toUpperCase() === 'H') year += 1988;
    else if (era === '令和' || era.toUpperCase() === 'R') year += 2018;
    
    return `${year}-${monthStr.padStart(2, '0')}-${dayStr.padStart(2, '0')}`;
  }

  // Try standard Date parsing as fallback
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return str;
};

export const parsePromoDate = (str) => {
  if (!str) return '';
  str = String(str).trim();
  // 全角英数字・記号を半角に変換、また末尾のゴミを削除
  str = str.replace(/[！-～]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0));
  str = str.split(/[\s　(]/)[0];
  
  if (/^\d{4}$/.test(str) || /^\d{4}年$/.test(str)) {
    const y = parseInt(str, 10);
    return `${y}-04-01`;
  }
  const eraMatch = str.match(/^(M|T|S|H|R|明治|大正|昭和|平成|令和)(\d+|元)年?$/i);
  if (eraMatch) {
    let [, era, yearStr] = eraMatch;
    let year = yearStr === '元' ? 1 : parseInt(yearStr, 10);
    if (era === '明治' || era.toUpperCase() === 'M') year += 1867;
    else if (era === '大正' || era.toUpperCase() === 'T') year += 1911;
    else if (era === '昭和' || era.toUpperCase() === 'S') year += 1925;
    else if (era === '平成' || era.toUpperCase() === 'H') year += 1988;
    else if (era === '令和' || era.toUpperCase() === 'R') year += 2018;
    return `${year}-04-01`;
  }
  return parseJapaneseDate(str);
};

export const parseCSVRow = (str) => {
  const result = []; 
  let current = ''; 
  let inQuotes = false;
  const cleanStr = str.replace(/[\r\n]+$/, '');
  
  for (let i = 0; i < cleanStr.length; i++) {
    const char = cleanStr[i];
    if (char === '"') {
      if (inQuotes && cleanStr[i + 1] === '"') { 
        current += '"'; 
        i++; 
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) { 
      result.push(current.trim()); 
      current = ''; 
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
};

export const getPairs = (curr = [], next = []) => {
  const length = Math.max(curr.length, next.length, 1);
  return Array.from({ length }).map((_, i) => [curr[i], next[i], i]);
};

export const isTempRemark = (remark) => {
  const r = String(remark || '');
  return r.includes('臨任') || r.includes('臨時');
};

export const getCounts = (emps, isNext) => {
  return emps.reduce((acc, emp) => {
    if (!emp) return acc;
    const excludeVal = isNext ? emp.nextExclude : emp.currentExclude;
    const isExcluded = !!(excludeVal && excludeVal.trim() !== '');
    if (isExcluded) {
      acc.other++;
    } else {
      acc.main++;
      // 臨任は合計（他カウント除外を除く）の内数として数える
      if (isTempRemark(isNext ? emp.nextEmploymentType : emp.currentEmploymentType)) {
        acc.temp++;
      }
    }
    return acc;
  }, { main: 0, other: 0, temp: 0 });
};

export const formatCountText = ({ main, other }) => {
  return other > 0 ? `${main}人（その他${other}人）` : `${main}人`;
};

// 「16うち臨2+他1→15うち臨2+他0」形式
// ・先頭の数 = 他カウント除外を除いた人数
// ・うち臨 = 先頭の数のうち備考に臨任/臨時がある人
// ・+他 = 他カウント除外の人（先頭の数には含まない）
// ・両年度とも0人の項目は省略（両方とも0なら「16→15」）
export const formatCountTransition = (cCounts, nCounts, withYearLabels = false) => {
  const showTemp = (cCounts.temp || 0) > 0 || (nCounts.temp || 0) > 0;
  const showOther = (cCounts.other || 0) > 0 || (nCounts.other || 0) > 0;
  const fmt = (c) => {
    let s = `${c.main || 0}`;
    if (showTemp) s += `うち臨${c.temp || 0}`;
    if (showOther) s += `+他${c.other || 0}`;
    return s;
  };
  if (withYearLabels) {
    return `今年度：${fmt(cCounts)}　→　来年度：${fmt(nCounts)}`;
  }
  return `${fmt(cCounts)}→${fmt(nCounts)}`;
};

const GRADE_SHORT_LABELS = {
  "部長級": "部",
  "次長級": "次",
  "所属長級": "所",
  "課長級": "課",
  "補佐級III(補佐兼班長)": "Ⅲ",
  "補佐級II(班長)": "Ⅱ",
  "補佐級I(主任)": "Ⅰ",
  "係長級(主査)": "係",
  "一般": "一般",
};

export const generateGradeSummary = (emps, isNext) => {
  const counts = {};
  let total = 0;
  let excludeCount = 0;

  const remarkCounts = {
    "臨任": 0,
    "役職定年": 0,
    "再任用": 0,
    "定年前再任時短": 0,
    "新採": 0,
    "育代": 0,
    "休職中": 0,
  };
  
  emps.forEach(emp => {
    const deptId = isNext ? emp.departmentId : emp.currentDeptId;
    if (deptId === 'unassigned' || deptId === 'retired') return;
    
    // 備考項目の集計
    const r = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '').trim();
    if (r) {
      if (r.includes('臨任') || r.includes('臨時')) {
        remarkCounts["臨任"]++;
      } else if (r.includes('役職定年')) {
        remarkCounts["役職定年"]++;
      } else if (r.includes('定年前再任短') || r.includes('定年前') || r.includes('再任短') || r.includes('再短') || (r.includes('短時間') && r.includes('再任'))) {
        remarkCounts["定年前再任時短"]++;
      } else if (r.includes('再任用') || r.includes('再フル')) {
        remarkCounts["再任用"]++;
      } else if (r.includes('新採')) {
        remarkCounts["新採"]++;
      } else if (r.includes('育代')) {
        remarkCounts["育代"]++;
      } else if (r.includes('休職')) {
        remarkCounts["休職中"]++;
      }
    }

    const excludeVal = isNext ? emp.nextExclude : emp.currentExclude;
    if (excludeVal && excludeVal.trim() !== '') {
      excludeCount++;
      return;
    }

    const grade = (isNext ? emp.nextGrade : emp.currentGrade) || '一般';
    counts[grade] = (counts[grade] || 0) + 1;
    total++;
  });

  const sumOf = (grades) => grades.reduce((s, g) => s + (counts[g] || 0), 0);
  const upperSubtotal = sumOf(["部長級", "次長級", "所属長級", "課長級"]);
  const leaderSubtotal = upperSubtotal + sumOf(["補佐級III(補佐兼班長)", "補佐級II(班長)"]);

  // 例：「次4 所7 課14 (課以上25) Ⅲ9 Ⅱ11 (班長以上45) Ⅰ49 係14 一般71 合計179(他1)」
  const summaryParts = [];
  const order = ["部長級", "次長級", "所属長級", "課長級", "補佐級III(補佐兼班長)", "補佐級II(班長)", "補佐級I(主任)", "係長級(主査)", "一般"];
  order.forEach(grade => {
    const label = GRADE_SHORT_LABELS[grade];
    if (grade === "課長級") {
      if (counts[grade] || upperSubtotal > 0) {
        summaryParts.push(`${label}${counts[grade] || 0}`);
        summaryParts.push(`(課以上${upperSubtotal})`);
      }
    } else if (grade === "補佐級II(班長)") {
      if (counts[grade]) summaryParts.push(`${label}${counts[grade]}`);
      if (leaderSubtotal > 0) summaryParts.push(`(班長以上${leaderSubtotal})`);
    } else {
      if (counts[grade]) summaryParts.push(`${label}${counts[grade]}`);
    }
  });
  Object.keys(counts).forEach(k => {
    if (!order.includes(k)) summaryParts.push(`${k}${counts[k]}`);
  });

  summaryParts.push(`合計${total}`);
  let res = summaryParts.join(' ');
  if (excludeCount > 0) {
    res += `(他${excludeCount})`;
  }

  const remarkSummary = `【臨任${remarkCounts["臨任"]} 役職定年${remarkCounts["役職定年"]} 再任用${remarkCounts["再任用"]} 定年前再任時短${remarkCounts["定年前再任時短"]} 新採${remarkCounts["新採"]} 育代${remarkCounts["育代"]} 休職中${remarkCounts["休職中"]}】`;
  res += ` ${remarkSummary}`;

  return res;
};

export const computePlanSummaryStats = (employees = []) => {
  const curr = { total: 0, excludeCount: 0 };
  const next = { total: 0, excludeCount: 0 };

  (employees || []).forEach(emp => {
    if (!emp || emp.isArchived) return;

    const cDept = emp.currentDeptId;
    if (cDept && cDept !== 'unassigned' && cDept !== 'retired') {
      const cEx = emp.currentExclude;
      if (cEx && String(cEx).trim() !== '') curr.excludeCount++;
      else curr.total++;
    }

    const nDept = emp.departmentId;
    if (nDept && nDept !== 'unassigned' && nDept !== 'retired') {
      const nEx = emp.nextExclude;
      if (nEx && String(nEx).trim() !== '') next.excludeCount++;
      else next.total++;
    }
  });

  const diff = next.total - curr.total;
  const diffText = diff > 0 ? `+${diff}` : String(diff);
  const currCountLabel = `${curr.total}名${curr.excludeCount > 0 ? `(他${curr.excludeCount})` : ''}`;
  const nextCountLabel = `${next.total}名${next.excludeCount > 0 ? `(他${next.excludeCount})` : ''} (${diffText})`;

  return {
    curr,
    next,
    diff,
    diffText,
    currCountLabel,
    nextCountLabel
  };
};

export const filterDirects = (list, filterLevel, isNext) => {
  if (filterLevel === 0) return list;
  return list.filter(emp => {
    const grade = isNext ? emp.nextGrade : emp.currentGrade;
    return getGradeLevel(grade) >= filterLevel;
  });
};

export const calcNextSkills = (skills, years, isSameSlot, isSameDepartment) => { 
  if (!isSameDepartment) {
    return ['1'];
  }
  if (!isSameSlot) { 
    const joined = (skills || []).join('、'); 
    return joined ? [`${joined}+1`] : (years > 0 ? [`${years}+1`] : ['1']); 
  } 
  
  const detailStr = (skills || []).join('、'); 
  if (!detailStr) return []; 
  
  if (detailStr.includes('+')) { 
    const parts = detailStr.split('+'); 
    const lastNum = parseInt(parts[parts.length - 1], 10); 
    if (!isNaN(lastNum)) { 
      parts[parts.length - 1] = (lastNum + 1).toString(); 
      return [parts.join('+')]; 
    } 
  } else { 
    const numMatch = detailStr.match(/(\d+)(?!.*\d)/); 
    if (numMatch) { 
      const numStr = numMatch[1]; 
      const replaceIndex = detailStr.lastIndexOf(numStr); 
      const incremented = (parseInt(numStr, 10) + 1).toString();
      return [detailStr.substring(0, replaceIndex) + incremented + detailStr.substring(replaceIndex + numStr.length)]; 
    } 
  } 
  return [detailStr]; 
};

export const recalcNextYearsAndSkills = (emp) => {
  const dId = emp.departmentId;
  if (!dId || dId === 'unassigned' || dId === 'retired') {
    return { nextYears: 1, nextSkills: [] };
  }

  const isPromoted = isPromotedGrade(emp.currentGrade, emp.nextGrade);
  const isSameDept = Boolean(
    emp.currentDeptId &&
    emp.currentDeptId !== 'unassigned' &&
    emp.currentDeptId !== 'retired' &&
    emp.currentDeptId === dId
  );
  const isSamePost = Boolean(
    isSameDept &&
    (emp.currentPostId || null) === (emp.postId || null) &&
    (emp.currentGroupId || null) === (emp.groupId || null) &&
    (emp.currentGroupPostId || null) === (emp.groupPostId || null)
  );

  const currentYearsNum = Number(emp.currentYears) || 0;
  const nextYears = isSameDept ? currentYearsNum + 1 : 1;

  const currentSkillsArr = (emp.currentSkillsStr !== undefined)
    ? String(emp.currentSkillsStr || '').split(/[,、]/).map(s => s.trim()).filter(Boolean)
    : (Array.isArray(emp.currentSkills) ? emp.currentSkills : []);

  let nextSkills = [];
  if (isPromoted) {
    if (isSamePost) {
      // Pattern E: same post, promoted -> keep history
      nextSkills = [...currentSkillsArr];
    } else if (isSameDept) {
      // Pattern D: same dept, different post, promoted
      nextSkills = calcNextSkills(currentSkillsArr, currentYearsNum, false, true);
    } else {
      // Pattern A: different dept, promoted
      nextSkills = ['1'];
    }
  } else {
    if (!isSameDept) {
      // Pattern A: different dept
      nextSkills = ['1'];
    } else if (!isSamePost) {
      // Pattern B: same dept, different post
      nextSkills = calcNextSkills(currentSkillsArr, currentYearsNum, false, true);
    } else {
      // Pattern C: same dept, same post
      nextSkills = calcNextSkills(currentSkillsArr, currentYearsNum, true, true);
    }
  }

  return { nextYears, nextSkills };
};

export const calcOrder = (array, index, position, key) => { 
  if (array.length === 0) return 1000; 
  if (index === -1) return (array[array.length - 1][key] || 0) + 1000; 
  
  let prevOrder = position === 'before' 
    ? (index > 0 ? (array[index - 1][key] || 0) : ((array[0][key] || 0) - 1000)) 
    : (array[index][key] || 0); 
    
  let nextOrder = position === 'before' 
    ? (array[index][key] || 0) 
    : (index < array.length - 1 ? (array[index + 1][key] || 0) : ((array[array.length - 1][key] || 0) + 1000)); 
    
  return (prevOrder + nextOrder) / 2; 
};

export const clearPlacement = (emp, targetId, type) => { 
  let updated = { ...emp }; 
  if (type === 'dept') { 
    if (emp.currentDeptId === targetId) { 
      updated.currentDeptId = 'unassigned'; updated.currentPostId = null; 
      updated.currentGroupId = null; updated.currentGroupPostId = null; 
    } 
    if (emp.departmentId === targetId) { 
      updated.departmentId = 'unassigned'; updated.postId = null; 
      updated.groupId = null; updated.groupPostId = null; 
    } 
  } else if (type === 'post') { 
    if (emp.currentPostId === targetId) updated.currentPostId = null; 
    if (emp.postId === targetId) updated.postId = null; 
  } else if (type === 'group') { 
    if (emp.currentGroupId === targetId) { 
      updated.currentGroupId = null; updated.currentGroupPostId = null; 
    } 
    if (emp.groupId === targetId) { 
      updated.groupId = null; updated.groupPostId = null; 
    } 
  } else if (type === 'groupPost') { 
    if (emp.currentGroupPostId === targetId) updated.currentGroupPostId = null; 
    if (emp.groupPostId === targetId) updated.groupPostId = null; 
  } 
  const { nextYears, nextSkills } = recalcNextYearsAndSkills(updated);
  updated.nextYears = nextYears;
  updated.nextSkills = nextSkills;
  return updated; 
};

export const createMoveProps = (emp, index, length, isSource, mutations) => ({
  onMoveUp: emp && index > 0 ? () => mutations.moveEmployee(emp.id, isSource, 'up') : undefined,
  onMoveDown: emp && index < length - 1 ? () => mutations.moveEmployee(emp.id, isSource, 'down') : undefined
});

export const downloadFile = (content, mimeType, filename) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

export const sanitizeCsvCell = (value) => {
  const str = String(value ?? '');
  const needsNeutralize =
    /^[=@\t\r]/.test(str) ||
    (/^[+-]/.test(str) && str.length > 1 && !/^[+-]\d+(\.\d+)?$/.test(str));
  const safeStr = needsNeutralize ? `'${str}` : str;
  return `"${safeStr.replace(/"/g, '""')}"`;
};

export const getMaxGroupLevel = (group, gm) => {
  let maxLevel = 0;
  const checkCurrent = (emp) => {
    if (!emp) return;
    maxLevel = Math.max(maxLevel, emp.currentGrade ? getGradeLevel(emp.currentGrade) : 0);
  };
  const checkNext = (emp) => {
    if (!emp) return;
    maxLevel = Math.max(maxLevel, emp.nextGrade ? getGradeLevel(emp.nextGrade) : 0);
  };
  group.posts?.forEach(post => {
    const gpd = gm.posts[post.id];
    if (!gpd) return;
    gpd.current.forEach(checkCurrent);
    gpd.next.forEach(checkNext);
  });
  gm.direct?.current?.forEach(checkCurrent);
  gm.direct?.next?.forEach(checkNext);
  return maxLevel;
};

export const getMaxDeptLevel = (dept, dm) => {
  let maxLevel = 0;
  const checkCurrent = (emp) => {
    if (!emp) return;
    maxLevel = Math.max(maxLevel, emp.currentGrade ? getGradeLevel(emp.currentGrade) : 0);
  };
  const checkNext = (emp) => {
    if (!emp) return;
    maxLevel = Math.max(maxLevel, emp.nextGrade ? getGradeLevel(emp.nextGrade) : 0);
  };
  dept.posts?.forEach(post => {
    const pd = dm.posts[post.id];
    if (!pd) return;
    pd.current.forEach(checkCurrent);
    pd.next.forEach(checkNext);
  });
  dept.groups?.forEach(group => {
    const gm = dm.groups[group.id];
    maxLevel = Math.max(maxLevel, getMaxGroupLevel(group, gm));
  });
  dm.direct?.current?.forEach(checkCurrent);
  dm.direct?.next?.forEach(checkNext);
  return maxLevel;
};

export const isGroupVisible = (group, gm, filterLevel) => {
  if (filterLevel === 0) return true;
  let hasVisible = false;

  const checkCurrent = (emp) => {
    if (!emp) return;
    if ((emp.currentGrade ? getGradeLevel(emp.currentGrade) : 0) >= filterLevel) hasVisible = true;
  };
  const checkNext = (emp) => {
    if (!emp) return;
    if ((emp.nextGrade ? getGradeLevel(emp.nextGrade) : 0) >= filterLevel) hasVisible = true;
  };

  group.posts?.forEach(post => {
    const gpd = gm.posts[post.id];
    if (!gpd) return;
    gpd.current.forEach(checkCurrent);
    gpd.next.forEach(checkNext);
  });
  
  if (hasVisible) return true;

  gm.direct?.current?.forEach(checkCurrent);
  gm.direct?.next?.forEach(checkNext);

  return hasVisible;
};

export const isDeptVisible = (dept, dm, filterLevel) => {
  if (filterLevel === 0) return true;
  let hasVisible = false;

  const checkCurrent = (emp) => {
    if (!emp) return;
    if ((emp.currentGrade ? getGradeLevel(emp.currentGrade) : 0) >= filterLevel) hasVisible = true;
  };
  const checkNext = (emp) => {
    if (!emp) return;
    if ((emp.nextGrade ? getGradeLevel(emp.nextGrade) : 0) >= filterLevel) hasVisible = true;
  };

  dept.posts?.forEach(post => {
    const pd = dm.posts[post.id];
    if (!pd) return;
    pd.current.forEach(checkCurrent);
    pd.next.forEach(checkNext);
  });

  if (hasVisible) return true;

  dept.groups?.forEach(group => {
    const gm = dm.groups[group.id];
    if (isGroupVisible(group, gm, filterLevel)) {
      hasVisible = true;
    }
  });

  if (hasVisible) return true;

  dm.direct?.current?.forEach(checkCurrent);
  dm.direct?.next?.forEach(checkNext);

  return hasVisible;
};

export const buildDeptMap = (departments, employees) => {
  const unNext = { unassigned: [], retired: [] };
  const unCurr = { unassigned: [], retired: [] };
  const map = {};
  
  departments.forEach(d => {
    if (d.type !== 'regular') return;
    map[d.id] = { direct: { current: [], next: [] }, posts: {}, groups: {} };
    
    (d.posts || []).forEach(p => {
      map[d.id].posts[p.id] = { current: [], next: [] };
    });
    
    (d.groups || []).forEach(g => {
      map[d.id].groups[g.id] = { direct: { current: [], next: [] }, posts: {} };
      (g.posts || []).forEach(gp => {
        map[d.id].groups[g.id].posts[gp.id] = { current: [], next: [] };
      });
    });
  });
  
  employees.forEach(e => {
    const assignToMap = (emp, dId, pId, gId, gpId, isSrc, tMap) => {
      if (dId === 'unassigned') {
        tMap.unassigned.push(emp);
      } else if (dId === 'retired') {
        tMap.retired.push(emp);
      } else if (map[dId]) {
        const t = isSrc ? 'current' : 'next';
        if (pId && map[dId].posts[pId]) {
          map[dId].posts[pId][t].push(emp);
        } else if (gId && map[dId].groups[gId]) {
          const g = map[dId].groups[gId];
          if (gpId && g.posts[gpId]) {
            g.posts[gpId][t].push(emp);
          } else {
            g.direct[t].push(emp);
          }
        } else {
          map[dId].direct[t].push(emp);
        }
      }
    };
    
    assignToMap(e, e.currentDeptId, e.currentPostId, e.currentGroupId, e.currentGroupPostId, true, unCurr);
    assignToMap(e, e.departmentId, e.postId, e.groupId, e.groupPostId, false, unNext);
  });
  
  const srt = (arr, k) => arr.sort((a, b) => (a[k] || 0) - (b[k] || 0));
  
  Object.values(map).forEach(d => {
    srt(d.direct.current, 'orderCurrent');
    srt(d.direct.next, 'orderNext');
    Object.values(d.posts).forEach(p => {
      srt(p.current, 'orderCurrent');
      srt(p.next, 'orderNext');
    });
    Object.values(d.groups).forEach(g => {
      srt(g.direct.current, 'orderCurrent');
      srt(g.direct.next, 'orderNext');
      Object.values(g.posts).forEach(gp => {
        srt(gp.current, 'orderCurrent');
        srt(gp.next, 'orderNext');
      });
    });
  });
  
  srt(unCurr.unassigned, 'orderCurrent');
  srt(unNext.unassigned, 'orderNext');
  srt(unCurr.retired, 'orderCurrent');
  srt(unNext.retired, 'orderNext');
  
  return { deptMap: map, nextMap: unNext, currMap: unCurr };
};

export const traverseOrgTree = (departments, deptMap, currMap, nextMap, filterLevel, callback) => {
  departments.filter(dept => dept.type === 'regular').forEach(dept => {
    const dm = deptMap[dept.id];
    
    if (filterLevel > 0 && !isDeptVisible(dept, dm, filterLevel)) {
      return;
    }

    dept.posts.forEach(post => { 
      const pd = dm.posts[post.id]; 
      const maxRows = Math.max(pd.current.length, pd.next.length, 1);
      for (let i = 0; i < maxRows; i++) {
        callback(dept, null, post.name, pd.current[i], pd.next[i], 'post', i, post); 
      }
    });

    dept.groups.forEach(group => { 
      const gm = dm.groups[group.id]; 
      
      if (filterLevel > 0 && !isGroupVisible(group, gm, filterLevel)) {
        return;
      }

      group.posts.forEach(post => { 
        const gpd = gm.posts[post.id]; 
        const maxRows = Math.max(gpd.current.length, gpd.next.length, 1);
        for (let i = 0; i < maxRows; i++) {
          callback(dept, group, post.name, gpd.current[i], gpd.next[i], 'groupPost', i, post); 
        }
      }); 
      
      const currDirects = filterDirects(gm.direct.current, filterLevel, false);
      const nextDirects = filterDirects(gm.direct.next, filterLevel, true);
      const maxDirectRows = Math.max(currDirects.length, nextDirects.length, 1);
      for (let i = 0; i < maxDirectRows; i++) { 
        if (currDirects[i] || nextDirects[i]) {
          callback(dept, group, '班員', currDirects[i], nextDirects[i], 'direct', i, null); 
        }
      }
    });

    const currDeptDirects = filterDirects(dm.direct.current, filterLevel, false);
    const nextDeptDirects = filterDirects(dm.direct.next, filterLevel, true);
    const maxDeptDirectRows = Math.max(currDeptDirects.length, nextDeptDirects.length, 1);
    for (let i = 0; i < maxDeptDirectRows; i++) { 
      if (currDeptDirects[i] || nextDeptDirects[i]) {
        callback(dept, null, '', currDeptDirects[i], nextDeptDirects[i], 'deptDirect', i, null); 
      }
    }
  });

  const currUnassigned = filterDirects(currMap.unassigned, filterLevel, false);
  const nextUnassigned = filterDirects(nextMap.unassigned, filterLevel, true);
  for (let i = 0; i < Math.max(currUnassigned.length, nextUnassigned.length, 1); i++) { 
    if (currUnassigned[i] || nextUnassigned[i]) {
      callback({name: '【未配置】'}, null, '', currUnassigned[i], nextUnassigned[i], 'system', i, null); 
    }
  }

  const currRetired = filterDirects(currMap.retired, filterLevel, false);
  const nextRetired = filterDirects(nextMap.retired, filterLevel, true);
  for (let i = 0; i < Math.max(currRetired.length, nextRetired.length, 1); i++) { 
    if (currRetired[i] || nextRetired[i]) {
      callback({name: '【退職】'}, null, '', currRetired[i], nextRetired[i], 'system', i, null); 
    }
  }
};

export const getPlacementName = (deptId, postId, groupId, groupPostId, depts) => {
  const dept = depts.find(d => d.id === deptId);
  if (!dept) return '';
  let str = dept.name;
  if (postId) {
    const p = dept.posts?.find(x => x.id === postId);
    if (p) str += ` / ${p.name}`;
  } else if (groupId) {
    const g = dept.groups?.find(x => x.id === groupId);
    if (g) {
      str += ` / ${g.name}`;
      if (groupPostId) {
        const gp = g.posts?.find(x => x.id === groupPostId);
        if (gp) str += ` / ${gp.name}`;
      } else {
        str += ' / 班員';
      }
    }
  } else {
    str += ' / 課直属';
  }
  return str;
};

export const getEraFormattedYear = (year) => {
  if (year >= 2019) return `${year}(R${year - 2018})`;
  if (year >= 1989) return `${year}(H${year - 1988})`;
  if (year >= 1926) return `${year}(S${year - 1925})`;
  if (year >= 1912) return `${year}(T${year - 1911})`;
  return `${year}`;
};

export const extractYearFromHeader = (str) => {
  if (!str) return null;
  const adMatch = str.match(/(\d{4})/);
  if (adMatch) return parseInt(adMatch[1], 10);
  
  const eraMatch = str.match(/(M|T|S|H|R|明治|大正|昭和|平成|令和)(\d+|元)/i);
  if (eraMatch) {
    let [, era, yearStr] = eraMatch;
    let year = yearStr === '元' ? 1 : parseInt(yearStr, 10);
    
    if (era === '明治' || era.toUpperCase() === 'M') year += 1867;
    else if (era === '大正' || era.toUpperCase() === 'T') year += 1911;
    else if (era === '昭和' || era.toUpperCase() === 'S') year += 1925;
    else if (era === '平成' || era.toUpperCase() === 'H') year += 1988;
    else if (era === '令和' || era.toUpperCase() === 'R') year += 2018;
    return year;
  }
  
  return null;
};

export const getEraSuffix = (year) => {
  if (!year) return '';
  const y = parseInt(year, 10);
  if (isNaN(y)) return '';
  if (y >= 2019) return `R${y - 2018}`;
  if (y >= 1989) return `H${y - 1988}`;
  if (y >= 1926) return `S${y - 1925}`;
  if (y >= 1912) return `T${y - 1911}`;
  return '';
};

export const calculateServiceYears = (promoDateStr, targetYearOrDate, isOrdinal = false) => {
  if (!promoDateStr || !targetYearOrDate) return '';
  const cleanPromoStr = parsePromoDate(promoDateStr);

  const promoDate = new Date(cleanPromoStr);
  if (isNaN(promoDate.getTime())) return '';
  
  let targetDate;
  if (typeof targetYearOrDate === 'string' && targetYearOrDate.includes('-')) {
    targetDate = new Date(targetYearOrDate);
  } else {
    targetDate = new Date(Number(targetYearOrDate), 3, 1);
  }
  
  if (isNaN(targetDate.getTime())) return '';

  const diffTime = targetDate - promoDate;
  if (diffTime <= 0) return '1'; 
  
  const msPerYear = 1000 * 60 * 60 * 24 * 365.25;
  const yearsPassed = diffTime / msPerYear;
  
  const finalYears = isOrdinal ? yearsPassed + 1 : yearsPassed;
  const formatted = finalYears.toFixed(2);
  return parseFloat(formatted).toString();
};

export const getFiscalYear = (dateStr) => {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-');
  if (parts.length < 2) {
    const y = parseInt(parts[0], 10);
    return isNaN(y) ? null : y;
  }
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(y) || isNaN(m)) return null;
  if (m <= 3) return y - 1;
  return y;
};

export const getEraSuffixForDate = (dateStr) => {
  const fYear = getFiscalYear(dateStr);
  return fYear ? getEraSuffix(fYear) : '';
};

export const formatServiceYearsText = (yearsStr) => {
  if (yearsStr === null || yearsStr === undefined || yearsStr === '') return '';
  return `${yearsStr}年目`;
};

export const formatDateForDisplay = (dateStr) => {
  if (!dateStr) return '';
  const str = String(dateStr);
  const parts = str.split('-');
  const y = parts[0];
  const era = getEraSuffix(y);
  
  if (parts.length >= 3) {
    if (parts[1] === '04' && parts[2] === '01') {
      return `${y}(${era})`;
    }
    return `${str}(${era})`;
  }
  return `${str}(${era})`;
};

export const formatPromoDateWithEra = (promoDateStr, targetYear) => {
  if (!promoDateStr) return '';
  let normalizedStr = String(promoDateStr).trim();
  if (/^\d{4}$/.test(normalizedStr) || /^\d{4}年度?$/.test(normalizedStr)) {
    normalizedStr = normalizedStr.replace(/\D/g, '') + '-04-01';
  }
  const date = new Date(normalizedStr);
  if (isNaN(date.getTime())) return normalizedStr;
  
  const dateStr = formatDateForDisplay(normalizedStr);
  
  if (targetYear) {
    const serviceYears = calculateServiceYears(promoDateStr, targetYear);
    if (serviceYears) {
      return `${formatServiceYearsText(serviceYears)}> ${dateStr}`;
    }
  }
  return dateStr;
};

export const getEmpCurrentYears = (emp, targetYear, isNext = false) => {
  if (!emp) return '';
  return isNext ? (emp.nextYears || '') : (emp.currentYears || '');
};

export const getEmpTitleYears = (emp) => {
  if (!emp) return '';
  const rawSkills = emp.currentSkillsStr !== undefined
    ? String(emp.currentSkillsStr || '')
    : (Array.isArray(emp.currentSkills) ? emp.currentSkills.join('+') : String(emp.currentSkills || ''));
  const normalized = rawSkills
    .replace(/[０-９]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0))
    .replace(/＋/g, '+')
    .trim();
  if (normalized) {
    const matches = normalized.match(/\d+(?:\.\d+)?/g);
    if (matches && matches.length > 0) {
      const val = Number(matches[matches.length - 1]);
      if (!isNaN(val) && val > 0) return val;
    }
  }
  return emp.currentYears || '';
};

export const getFormattedNameWithPrefix = (emp, isNext = false) => {
  if (!emp) return '';
  const note = emp.note || '';
  
  if (note.includes('再任用')) {
    if (note.includes('時短')) return `再短 ${emp.name}`;
    if (!isNext) return emp.name; // 今年度の再フルは表示しない
    return `再フル\n${emp.name}`; // 来年度の再フルは改行する
  }
  if (note.includes('臨任')) return `臨任 ${emp.name}`;
  if (isNext && (!emp.currentTitle || emp.currentDeptId === 'unassigned' || !emp.currentDeptId)) {
    return `新採 ${emp.name}`;
  }
  return emp.name;
};

export const getFormattedNameForPlan = (emp, _isNext = false) => {
  if (!emp) return '';
  return emp.name;
};

export const getMidYearPromoRemark = (emp) => {
  if (!emp || !emp.currentGrade) return '';
  const promoKey = GRADE_TO_PROMO_KEY[emp.currentGrade];
  if (!promoKey) return '';
  const promoDate = emp[promoKey];
  if (!promoDate) return '';
  
  const parts = promoDate.split('-');
  const py = parseInt(parts[0], 10);
  const pm = parseInt(parts[1], 10) || 4;
  const pd = parseInt(parts[2], 10) || 1;
  if (!py || isNaN(py)) return '';
  
  if (pm !== 4 || pd !== 1) {
    const eraStr = getEraSuffix(py);
    const dateStr = `${eraStr}.${pm}.${pd}`;
    let action = '昇任';
    if (emp.currentGrade.includes('補佐級II') || emp.currentGrade.includes('補佐級III') || emp.currentGrade.includes('主任') || emp.currentGrade.includes('主査')) {
      action = '昇格';
    }
    let displayGrade = emp.currentGrade.replace(/\(.*\)/, '');
    if (emp.currentGrade.includes('補佐級II') || emp.currentGrade.includes('補佐級III')) displayGrade = '班長級';
    
    return `${displayGrade}への${action}${dateStr}`;
  }
  return '';
};

export const isAssistant3Grade = (grade) => {
  const g = String(grade || '').trim();
  return g === '補佐級III(補佐兼班長)' || g.includes('補佐級III') || g.includes('補佐級Ⅲ');
};

export const isAssistant2Grade = (grade) => {
  const g = String(grade || '').trim();
  return g === '補佐級II(班長)' || ((g.includes('補佐級II') || g.includes('補佐級Ⅱ')) && !isAssistant3Grade(g));
};

export const buildHonchoDeptIdSet = (departments = []) => {
  const regularDepts = (departments || []).filter(
    d => d && d.id !== 'unassigned' && d.id !== 'retired' && d.type !== 'pool'
  );
  const boundaryIdx = regularDepts.findIndex(d => {
    const name = String(d.name || '');
    const nextName = String(d.nextName || '');
    return name.includes('林業試験場') || nextName.includes('林業試験場');
  });
  if (boundaryIdx <= 0) return new Set();
  return new Set(regularDepts.slice(0, boundaryIdx).map(d => d.id));
};

const calculateYearsFromPromoDate = (promoDate, targetYear) => {
  const str = String(promoDate || '').trim();
  if (!str) return '';

  const parts = str.split(/[-/.]/);
  const py = parseInt(parts[0], 10);
  const pm = parseInt(parts[1], 10) || 4;
  if (!py || isNaN(py)) return '';

  const months = (targetYear - py) * 12 + (4 - pm);
  if (months <= 0) return 0;

  const years = months / 12;
  return Number.isInteger(years) ? years : parseFloat(years.toFixed(2));
};

export const calculateGradeYears = (emp, targetYear, options = {}) => {
  if (!emp || !emp.currentGrade) return '';
  const { treatAssistant3AsAssistant2 = false } = options;
  const isAssistant3 = isAssistant3Grade(emp.currentGrade);

  if (treatAssistant3AsAssistant2 && isAssistant3) {
    const yearsFromAssistant2 = calculateYearsFromPromoDate(emp.promoYearAssistant2, targetYear);
    if (yearsFromAssistant2 !== '') return yearsFromAssistant2;
    return calculateYearsFromPromoDate(emp.promoYearAssistant3, targetYear);
  }

  const promoKey = GRADE_TO_PROMO_KEY[emp.currentGrade];
  if (!promoKey) return '';
  return calculateYearsFromPromoDate(emp[promoKey], targetYear);
};

export const getPromoRemark = (currentGrade, nextGrade) => {
  if (!currentGrade || !nextGrade || currentGrade === nextGrade) return '';
  const cLevel = GRADE_LEVELS[currentGrade] || 0;
  const nLevel = GRADE_LEVELS[nextGrade] || 0;
  if (nLevel <= cLevel) return '';

  if (currentGrade.includes('課長級') && nextGrade.includes('所属長級')) return '昇格';
  if (currentGrade.includes('補佐級') && (nextGrade.includes('補佐級II') || nextGrade.includes('補佐級III'))) return '昇格';

  if (
    nextGrade.includes('部長級') ||
    nextGrade.includes('次長級') ||
    nextGrade.includes('所属長級') ||
    nextGrade.includes('課長級') ||
    nextGrade.includes('補佐級')
  ) {
    return '昇任';
  }

  return '';
};

export const resolveOfficialTitle = (empTitle, postName) => {
  const t = String(empTitle || '').trim();
  const p = String(postName || '').trim();
  if (!t) return p;
  if (p && p.length > t.length && p.endsWith(t)) return p;
  return t;
};

export const formatOfficialPostParts = (deptName, groupName, title) => {
  const normalizeMismatchedParens = (str) =>
    str
      .replace(/（([^（）()]*)\)/g, '（$1）')
      .replace(/\(([^（）()]*)）/g, '($1)');

  const d = String(deptName || '').trim();
  const g = String(groupName || '').trim();
  let t = normalizeMismatchedParens(String(title || '').trim());

  let effectiveGroup = g;
  if (effectiveGroup) {
    if (effectiveGroup === '本庁') {
      // 「分室」等と区別するためのアプリ管理用ラベルのため省略（例: 検査・技術支援課本庁 → 検査・技術支援課）
      effectiveGroup = '';
    } else if (/[GＧ]$/.test(effectiveGroup)) {
      // 振興局等の班内グループ表記（〜G / 〜Ｇ）は公式所属名に含めない（例: 伊都振興局…林務課森林土木G → 伊都振興局…林務課）
      effectiveGroup = '';
    } else if (d && d.endsWith(effectiveGroup)) {
      effectiveGroup = '';
    } else if (t && t.includes(effectiveGroup)) {
      // 職名に既にグループ名が含まれる場合（例: 緑化推進班 ＋ 課長補佐兼緑化推進班長、
      // 森林管理課 ＋ 主幹（森林管理課副課長…）、特用林産部 ＋ 特用林産部長）は重複除去
      effectiveGroup = '';
    } else if (effectiveGroup.endsWith('班') && t === '班長') {
      t = `${effectiveGroup}長`;
      effectiveGroup = '';
    } else if (effectiveGroup.endsWith('係') && t === '係長') {
      t = `${effectiveGroup}長`;
      effectiveGroup = '';
    } else if (effectiveGroup.endsWith('班') && t === '課長補佐兼班長') {
      t = `課長補佐兼${effectiveGroup}長`;
      effectiveGroup = '';
    }
  }

  let deptPart = d;
  if (effectiveGroup) {
    deptPart = `${d}${effectiveGroup}`;
  } else if (d && t) {
    const buKaMatch = d.match(/^(.+部)([^部]+課)$/);
    if (buKaMatch) {
      if (t === '課長') {
        deptPart = buKaMatch[1];
        t = `${buKaMatch[2]}長`;
      } else if (/^(?:副?部長|総括専門員|専門技術員)(?:[（(\s　]|$)/.test(t)) {
        // 振興局等の「〜部〜課」所属で部直属の職名の場合は末尾の「〜課」を省略
        // 例: 伊都振興局農林水産振興部林務課 ＋ 専門技術員 → 伊都振興局農林水産振興部　専門技術員
        deptPart = buKaMatch[1];
      }
    }
  }

  return { deptPart, titlePart: t };
};

export const formatOfficialPostLabel = (deptName, groupName, title) => {
  const { deptPart, titlePart } = formatOfficialPostParts(deptName, groupName, title);
  return [deptPart, titlePart].filter(Boolean).join('　');
};


export const shouldOmitEmployeeNumber = (emp, isNext = false) => {
  if (!emp) return false;
  const note = emp.note || '';
  if (note.includes('再任用') || note.includes('臨任')) return true;
  if (isNext && (!emp.currentTitle || emp.currentDeptId === 'unassigned' || !emp.currentDeptId)) return true;
  return false;
};


export const sortEmployeeList = (employees, targetYear) => {
  const currentYear = (targetYear || new Date().getFullYear()) - 1;
  const pKeys = ['hireDate', 'promoYearChief', 'promoYearAssistant1', 'promoYearAssistant2', 'promoYearAssistant3', 'promoYearSecHead', 'promoYearDivHead', 'promoYearDeputyHead', 'promoYearDeptHead'];

  const getLatestPromoYear = (emp) => {
    for (let i = pKeys.length - 1; i >= 0; i--) {
      const y = pKeys[i] === 'hireDate'
        ? (emp.hireDate ? parseInt(String(emp.hireDate).substring(0, 4), 10) : NaN)
        : parseInt(emp[pKeys[i]] || 'NaN', 10);
      if (!isNaN(y)) return y;
    }
    return NaN;
  };

  const getCurrentAgeNum = (emp) => {
    if (!emp || !emp.birthDate) return -1;
    const a = calculateAge(emp.birthDate, currentYear);
    return (a !== '' && a !== null && !isNaN(a)) ? Number(a) : -1;
  };

  const getActiveTitleRank = (titleStr) => {
    const t = String(titleStr || '').trim();
    if (t === '副主査' || t === '副主査研究員' || t.includes('副主査')) return 1;
    if (t === '技師' || t === '研究員' || t === '主事') return 2;
    if (t !== '') return 3;
    return 4;
  };

  const getInactiveRemarkRank = (emp) => {
    const r = String(emp.currentEmploymentType || '').trim();
    const n = String(emp.note || '').trim();
    const combined = r + ' ' + n;

    // 1. 役職定年
    if (r.includes('役職定年') || (!r && n.includes('役職定年'))) return 1;
    // 3. 定年前再任用時短（時短・再短・定年前）※「再任用」を含むため先に判定
    if (r.includes('定年前') || r.includes('時短') || r.includes('再短') || r.includes('短時間')) return 3;
    // 2. 再任用（フルタイム等）
    if (r.includes('再任用') || r.includes('再フル')) return 2;
    // 4. 臨任
    if (r.includes('臨任') || r.includes('臨時')) return 4;

    // R8備考が空欄等で特記事項(note)に記載がある場合のフォールバック
    if (combined.includes('定年前') || combined.includes('時短') || combined.includes('再短') || combined.includes('短時間')) return 3;
    if (combined.includes('再任用') || combined.includes('再フル')) return 2;
    if (combined.includes('臨任') || combined.includes('臨時')) return 4;

    return 5;
  };

  const getInactiveTitleRank = (titleStr) => {
    const t = String(titleStr || '').trim();
    if (t === '副主任' || t.includes('副主任')) return 1;
    if (t === '副主査' || t === '副主査研究員' || t === '主査' || t.includes('主査')) return 2;
    if (t === '技師' || t === '主事' || t === '研究員') return 3;
    if (t !== '') return 4;
    return 5;
  };

  const decorated = employees.map((emp) => {
    const age = getCurrentAgeNum(emp);
    const grade = getGradeLevel(emp.currentGrade);
    const isGradeSet = grade >= 3;
    let cat = 1;
    if (!isGradeSet) {
      const r8Remark = String(emp.currentEmploymentType || '');
      const note = String(emp.note || '');
      const hasSpecialRemark = /役職定年|再任用|再フル|再短|定年前|時短|臨任|臨時/.test(r8Remark) || /臨任|臨時/.test(note);
      const isNonRegularOrSenior = (age >= 60) || hasSpecialRemark;
      cat = isNonRegularOrSenior ? 3 : 2;
    }

    return {
      emp,
      cat,
      age,
      grade,
      activeTitleRank: cat === 2 ? getActiveTitleRank(emp.currentTitle) : 0,
      inactiveRemarkRank: cat === 3 ? getInactiveRemarkRank(emp) : 0,
      inactiveTitleRank: cat === 3 ? getInactiveTitleRank(emp.currentTitle) : 0,
      birthDate: emp.birthDate,
      latestPromoYear: getLatestPromoYear(emp)
    };
  });

  decorated.sort((a, b) => {
    if (a.cat !== b.cat) return a.cat - b.cat;

    if (a.cat === 1) {
      // 1. R8級の設定がある人：級の並び順（降順） -> 同じ級内でR8年齢順（降順）
      if (a.grade !== b.grade) return b.grade - a.grade;
      if (a.age !== b.age) return b.age - a.age;
    } else if (a.cat === 2) {
      // 2. 現役職員（級なし・60歳未満・臨任なし）：R8職名（副主査・副主査研究員 -> 技師・研究員） -> R8年齢順（降順）
      if (a.activeTitleRank !== b.activeTitleRank) return a.activeTitleRank - b.activeTitleRank;
      if (a.age !== b.age) return b.age - a.age;
    } else {
      // 3. 60歳以上および臨任等：R8備考（役職定年 -> 再任用 -> 定年前再任用時短 -> 臨任） -> R8年齢順（降順） -> 職名順
      if (a.inactiveRemarkRank !== b.inactiveRemarkRank) return a.inactiveRemarkRank - b.inactiveRemarkRank;
      if (a.age !== b.age) return b.age - a.age;
      if (a.inactiveTitleRank !== b.inactiveTitleRank) return a.inactiveTitleRank - b.inactiveTitleRank;
    }

    // 同年齢の場合：生年月日が早い順（より年長が上）
    if (a.birthDate && b.birthDate && a.birthDate !== b.birthDate) {
      return a.birthDate < b.birthDate ? -1 : 1;
    }

    // さらに同じ場合：昇格・採用年度が早い順
    const yA = a.latestPromoYear;
    const yB = b.latestPromoYear;
    if (!isNaN(yA) && !isNaN(yB) && yA !== yB) return yA - yB;
    else if (!isNaN(yA) && isNaN(yB)) return -1;
    else if (isNaN(yA) && !isNaN(yB)) return 1;

    return 0;
  });

  return decorated.map((item) => item.emp);
};
