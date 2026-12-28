import { GRADE_LEVELS } from '../constants/config.js';
import {
  buildDeptMap,
  buildHonchoDeptIdSet,
  calculateAge,
  calculateGradeYears,
  formatOfficialPostLabel,
  getEmpTitleYears,
  getGradeLevel,
  isAssistant2Grade,
  isAssistant3Grade,
  isTempRemark,
  resolveOfficialTitle,
  traverseOrgTree
} from './helpers.js';

export const getOfficialBaseGrade = (grade) => {
  const g = String(grade || '').trim();
  if (!g) return '';
  if (g.includes('部長級')) return '部長級';
  if (g.includes('次長級')) return '次長級';
  if (g.includes('所属長級') || g.includes('課長級')) return '課長級';
  if (g.includes('補佐級') || g.includes('班長級')) return '補佐級';
  if (g.includes('係長級')) return '係長級';
  return g;
};

const BASE_GRADE_RANK = {
  '部長級': 4,
  '次長級': 3,
  '課長級': 2,
  '補佐級': 1,
  '係長級': 0
};

const resolvePostTitle = (deptObj, postId, groupId, groupPostId, title, isNext) => {
  if (!deptObj || deptObj.id === 'unassigned' || deptObj.id === 'retired') return '';
  let postName = '';
  if (postId) {
    const pObj = (deptObj.posts || []).find(p => p.id === postId);
    if (pObj) {
      postName = (isNext && pObj.nextName && pObj.nextName.trim())
        ? pObj.nextName.trim()
        : (pObj.name || '').trim();
    }
  }
  if (groupId) {
    const gObj = (deptObj.groups || []).find(g => g.id === groupId);
    if (gObj && !postName && groupPostId) {
      const gpObj = (gObj.posts || []).find(gp => gp.id === groupPostId);
      if (gpObj) {
        postName = (isNext && gpObj.nextName && gpObj.nextName.trim())
          ? gpObj.nextName.trim()
          : (gpObj.name || '').trim();
      }
    }
  }
  return resolveOfficialTitle(title, postName);
};

const formatDeptAndTitle = (deptObj, postId, groupId, groupPostId, title, isNext) => {
  if (!deptObj || deptObj.id === 'unassigned' || deptObj.id === 'retired') return '';
  const dName = (isNext && deptObj.nextName && deptObj.nextName.trim())
    ? deptObj.nextName.trim()
    : (deptObj.name || '').trim();
  let gName = '';
  if (groupId) {
    const gObj = (deptObj.groups || []).find(g => g.id === groupId);
    if (gObj) {
      gName = (isNext && gObj.nextName && gObj.nextName.trim())
        ? gObj.nextName.trim()
        : (gObj.name || '').trim();
    }
  }
  return formatOfficialPostLabel(dName, gName, resolvePostTitle(deptObj, postId, groupId, groupPostId, title, isNext));
};

const isJuniorGeneralTitle = (title) => {
  const t = String(title || '').trim();
  if (!t) return false;
  if (/副主査|主査|副主任|主任|班長|課長|副課長|室長|副室長|主幹|参事|部長|副部長|次長|局長|副局長|場長|副場長|所長|副所長|総括|専門|企画/.test(t)) {
    return false;
  }
  return t === '技師' || t === '研究員' || t === '主事' || t.includes('技師') || t.includes('研究員') || t.includes('主事');
};

const compareAgeDesc = (a, b) => {
  const hasAgeA = a.age !== '' && a.age != null && !isNaN(Number(a.age));
  const hasAgeB = b.age !== '' && b.age != null && !isNaN(Number(b.age));
  if (hasAgeA && !hasAgeB) return -1;
  if (!hasAgeA && hasAgeB) return 1;
  if (hasAgeA && hasAgeB) {
    return Number(b.age) - Number(a.age);
  }
  return 0;
};

const compareBirthDateAsc = (a, b) => {
  const bdA = a.emp?.birthDate || '';
  const bdB = b.emp?.birthDate || '';
  if (bdA && bdB && bdA !== bdB) {
    return bdA < bdB ? -1 : 1;
  }
  return 0;
};

const sortPromotionRows = (rows) => {
  rows.sort((a, b) => {
    if (b.baseRank !== a.baseRank) return b.baseRank - a.baseRank;

    const ageDiff = compareAgeDesc(a, b);
    if (ageDiff !== 0) return ageDiff;

    const gyDiff = (Number(b.gradeYears) || 0) - (Number(a.gradeYears) || 0);
    if (gyDiff !== 0) return gyDiff;

    if (b.currLevel !== a.currLevel) return b.currLevel - a.currLevel;

    if (a.orgOrder !== b.orgOrder) return a.orgOrder - b.orgOrder;

    const bdDiff = compareBirthDateAsc(a, b);
    if (bdDiff !== 0) return bdDiff;

    return a.oldPost.localeCompare(b.oldPost, 'ja');
  });
};

const sortAdvancementRows = (rows) => {
  rows.sort((a, b) => {
    if (b.baseRank !== a.baseRank) return b.baseRank - a.baseRank;

    if (b.nextLevel !== a.nextLevel) return b.nextLevel - a.nextLevel;

    const ageDiff = compareAgeDesc(a, b);
    if (ageDiff !== 0) return ageDiff;

    const tyDiff = (Number(b.titleYears) || 0) - (Number(a.titleYears) || 0);
    if (tyDiff !== 0) return tyDiff;

    if (a.orgOrder !== b.orgOrder) return a.orgOrder - b.orgOrder;

    const bdDiff = compareBirthDateAsc(a, b);
    if (bdDiff !== 0) return bdDiff;

    return a.oldPost.localeCompare(b.oldPost, 'ja');
  });
};

/**
 * 新指定職（補佐級II(班長)以上）および指定職以外の「昇任者一覧」「昇格者一覧」を抽出する
 * - 昇任: 格付区分（部長級・次長級・課長級・補佐級・係長級）自体が上位へ上がる者
 * - 昇格: 同一の格付区分内でより上位の職（主任→班長、主任→補佐兼班長、本庁の班長→補佐兼班長、課長級→所属長級 ※林業試験場以下の補佐級II→補佐級IIIは除外）へ上がる者、および指定職以外の技師・研究員・主事→副主査
 */
export const extractDesignatedPromoLists = (employees = [], departments = [], targetYear) => {
  const designatedMinLevel = GRADE_LEVELS['補佐級II(班長)'] || 5;
  const assistant2Level = GRADE_LEVELS['補佐級II(班長)'] || 5;
  const assistant3Level = GRADE_LEVELS['補佐級III(補佐兼班長)'] || 6;
  const honchoDeptIds = buildHonchoDeptIdSet(departments);
  const deptById = {};
  (departments || []).forEach(d => {
    deptById[d.id] = d;
  });

  const activeEmployees = (employees || []).filter(e => e && !e.isArchived);
  const normalizedDepartments = (departments || []).filter(Boolean).map(d => ({
    ...d,
    posts: d.posts || [],
    groups: (d.groups || []).map(g => ({
      ...g,
      posts: g.posts || []
    }))
  }));
  const { deptMap, currMap, nextMap } = buildDeptMap(normalizedDepartments, activeEmployees);
  const currOrderMap = {};
  const nextOrderMap = {};
  let orgIdx = 0;
  traverseOrgTree(normalizedDepartments, deptMap, currMap, nextMap, 0, (dept, group, title, curr, nxt, type) => {
    if (type === 'system') return;
    if (curr) currOrderMap[curr.id] = orgIdx;
    if (nxt) nextOrderMap[nxt.id] = orgIdx;
    orgIdx++;
  });

  const promotionRows = [];
  const advancementRows = [];
  const nonDesignatedPromotionRows = [];
  const nonDesignatedAdvancementRows = [];

  (employees || []).forEach(emp => {
    if (!emp || emp.isArchived) return;
    if (!emp.departmentId || emp.departmentId === 'retired' || emp.departmentId === 'unassigned') return;
    if (!emp.currentDeptId || emp.currentDeptId === 'retired' || emp.currentDeptId === 'unassigned') return;
    if (emp.nextDept === '退職' || emp.currentDept === '退職') return;
    if (emp.nextExclude && String(emp.nextExclude).trim() !== '') return;
    if (isTempRemark(emp.nextEmploymentType)) return;

    const cLevel = getGradeLevel(emp.currentGrade);
    const nLevel = getGradeLevel(emp.nextGrade);
    const currBase = getOfficialBaseGrade(emp.currentGrade);
    const nextBase = getOfficialBaseGrade(emp.nextGrade);
    const currRank = BASE_GRADE_RANK[currBase] ?? -1;
    const nextRank = BASE_GRADE_RANK[nextBase] ?? -1;
    const isDesignated = nLevel >= designatedMinLevel;

    const cDept = deptById[emp.currentDeptId];
    const nDept = deptById[emp.departmentId];

    if (nLevel > cLevel) {
      const oldPost = formatDeptAndTitle(cDept, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, emp.currentTitle, false);
      const newPost = formatDeptAndTitle(nDept, emp.postId, emp.groupId, emp.groupPostId, emp.nextTitle, true);
      const age = calculateAge(emp.birthDate, targetYear) ?? '';
      const orgOrder = currOrderMap[emp.id] ?? nextOrderMap[emp.id] ?? Number.MAX_SAFE_INTEGER;

      if (nextRank > currRank) {
        // 昇任（部長級・次長級・課長級・補佐級・係長級の格付が上がる場合）
        const row = {
          emp,
          gradeLabel: nextBase || '一般',
          baseRank: nextRank,
          currLevel: cLevel,
          nextLevel: nLevel,
          orgOrder,
          name: emp.name || '',
          oldPost,
          newPost,
          age,
          gradeYears: calculateGradeYears(emp, targetYear, { treatAssistant3AsAssistant2: true })
        };
        if (isDesignated) {
          promotionRows.push(row);
        } else {
          nonDesignatedPromotionRows.push(row);
        }
      } else if (nextRank === currRank) {
        if (isDesignated) {
          const isAssistant2To3 =
            (cLevel === assistant2Level && nLevel === assistant3Level) ||
            (isAssistant2Grade(emp.currentGrade) && isAssistant3Grade(emp.nextGrade));
          if (isAssistant2To3 && !honchoDeptIds.has(emp.departmentId)) return;

          // 昇格（同一格付内で上位の職へ任用される場合：主任→班長、主任→補佐兼班長、本庁の班長→補佐兼班長、課長級→所属長級 ※林業試験場以下の補佐級II→補佐級IIIは除外）
          advancementRows.push({
            emp,
            gradeLabel: nextBase,
            baseRank: nextRank,
            nextLevel: nLevel,
            orgOrder,
            name: emp.name || '',
            age,
            oldPost,
            titleYears: getEmpTitleYears(emp),
            newPost
          });
        } else {
          nonDesignatedAdvancementRows.push({
            emp,
            gradeLabel: nextBase || '一般',
            baseRank: nextRank,
            nextLevel: nLevel,
            orgOrder,
            name: emp.name || '',
            age,
            oldPost,
            titleYears: getEmpTitleYears(emp),
            newPost
          });
        }
      }
    } else if (nLevel === cLevel && currRank === -1 && nextRank === -1) {
      const nextRemark = String(emp.nextEmploymentType || '');
      const isNonRegular = isTempRemark(nextRemark) || /再任用|再フル|再短|定年前|役職定年/.test(nextRemark);
      if (isNonRegular) return;

      const currResolvedTitle = resolvePostTitle(cDept, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, emp.currentTitle, false);
      const nextResolvedTitle = resolvePostTitle(nDept, emp.postId, emp.groupId, emp.groupPostId, emp.nextTitle, true);
      if (isJuniorGeneralTitle(currResolvedTitle) && nextResolvedTitle.includes('副主査')) {
        const oldPost = formatDeptAndTitle(cDept, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, emp.currentTitle, false);
        const newPost = formatDeptAndTitle(nDept, emp.postId, emp.groupId, emp.groupPostId, emp.nextTitle, true);
        const age = calculateAge(emp.birthDate, targetYear) ?? '';
        const orgOrder = currOrderMap[emp.id] ?? nextOrderMap[emp.id] ?? Number.MAX_SAFE_INTEGER;
        nonDesignatedAdvancementRows.push({
          emp,
          gradeLabel: '一般',
          baseRank: -1,
          nextLevel: nLevel,
          orgOrder,
          name: emp.name || '',
          age,
          oldPost,
          titleYears: getEmpTitleYears(emp),
          newPost
        });
      }
    }
  });

  sortPromotionRows(promotionRows);
  sortPromotionRows(nonDesignatedPromotionRows);
  sortAdvancementRows(advancementRows);
  sortAdvancementRows(nonDesignatedAdvancementRows);

  return { promotionRows, advancementRows, nonDesignatedPromotionRows, nonDesignatedAdvancementRows };
};
