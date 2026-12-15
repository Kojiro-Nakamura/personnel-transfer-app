import {
  traverseOrgTree,
  getCounts,
  formatCountTransition,
  calculateAge,
  isPromotedGrade,
  isTempRemark,
  getPromotedBgColorCode,
  generateGradeSummary,
  getMaxDeptLevel,
  getMaxGroupLevel,
  getGradeLevel,
  getEmpCurrentYears,
  getEraFormattedYear,
  getEraSuffix
} from './helpers.js';
import { GRADE_LEVELS, GRADE_OPTIONS } from '../constants/config.js';
import { APP_VERSION } from '../constants/version.js';

function safeJsonForHtmlScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlMeta(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getShortGrade(grade) {
  if (!grade) return '';
  const g = String(grade);
  if (g.includes('部長級')) return '部';
  if (g.includes('次長級')) return '次';
  if (g.includes('所属長級')) return '所';
  if (g.includes('課長級')) return '課';
  if (g.includes('補佐級III') || g.includes('補佐級Ⅲ')) return 'Ⅲ';
  if (g.includes('補佐級II') || g.includes('補佐級Ⅱ')) return 'Ⅱ';
  if (g.includes('補佐級I') || g.includes('補佐級Ⅰ')) return 'Ⅰ';
  if (g.includes('係長級')) return '係';
  return '';
}

function getGradeMeta(grade) {
  const g = String(grade || '').trim();
  if (!g || g === '一般') return { short: '', label: '一般', color: '' };
  if (g.includes('部長級')) return { short: '部', label: '部長級', color: getPromotedBgColorCode('部長級') };
  if (g.includes('次長級')) return { short: '次', label: '次長級', color: getPromotedBgColorCode('次長級') };
  if (g.includes('所属長級')) return { short: '所', label: '所属長級', color: getPromotedBgColorCode('所属長級') };
  if (g.includes('課長級')) return { short: '課', label: '課長級', color: getPromotedBgColorCode('課長級') };
  if (g.includes('補佐級III') || g.includes('補佐級Ⅲ')) return { short: 'Ⅲ', label: '補佐級Ⅲ', color: getPromotedBgColorCode('補佐級III(補佐兼班長)') };
  if (g.includes('補佐級II') || g.includes('補佐級Ⅱ')) return { short: 'Ⅱ', label: '補佐級Ⅱ', color: getPromotedBgColorCode('補佐級II(班長)') };
  if (g.includes('補佐級I') || g.includes('補佐級Ⅰ')) return { short: 'Ⅰ', label: '補佐級Ⅰ', color: getPromotedBgColorCode('補佐級I(主任)') };
  if (g.includes('係長級')) return { short: '係', label: '係長級', color: getPromotedBgColorCode('係長級(主査)') };
  return { short: '', label: g, color: '' };
}

function getShortGradeFilterLabel(grade) {
  if (grade.includes('部長級')) return '部長級+';
  if (grade.includes('次長級')) return '次長級+';
  if (grade.includes('所属長級')) return '所属長+';
  if (grade.includes('課長級')) return '課長級+';
  if (grade.includes('補佐級III')) return '補佐Ⅲ+';
  if (grade.includes('補佐級II')) return '補佐Ⅱ+';
  if (grade.includes('補佐級I')) return '補佐Ⅰ+';
  if (grade.includes('係長級')) return '係長級+';
  return grade + '+';
}

function computeStructuredStats(emps, isNext) {
  let total = 0;
  let excludeCount = 0;
  emps.forEach(emp => {
    const deptId = isNext ? emp.departmentId : emp.currentDeptId;
    if (!deptId || deptId === 'unassigned' || deptId === 'retired') return;
    const excludeVal = isNext ? emp.nextExclude : emp.currentExclude;
    if (excludeVal && excludeVal.trim() !== '') {
      excludeCount++;
      return;
    }
    total++;
  });
  return { total, excludeCount };
}

function buildEmployeeMetaMap(employees, departments, targetYear) {
  const deptById = new Map();
  (departments || []).forEach(d => {
    if (d && d.id) deptById.set(d.id, d);
  });

  const formatLoc = (deptId, postId, groupId, groupPostId, isNext) => {
    if (!deptId || deptId === 'unassigned') return { full: '未配置', deptKey: '【未配置】' };
    if (deptId === 'retired') return { full: '退職・転出', deptKey: '【退職】' };
    const dept = deptById.get(deptId);
    if (!dept) return { full: '未配置', deptKey: '【未配置】' };
    const dName = isNext ? (dept.nextName || dept.name) : dept.name;
    let detail = '';
    if (postId) {
      const p = (dept.posts || []).find(x => x.id === postId);
      const pName = p ? (isNext ? (p.nextName || p.name) : p.name) : '';
      if (pName) detail = `（${pName}）`;
    } else if (groupId) {
      const g = (dept.groups || []).find(x => x.id === groupId);
      const gName = g ? (isNext ? (g.nextName || g.name) : g.name) : '';
      if (gName) {
        const gp = groupPostId ? (g.posts || []).find(x => x.id === groupPostId) : null;
        const gpName = gp ? (isNext ? (gp.nextName || gp.name) : gp.name) : '';
        detail = gpName ? ` ${gName}（${gpName}）` : ` ${gName}`;
      }
    }
    return { full: `${dName}${detail}`, deptKey: dept.id };
  };

  const buildTransferSide = (emp, isNext) => {
    const deptId = isNext ? emp.departmentId : emp.currentDeptId;
    if (!deptId || deptId === 'unassigned') {
      return { text: '未配置', gradeLabel: '', gradeColor: '', full: '未配置' };
    }
    if (deptId === 'retired') {
      return { text: '退職・転出', gradeLabel: '', gradeColor: '', full: '退職・転出' };
    }
    const dept = deptById.get(deptId);
    if (!dept) {
      return { text: '未配置', gradeLabel: '', gradeColor: '', full: '未配置' };
    }

    const dName = ((isNext && dept.nextName && dept.nextName.trim()) ? dept.nextName : (dept.name || '')).trim();
    const postId = isNext ? emp.postId : emp.currentPostId;
    const groupId = isNext ? emp.groupId : emp.currentGroupId;
    const groupPostId = isNext ? emp.groupPostId : emp.currentGroupPostId;

    let gName = '';
    let postFallback = '';
    if (postId) {
      const p = (dept.posts || []).find(x => x.id === postId);
      if (p) {
        postFallback = ((isNext && p.nextName && p.nextName.trim()) ? p.nextName : (p.name || '')).trim();
      }
    } else if (groupId) {
      const g = (dept.groups || []).find(x => x.id === groupId);
      if (g) {
        gName = ((isNext && g.nextName && g.nextName.trim()) ? g.nextName : (g.name || '')).trim();
        if (groupPostId) {
          const gp = (g.posts || []).find(x => x.id === groupPostId);
          if (gp) {
            postFallback = ((isNext && gp.nextName && gp.nextName.trim()) ? gp.nextName : (gp.name || '')).trim();
          }
        }
      }
    }

    const rawTitle = String((isNext ? emp.nextTitle : emp.currentTitle) || '').trim();
    const displayTitle = rawTitle || postFallback;
    const grade = String((isNext ? emp.nextGrade : emp.currentGrade) || '').trim();
    const gm = getGradeMeta(grade);
    const text = [dName, gName, displayTitle].filter(Boolean).join(' ');
    return {
      text,
      gradeLabel: gm.label,
      gradeColor: gm.color,
      full: gm.short ? `${text}（${gm.short}）` : text
    };
  };

  const map = {};
  (employees || []).forEach(emp => {
    if (!emp || !emp.id) return;
    const currLoc = formatLoc(emp.currentDeptId, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, false);
    const nextLoc = formatLoc(emp.departmentId, emp.postId, emp.groupId, emp.groupPostId, true);
    const currSide = buildTransferSide(emp, false);
    const nextSide = buildTransferSide(emp, true);
    const isPlacedBoth = Boolean(
      emp.currentDeptId &&
      emp.currentDeptId !== 'unassigned' &&
      emp.currentDeptId !== 'retired' &&
      emp.departmentId === emp.currentDeptId
    );
    const isSameSlot = isPlacedBoth &&
      (emp.currentPostId || null) === (emp.postId || null) &&
      (emp.currentGroupId || null) === (emp.groupId || null) &&
      (emp.currentGroupPostId || null) === (emp.groupPostId || null);
    const isNoTransfer = Boolean(
      isSameSlot &&
      currSide.text === nextSide.text &&
      currSide.gradeLabel === nextSide.gradeLabel &&
      String(emp.currentTitle || '').trim() === String(emp.nextTitle || '').trim()
    );
    const isNextRetired = emp.departmentId === 'retired';
    const promoted = !isNextRetired && isPromotedGrade(emp.currentGrade, emp.nextGrade);
    const promoColor = promoted ? getPromotedBgColorCode(emp.nextGrade) : '';
    const currAge = emp.birthDate ? calculateAge(emp.birthDate, targetYear - 1) : '';

    map[emp.id] = {
      id: emp.id,
      name: emp.name || '',
      currAge: currAge !== '' ? `${currAge}歳` : '',
      currLoc: currLoc.full,
      nextLoc: nextLoc.full,
      currPlace: currSide.text,
      nextPlace: nextSide.text,
      currGradeLabel: currSide.gradeLabel,
      nextGradeLabel: nextSide.gradeLabel,
      currGradeColor: currSide.gradeColor,
      nextGradeColor: nextSide.gradeColor,
      currTransfer: currSide.full,
      nextTransfer: nextSide.full,
      isNoTransfer,
      currDeptKey: currLoc.deptKey,
      nextDeptKey: nextLoc.deptKey,
      isPromoted: promoted,
      nextGrade: isNextRetired ? '' : (emp.nextGrade || ''),
      promoColor,
      desired: emp.desiredAssignment ? `〇${emp.desiredAssignment}` : '',
      special: emp.specialCircumstances ? `●${emp.specialCircumstances}` : ''
    };
  });

  return map;
}

export function buildPlanStandaloneHtml({
  fileName,
  showCount = true,
  targetYear,
  planName = '',
  employees = [],
  departments = [],
  notes = [],
  filterLevel = 0,
  deptMap,
  currMap,
  nextMap
}) {
  const dateObj = new Date();
  const printDate = `${dateObj.getFullYear()}年${dateObj.getMonth() + 1}月${dateObj.getDate()}日 ${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;

  const cleanBaseName = String(fileName || '人事異動案').replace(/\.html$/i, '');
  const currEraFull = getEraFormattedYear(targetYear - 1);
  const nextEraFull = getEraFormattedYear(targetYear);
  const currEraShort = getEraSuffix(targetYear - 1) || String(targetYear - 1);
  const nextEraShort = getEraSuffix(targetYear) || `R${targetYear - 2018}`;

  const notesByTarget = new Map();
  (notes || []).forEach(n => {
    if (n && n.targetId && n.text) {
      notesByTarget.set(n.targetId, String(n.text));
    }
  });

  const empMetaMap = buildEmployeeMetaMap(employees, departments, targetYear);

  // Matches simplePlanSheet.js compact years notation: e.g. "2(1+1)" or "3"
  const getSimpleYearsStr = (emp, isNext) => {
    if (!emp) return '';
    const years = getEmpCurrentYears(emp, isNext ? targetYear : targetYear - 1, isNext);
    const skills = isNext ? emp.nextSkills : emp.currentSkills;
    if (years === '' || years === null || years === undefined) return '';
    return skills?.length ? `${years}(${skills.join('+')})` : `${years}`;
  };

  const getAgeNumStr = (emp, isNext) => {
    if (!emp || !emp.birthDate) return '';
    const age = calculateAge(emp.birthDate, isNext ? targetYear : targetYear - 1);
    return age !== '' && !isNaN(age) ? String(age) : '';
  };

  const isEmpTransferred = (emp) => {
    if (!emp) return false;
    return (
      emp.departmentId !== emp.currentDeptId ||
      emp.groupId !== emp.currentGroupId ||
      emp.postId !== emp.currentPostId ||
      emp.groupPostId !== emp.currentGroupPostId
    );
  };

  const serializeSide = (emp, isNext) => {
    if (!emp) return null;
    const isNextRetired = Boolean(isNext && emp.departmentId === 'retired');
    const isCurrRetiring = Boolean(!isNext && emp.departmentId === 'retired');
    const grade = isNext ? (emp.nextGrade || '') : (emp.currentGrade || '');
    const title = isNext ? (emp.nextTitle || '') : (emp.currentTitle || '');
    const empType = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '');
    const promoted = Boolean(isNext && !isNextRetired && isPromotedGrade(emp.currentGrade, emp.nextGrade));
    const promoColor = promoted ? getPromotedBgColorCode(emp.nextGrade) : '';
    const transferred = !isNext && isEmpTransferred(emp) && !isCurrRetiring;

    return {
      id: emp.id,
      title,
      name: emp.name || '',
      grade,
      shortGrade: getShortGrade(grade),
      gradeLvl: grade ? getGradeLevel(grade) : 0,
      years: getSimpleYearsStr(emp, isNext),
      age: getAgeNumStr(emp, isNext),
      empType,
      isTemp: isTempRemark(empType),
      isPromoted: promoted,
      promoColor,
      isTransferredOut: transferred
    };
  };

  const computePoolMaxLevel = (currArr = [], nextArr = []) => {
    let maxLvl = 0;
    currArr.forEach(e => {
      if (e && e.currentGrade) maxLvl = Math.max(maxLvl, getGradeLevel(e.currentGrade));
    });
    nextArr.forEach(e => {
      if (e && e.nextGrade) maxLvl = Math.max(maxLvl, getGradeLevel(e.nextGrade));
    });
    return maxLvl;
  };

  const unassignedMaxLvl = computePoolMaxLevel(currMap?.unassigned, nextMap?.unassigned);
  const retiredMaxLvl = computePoolMaxLevel(currMap?.retired, nextMap?.retired);

  const deptMetaMap = new Map();
  const groupMetaMap = new Map();
  const rows = [];

  traverseOrgTree(departments, deptMap, currMap, nextMap, 0, (dept, group, postName, currEmp, nextEmp, rowType, i, post) => {
    const deptKey = dept.id || dept.name;
    const deptName = dept.nextName && dept.nextName !== dept.name ? `${dept.name} / ${dept.nextName}` : dept.name;
    const groupKey = group ? `${deptKey}::${group.id || group.name}` : '';
    const groupName = group ? (group.nextName && group.nextName !== group.name ? `${group.name} / ${group.nextName}` : group.name) : '';

    if (!deptMetaMap.has(deptKey)) {
      let countShort = '';
      let deptMemo = '';
      const isRetiredPool = dept.name === '【退職】';
      const isSystem = rowType === 'system';

      if (dept.id && deptMap[dept.id]) {
        const dm = deptMap[dept.id];
        const deptCurrEmps = [...dm.direct.current];
        const deptNextEmps = [...dm.direct.next];
        Object.values(dm.posts).forEach(p => {
          deptCurrEmps.push(...p.current);
          deptNextEmps.push(...p.next);
        });
        Object.values(dm.groups).forEach(g => {
          deptCurrEmps.push(...g.direct.current);
          deptNextEmps.push(...g.direct.next);
          Object.values(g.posts).forEach(gp => {
            deptCurrEmps.push(...gp.current);
            deptNextEmps.push(...gp.next);
          });
        });
        const cCounts = getCounts(deptCurrEmps, false);
        const nCounts = getCounts(deptNextEmps, true);
        countShort = formatCountTransition(cCounts, nCounts, false);
        deptMemo = notesByTarget.get(`dept-${dept.id}`) || '';
      } else if (dept.name === '【未配置】') {
        countShort = `${(currMap?.unassigned || []).length}→${(nextMap?.unassigned || []).length}`;
        deptMemo = notesByTarget.get('side-unassigned-header') || '';
      } else if (dept.name === '【退職】') {
        countShort = `${(currMap?.retired || []).length}→${(nextMap?.retired || []).length}`;
        deptMemo = notesByTarget.get('side-retired-header') || '';
      }

      deptMetaMap.set(deptKey, {
        key: deptKey,
        name: deptName,
        countShort,
        memo: deptMemo,
        isSystem,
        isRetiredPool
      });
    }

    if (group && groupKey && !groupMetaMap.has(groupKey)) {
      let gCountShort = '';
      let gMemo = '';
      if (dept.id && group.id && deptMap[dept.id]?.groups?.[group.id]) {
        const gm = deptMap[dept.id].groups[group.id];
        const grpCurrEmps = [...gm.direct.current];
        const grpNextEmps = [...gm.direct.next];
        Object.values(gm.posts).forEach(gp => {
          grpCurrEmps.push(...gp.current);
          grpNextEmps.push(...gp.next);
        });
        const gCCounts = getCounts(grpCurrEmps, false);
        const gNCounts = getCounts(grpNextEmps, true);
        gCountShort = formatCountTransition(gCCounts, gNCounts, false);
        gMemo = notesByTarget.get(`groupHeader-${dept.id}-${group.id}`) || '';
      }
      groupMetaMap.set(groupKey, {
        key: groupKey,
        deptKey,
        name: groupName,
        countShort: gCountShort,
        memo: gMemo
      });
    }

    let rowNote = '';
    if (rowType === 'post') rowNote = notesByTarget.get(`postRow-${dept.id}-${post.id}-${i}`) || '';
    else if (rowType === 'groupPost') rowNote = notesByTarget.get(`groupPostRow-${dept.id}-${group.id}-${post.id}-${i}`) || '';
    else if (rowType === 'direct') rowNote = notesByTarget.get(`directRow-${dept.id}-${group.id}-${i}`) || '';
    else if (rowType === 'deptDirect') rowNote = notesByTarget.get(`deptDirectRow-${dept.id}-${i}`) || '';
    else if (rowType === 'system') {
      const targetId = `side-${nextEmp ? nextEmp.id : currEmp?.id}`;
      rowNote = notesByTarget.get(targetId) || '';
    }

    // Matches simplePlanSheet.js remark column (col 14): nextEmploymentType + ' / ' + rowNote
    let remarkStr = nextEmp ? (nextEmp.nextEmploymentType || '') : '';
    if (rowNote) {
      remarkStr = remarkStr ? `${remarkStr} / ${rowNote}` : rowNote;
    }

    const dm = dept.id ? deptMap[dept.id] : null;
    let deptMaxLvl = 0;
    let groupMaxLvl = 0;
    if (dm) {
      deptMaxLvl = getMaxDeptLevel(dept, dm);
      groupMaxLvl = group ? getMaxGroupLevel(group, dm.groups[group.id]) : deptMaxLvl;
    } else if (dept.name === '【未配置】') {
      deptMaxLvl = unassignedMaxLvl;
      groupMaxLvl = unassignedMaxLvl;
    } else if (dept.name === '【退職】') {
      deptMaxLvl = retiredMaxLvl;
      groupMaxLvl = retiredMaxLvl;
    }

    const currObj = serializeSide(currEmp, false);
    const nextObj = serializeSide(nextEmp, true);
    const isAbolished = Boolean(post && post.isAbolished);
    const isPostCell = Boolean(postName && postName !== '班員');

    const desired = currEmp && currEmp.desiredAssignment ? `〇${currEmp.desiredAssignment}` : '';
    const special = currEmp && currEmp.specialCircumstances ? `●${currEmp.specialCircumstances}` : '';

    const hasChange = Boolean(
      (currObj?.id || '') !== (nextObj?.id || '') ||
      nextObj?.isPromoted ||
      isAbolished ||
      (currObj && nextObj && (currObj.title !== nextObj.title || currObj.grade !== nextObj.grade))
    );

    rows.push({
      idx: rows.length,
      deptKey,
      groupKey,
      postName: postName || '',
      isPostCell,
      isAbolished,
      isRetiredRow: dept.name === '【退職】',
      rowType,
      deptMaxLvl,
      groupMaxLvl,
      desired,
      special,
      remark: remarkStr,
      hasChange,
      curr: currObj,
      next: nextObj
    });
  });

  const currSummaryStr = generateGradeSummary(employees, false);
  const nextSummaryStr = generateGradeSummary(employees, true);
  const currStats = computeStructuredStats(employees, false);
  const nextStats = computeStructuredStats(employees, true);

  let promotedCount = 0;
  Object.values(empMetaMap).forEach(m => {
    if (m.isPromoted) promotedCount++;
  });

  const gradeFilters = [
    { level: 0, fullLabel: '全件表示', shortLabel: '全件', color: '' }
  ];
  GRADE_OPTIONS.filter(Boolean).forEach(g => {
    gradeFilters.push({
      level: GRADE_LEVELS[g] || 0,
      fullLabel: `${g}以上`,
      shortLabel: getShortGradeFilterLabel(g),
      color: getPromotedBgColorCode(g) || '#dbeafe'
    });
  });

  const promoLegend = [
    { short: '部', label: '部長級', color: getPromotedBgColorCode('部長級') },
    { short: '次', label: '次長級', color: getPromotedBgColorCode('次長級') },
    { short: '所', label: '所属長級', color: getPromotedBgColorCode('所属長級') },
    { short: '課', label: '課長級', color: getPromotedBgColorCode('課長級') },
    { short: 'Ⅲ', label: '補佐級Ⅲ', color: getPromotedBgColorCode('補佐級III(補佐兼班長)') },
    { short: 'Ⅱ', label: '補佐級Ⅱ', color: getPromotedBgColorCode('補佐級II(班長)') },
    { short: 'Ⅰ', label: '補佐級Ⅰ', color: getPromotedBgColorCode('補佐級I(主任)') },
    { short: '係', label: '係長級', color: getPromotedBgColorCode('係長級(主査)') }
  ];

  const payload = {
    appVersion: APP_VERSION,
    fileName: String(fileName || `${cleanBaseName}.html`),
    cleanBaseName,
    planName: String(planName || ''),
    targetYear,
    currEraFull,
    nextEraFull,
    currEraShort,
    nextEraShort,
    printDate,
    initialFilterLevel: Number(filterLevel) || 0,
    initialShowCount: Boolean(showCount),
    gradeFilters,
    promoLegend,
    summary: {
      currText: currSummaryStr,
      nextText: nextSummaryStr,
      currStats,
      nextStats,
      promotedCount
    },
    depts: Array.from(deptMetaMap.values()),
    groups: Array.from(groupMetaMap.values()),
    rows,
    empMeta: empMetaMap
  };

  const docTitle = `${cleanBaseName} - ${targetYear}年度(${nextEraShort})人事異動案`;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="google" content="notranslate" />
  <title>${escapeHtmlMeta(docTitle)}</title>
  <style>
    :root {
      --bg-page: #f1f5f9;
      --bg-surface: #ffffff;
      --border-hair: #cbd5e1;
      --border-thin: #64748b;
      --border-med: #0f172a;
      --hdr-slate: #cbd5e1;
      --hdr-orange: #fdba74;
      --hdr-amber: #fef3c7;
      --hdr-blue: #dbeafe;
      --fill-transfer: #e2efda;
      --fill-temp: #cbd5e1;
      --fill-retired: #d9d9d9;
      --hover-emp: #ffea00;
      --hover-emp-border: #f97316;
      --selected-emp: #ffea00;
      --selected-emp-border: #ea580c;
      --text-main: #0f172a;
      --text-sub: #334155;
      --text-muted: #64748b;
      --sticky-top: 0px;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      -webkit-text-size-adjust: 100%;
    }

    body {
      margin: 0;
      padding: 0;
      background: var(--bg-page);
      color: var(--text-main);
      font-family: "BIZ UDPGothic", "BIZ UDPゴシック", -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif;
      font-size: 12px;
      line-height: 1.35;
      -webkit-font-smoothing: antialiased;
    }

    button, select, input {
      font-family: inherit;
      font-size: inherit;
    }

    .tabular {
      font-variant-numeric: tabular-nums;
    }

    .page-shell {
      width: 100%;
      padding-bottom: 84px;
    }

    /* ===== Top Sticky Bar ===== */
    .top-bar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: rgba(255, 255, 255, 0.97);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-bottom: 1px solid #94a3b8;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
    }

    .top-bar-inner {
      padding: 7px clamp(8px, 1.5vw, 18px);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .title-group {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .doc-title {
      margin: 0;
      font-size: clamp(13.5px, 1.4vw, 17px);
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
    }

    .file-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 1px 7px;
      border-radius: 5px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      max-width: 55vw;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta-stamp {
      font-size: 10.5px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    /* Always-visible Grade Filter Pill Strip (works on PC and Mobile with 1 tap!) */
    .grade-strip {
      display: flex;
      align-items: center;
      gap: 4px;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      padding-bottom: 1px;
    }
    .grade-strip::-webkit-scrollbar {
      display: none;
    }

    .grade-pill {
      flex: 0 0 auto;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.12s;
      line-height: 1.3;
    }

    .grade-pill:hover {
      border-color: #64748b;
      background: #f1f5f9;
    }

    .grade-pill.active {
      border-color: #0f172a;
      color: #0f172a;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.14);
    }

    .grade-pill.active.all-pill {
      background: #1e293b;
      color: #fff;
      border-color: #1e293b;
    }

    /* Secondary Controls Row */
    .controls-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }

    .controls-left {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: 1 1 auto;
      min-width: 0;
    }

    .controls-right {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }

    .search-box {
      position: relative;
      flex: 1 1 150px;
      max-width: 260px;
      min-width: 110px;
    }

    .search-box input {
      width: 100%;
      height: 29px;
      padding: 0 24px 0 25px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      color: #0f172a;
      font-size: 11.5px;
      outline: none;
    }

    .search-box input:focus {
      background: #fff;
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
    }

    .search-icon {
      position: absolute;
      left: 7px;
      top: 50%;
      transform: translateY(-50%);
      color: #64748b;
      pointer-events: none;
      display: flex;
    }

    .search-clear {
      position: absolute;
      right: 3px;
      top: 50%;
      transform: translateY(-50%);
      border: none;
      background: transparent;
      color: #64748b;
      width: 20px;
      height: 20px;
      border-radius: 4px;
      cursor: pointer;
      display: none;
      align-items: center;
      justify-content: center;
      font-size: 12px;
    }

    .ctrl-select {
      height: 29px;
      padding: 0 6px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #fff;
      color: #0f172a;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      max-width: 165px;
    }

    .btn-chip {
      height: 29px;
      padding: 0 8px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #fff;
      color: #334155;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }

    .btn-chip:hover {
      background: #f8fafc;
      border-color: #94a3b8;
    }

    .btn-chip.active {
      background: #ecfdf5;
      border-color: #34d399;
      color: #065f46;
    }

    .segmented {
      display: inline-flex;
      background: #e2e8f0;
      padding: 2px;
      border-radius: 6px;
      gap: 1px;
    }

    .segmented button {
      border: none;
      background: transparent;
      color: #475569;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 7px;
      border-radius: 4px;
      cursor: pointer;
      white-space: nowrap;
    }

    .segmented button.active {
      background: #fff;
      color: #0f172a;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
    }

    .btn-print {
      height: 29px;
      padding: 0 10px;
      border: 1px solid #0284c7;
      border-radius: 6px;
      background: #0284c7;
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }

    .btn-print:hover {
      background: #0369a1;
    }

    .mobile-more-btn {
      display: none;
    }

    .mobile-drawer {
      display: none;
      padding-top: 5px;
      border-top: 1px dashed #e2e8f0;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }

    .mobile-drawer.open {
      display: flex;
    }

    /* ===== Main Content ===== */
    .content-area {
      padding: 8px clamp(4px, 1.5vw, 18px) 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    /* ===== Summary & Legend Card ===== */
    .summary-card {
      background: #fff;
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      overflow: hidden;
    }

    .summary-header {
      padding: 6px 10px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      user-select: none;
    }

    .summary-kpis {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 11.5px;
      font-weight: 700;
    }

    .kpi-tag {
      padding: 1px 7px;
      border-radius: 4px;
      border: 1px solid transparent;
    }

    .kpi-curr { background: var(--hdr-amber); border-color: #fcd34d; color: #78350f; }
    .kpi-next { background: var(--hdr-blue); border-color: #93c5fd; color: #1e3a8a; }
    .kpi-promo { background: #fae8ff; border-color: #f0abfc; color: #86198f; }

    .summary-toggle {
      font-size: 11px;
      color: var(--text-muted);
      font-weight: 600;
      white-space: nowrap;
    }

    .summary-body {
      padding: 7px 10px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 11px;
    }

    .summary-body.collapsed {
      display: none;
    }

    .summary-line {
      color: #0369a1;
      font-weight: 600;
      line-height: 1.4;
      word-break: break-word;
    }

    .legend-row {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      padding-top: 4px;
      border-top: 1px dashed #e2e8f0;
      font-size: 10.5px;
      color: #334155;
    }

    .legend-chip {
      display: inline-flex;
      align-items: center;
      padding: 0 5px;
      border-radius: 3px;
      font-weight: 700;
      color: #0f172a;
      border: 1px solid rgba(15, 23, 42, 0.2);
    }

    .swatch-transfer { background: var(--fill-transfer); }
    .swatch-temp { background: var(--fill-temp); }
    .swatch-retired { background: var(--fill-retired); }

    /* Filter Status */
    .filter-status {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 10px;
      background: #eff6ff;
      border: 1px solid #93c5fd;
      border-radius: 6px;
      font-size: 11.5px;
      color: #1e3a8a;
      font-weight: 600;
    }

    .filter-status.visible {
      display: flex;
    }

    .filter-reset-btn {
      border: 1px solid #60a5fa;
      background: #fff;
      color: #1d4ed8;
      border-radius: 4px;
      padding: 1px 7px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }

    /* ============================================================
       PC SIMPLE PLAN TABLE (Exact Excel 簡易表示 14-Column Design)
       ============================================================ */
    .pc-table-wrap {
      background: #fff;
      border: 2px solid var(--border-med);
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      overflow: visible;
    }

    .pc-table-scroll {
      width: 100%;
    }

    table.simple-pc-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 11.5px;
      background: #fff;
    }

    /* Clean 12-column standard layout by default (wish/special columns shown only when toggled ON) */
    table.simple-pc-table col.c-dept   { width: 14.5%; }
    table.simple-pc-table col.c-desire,
    table.simple-pc-table col.c-spec   { display: none; }
    table.simple-pc-table col.c-title  { width: 9.0%; }
    table.simple-pc-table col.c-name   { width: 10.5%; }
    table.simple-pc-table col.c-grade  { width: 3.2%; }
    table.simple-pc-table col.c-years  { width: 6.3%; }
    table.simple-pc-table col.c-age    { width: 4.0%; }
    table.simple-pc-table col.c-remark { width: 19.5%; }

    table.simple-pc-table .wish-col {
      display: none;
    }

    /* When 希望・事情 toggle is ON, show both columns with readable widths */
    body.show-wish-text table.simple-pc-table col.c-desire,
    body.show-wish-text table.simple-pc-table col.c-spec {
      display: table-column;
      width: 6.5%;
    }
    body.show-wish-text table.simple-pc-table .wish-col {
      display: table-cell;
    }
    body.show-wish-text table.simple-pc-table col.c-dept   { width: 12.5%; }
    body.show-wish-text table.simple-pc-table col.c-title  { width: 8.0%; }
    body.show-wish-text table.simple-pc-table col.c-name   { width: 9.5%; }
    body.show-wish-text table.simple-pc-table col.c-grade  { width: 3.0%; }
    body.show-wish-text table.simple-pc-table col.c-years  { width: 5.5%; }
    body.show-wish-text table.simple-pc-table col.c-age    { width: 3.8%; }
    body.show-wish-text table.simple-pc-table col.c-remark { width: 14.9%; }

    table.simple-pc-table thead {
      position: sticky;
      top: var(--sticky-top, 0px);
      z-index: 30;
    }

    table.simple-pc-table th,
    table.simple-pc-table td {
      padding: 3px 4px;
      vertical-align: middle;
      line-height: 1.25;
      border-right: 1px solid var(--border-thin);
      border-top: 1px solid var(--border-hair);
      background-clip: padding-box;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    table.simple-pc-table th:last-child,
    table.simple-pc-table td:last-child {
      border-right: none;
    }

    /* Header Styles matching simplePlanSheet.js */
    table.simple-pc-table thead th {
      font-weight: 700;
      text-align: center;
      color: #0f172a;
      border-top: none;
      padding: 5px 2px;
    }

    table.simple-pc-table thead tr.r-top th {
      border-bottom: 1px solid var(--border-thin);
    }

    table.simple-pc-table thead tr.r-top th[rowspan="2"],
    table.simple-pc-table thead tr.r-sub th {
      border-bottom: 2px solid var(--border-med);
    }

    table.simple-pc-table th.bg-dept   { background: var(--hdr-slate); border-right: 2px solid var(--border-med); }
    table.simple-pc-table th.bg-orange { background: var(--hdr-orange); font-size: 10.5px; line-height: 1.15; white-space: normal; padding: 3px 2px; }
    table.simple-pc-table th.bg-amber  { background: var(--hdr-amber); }
    table.simple-pc-table th.bg-blue   { background: var(--hdr-blue); }

    table.simple-pc-table th.b-right-med,
    table.simple-pc-table td.b-right-med {
      border-right: 2px solid var(--border-med) !important;
    }

    /* Body Borders matching simplePlanSheet.js */
    table.simple-pc-table tbody tr:first-child td {
      border-top: none !important;
    }

    table.simple-pc-table tbody tr.is-new-dept td {
      border-top: 2px solid var(--border-med) !important;
    }

    table.simple-pc-table tbody tr.is-new-group td {
      border-top: 1.5px dashed #334155 !important;
    }

    table.simple-pc-table tbody td.dept-col {
      text-align: left;
      font-weight: 700;
      color: #0f172a;
      border-right: 2px solid var(--border-med);
    }

    table.simple-pc-table tbody tr:not(.is-new-dept) td.dept-col.no-top {
      border-top-color: transparent !important;
    }

    table.simple-pc-table tbody td.dept-col.is-group-label {
      font-weight: 600;
      color: #1e293b;
      padding-left: 8px;
    }

    table.simple-pc-table tbody td.c-center { text-align: center; }
    table.simple-pc-table tbody td.c-left { text-align: left; }
    table.simple-pc-table tbody td.c-name { text-align: center; font-weight: 700; color: #0f172a; }
    table.simple-pc-table tbody td.c-grade { text-align: center; font-weight: 700; }
    table.simple-pc-table tbody td.c-age { text-align: center; font-variant-numeric: tabular-nums; }
    table.simple-pc-table tbody td.c-years { text-align: center; font-variant-numeric: tabular-nums; }
    table.simple-pc-table tbody td.c-remark {
      text-align: left;
      white-space: normal;
      word-break: break-word;
      font-size: 11px;
      color: #1e293b;
    }

    table.simple-pc-table tbody td.c-wish {
      text-align: center;
      font-size: 10.5px;
      padding: 2px 1px;
      color: #9a3412;
      font-weight: 700;
    }
    body.show-wish-text table.simple-pc-table tbody td.c-wish {
      text-align: left;
      padding: 2px 4px;
      white-space: normal;
      word-break: break-word;
      font-weight: 500;
      color: #0f172a;
    }

    /* Excel Simple Sheet Semantic Fills */
    .fill-retired td { background-color: var(--fill-retired); }
    td.fill-transfer { background-color: var(--fill-transfer); }
    td.fill-temp { background-color: var(--fill-temp) !important; }
    td.abolished-cell { color: #64748b; font-style: italic; font-weight: 600; }

    /* Interactive Hover & Selection */
    [data-emp-id] {
      cursor: pointer;
    }
    td.emp-hover,
    .emp-hover {
      background-color: var(--hover-emp) !important;
      color: #000000 !important;
      box-shadow:
        inset 0 2px 0 var(--hover-emp-border),
        inset 0 -2px 0 var(--hover-emp-border);
    }
    td.c-center.emp-hover,
    td.m-title-cell.emp-hover {
      box-shadow:
        inset 2.5px 0 0 var(--hover-emp-border),
        inset 0 2px 0 var(--hover-emp-border),
        inset 0 -2px 0 var(--hover-emp-border);
    }
    td.c-age.emp-hover,
    td.m-age-cell.emp-hover {
      box-shadow:
        inset -2.5px 0 0 var(--hover-emp-border),
        inset 0 2px 0 var(--hover-emp-border),
        inset 0 -2px 0 var(--hover-emp-border);
    }
    td.emp-selected,
    .emp-selected {
      background-color: var(--selected-emp) !important;
      color: #000000 !important;
      font-weight: 700;
      box-shadow:
        inset 0 2.5px 0 var(--selected-emp-border),
        inset 0 -2.5px 0 var(--selected-emp-border);
    }
    td.c-center.emp-selected,
    td.m-title-cell.emp-selected {
      box-shadow:
        inset 3px 0 0 var(--selected-emp-border),
        inset 0 2.5px 0 var(--selected-emp-border),
        inset 0 -2.5px 0 var(--selected-emp-border);
    }
    td.c-age.emp-selected,
    td.m-age-cell.emp-selected {
      box-shadow:
        inset -3px 0 0 var(--selected-emp-border),
        inset 0 2.5px 0 var(--selected-emp-border),
        inset 0 -2.5px 0 var(--selected-emp-border);
    }

    .dept-cnt {
      font-size: 10px;
      font-weight: 600;
      color: #475569;
      margin-left: 4px;
    }

    /* ============================================================
       MOBILE SIMPLE PLAN TABLE (Ultra-dense Excel Simple Style)
       Fits 100% width with ZERO horizontal scroll even on 320px!
       ============================================================ */
    .mobile-table-wrap {
      background: #fff;
      border: 1.5px solid var(--border-med);
      border-radius: 4px;
      overflow: visible;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
    }

    table.simple-mob-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 10px;
      background: #fff;
    }

    /* 10 columns = 50% Current | 50% Next */
    table.simple-mob-table col.m-title { width: 10.5%; }
    table.simple-mob-table col.m-name  { width: 19.5%; }
    table.simple-mob-table col.m-grade { width: 5.0%; }
    table.simple-mob-table col.m-years { width: 9.0%; }
    table.simple-mob-table col.m-age   { width: 6.0%; }

    table.simple-mob-table thead {
      position: sticky;
      top: var(--sticky-top, 0px);
      z-index: 30;
    }

    table.simple-mob-table th,
    table.simple-mob-table td {
      padding: 3px 1.5px;
      vertical-align: middle;
      line-height: 1.2;
      border-right: 1px solid #cbd5e1;
      border-top: 1px solid #cbd5e1;
      background-clip: padding-box;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: center;
    }

    table.simple-mob-table th:last-child,
    table.simple-mob-table td:last-child {
      border-right: none;
    }

    table.simple-mob-table thead th {
      font-weight: 700;
      color: #0f172a;
      border-top: none;
      padding: 4px 1px;
    }

    table.simple-mob-table thead tr.r-top th {
      font-size: 11px;
      border-bottom: 1px solid #64748b;
    }

    table.simple-mob-table thead tr.r-sub th {
      font-size: 9.5px;
      border-bottom: 2px solid var(--border-med);
      padding: 3px 1px;
    }

    table.simple-mob-table th.bg-amber { background: var(--hdr-amber); }
    table.simple-mob-table th.bg-blue  { background: var(--hdr-blue); }

    table.simple-mob-table th.mid-div,
    table.simple-mob-table td.mid-div {
      border-right: 2px solid var(--border-med) !important;
    }

    /* Full-width slim Department & Group banner rows inside Mobile Table */
    table.simple-mob-table tr.mob-dept-row td {
      background: var(--hdr-slate);
      color: #0f172a;
      font-weight: 700;
      font-size: 11px;
      text-align: left;
      padding: 4px 7px;
      border-top: 2px solid var(--border-med) !important;
      border-bottom: 1px solid #64748b;
      border-right: none;
      white-space: normal;
    }

    table.simple-mob-table tr.mob-dept-row:first-child td {
      border-top: none !important;
    }

    table.simple-mob-table tr.mob-dept-row.is-retired-banner td {
      background: #94a3b8;
      color: #fff;
    }

    table.simple-mob-table tr.mob-group-row td {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 700;
      font-size: 10px;
      text-align: left;
      padding: 2.5px 7px;
      border-top: 1.5px dashed #475569 !important;
      border-right: none;
      white-space: normal;
    }

    table.simple-mob-table td.m-title-cell {
      font-size: 9px;
      color: #334155;
    }

    table.simple-mob-table td.m-name-cell {
      font-size: 10.5px;
      font-weight: 700;
      color: #0f172a;
      padding-left: 2px;
      padding-right: 2px;
    }

    table.simple-mob-table td.m-grade-cell {
      font-weight: 700;
      font-size: 10px;
    }

    table.simple-mob-table td.m-years-cell {
      font-size: 9px;
      color: #334155;
      font-variant-numeric: tabular-nums;
    }

    table.simple-mob-table td.m-age-cell {
      font-size: 9.5px;
      font-variant-numeric: tabular-nums;
    }

    /* Optional ultra-slim remark sub-row only when remark / wish / special exists */
    table.simple-mob-table tr.mob-sub-row td {
      background: #f8fafc;
      border-top: 1px dotted #cbd5e1;
      border-right: none;
      text-align: left;
      padding: 1.5px 6px;
      font-size: 9.5px;
      color: #0369a1;
      white-space: normal;
      word-break: break-word;
    }

    .mob-wish-dot {
      color: #c2410c;
      font-weight: 700;
      margin-right: 4px;
    }

    .mob-temp-badge {
      background: var(--fill-temp);
      color: #0f172a;
      padding: 0 3px;
      border-radius: 2px;
      font-weight: 700;
    }

    .empty-state {
      padding: 32px 16px;
      text-align: center;
      background: #fff;
      border: 1px dashed #94a3b8;
      border-radius: 8px;
      color: var(--text-muted);
      font-size: 12.5px;
      font-weight: 600;
    }

    /* ===== Floating Selected Employee Tracker Bar ===== */
    .tracker-bar {
      position: fixed;
      left: 50%;
      bottom: 10px;
      transform: translateX(-50%);
      z-index: 60;
      width: min(95vw, 840px);
      background: rgba(15, 23, 42, 0.95);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 10px;
      padding: 7px 11px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.3);
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      backdrop-filter: blur(8px);
    }

    .tracker-bar.visible {
      display: flex;
    }

    .tracker-info {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 12px;
      min-width: 0;
      flex: 1 1 auto;
    }

    .tracker-name {
      font-weight: 700;
      font-size: 13px;
      color: #fde047;
      white-space: nowrap;
    }

    .tracker-transfer {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .tracker-line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      line-height: 1.4;
    }

    .tracker-era {
      flex: 0 0 auto;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .tracker-era.is-curr {
      color: #fde68a;
    }

    .tracker-era.is-next {
      color: #7dd3fc;
    }

    .tracker-text {
      font-weight: 600;
      color: #f8fafc;
      word-break: break-word;
    }

    .tracker-none {
      background: rgba(255, 255, 255, 0.12);
      color: #e2e8f0;
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 700;
      white-space: nowrap;
    }

    .tracker-grade {
      display: inline-flex;
      align-items: center;
      margin-left: 6px;
      padding: 0 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.45;
      color: #0f172a;
      white-space: nowrap;
      flex: 0 0 auto;
    }

    .tracker-grade.is-general {
      background: rgba(255, 255, 255, 0.14);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.3);
    }

    .tracker-stay {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      min-width: 0;
    }

    .tracker-stay .tracker-grade {
      margin-left: 0;
    }

    .tracker-extra {
      font-size: 10.5px;
      color: #fdba74;
    }

    .tracker-actions {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-left: auto;
    }

    .tracker-close {
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 14px;
      padding: 2px 5px;
      cursor: pointer;
    }

    @keyframes flashRow {
      0% { box-shadow: inset 0 0 0 3px #ea580c; }
      100% { box-shadow: inset 0 0 0 0 transparent; }
    }
    .flash-target {
      animation: flashRow 1.2s ease-out;
    }

    @keyframes flashCell {
      0%, 30% { background-color: #ffea00; }
      100% { background-color: inherit; }
    }
    .flash-cell {
      animation: flashCell 1.6s ease-out;
    }

    /* ===== Hand-side Opposite-Year Jump Popup ===== */
    .emp-jump-popup {
      position: fixed;
      top: 0;
      left: 0;
      z-index: 80;
      padding: 5px;
      display: none;
    }

    .emp-jump-popup.visible {
      display: block;
    }

    .emp-jump-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 1px solid rgba(148, 163, 184, 0.55);
      border-radius: 999px;
      padding: 4px 11px;
      font-size: 11.5px;
      font-weight: 700;
      line-height: 1.25;
      color: #ffffff;
      text-shadow: 0 1px 2px rgba(15, 23, 42, 0.72);
      background: rgba(15, 23, 42, 0.52);
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.16);
      cursor: pointer;
      white-space: nowrap;
      transition: transform 0.1s ease, background-color 0.12s ease, border-color 0.12s ease;
    }

    .emp-jump-btn.to-next {
      background: rgba(2, 132, 199, 0.48);
      border-color: rgba(2, 132, 199, 0.78);
      text-shadow: 0 0 3px rgba(3, 105, 161, 0.9), 0 1px 2px rgba(15, 23, 42, 0.7);
    }

    .emp-jump-btn.to-next:hover {
      background: rgba(3, 105, 161, 0.82);
      border-color: rgba(125, 211, 252, 0.95);
      transform: translateY(-1px);
    }

    .emp-jump-btn.to-curr {
      background: rgba(217, 119, 6, 0.48);
      border-color: rgba(217, 119, 6, 0.78);
      text-shadow: 0 0 3px rgba(146, 64, 14, 0.9), 0 1px 2px rgba(15, 23, 42, 0.7);
    }

    .emp-jump-btn.to-curr:hover {
      background: rgba(180, 83, 9, 0.82);
      border-color: rgba(253, 230, 138, 0.95);
      transform: translateY(-1px);
    }

    /* ===== Responsive View Mode Switching ===== */
    body[data-view="auto"] .pc-table-wrap { display: block; }
    body[data-view="auto"] .mobile-table-wrap { display: none; }

    @media (max-width: 820px) {
      body[data-view="auto"] .pc-table-wrap { display: none; }
      body[data-view="auto"] .mobile-table-wrap { display: block; }
    }

    body[data-view="pc"] .pc-table-wrap { display: block; overflow: visible; }
    body[data-view="pc"] .mobile-table-wrap { display: none; }
    @media (max-width: 900px) {
      body[data-view="pc"] .pc-table-wrap {
        overflow: hidden;
      }
      body[data-view="pc"] .pc-table-scroll {
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
      }
      body[data-view="pc"] table.simple-pc-table {
        min-width: 900px;
      }
      body[data-view="pc"] table.simple-pc-table thead {
        position: static;
      }
    }

    body[data-view="mobile"] .pc-table-wrap { display: none; }
    body[data-view="mobile"] .mobile-table-wrap { display: block; }

    /* Compact Mobile Header (< 680px) */
    @media (max-width: 679px) {
      .meta-stamp { display: none; }
      .controls-right { display: none; }
      .mobile-more-btn { display: inline-flex; padding: 0 7px; }
      .search-box { max-width: none; min-width: 0; flex: 1 1 80px; }
      .ctrl-select.dept-jump { max-width: 108px; min-width: 0; }
      .content-area { padding: 6px 4px 0; }
    }

    /* Extra narrow phones (< 350px) */
    @media (max-width: 349px) {
      table.simple-mob-table { font-size: 9px; }
      table.simple-mob-table td.m-name-cell { font-size: 9.5px; }
    }

    /* ===== Print Styles (Always Prints Official 14-Col Excel Simple Layout) ===== */
    .print-header-only,
    .print-only {
      display: none;
    }

    @media print {
      .top-bar,
      .summary-card,
      .filter-status,
      .mobile-table-wrap,
      .tracker-bar,
      .emp-jump-popup,
      .print-hide {
        display: none !important;
      }

      html, body {
        background: #fff !important;
        margin: 0 !important;
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        zoom: 0.78;
      }

      .page-shell, .content-area {
        padding: 0 !important;
        margin: 0 !important;
      }

      .print-header-only {
        display: block !important;
        margin-bottom: 6px;
      }

      .print-header-only h2 {
        margin: 0 0 4px 0;
        font-size: 13px;
        color: #000;
      }

      .print-summary-lines {
        font-size: 9.5px;
        color: #0284c7;
        line-height: 1.4;
      }

      .print-legend-line {
        font-size: 9px;
        color: #1e293b;
        margin-top: 2px;
      }

      .pc-table-wrap {
        display: block !important;
        border: 2px solid #000 !important;
        box-shadow: none !important;
        overflow: visible !important;
      }

      .pc-table-scroll {
        overflow: visible !important;
      }

      table.simple-pc-table {
        min-width: 100% !important;
        width: 100% !important;
        font-size: 9.5px !important;
      }

      table.simple-pc-table thead {
        position: static !important;
        display: table-header-group !important;
      }

      table.simple-pc-table tfoot.print-only {
        display: table-footer-group !important;
      }

      table.simple-pc-table tr {
        page-break-inside: avoid;
        break-inside: avoid;
      }

      table.simple-pc-table th,
      table.simple-pc-table td {
        padding: 2px 3px !important;
      }
    }
  </style>
  <style id="page-style">@page { size: A4 portrait; margin: 10mm; }</style>
</head>
<body data-view="auto">
  <div class="page-shell">
    <header class="top-bar print-hide" id="topBar">
      <div class="top-bar-inner">
        <div class="title-row">
          <div class="title-group">
            <h1 class="doc-title" id="docTitleHeading"></h1>
            <span class="file-badge" id="fileBadge"></span>
          </div>
          <span class="meta-stamp" id="metaStamp"></span>
        </div>

        <!-- Always-visible 1-tap Grade Filter Bar (PC & Mobile) -->
        <div class="grade-strip" id="gradeStrip" role="tablist" aria-label="級フィルタ"></div>

        <!-- Search, Dept Jump & Options -->
        <div class="controls-row">
          <div class="controls-left">
            <div class="search-box">
              <span class="search-icon">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              </span>
              <input type="search" id="searchInput" placeholder="氏名・部署・備考検索" autocomplete="off" />
              <button type="button" class="search-clear" id="searchClearBtn" title="クリア">✕</button>
            </div>

            <select id="deptJumpSelect" class="ctrl-select dept-jump" title="指定した部署へ移動">
              <option value="">部署へ移動...</option>
            </select>

            <button type="button" id="mobileMoreBtn" class="btn-chip mobile-more-btn" aria-expanded="false">
              <span>表示・印刷</span>
              <span id="mobileMoreArrow">▾</span>
            </button>
          </div>

          <div class="controls-right">
            <button type="button" id="onlyChangesBtn" class="btn-chip" title="異動・昇任・変化のある行のみ表示">異動のみ</button>
            <button type="button" id="toggleCountBtn" class="btn-chip" title="部署・班の人数推移を表示">人数</button>
            <button type="button" id="toggleWishBtn" class="btn-chip" title="配属希望・特殊事情の全文表示を切替">希望・事情</button>

            <div class="segmented" role="group" aria-label="表示切替">
              <button type="button" data-view-btn="auto" class="active" title="画面幅に応じて自動最適化">自動</button>
              <button type="button" data-view-btn="pc" title="PC向け標準表（部署列・備考列あり）">標準</button>
              <button type="button" data-view-btn="mobile" title="スマホ向けコンパクト表（横スクロール不要）">コンパクト</button>
            </div>

            <div class="segmented" role="group" aria-label="印刷向き">
              <button type="button" data-orient-btn="portrait" class="active">A4縦</button>
              <button type="button" data-orient-btn="landscape">A4横</button>
            </div>

            <button type="button" id="printBtn" class="btn-print">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
              印刷
            </button>
          </div>
        </div>

        <!-- Mobile Extra Options Drawer -->
        <div class="mobile-drawer" id="mobileDrawer">
          <button type="button" id="onlyChangesBtnMob" class="btn-chip">異動のみ</button>
          <button type="button" id="toggleCountBtnMob" class="btn-chip">人数</button>
          <button type="button" id="toggleSubRowBtnMob" class="btn-chip active">備考行</button>
          <div class="segmented" role="group" aria-label="表示切替">
            <button type="button" data-view-btn="auto" class="active">自動</button>
            <button type="button" data-view-btn="mobile">コンパクト</button>
            <button type="button" data-view-btn="pc">標準</button>
          </div>
          <div class="segmented" role="group" aria-label="印刷向き">
            <button type="button" data-orient-btn="portrait" class="active">A4縦</button>
            <button type="button" data-orient-btn="landscape">A4横</button>
          </div>
          <button type="button" id="printBtnMob" class="btn-print">印刷 / PDF</button>
        </div>
      </div>
    </header>

    <main class="content-area">
      <div class="print-header-only" id="printHeaderArea"></div>

      <!-- Summary & Excel Legend -->
      <section class="summary-card print-hide" id="summaryCard">
        <div class="summary-header" id="summaryToggle">
          <div class="summary-kpis" id="summaryKpis"></div>
          <span class="summary-toggle" id="summaryToggleLabel">凡例・内訳 ▴</span>
        </div>
        <div class="summary-body" id="summaryBody"></div>
      </section>

      <!-- Active Filter Banner -->
      <div class="filter-status print-hide" id="filterStatusBanner">
        <span id="filterStatusText"></span>
        <button type="button" class="filter-reset-btn" id="resetFiltersBtn">リセット</button>
      </div>

      <!-- PC 14-Column Excel Simple Plan Table -->
      <section class="pc-table-wrap" id="pcTableWrap">
        <div class="pc-table-scroll">
          <table class="simple-pc-table" id="pcTable">
            <colgroup>
              <col class="c-dept" />
              <col class="c-desire" />
              <col class="c-spec" />
              <col class="c-title" />
              <col class="c-name" />
              <col class="c-grade" />
              <col class="c-years" />
              <col class="c-age" />
              <col class="c-title" />
              <col class="c-name" />
              <col class="c-grade" />
              <col class="c-years" />
              <col class="c-age" />
              <col class="c-remark" />
            </colgroup>
            <thead id="pcThead"></thead>
            <tbody id="pcTbody"></tbody>
            <tfoot class="print-only" id="pcTfoot"></tfoot>
          </table>
        </div>
      </section>

      <!-- Mobile 10-Column Slim Excel Simple Table (Zero Horizontal Scroll) -->
      <section class="mobile-table-wrap print-hide" id="mobileTableWrap">
        <table class="simple-mob-table" id="mobTable">
          <colgroup>
            <col class="m-title" />
            <col class="m-name" />
            <col class="m-grade" />
            <col class="m-years" />
            <col class="m-age" />
            <col class="m-title" />
            <col class="m-name" />
            <col class="m-grade" />
            <col class="m-years" />
            <col class="m-age" />
          </colgroup>
          <thead id="mobThead"></thead>
          <tbody id="mobTbody"></tbody>
        </table>
      </section>

      <div class="empty-state" id="emptyStateBox" style="display:none;">
        条件に一致する職員が見つかりませんでした。
      </div>
    </main>

    <!-- Selected Employee Tracker Bar -->
    <div class="tracker-bar print-hide" id="trackerBar">
      <div class="tracker-info" id="trackerInfo"></div>
      <div class="tracker-actions">
        <button type="button" class="tracker-close" id="trackerCloseBtn" title="解除">✕</button>
      </div>
    </div>

    <!-- Opposite-Year Jump Popup -->
    <div class="emp-jump-popup print-hide" id="empJumpPopup" aria-hidden="true">
      <button type="button" class="emp-jump-btn" id="empJumpBtn"></button>
    </div>
  </div>

  <script id="plan-payload" type="application/json">${safeJsonForHtmlScript(payload)}</script>
  <script>
    (function() {
      var PAYLOAD = JSON.parse(document.getElementById('plan-payload').textContent);

      function esc(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }

      var cssEsc = (window.CSS && CSS.escape)
        ? CSS.escape.bind(CSS)
        : function(s) { return String(s).replace(/([^\\w-])/g, '\\\\$1'); };

      var state = {
        filterLevel: PAYLOAD.initialFilterLevel || 0,
        onlyChanges: false,
        showCount: PAYLOAD.initialShowCount,
        showWishText: false,
        showMobSubRow: true,
        searchQuery: '',
        viewMode: 'auto',
        orientation: 'portrait',
        selectedEmpId: null,
        hoveredEmpId: null,
        summaryCollapsed: window.innerWidth < 700
      };

      var deptMapByKey = {};
      PAYLOAD.depts.forEach(function(d) { deptMapByKey[d.key] = d; });
      var groupMapByKey = {};
      PAYLOAD.groups.forEach(function(g) { groupMapByKey[g.key] = g; });

      function initStaticUI() {
        var headingText = PAYLOAD.targetYear + '年度(' + PAYLOAD.nextEraShort + ') 人事異動案';
        document.getElementById('docTitleHeading').textContent = headingText;
        document.getElementById('fileBadge').textContent = PAYLOAD.cleanBaseName;
        document.getElementById('fileBadge').title = PAYLOAD.fileName;
        document.getElementById('metaStamp').textContent = '出力: ' + PAYLOAD.printDate;

        var gradeLegendText = '【級凡例】 部:部長級　次:次長級　所:所属長級　課:課長級　Ⅲ:補佐級Ⅲ　Ⅱ:補佐級Ⅱ　Ⅰ:補佐級Ⅰ　係:係長級';

        // Print Header
        document.getElementById('printHeaderArea').innerHTML =
          '<h2>' + esc(headingText) + ' 【' + esc(PAYLOAD.cleanBaseName) + '】</h2>' +
          '<div class="print-summary-lines">' +
            '<div>【' + esc(PAYLOAD.currEraFull) + '】 ' + esc(PAYLOAD.summary.currText) + '</div>' +
            '<div>【' + esc(PAYLOAD.nextEraFull) + '】 ' + esc(PAYLOAD.summary.nextText) + '</div>' +
          '</div>' +
          '<div class="print-legend-line">' + esc(gradeLegendText) + '</div>';

        // Grade Filter Pills
        var pillsHtml = PAYLOAD.gradeFilters.map(function(f) {
          var isAll = f.level === 0;
          return '<button type="button" class="grade-pill' + (isAll ? ' all-pill' : '') + '" data-grade-lvl="' + f.level + '" data-grade-color="' + esc(f.color) + '" title="' + esc(f.fullLabel) + '">' + esc(f.shortLabel) + '</button>';
        }).join('');
        document.getElementById('gradeStrip').innerHTML = pillsHtml;

        // Summary KPIs
        var cs = PAYLOAD.summary.currStats;
        var ns = PAYLOAD.summary.nextStats;
        var diff = ns.total - cs.total;
        var diffStr = diff > 0 ? ('+' + diff) : String(diff);
        var kpiHtml =
          '<span class="kpi-tag kpi-curr">今年度 ' + cs.total + '名' + (cs.excludeCount ? '(他' + cs.excludeCount + ')' : '') + '</span>' +
          '<span style="color:#64748b;">→</span>' +
          '<span class="kpi-tag kpi-next">来年度 ' + ns.total + '名' + (ns.excludeCount ? '(他' + ns.excludeCount + ')' : '') + ' (' + diffStr + ')</span>';
        if (PAYLOAD.summary.promotedCount > 0) {
          kpiHtml += '<span class="kpi-tag kpi-promo">昇任 ' + PAYLOAD.summary.promotedCount + '名</span>';
        }
        document.getElementById('summaryKpis').innerHTML = kpiHtml;

        var legendChips = PAYLOAD.promoLegend.map(function(p) {
          return '<span class="legend-chip" style="background:' + esc(p.color) + ';">' + esc(p.short) + ':' + esc(p.label) + '</span>';
        }).join('');

        document.getElementById('summaryBody').innerHTML =
          '<div class="summary-line">【' + esc(PAYLOAD.currEraFull) + '】 ' + esc(PAYLOAD.summary.currText) + '</div>' +
          '<div class="summary-line">【' + esc(PAYLOAD.nextEraFull) + '】 ' + esc(PAYLOAD.summary.nextText) + '</div>' +
          '<div class="legend-row">' +
            '<span><strong>色凡例:</strong></span>' +
            '<span class="legend-chip swatch-transfer">異動元(今年度)</span>' +
            '<span class="legend-chip swatch-temp">臨任</span>' +
            '<span class="legend-chip swatch-retired">退職</span>' +
            legendChips +
          '</div>';

        syncSummaryUI();

        // PC Table Header (Excel Simple Design)
        document.getElementById('pcThead').innerHTML =
          '<tr class="r-top">' +
            '<th rowspan="2" class="bg-dept">部署名</th>' +
            '<th rowspan="2" class="bg-orange wish-col" title="配属希望">配属希望</th>' +
            '<th rowspan="2" class="bg-orange wish-col" title="特殊事情">特殊事情</th>' +
            '<th colspan="5" class="bg-amber b-right-med">今年度（' + esc(PAYLOAD.currEraFull) + '）</th>' +
            '<th colspan="6" class="bg-blue">来年度（' + esc(PAYLOAD.nextEraFull) + '）</th>' +
          '</tr>' +
          '<tr class="r-sub">' +
            '<th class="bg-amber">職名</th>' +
            '<th class="bg-amber">氏名</th>' +
            '<th class="bg-amber">級</th>' +
            '<th class="bg-amber">在籍</th>' +
            '<th class="bg-amber b-right-med">年齢</th>' +
            '<th class="bg-blue">職名</th>' +
            '<th class="bg-blue">氏名</th>' +
            '<th class="bg-blue">級</th>' +
            '<th class="bg-blue">在籍</th>' +
            '<th class="bg-blue">年齢</th>' +
            '<th class="bg-blue">備考</th>' +
          '</tr>';

        document.getElementById('pcTfoot').innerHTML =
          '<tr>' +
            '<td colspan="14" style="border:none;text-align:right;padding-top:6px;color:#475569;font-size:9px;">' +
              '出力ファイル名: ' + esc(PAYLOAD.fileName) + '　/　出力日時: ' + esc(PAYLOAD.printDate) +
            '</td>' +
          '</tr>';

        // Mobile Slim Table Header (10 columns = 5 Current | 5 Next)
        document.getElementById('mobThead').innerHTML =
          '<tr class="r-top">' +
            '<th colspan="5" class="bg-amber mid-div">今年度 (' + esc(PAYLOAD.currEraFull) + ')</th>' +
            '<th colspan="5" class="bg-blue">来年度 (' + esc(PAYLOAD.nextEraFull) + ')</th>' +
          '</tr>' +
          '<tr class="r-sub">' +
            '<th class="bg-amber">職名</th>' +
            '<th class="bg-amber">氏名</th>' +
            '<th class="bg-amber">級</th>' +
            '<th class="bg-amber">在籍</th>' +
            '<th class="bg-amber mid-div">歳</th>' +
            '<th class="bg-blue">職名</th>' +
            '<th class="bg-blue">氏名</th>' +
            '<th class="bg-blue">級</th>' +
            '<th class="bg-blue">在籍</th>' +
            '<th class="bg-blue">歳</th>' +
          '</tr>';
      }

      function syncSummaryUI() {
        var body = document.getElementById('summaryBody');
        var label = document.getElementById('summaryToggleLabel');
        if (state.summaryCollapsed) {
          body.classList.add('collapsed');
          label.textContent = '凡例・内訳 ▾';
        } else {
          body.classList.remove('collapsed');
          label.textContent = '凡例・内訳 ▴';
        }
      }

      function updateStickyOffset() {
        var topBar = document.getElementById('topBar');
        if (topBar) {
          document.documentElement.style.setProperty('--sticky-top', Math.floor(topBar.getBoundingClientRect().height) + 'px');
        }
      }

      function rowMatchesFilters(row) {
        var fl = state.filterLevel;
        if (fl > 0) {
          if (row.deptMaxLvl < fl || row.groupMaxLvl < fl) return false;
          var currLvl = row.curr ? row.curr.gradeLvl : 0;
          var nextLvl = row.next ? row.next.gradeLvl : 0;
          var hasEmp = Boolean(row.curr || row.next);
          if (row.isPostCell && row.rowType !== 'system') {
            if (hasEmp && currLvl < fl && nextLvl < fl) return false;
          } else {
            if (currLvl < fl && nextLvl < fl) return false;
          }
        }

        if (state.onlyChanges && !row.hasChange) return false;

        var q = state.searchQuery.trim().toLowerCase();
        if (q) {
          var dMeta = deptMapByKey[row.deptKey];
          var gMeta = row.groupKey ? groupMapByKey[row.groupKey] : null;
          var hay = [
            dMeta ? dMeta.name : '',
            gMeta ? gMeta.name : '',
            row.postName,
            row.desired,
            row.special,
            row.remark,
            row.curr ? row.curr.name : '',
            row.curr ? row.curr.title : '',
            row.curr ? row.curr.grade : '',
            row.curr ? row.curr.shortGrade : '',
            row.next ? row.next.name : '',
            row.next ? row.next.title : '',
            row.next ? row.next.grade : '',
            row.next ? row.next.shortGrade : ''
          ].join(' ').toLowerCase();

          var terms = q.split(/\\s+/).filter(Boolean);
          for (var i = 0; i < terms.length; i++) {
            if (hay.indexOf(terms[i]) === -1) return false;
          }
        }
        return true;
      }

      function renderPcTable(visibleRows) {
        var lastDeptKey = null;
        var lastGroupKey = null;
        var html = [];

        for (var i = 0; i < visibleRows.length; i++) {
          var r = visibleRows[i];
          var dMeta = deptMapByKey[r.deptKey];
          var gMeta = r.groupKey ? groupMapByKey[r.groupKey] : null;

          var isNewDept = r.deptKey !== lastDeptKey;
          var isNewGroup = !isNewDept && r.groupKey !== lastGroupKey && Boolean(r.groupKey);

          lastDeptKey = r.deptKey;
          lastGroupKey = r.groupKey;

          var deptCellHtml = '';
          var deptExtraCls = ' no-top';
          if (isNewDept && dMeta) {
            deptCellHtml = esc(dMeta.name) + (state.showCount && dMeta.countShort ? '<span class="dept-cnt">' + esc(dMeta.countShort) + '</span>' : '');
            deptExtraCls = '';
          } else if (isNewGroup && gMeta) {
            deptCellHtml = esc(gMeta.name) + (state.showCount && gMeta.countShort ? '<span class="dept-cnt">' + esc(gMeta.countShort) + '</span>' : '');
            deptExtraCls = ' is-group-label';
          }

          var trClasses = [];
          if (isNewDept) trClasses.push('is-new-dept');
          else if (isNewGroup) trClasses.push('is-new-group');
          if (r.isRetiredRow) trClasses.push('fill-retired');

          var c = r.curr;
          var n = r.next;
          var cAttr = c && c.id ? ' data-emp-id="' + esc(c.id) + '" data-emp-side="curr"' : '';
          var nAttr = !r.isAbolished && n && n.id ? ' data-emp-id="' + esc(n.id) + '" data-emp-side="next"' : '';
          var cSel = (c && state.selectedEmpId && c.id === state.selectedEmpId) ? ' emp-selected' : '';
          var nSel = (n && state.selectedEmpId && n.id === state.selectedEmpId) ? ' emp-selected' : '';

          var cTransferCls = (!r.isRetiredRow && c && c.isTransferredOut) ? ' fill-transfer' : '';
          var cNameTempCls = (c && c.isTemp) ? ' fill-temp' : '';

          var nPromoStyle = (!r.isRetiredRow && n && n.promoColor) ? ' style="background-color:' + esc(n.promoColor) + ';"' : '';
          var nTempCls = (n && n.isTemp) ? ' fill-temp' : '';

          var wishDisp = r.desired ? esc(r.desired) : '';
          var specDisp = r.special ? esc(r.special) : '';

          var nextTitleVal = r.isAbolished ? '' : (n ? n.title : '');
          var nextNameVal = r.isAbolished ? '後任なし' : (n ? n.name : '');
          var nextGradeVal = r.isAbolished ? '' : (n ? n.shortGrade : '');
          var nextYearsVal = r.isAbolished ? '' : (n ? n.years : '');
          var nextAgeVal = r.isAbolished ? '' : (n ? n.age : '');
          var abolishedCls = r.isAbolished ? ' abolished-cell' : '';

          var anchorAttr = isNewDept ? ' id="pc-dept-' + esc(r.deptKey) + '"' : '';

          html.push(
            '<tr' + (trClasses.length ? ' class="' + trClasses.join(' ') + '"' : '') + anchorAttr + '>' +
              '<td class="dept-col' + deptExtraCls + '" title="' + esc((dMeta ? dMeta.name : '') + (gMeta ? ' / ' + gMeta.name : '')) + '">' + deptCellHtml + '</td>' +
              '<td class="c-wish wish-col" title="' + esc(r.desired) + '">' + wishDisp + '</td>' +
              '<td class="c-wish wish-col" title="' + esc(r.special) + '">' + specDisp + '</td>' +
              '<td class="c-center' + cTransferCls + cSel + '"' + cAttr + ' title="' + esc(c ? c.title : '') + '">' + esc(c ? c.title : '') + '</td>' +
              '<td class="c-name' + cTransferCls + cNameTempCls + cSel + '"' + cAttr + '>' + esc(c ? c.name : '') + '</td>' +
              '<td class="c-grade' + cTransferCls + cSel + '"' + cAttr + ' title="' + esc(c ? c.grade : '') + '">' + esc(c ? c.shortGrade : '') + '</td>' +
              '<td class="c-years' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.years : '') + '</td>' +
              '<td class="c-age b-right-med' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.age : '') + '</td>' +
              '<td class="c-center' + nSel + '"' + nAttr + nPromoStyle + ' title="' + esc(nextTitleVal) + '">' + esc(nextTitleVal) + '</td>' +
              '<td class="c-name' + nTempCls + abolishedCls + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextNameVal) + '</td>' +
              '<td class="c-grade' + nSel + '"' + nAttr + nPromoStyle + ' title="' + esc(n ? n.grade : '') + '">' + esc(nextGradeVal) + '</td>' +
              '<td class="c-years' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextYearsVal) + '</td>' +
              '<td class="c-age' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextAgeVal) + '</td>' +
              '<td class="c-remark' + nTempCls + '">' + esc(r.remark) + '</td>' +
            '</tr>'
          );
        }

        document.getElementById('pcTbody').innerHTML = html.join('');
      }

      function renderMobileTable(visibleRows) {
        var lastDeptKey = null;
        var lastGroupKey = null;
        var html = [];

        for (var i = 0; i < visibleRows.length; i++) {
          var r = visibleRows[i];
          var dMeta = deptMapByKey[r.deptKey];
          var gMeta = r.groupKey ? groupMapByKey[r.groupKey] : null;

          var isNewDept = r.deptKey !== lastDeptKey;
          var isNewGroup = isNewDept ? Boolean(r.groupKey) : (r.groupKey !== lastGroupKey && Boolean(r.groupKey));

          lastDeptKey = r.deptKey;
          lastGroupKey = r.groupKey;

          if (isNewDept && dMeta) {
            var dBannerCls = 'mob-dept-row' + (dMeta.isRetiredPool ? ' is-retired-banner' : '');
            var dCountHtml = (state.showCount && dMeta.countShort)
              ? '<span style="float:right;font-weight:600;font-size:10px;opacity:0.85;">' + esc(dMeta.countShort) + '</span>'
              : '';
            html.push(
              '<tr class="' + dBannerCls + '" id="mob-dept-' + esc(r.deptKey) + '">' +
                '<td colspan="10">' + esc(dMeta.name) + dCountHtml + '</td>' +
              '</tr>'
            );
          }

          if (isNewGroup && gMeta) {
            var gCountHtml = (state.showCount && gMeta.countShort)
              ? '<span style="float:right;font-weight:600;font-size:9.5px;color:#475569;">' + esc(gMeta.countShort) + '</span>'
              : '';
            html.push(
              '<tr class="mob-group-row">' +
                '<td colspan="10">▸ ' + esc(gMeta.name) + gCountHtml + '</td>' +
              '</tr>'
            );
          }

          var c = r.curr;
          var n = r.next;
          var cAttr = c && c.id ? ' data-emp-id="' + esc(c.id) + '" data-emp-side="curr"' : '';
          var nAttr = !r.isAbolished && n && n.id ? ' data-emp-id="' + esc(n.id) + '" data-emp-side="next"' : '';
          var cSel = (c && state.selectedEmpId && c.id === state.selectedEmpId) ? ' emp-selected' : '';
          var nSel = (n && state.selectedEmpId && n.id === state.selectedEmpId) ? ' emp-selected' : '';

          var trCls = r.isRetiredRow ? ' class="fill-retired"' : '';
          var cTransferCls = (!r.isRetiredRow && c && c.isTransferredOut) ? ' fill-transfer' : '';
          var cNameTempCls = (c && c.isTemp) ? ' fill-temp' : '';

          var nPromoStyle = (!r.isRetiredRow && n && n.promoColor) ? ' style="background-color:' + esc(n.promoColor) + ';"' : '';
          var nTempCls = (n && n.isTemp) ? ' fill-temp' : '';

          var nextTitleVal = r.isAbolished ? '' : (n ? n.title : '');
          var nextNameVal = r.isAbolished ? '後任なし' : (n ? n.name : '');
          var nextGradeVal = r.isAbolished ? '' : (n ? n.shortGrade : '');
          var nextYearsVal = r.isAbolished ? '' : (n ? n.years : '');
          var nextAgeVal = r.isAbolished ? '' : (n ? n.age : '');
          var abolishedCls = r.isAbolished ? ' abolished-cell' : '';

          html.push(
            '<tr' + trCls + '>' +
              '<td class="m-title-cell' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.title : '') + '</td>' +
              '<td class="m-name-cell' + cTransferCls + cNameTempCls + cSel + '"' + cAttr + '>' + esc(c ? c.name : '') + '</td>' +
              '<td class="m-grade-cell' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.shortGrade : '') + '</td>' +
              '<td class="m-years-cell' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.years : '') + '</td>' +
              '<td class="m-age-cell mid-div' + cTransferCls + cSel + '"' + cAttr + '>' + esc(c ? c.age : '') + '</td>' +
              '<td class="m-title-cell' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextTitleVal) + '</td>' +
              '<td class="m-name-cell' + nTempCls + abolishedCls + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextNameVal) + '</td>' +
              '<td class="m-grade-cell' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextGradeVal) + '</td>' +
              '<td class="m-years-cell' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextYearsVal) + '</td>' +
              '<td class="m-age-cell' + nSel + '"' + nAttr + nPromoStyle + '>' + esc(nextAgeVal) + '</td>' +
            '</tr>'
          );

          if (state.showMobSubRow && (r.remark || r.desired || r.special)) {
            var subParts = [];
            if (r.desired) subParts.push('<span class="mob-wish-dot">' + esc(r.desired) + '</span>');
            if (r.special) subParts.push('<span class="mob-wish-dot">' + esc(r.special) + '</span>');
            if (r.remark) {
              var rmHtml = (n && n.isTemp)
                ? '<span class="mob-temp-badge">' + esc(r.remark) + '</span>'
                : esc(r.remark);
              subParts.push(rmHtml);
            }
            html.push(
              '<tr class="mob-sub-row">' +
                '<td colspan="10">' + subParts.join(' ') + '</td>' +
              '</tr>'
            );
          }
        }

        document.getElementById('mobTbody').innerHTML = html.join('');
      }

      function updateDeptJump(visibleRows) {
        var seen = {};
        var list = [];
        visibleRows.forEach(function(r) {
          if (!seen[r.deptKey]) {
            seen[r.deptKey] = true;
            var d = deptMapByKey[r.deptKey];
            if (d) list.push(d);
          }
        });
        var sel = document.getElementById('deptJumpSelect');
        var html = '<option value="">部署へ移動 (' + list.length + ')...</option>';
        list.forEach(function(d) {
          html += '<option value="' + esc(d.key) + '">' + esc(d.name) + (state.showCount && d.countShort ? ' (' + esc(d.countShort) + ')' : '') + '</option>';
        });
        sel.innerHTML = html;
      }

      function syncControls(visibleCount) {
        // Grade pills
        document.querySelectorAll('.grade-pill').forEach(function(btn) {
          var lvl = parseInt(btn.getAttribute('data-grade-lvl'), 10) || 0;
          var isActive = lvl === state.filterLevel;
          btn.classList.toggle('active', isActive);
          if (isActive && lvl > 0) {
            btn.style.backgroundColor = btn.getAttribute('data-grade-color') || '#dbeafe';
          } else if (lvl > 0) {
            btn.style.backgroundColor = '';
          }
        });

        document.getElementById('onlyChangesBtn').classList.toggle('active', state.onlyChanges);
        document.getElementById('onlyChangesBtnMob').classList.toggle('active', state.onlyChanges);
        document.getElementById('toggleCountBtn').classList.toggle('active', state.showCount);
        document.getElementById('toggleCountBtnMob').classList.toggle('active', state.showCount);
        document.getElementById('toggleWishBtn').classList.toggle('active', state.showWishText);
        document.getElementById('toggleSubRowBtnMob').classList.toggle('active', state.showMobSubRow);
        document.body.classList.toggle('show-wish-text', state.showWishText);

        document.getElementById('searchClearBtn').style.display = state.searchQuery ? 'flex' : 'none';

        document.body.setAttribute('data-view', state.viewMode);
        document.querySelectorAll('[data-view-btn]').forEach(function(btn) {
          btn.classList.toggle('active', btn.getAttribute('data-view-btn') === state.viewMode);
        });

        document.querySelectorAll('[data-orient-btn]').forEach(function(btn) {
          btn.classList.toggle('active', btn.getAttribute('data-orient-btn') === state.orientation);
        });

        var activeLabels = [];
        if (state.filterLevel > 0) {
          var fObj = PAYLOAD.gradeFilters.find(function(x) { return x.level === state.filterLevel; });
          if (fObj) activeLabels.push('「' + fObj.fullLabel + '」');
        }
        if (state.onlyChanges) activeLabels.push('「異動のみ」');
        if (state.searchQuery.trim()) activeLabels.push('検索：「' + state.searchQuery.trim() + '」');

        var banner = document.getElementById('filterStatusBanner');
        if (activeLabels.length > 0) {
          banner.classList.add('visible');
          document.getElementById('filterStatusText').textContent =
            '表示中：' + activeLabels.join(' ＋ ') + ' （' + visibleCount + '行）';
        } else {
          banner.classList.remove('visible');
        }

        var isEmpty = visibleCount === 0;
        document.getElementById('emptyStateBox').style.display = isEmpty ? 'block' : 'none';
        document.getElementById('pcTableWrap').style.display = isEmpty ? 'none' : '';
        document.getElementById('mobileTableWrap').style.display = isEmpty ? 'none' : '';

        updateTrackerBar();
      }

      function getActiveTrackerEmpId() {
        return state.hoveredEmpId || state.selectedEmpId || null;
      }

      function renderGradeBadge(label, color) {
        if (!label) return '';
        if (color) {
          return '<span class="tracker-grade" style="background:' + esc(color) + ';">' + esc(label) + '</span>';
        }
        return '<span class="tracker-grade is-general">' + esc(label) + '</span>';
      }

      function updateTrackerBar() {
        var bar = document.getElementById('trackerBar');
        var empId = getActiveTrackerEmpId();
        if (!empId || !PAYLOAD.empMeta[empId]) {
          bar.classList.remove('visible');
          return;
        }
        var m = PAYLOAD.empMeta[empId];
        var transferHtml = '';
        if (m.isNoTransfer) {
          transferHtml =
            '<div class="tracker-stay">' +
              '<span class="tracker-none">異動なし</span>' +
              '<span class="tracker-text">' + esc(m.currPlace || m.currLoc || '') + '</span>' +
              renderGradeBadge(m.currGradeLabel, m.currGradeColor) +
            '</div>';
        } else {
          var currEra = PAYLOAD.currEraShort || '';
          var nextEra = PAYLOAD.nextEraShort || '';
          transferHtml =
            '<div class="tracker-transfer">' +
              '<div class="tracker-line"><span class="tracker-era is-curr">' + esc(currEra) + '：</span><span class="tracker-text">' + esc(m.currPlace || m.currLoc || '') + '</span>' + renderGradeBadge(m.currGradeLabel, m.currGradeColor) + '</div>' +
              '<div class="tracker-line"><span class="tracker-era is-next">' + esc(nextEra) + '：</span><span class="tracker-text">' + esc(m.nextPlace || m.nextLoc || '') + '</span>' + renderGradeBadge(m.nextGradeLabel, m.nextGradeColor) + '</div>' +
            '</div>';
        }
        var extraParts = [];
        if (m.desired) extraParts.push(m.desired);
        if (m.special) extraParts.push(m.special);
        var extraHtml = extraParts.length ? '<span class="tracker-extra">' + esc(extraParts.join(' / ')) + '</span>' : '';

        document.getElementById('trackerInfo').innerHTML =
          '<span class="tracker-name">' + esc(m.name) + (m.currAge ? ' (' + esc(m.currAge) + ')' : '') + '</span>' +
          transferHtml +
          extraHtml;

        bar.classList.add('visible');
      }

      function renderAll() {
        hideJumpPopup();
        state.hoveredEmpId = null;
        var visibleRows = PAYLOAD.rows.filter(rowMatchesFilters);
        renderPcTable(visibleRows);
        renderMobileTable(visibleRows);
        updateDeptJump(visibleRows);
        syncControls(visibleRows.length);
        updateStickyOffset();
      }

      function isMobileTableVisible() {
        return window.getComputedStyle(document.getElementById('mobileTableWrap')).display !== 'none';
      }

      function findEmpSideCell(empId, isNext) {
        if (!empId) return null;
        var isMob = isMobileTableVisible();
        var container = isMob ? document.getElementById('mobileTableWrap') : document.getElementById('pcTableWrap');
        if (!container) return null;
        var side = isNext ? 'next' : 'curr';
        return container.querySelector('td[data-emp-id="' + cssEsc(empId) + '"][data-emp-side="' + side + '"]');
      }

      function jumpToEmpSide(empId, isNext) {
        var target = findEmpSideCell(empId, isNext);
        if (!target) return;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var rowEl = target.closest('tr') || target;
        rowEl.classList.remove('flash-target');
        void rowEl.offsetWidth;
        rowEl.classList.add('flash-target');

        var isMob = isMobileTableVisible();
        var container = isMob ? document.getElementById('mobileTableWrap') : document.getElementById('pcTableWrap');
        var side = isNext ? 'next' : 'curr';
        if (container) {
          container.querySelectorAll('td[data-emp-id="' + cssEsc(empId) + '"][data-emp-side="' + side + '"]').forEach(function(cell) {
            cell.classList.remove('flash-cell');
            void cell.offsetWidth;
            cell.classList.add('flash-cell');
          });
        }
      }

      var jumpPopupEl = null;
      var jumpBtnEl = null;
      var jumpHideTimer = null;
      var jumpPopupState = { empId: null, toNext: true, anchorEl: null };

      function getJumpPopupEls() {
        if (!jumpPopupEl) jumpPopupEl = document.getElementById('empJumpPopup');
        if (!jumpBtnEl) jumpBtnEl = document.getElementById('empJumpBtn');
      }

      function cancelJumpHideTimer() {
        if (jumpHideTimer) {
          clearTimeout(jumpHideTimer);
          jumpHideTimer = null;
        }
      }

      function hideJumpPopup() {
        cancelJumpHideTimer();
        getJumpPopupEls();
        jumpPopupState = { empId: null, toNext: true, anchorEl: null };
        if (jumpPopupEl) {
          jumpPopupEl.classList.remove('visible');
          jumpPopupEl.setAttribute('aria-hidden', 'true');
        }
      }

      function scheduleHideJumpPopup() {
        cancelJumpHideTimer();
        jumpHideTimer = setTimeout(hideJumpPopup, 150);
      }

      function positionJumpPopup(anchorEl) {
        getJumpPopupEls();
        if (!jumpPopupEl || !anchorEl) return;
        jumpPopupEl.style.left = '0px';
        jumpPopupEl.style.top = '0px';

        var rect = anchorEl.getBoundingClientRect();
        var vw = window.innerWidth || document.documentElement.clientWidth;
        var vh = window.innerHeight || document.documentElement.clientHeight;
        var popW = jumpPopupEl.offsetWidth;
        var popH = jumpPopupEl.offsetHeight;
        var pad = 4;

        var topBar = document.getElementById('topBar');
        var safeTop = topBar ? Math.max(0, topBar.getBoundingClientRect().bottom) : 0;
        var theadEl = document.getElementById(isMobileTableVisible() ? 'mobThead' : 'pcThead');
        if (theadEl) {
          var theadPos = window.getComputedStyle(theadEl).position;
          if (theadPos === 'sticky' || theadPos === 'fixed') {
            safeTop = Math.max(safeTop, Math.max(0, theadEl.getBoundingClientRect().bottom));
          }
        }

        var left = rect.left + (rect.width - popW) / 2;
        if (left + popW > vw - pad) left = vw - popW - pad;
        if (left < pad) left = pad;

        var top = rect.top - popH;
        if (top < safeTop) {
          top = rect.bottom;
          if (top + popH > vh - pad) {
            top = Math.max(pad, Math.min(rect.top - popH, vh - popH - pad));
          }
        }
        if (top + popH > vh - pad) top = Math.max(pad, vh - popH - pad);
        if (top < pad) top = pad;

        jumpPopupEl.style.left = Math.round(left) + 'px';
        jumpPopupEl.style.top = Math.round(top) + 'px';
      }

      function showJumpPopup(empId, side, anchorEl) {
        cancelJumpHideTimer();
        getJumpPopupEls();
        if (!jumpPopupEl || !jumpBtnEl || !empId || !side || !anchorEl) {
          hideJumpPopup();
          return;
        }
        var toNext = (side === 'curr');
        var targetCell = findEmpSideCell(empId, toNext);
        var anchorTr = anchorEl.closest('tr');
        if (!targetCell || (anchorTr && targetCell.closest('tr') === anchorTr)) {
          hideJumpPopup();
          return;
        }
        jumpBtnEl.textContent = toNext ? '来年度へ' : '今年度へ';
        jumpBtnEl.className = 'emp-jump-btn ' + (toNext ? 'to-next' : 'to-curr');
        jumpPopupEl.classList.add('visible');
        jumpPopupEl.setAttribute('aria-hidden', 'false');
        jumpPopupState = { empId: empId, toNext: toNext, anchorEl: anchorEl };
        positionJumpPopup(anchorEl);
      }

      var lastTouchTs = 0;

      function setHoverEmp(empId) {
        var nextId = empId || null;
        if (state.hoveredEmpId === nextId) return;
        state.hoveredEmpId = nextId;
        document.querySelectorAll('.emp-hover').forEach(function(el) { el.classList.remove('emp-hover'); });
        if (nextId) {
          document.querySelectorAll('[data-emp-id="' + cssEsc(nextId) + '"]').forEach(function(el) {
            el.classList.add('emp-hover');
          });
        }
        updateTrackerBar();
      }

      function selectEmp(empId) {
        state.selectedEmpId = empId || null;
        document.querySelectorAll('.emp-selected').forEach(function(el) { el.classList.remove('emp-selected'); });
        if (state.selectedEmpId) {
          document.querySelectorAll('[data-emp-id="' + cssEsc(state.selectedEmpId) + '"]').forEach(function(el) {
            el.classList.add('emp-selected');
          });
        }
        updateTrackerBar();
      }

      function toggleSelectEmp(empId) {
        if (!empId) return;
        selectEmp(state.selectedEmpId === empId ? null : empId);
      }

      function bindEvents() {
        document.addEventListener('mouseover', function(e) {
          if (Date.now() - lastTouchTs <= 700) return;
          var targetEl = e.target && e.target.closest ? e.target : null;
          if (targetEl && targetEl.closest('#empJumpPopup')) {
            cancelJumpHideTimer();
            if (jumpPopupState.empId) setHoverEmp(jumpPopupState.empId);
            return;
          }
          if (targetEl && targetEl.closest('#trackerBar')) {
            hideJumpPopup();
            return;
          }
          var el = targetEl ? targetEl.closest('td[data-emp-id]') : null;
          if (el) {
            var empId = el.getAttribute('data-emp-id');
            var side = el.getAttribute('data-emp-side');
            setHoverEmp(empId);
            showJumpPopup(empId, side, el);
          } else {
            setHoverEmp(null);
            scheduleHideJumpPopup();
          }
        });

        document.addEventListener('mouseout', function(e) {
          if (!e.relatedTarget) {
            setHoverEmp(null);
            hideJumpPopup();
          }
        });

        document.addEventListener('touchstart', function() {
          lastTouchTs = Date.now();
          setHoverEmp(null);
          hideJumpPopup();
        }, { passive: true });

        document.addEventListener('click', function(e) {
          var gradeBtn = e.target.closest('.grade-pill');
          if (gradeBtn) {
            state.filterLevel = parseInt(gradeBtn.getAttribute('data-grade-lvl'), 10) || 0;
            renderAll();
            return;
          }
          var empEl = e.target.closest('[data-emp-id]');
          if (empEl) {
            toggleSelectEmp(empEl.getAttribute('data-emp-id'));
          }
        });

        document.addEventListener('keydown', function(e) {
          if (e.key === 'Escape') {
            setHoverEmp(null);
            hideJumpPopup();
            if (state.selectedEmpId) toggleSelectEmp(state.selectedEmpId);
          }
        });

        document.getElementById('summaryToggle').addEventListener('click', function() {
          state.summaryCollapsed = !state.summaryCollapsed;
          syncSummaryUI();
        });

        var searchInput = document.getElementById('searchInput');
        searchInput.addEventListener('input', function(e) {
          state.searchQuery = e.target.value;
          renderAll();
        });
        document.getElementById('searchClearBtn').addEventListener('click', function() {
          state.searchQuery = '';
          searchInput.value = '';
          renderAll();
          searchInput.focus();
        });

        document.getElementById('deptJumpSelect').addEventListener('change', function(e) {
          var key = e.target.value;
          if (!key) return;
          var isMob = isMobileTableVisible();
          var targetEl = document.getElementById((isMob ? 'mob-dept-' : 'pc-dept-') + key);
          if (targetEl) {
            var theadH = document.getElementById(isMob ? 'mobThead' : 'pcThead').offsetHeight;
            var offset = document.getElementById('topBar').offsetHeight + theadH + 4;
            var y = targetEl.getBoundingClientRect().top + window.scrollY - offset;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
          }
          e.target.value = '';
        });

        document.getElementById('mobileMoreBtn').addEventListener('click', function() {
          var drawer = document.getElementById('mobileDrawer');
          var isOpen = drawer.classList.toggle('open');
          this.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          document.getElementById('mobileMoreArrow').textContent = isOpen ? '▴' : '▾';
          updateStickyOffset();
        });

        function toggleChanges() { state.onlyChanges = !state.onlyChanges; renderAll(); }
        document.getElementById('onlyChangesBtn').addEventListener('click', toggleChanges);
        document.getElementById('onlyChangesBtnMob').addEventListener('click', toggleChanges);

        function toggleCount() { state.showCount = !state.showCount; renderAll(); }
        document.getElementById('toggleCountBtn').addEventListener('click', toggleCount);
        document.getElementById('toggleCountBtnMob').addEventListener('click', toggleCount);

        document.getElementById('toggleWishBtn').addEventListener('click', function() {
          state.showWishText = !state.showWishText;
          renderAll();
        });

        document.getElementById('toggleSubRowBtnMob').addEventListener('click', function() {
          state.showMobSubRow = !state.showMobSubRow;
          renderAll();
        });

        document.getElementById('resetFiltersBtn').addEventListener('click', function() {
          state.filterLevel = 0;
          state.onlyChanges = false;
          state.searchQuery = '';
          document.getElementById('searchInput').value = '';
          renderAll();
        });

        document.querySelectorAll('[data-view-btn]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            setHoverEmp(null);
            hideJumpPopup();
            state.viewMode = btn.getAttribute('data-view-btn');
            syncControls(PAYLOAD.rows.filter(rowMatchesFilters).length);
            updateStickyOffset();
          });
        });

        document.querySelectorAll('[data-orient-btn]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            state.orientation = btn.getAttribute('data-orient-btn');
            var pageStyle = document.getElementById('page-style');
            if (pageStyle) pageStyle.textContent = '@page { size: A4 ' + state.orientation + '; margin: 10mm; }';
            syncControls(PAYLOAD.rows.filter(rowMatchesFilters).length);
          });
        });

        document.getElementById('printBtn').addEventListener('click', function() { window.print(); });
        document.getElementById('printBtnMob').addEventListener('click', function() { window.print(); });

        document.getElementById('empJumpBtn').addEventListener('click', function(e) {
          e.stopPropagation();
          var empId = jumpPopupState.empId;
          var toNext = jumpPopupState.toNext;
          hideJumpPopup();
          if (empId) {
            setHoverEmp(null);
            selectEmp(empId);
            jumpToEmpSide(empId, toNext);
          }
        });
        document.getElementById('trackerCloseBtn').addEventListener('click', function() {
          if (state.selectedEmpId) toggleSelectEmp(state.selectedEmpId);
          setHoverEmp(null);
          hideJumpPopup();
        });

        window.addEventListener('scroll', hideJumpPopup, { passive: true });
        var pcScrollEl = document.querySelector('.pc-table-scroll');
        if (pcScrollEl) {
          pcScrollEl.addEventListener('scroll', hideJumpPopup, { passive: true });
        }
        window.addEventListener('resize', function() {
          updateStickyOffset();
          hideJumpPopup();
        });
        window.addEventListener('blur', function() {
          setHoverEmp(null);
          hideJumpPopup();
        });
        window.addEventListener('beforeprint', function() {
          setHoverEmp(null);
          hideJumpPopup();
        });
      }

      initStaticUI();
      bindEvents();
      renderAll();
    })();
  </script>
</body>
</html>`;
}
