import {
  parseJapaneseDate,
  parseCSVRow,
  downloadFile,
  sanitizeCsvCell,
  calculateAge,
  parsePromoDate,
  getEraFormattedYear,
  extractYearFromHeader
} from '../../../utils/helpers.js';
import { buildDeptLookup, formatTargetYearHistory } from './bulkEditColumns.js';

export const downloadBulkTemplate = (historyYears) => {
  const headers = [
    "職員番号", "性別", "氏名", "フリガナ", "生年月日", "最終学歴", "採用年月日", "特記事項", "配属希望", "特殊事情",
    "【今年度】部署名", "【今年度】ポスト・班名", "【今年度】班内ポスト名", "【今年度】職名", "【今年度】級", "【今年度】年数", "【今年度】詳細", "【今年度】備考", "【今年度】他カウント除外",
    "【来年度】部署名", "【来年度】ポスト・班名", "【来年度】班内ポスト名", "【来年度】職名", "【来年度】級", "【来年度】年数", "【来年度】詳細", "【来年度】備考", "【来年度】他カウント除外",
    "【昇進年度】係長級(主査)", "【昇進年度】補佐級I(主任)", "【昇進年度】補佐級II(班長)", "【昇進年度】補佐級III", "【昇進年度】課長級", "【昇進年度】所属長級", "【昇進年度】次長級", "【昇進年度】部長級",
    ...historyYears.map(y => getEraFormattedYear(y))
  ].join(',');
  const sampleRow = `000001,男,和歌山 太郎,ワカヤマ タロウ,S60.01.01,和歌山大学,H20.04.01,特になし,企画課,介護,森林整備課,緑化推進班,班長,班長,補佐級II(班長),1,1,,技術職,森林整備課,緑化推進班,班長,班長,補佐級II(班長),2,1+1,,技術職,2015,2018,2022,,,,,` + historyYears.map(() => ',').join('');
  const content = "\uFEFF" + headers + "\n" + sampleRow + "\n";
  downloadFile(content, 'text/csv;charset=utf-8;', '職員一括編集_ひな型.csv');
};

export const exportBulkCSV = (emps, localDepts, historyYears, targetYear) => {
  const headers = [
    "職員番号", "性別", "氏名", "フリガナ", "生年月日", "最終学歴", "採用年月日", "特記事項", "配属希望", "特殊事情",
    "【今年度】部署名", "【今年度】ポスト・班名", "【今年度】班内ポスト名", "【今年度】職名", "【今年度】級", "【今年度】年数", "【今年度】詳細", "【今年度】備考", "【今年度】他カウント除外",
    "【来年度】部署名", "【来年度】ポスト・班名", "【来年度】班内ポスト名", "【来年度】職名", "【来年度】級", "【来年度】年数", "【来年度】詳細", "【来年度】備考", "【来年度】他カウント除外",
    "【昇進年度】係長級(主査)", "【昇進年度】補佐級I(主任)", "【昇進年度】補佐級II(班長)", "【昇進年度】補佐級III", "【昇進年度】課長級", "【昇進年度】所属長級", "【昇進年度】次長級", "【昇進年度】部長級",
    ...historyYears.map(y => getEraFormattedYear(y))
  ];
  const deptLookup = buildDeptLookup(localDepts);
  const { detailById } = deptLookup;

  const resolvePlacementNames = (dId, pId, gId, gpId) => {
    let dName = '';
    let pName = '';
    let gpName = '';
    const detail = detailById.get(dId);
    if (detail) {
      dName = detail.dept.name;
      if (pId) {
        const pst = detail.postById.get(pId);
        if (pst) pName = pst.name;
      } else if (gId) {
        const gInfo = detail.groupById.get(gId);
        if (gInfo) {
          pName = gInfo.group.name;
          if (gpId) {
            const gpst = gInfo.postById.get(gpId);
            if (gpst) gpName = gpst.name;
          }
        }
      }
    }
    return { dName, pName, gpName };
  };

  const rows = emps.map(emp => {
    const curr = resolvePlacementNames(emp.currentDeptId, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId);
    const next = resolvePlacementNames(emp.departmentId, emp.postId, emp.groupId, emp.groupPostId);

    const histMap = new Map();
    if (emp.history && emp.history.length > 0) {
      for (let i = 0; i < emp.history.length; i++) {
        const h = emp.history[i];
        histMap.set(Number(h.year), h.department || '');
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
      curr.dName,
      curr.pName,
      curr.gpName,
      emp.currentTitle || '',
      emp.currentGrade || '',
      emp.currentYears || 0,
      emp.currentSkillsStr || '',
      emp.currentEmploymentType || '',
      emp.currentExclude || '',
      next.dName,
      next.pName,
      next.gpName,
      emp.nextTitle || '',
      emp.nextGrade || '',
      emp.nextYears || 0,
      emp.nextSkillsStr || '',
      emp.nextEmploymentType || '',
      emp.nextExclude || '',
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
          return formatTargetYearHistory(deptLookup, emp);
        }
        return histMap.get(year) || '';
      })
    ];
    return row.map(cell => sanitizeCsvCell(cell)).join(',');
  });

  const content = "\uFEFF" + headers.join(',') + "\n" + rows.join("\n");
  downloadFile(content, 'text/csv;charset=utf-8;', '職員一括編集_データ.csv');
};

export const parseBulkCSVFile = async (file, localEmps, localDepts) => {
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
      return { error: 'データが空です。' };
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

    const nDepts = localDepts.map(d => ({
      ...d,
      posts: [...(d.posts || [])],
      groups: (d.groups || []).map(g => ({ ...g, posts: [...(g.posts || [])] }))
    }));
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
      const empGroups = new Map();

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

      let i = 0;
      for (const g of empGroups.values()) {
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
            orderCurrent: Date.now() + i,
            orderNext: Date.now() + i,
            isNew: true
          });
        }
      }
    } else {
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

        const furiganaStr = getVal('フリガナ');
        const genderStr = getVal('性別');
        const bStr = getVal('生年月日');
        const hStr = getVal('採用年月日');
        const edu = getVal('最終学歴');
        const note = getVal('特記事項');
        const desiredAssignment = getVal('配属希望');
        const specialCircumstances = getVal('特殊事情');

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
          promoYearDeptHead: pDept !== undefined ? parsePromoDate(pDept) : (targetEmp ? targetEmp.promoYearDeptHead : '')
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
            orderCurrent: Date.now() + i,
            orderNext: Date.now() + i,
            isNew: true
          });
        }
      }
    }

    if (adds.length > 0 || updates.length > 0) {
      return { additions: adds, updates: updates, depts: nDepts };
    }
    return { error: '読み込める職員が見つかりません。' };
  } catch (err) {
    return { error: '読み込みエラー: ' + err.message };
  }
};
