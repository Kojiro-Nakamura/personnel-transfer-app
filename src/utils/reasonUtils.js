import { isTempRemark } from './helpers.js';

const SHORT_TIME_RE = /定年前|再任短|再短|時短|短時間/;

// Helper to categorize employee per fiscal year
const isIncludedInCounts = (emp, isNext) => {
  if (!emp || emp.isArchived) return false;

  // その他（他カウント除外）を除外
  const excludeVal = String((isNext ? emp.nextExclude : emp.currentExclude) || '').trim();
  if (excludeVal !== '') return false;

  // 臨時任用を除外
  const remark = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '').trim();
  const name = String(emp.name || '').trim();
  if (isTempRemark(remark) || /^臨任/.test(name)) return false;

  // 再任用(短)・定年前再任用時短を除外
  if (SHORT_TIME_RE.test(remark)) return false;

  // 旧データ互換フォールバック（今年度・来年度の備考がいずれも空で特記事項のみに記載された場合）
  if (!String(emp.currentEmploymentType || '').trim() && !String(emp.nextEmploymentType || '').trim()) {
    const note = String(emp.note || '');
    if (note.includes('時短') || note.includes('再短') || note.includes('臨任') || note.includes('臨時') || note.includes('育休代替')) {
      return false;
    }
  }

  return true; // Include regular, 役職定年, 再フル, 新採, etc.
};

const aggregateReasons = (reasonsArray) => {
  const counts = {};
  reasonsArray.forEach(r => {
    counts[r] = (counts[r] || 0) + 1;
  });
  return Object.entries(counts).map(([r, count]) => r + ' ' + count + '名').join('、');
};

export const generateReasonStats = (departments, employees, notes) => {
  notes = notes || [];
  const deptStats = {};
  const regularDepts = (departments || []).filter(
    d => d && d.type === 'regular' && !(d.name || '').includes('退職')
  );
  
  // Initialize departments
  regularDepts.forEach(d => {
    deptStats[d.id] = { id: d.id, name: d.name, currCount: 0, nextCount: 0, incReasons: [], decReasons: [] };
  });
  
  (employees || []).forEach(emp => {
    if (!emp || emp.isArchived) return;
    const cDept = emp.currentDeptId;
    const nDept = emp.departmentId;
    const currIncluded = isIncludedInCounts(emp, false);
    const nextIncluded = isIncludedInCounts(emp, true);
    
    // Determine counts
    if (currIncluded && cDept && cDept !== 'unassigned' && cDept !== 'retired' && deptStats[cDept]) {
      deptStats[cDept].currCount++;
    }
    if (nextIncluded && nDept && nDept !== 'unassigned' && nDept !== 'retired' && deptStats[nDept]) {
      deptStats[nDept].nextCount++;
    }

    // Determine movements using included departments consistently
    const effectiveCurrDept = currIncluded ? cDept : null;
    const effectiveNextDept = nextIncluded ? nDept : null;
    if (effectiveCurrDept !== effectiveNextDept) {
      const isRetiring = !effectiveNextDept || effectiveNextDept === 'retired';
      const isNewHire = !effectiveCurrDept || effectiveCurrDept === 'unassigned';
      
      // Leaving old department
      if (effectiveCurrDept && effectiveCurrDept !== 'unassigned' && effectiveCurrDept !== 'retired' && deptStats[effectiveCurrDept]) {
        let reason = '';
        if (isRetiring) {
          reason = '退職';
        } else if (effectiveNextDept && deptStats[effectiveNextDept]) {
          reason = deptStats[effectiveNextDept].name + 'への異動';
        } else {
          reason = '他への異動';
        }
        deptStats[effectiveCurrDept].decReasons.push(reason);
      }
      
      // Entering new department
      if (effectiveNextDept && effectiveNextDept !== 'unassigned' && effectiveNextDept !== 'retired' && deptStats[effectiveNextDept]) {
        let reason = '';
        if (isNewHire) {
          reason = '新規採用';
        } else if (effectiveCurrDept && deptStats[effectiveCurrDept]) {
          reason = deptStats[effectiveCurrDept].name + 'からの異動';
        } else {
          reason = '他からの異動';
        }
        deptStats[effectiveNextDept].incReasons.push(reason);
      }
    }
  });

  const results = [];
  regularDepts.forEach(d => {
    const stats = deptStats[d.id];
    if (stats.currCount > 0 || stats.nextCount > 0) {
      const diff = stats.nextCount - stats.currCount;
      const incStr = aggregateReasons(stats.incReasons);
      const decStr = aggregateReasons(stats.decReasons);
      
      let reasonText = [];
      if (incStr) reasonText.push('【増要素】' + incStr);
      if (decStr) reasonText.push('【減要素】' + decStr);
      
      const dNote = notes.find(n => n.targetId === 'dept-' + d.id);
      if (dNote && dNote.text) {
         reasonText.push('(参考) ' + dNote.text);
      }

      results.push({
        id: d.id,
        deptName: d.name,
        currCount: stats.currCount,
        nextCount: stats.nextCount,
        diff: diff,
        reasonText: ''
      });
    }
  });
  
  return results;
};
