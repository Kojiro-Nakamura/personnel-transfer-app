import { analyzeChainTransfers, getReason, toReiwa, chunkArray } from './chainTransferParser.js';
import { getEmpCurrentYears, getFormattedNameWithPrefix, buildDeptMap, traverseOrgTree } from './helpers.js';
import { saveWorkbook } from './exportExcel.js';
import { addReasonSheet } from './exportReasonSheet.js';
import { generateDesignatedChangeStats } from './designatedChangeUtils.js';
import { extractDesignatedPromoLists } from './promotionUtils.js';
import { buildDesignatedTransferRows, groupDesignatedTransferRowsByGrade, inferOfficialJobCategory, inferOwnJobName, formatJobWithSuffix } from './designatedTransferUtils.js';
import { generateTempAppointmentData } from './tempAppointmentUtils.js';

const getEmpNo = (emp) => {
  const no = emp?.employeeNumber || emp?.employeeId || emp?.['職員番号'] || emp?.id || '';
  const str = String(no).trim();
  return /[a-zA-Z_-]/.test(str) ? '' : str;
};

// 1. 指定職人事異動
const addModalDesignatedSheet = (workbook, sheetName, targetYear, moves, retentions, movesByToPost, currentFileName = '', departments = [], employees = []) => {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const desigRows = buildDesignatedTransferRows({
    moves,
    retentions,
    movesByToPost,
    targetYear,
    currentFileName,
    departments,
    employees
  });

  const sections = groupDesignatedTransferRowsByGrade(desigRows);
  const officialJobCategory = inferOfficialJobCategory(currentFileName);

  const targetYearR = toReiwa(targetYear);
  const prevYearR = targetYearR - 1;
  const currentConfigTitle = `令和${prevYearR}年度配置（R${prevYearR}.12.1現在）`;
  const grayFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };

  sheet.columns = [
    { width: 5 },    // A: 通し番号
    { width: 28 },   // B: 所属・職名
    { width: 15 },   // C: 氏名（現年度）
    { width: 7.5 },  // D: 年齢（現年度）
    { width: 7.5 },  // E: 現所属年数（現年度）
    { width: 7.5 },  // F: 在職年数（現年度）
    { width: 7.5 },  // G: 現格付年数（現年度）
    { width: 10 },   // H: 異動案
    { width: 15 },   // I: 氏名（来年度）
    { width: 7.5 },  // J: 年齢（来年度）
    { width: 7.5 },  // K: 現所属年数（来年度）
    { width: 7.5 },  // L: 在職年数（来年度）
    { width: 7.5 },  // M: 現格付年数（来年度）
    { width: 28 },   // N: 前年度所属・職名
    { width: 34 }    // O: 備考
  ];

  const headersBottom = [
    '氏　名',
    `年齢\nR${targetYearR}.4.1\n時点`,
    `現所属\n年数\nR${targetYearR}.3.31\n時点`,
    `在職\n年数\nR${targetYearR}.3.31\n時点`,
    `現格付\n年数\nR${targetYearR}.3.31\n時点`,
    '異動案',
    '氏名',
    `年齢\nR${targetYearR}.4.1\n時点`,
    `現所属\n年数\nR${targetYearR}.3.31\n時点`,
    `在職\n年数\nR${targetYearR}.3.31\n時点`,
    `現格付\n年数\nR${targetYearR}.3.31\n時点`,
    `R${prevYearR}年度 所属・職名`,
    '備　考'
  ];

  // タイトル行
  sheet.getCell('A1').value = '■指定職人事異動様式';
  sheet.getCell('A1').font = { bold: true, size: 13 };
  sheet.getRow(1).height = 26;

  let curRow = 3;

  sections.forEach(section => {
    // 1. 職種区分 / 格付 行
    const rInfo = curRow;
    sheet.getRow(rInfo).height = 24;

    const cellJobLbl = sheet.getCell(rInfo, 2);
    cellJobLbl.value = '職種区分：';
    cellJobLbl.font = { bold: true };
    cellJobLbl.alignment = { vertical: 'middle', horizontal: 'right' };

    sheet.mergeCells(rInfo, 3, rInfo, 5);
    const cellJobVal = sheet.getCell(rInfo, 3);
    cellJobVal.value = officialJobCategory;
    cellJobVal.font = { bold: true, size: 11 };
    cellJobVal.alignment = { vertical: 'middle', horizontal: 'center' };
    cellJobVal.border = {
      top: { style: 'medium' },
      bottom: { style: 'medium' },
      left: { style: 'medium' },
      right: { style: 'medium' }
    };

    const cellGradeLbl = sheet.getCell(rInfo, 8);
    cellGradeLbl.value = '格付：';
    cellGradeLbl.font = { bold: true };
    cellGradeLbl.alignment = { vertical: 'middle', horizontal: 'right' };

    sheet.mergeCells(rInfo, 9, rInfo, 11);
    const cellGradeVal = sheet.getCell(rInfo, 9);
    cellGradeVal.value = section.grade;
    cellGradeVal.font = { bold: true, size: 11 };
    cellGradeVal.alignment = { vertical: 'middle', horizontal: 'center' };
    cellGradeVal.border = {
      top: { style: 'medium' },
      bottom: { style: 'medium' },
      left: { style: 'medium' },
      right: { style: 'medium' }
    };

    // 2. 余白行
    const rSpacer = curRow + 1;
    sheet.getRow(rSpacer).height = 8;

    // 3. テーブルヘッダー行（B〜O列）
    const rHdr1 = curRow + 2;
    const rHdr2 = curRow + 3;
    sheet.getRow(rHdr1).height = 23.25;
    sheet.getRow(rHdr2).height = 57;

    sheet.mergeCells(rHdr1, 2, rHdr2, 2);
    sheet.getCell(rHdr1, 2).value = '所属・職名';

    sheet.mergeCells(rHdr1, 3, rHdr1, 8);
    sheet.getCell(rHdr1, 3).value = currentConfigTitle;

    sheet.mergeCells(rHdr1, 9, rHdr1, 15);
    sheet.getCell(rHdr1, 9).value = `令和${targetYearR}年度配置（案）`;

    headersBottom.forEach((h, i) => {
      sheet.getCell(rHdr2, i + 3).value = h;
    });

    // 結合ヘッダーのスタイル（ExcelJSは結合先セルへmasterのスタイルを複製するためmasterへ外枠を直接設定）
    const styleHeaderCell = (cell, fontSize, border) => {
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.fill = grayFill;
      cell.font = { bold: true, size: fontSize };
      cell.border = border;
    };

    styleHeaderCell(sheet.getCell(rHdr1, 2), 10, {
      top: { style: 'medium' },
      bottom: { style: 'double' },
      left: { style: 'medium' },
      right: { style: 'medium' }
    });
    styleHeaderCell(sheet.getCell(rHdr1, 3), 10, {
      top: { style: 'medium' },
      bottom: { style: 'thin' },
      left: { style: 'medium' },
      right: { style: 'medium' }
    });
    styleHeaderCell(sheet.getCell(rHdr1, 9), 10, {
      top: { style: 'medium' },
      bottom: { style: 'thin' },
      left: { style: 'medium' },
      right: { style: 'medium' }
    });

    for (let c = 3; c <= 15; c++) {
      styleHeaderCell(
        sheet.getCell(rHdr2, c),
        [5, 6, 7, 11, 12, 13].includes(c) ? 9 : 10,
        {
          top: { style: 'thin' },
          bottom: { style: 'double' },
          left: { style: [3, 9].includes(c) ? 'medium' : 'thin' },
          right: { style: [8, 15].includes(c) ? 'medium' : 'thin' }
        }
      );
    }

    // 4. 明細行
    const rDataStart = curRow + 4;
    const rowCount = section.rows.length > 0 ? section.rows.length : 3;

    for (let idx = 0; idx < rowCount; idx++) {
      const r = rDataStart + idx;
      const item = section.rows[idx] || null;

      const noCell = sheet.getCell(r, 1);
      noCell.value = idx + 1;
      noCell.alignment = { vertical: 'middle', horizontal: 'center' };

      const values = item ? [
        item.postLabel, item.predName, item.predAge, item.predCurrentYears, item.predTitleYears, item.predGradeYears,
        item.predReason,
        item.succName, item.succAge, item.succCurrentYears, item.succTitleYears, item.succGradeYears, item.succPostLabel, item.succRemark
      ] : Array(14).fill('');

      values.forEach((val, vIdx) => {
        const c = vIdx + 2;
        const cell = sheet.getCell(r, c);
        cell.value = val;
        cell.border = {
          top: { style: idx === 0 ? 'double' : 'thin' },
          bottom: { style: idx === rowCount - 1 ? 'medium' : 'thin' },
          left: { style: [2, 3, 9].includes(c) ? 'medium' : 'thin' },
          right: { style: [2, 8, 15].includes(c) ? 'medium' : 'thin' }
        };
        if ([4, 5, 6, 7, 8, 10, 11, 12, 13].includes(c)) {
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        }
      });

      const maxLines = item ? Math.max(
        1,
        ...[item.postLabel, item.predName, item.succName, item.succPostLabel, item.succRemark]
          .map(v => String(v ?? '').split('\n').length)
      ) : 1;
      sheet.getRow(r).height = Math.max(31.5, maxLines * 15);
    }

    curRow = rDataStart + rowCount + 1;
  });
};

// 1-2. 指定職の増減
const addModalDesignatedChangeSheet = (workbook, sheetName, targetYear, departments, employees, currentFileName = '') => {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const gradeStats = generateDesignatedChangeStats(departments, employees, currentFileName);
  const targetYearR = toReiwa(targetYear);
  const prevYearR = targetYearR - 1;

  sheet.columns = [
    { width: 28 }, // A: [廃止] 所属・職名 / 令和8年度 指定職数（A）ラベル
    { width: 10 }, // B: [廃止] 理由(左) / （A）数値
    { width: 26 }, // C: [廃止] 理由(右)
    { width: 8 },  // D: [廃止] 人数
    { width: 28 }, // E: [新設] 所属・職名
    { width: 12 }, // F: [新設] 理由(左) / 格付ラベル
    { width: 24 }, // G: [新設] 理由(右)
    { width: 8 }   // H: [新設] 人数 / （A-B+C）数値
  ];

  const grayFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };

  // タイトル行
  sheet.getCell('A1').value = '■指定職の増減様式';
  sheet.getCell('A1').font = { bold: true, size: 13 };
  sheet.getRow(1).height = 26;

  let curRow = 3;

  gradeStats.forEach(block => {
    const slotCount = Math.max(block.abolishedItems.length, block.createdItems.length, 3);

    // 1. 上部行：令和8年度 指定職数（A） / 格付
    const rInfo = curRow;
    sheet.getRow(rInfo).height = 22;

    const cellALabel = sheet.getCell(rInfo, 1);
    cellALabel.value = `令和${prevYearR}年度 指定職数　（Ａ）`;
    cellALabel.font = { bold: true };
    cellALabel.fill = grayFill;
    cellALabel.alignment = { vertical: 'middle', horizontal: 'center' };
    cellALabel.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };

    const cellAVal = sheet.getCell(rInfo, 2);
    cellAVal.value = block.currCount;
    cellAVal.font = { bold: true };
    cellAVal.alignment = { vertical: 'middle', horizontal: 'center' };
    cellAVal.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };

    const cellGradeLbl = sheet.getCell(rInfo, 6);
    cellGradeLbl.value = '格付：';
    cellGradeLbl.font = { bold: true };
    cellGradeLbl.alignment = { vertical: 'middle', horizontal: 'right' };

    sheet.mergeCells(rInfo, 7, rInfo, 8);
    const cellGradeVal = sheet.getCell(rInfo, 7);
    cellGradeVal.value = block.grade;
    cellGradeVal.font = { bold: true, size: 11 };
    cellGradeVal.alignment = { vertical: 'middle', horizontal: 'center' };
    sheet.getCell(rInfo, 7).border = { bottom: { style: 'medium' } };
    sheet.getCell(rInfo, 8).border = { bottom: { style: 'medium' } };

    // 2. テーブルヘッダー1段目：廃止 / 新設
    const rHdr1 = curRow + 1;
    sheet.getRow(rHdr1).height = 20;
    sheet.mergeCells(rHdr1, 1, rHdr1, 4);
    sheet.mergeCells(rHdr1, 5, rHdr1, 8);
    sheet.getCell(rHdr1, 1).value = '廃　　　　　止';
    sheet.getCell(rHdr1, 5).value = '新　　　　　設';

    for (let c = 1; c <= 8; c++) {
      const cell = sheet.getCell(rHdr1, c);
      cell.font = { bold: true };
      cell.fill = grayFill;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'medium' },
        bottom: { style: 'thin' },
        left: { style: c === 1 || c === 5 ? 'medium' : 'thin' },
        right: { style: c === 4 || c === 8 ? 'medium' : 'thin' }
      };
    }

    // 3. テーブルヘッダー2段目：所属・職名 / 理由 / 人数
    const rHdr2 = curRow + 2;
    sheet.getRow(rHdr2).height = 20;
    sheet.mergeCells(rHdr2, 2, rHdr2, 3);
    sheet.mergeCells(rHdr2, 6, rHdr2, 7);
    sheet.getCell(rHdr2, 1).value = '所　属　・　職　名';
    sheet.getCell(rHdr2, 2).value = '理　　　由';
    sheet.getCell(rHdr2, 4).value = '人数';
    sheet.getCell(rHdr2, 5).value = '所　属　・　職　名';
    sheet.getCell(rHdr2, 6).value = '理　　　由';
    sheet.getCell(rHdr2, 8).value = '人数';

    for (let c = 1; c <= 8; c++) {
      const cell = sheet.getCell(rHdr2, c);
      cell.font = { bold: true };
      cell.fill = grayFill;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        bottom: { style: 'medium' },
        left: { style: c === 1 || c === 5 ? 'medium' : 'thin' },
        right: { style: c === 4 || c === 8 ? 'medium' : 'thin' }
      };
    }

    // 4. 明細行
    const rDataStart = curRow + 3;
    const rDataEnd = rDataStart + slotCount - 1;

    for (let idx = 0; idx < slotCount; idx++) {
      const r = rDataStart + idx;
      sheet.getRow(r).height = 36;
      sheet.mergeCells(r, 2, r, 3);
      sheet.mergeCells(r, 6, r, 7);

      const ab = block.abolishedItems[idx];
      const cr = block.createdItems[idx];

      sheet.getCell(r, 1).value = ab ? ab.postLabel : '';
      sheet.getCell(r, 2).value = '';
      sheet.getCell(r, 4).value = ab ? ab.count : null;
      sheet.getCell(r, 5).value = cr ? cr.postLabel : '';
      sheet.getCell(r, 6).value = '';
      sheet.getCell(r, 8).value = cr ? cr.count : null;

      for (let c = 1; c <= 8; c++) {
        const cell = sheet.getCell(r, c);
        cell.alignment = {
          vertical: 'middle',
          horizontal: (c === 4 || c === 8) ? 'center' : 'left',
          wrapText: true
        };
        cell.border = {
          top: { style: 'thin' },
          bottom: { style: 'thin' },
          left: { style: c === 1 || c === 5 ? 'medium' : 'thin' },
          right: { style: c === 4 || c === 8 ? 'medium' : 'thin' }
        };
      }
    }

    // 5. 合計行（B / C）
    const rTotal = rDataEnd + 1;
    sheet.getRow(rTotal).height = 22;
    sheet.mergeCells(rTotal, 1, rTotal, 3);
    sheet.mergeCells(rTotal, 5, rTotal, 7);

    sheet.getCell(rTotal, 1).value = '合　　　計　　（Ｂ）';
    sheet.getCell(rTotal, 4).value = { formula: `SUM(D${rDataStart}:D${rDataEnd})`, result: block.abolishedTotal };
    sheet.getCell(rTotal, 5).value = '合　　　計　　（Ｃ）';
    sheet.getCell(rTotal, 8).value = { formula: `SUM(H${rDataStart}:H${rDataEnd})`, result: block.createdTotal };

    for (let c = 1; c <= 8; c++) {
      const cell = sheet.getCell(rTotal, c);
      cell.font = { bold: true };
      cell.fill = grayFill;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'medium' },
        bottom: { style: 'medium' },
        left: { style: c === 1 || c === 5 ? 'medium' : 'thin' },
        right: { style: c === 4 || c === 8 ? 'medium' : 'thin' }
      };
    }

    // 6. 来年度 指定職数（A - B + C）
    const rNext = rTotal + 1;
    sheet.getRow(rNext).height = 24;
    sheet.mergeCells(rNext, 5, rNext, 7);

    sheet.getCell(rNext, 5).value = `令和${targetYearR}年度 指定職数（Ａ－Ｂ＋Ｃ）`;
    sheet.getCell(rNext, 8).value = { formula: `B${rInfo}-D${rTotal}+H${rTotal}`, result: block.nextCount };

    for (let c = 5; c <= 8; c++) {
      const cell = sheet.getCell(rNext, c);
      cell.font = { bold: true };
      if (c < 8) cell.fill = grayFill;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'medium' },
        bottom: { style: 'medium' },
        left: { style: c === 5 ? 'medium' : 'thin' },
        right: { style: c === 8 ? 'medium' : 'thin' }
      };
    }

    curRow = rNext + 2;
  });

  // 記載上の留意事項
  const notesLines = [
    '１　《格付》欄は、「部長級・次長級・所属長級・課長級・班長級」の別を記載してください。',
    '　　なお、次長級の所属長職は、「次長級」に分類してください。',
    '　　課長補佐級は、本庁班長、出先課長ポスト以上について記載してください。',
    '２　職種変更の場合も記載してください。',
    '　　また、格付変更の場合は、各々の格付の「廃止」「新設」欄に記載してください。',
    '３　理由欄は、その必要性が分かるよう詳細に記載してください（必要に応じて資料を添付してください。）。'
  ];
  notesLines.forEach((line, idx) => {
    const r = curRow + idx;
    sheet.getCell(r, 1).value = line;
    sheet.getCell(r, 1).font = { size: 9.5 };
    sheet.getRow(r).height = 18;
  });
};

// 2. 異動案リスト
const addModalListSheet = (workbook, sheetName, targetYear, moves, movesByToPost, departments, retentions, employees) => {
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  
    const { deptMap, currMap, nextMap } = buildDeptMap(departments, employees);
    const currOrderMap = {};
    const nextOrderMap = {};
    let order = 0;
    traverseOrgTree(departments, deptMap, currMap, nextMap, 0, (dept, group, title, curr, nxt, type) => {
      if (type === 'system') return;
      if (curr) currOrderMap[curr.id] = order;
      if (nxt) nextOrderMap[nxt.id] = order;
      order++;
    });
  let listRows = [];
  const usedToMoves = new Set();
  
  moves.forEach(move => {
    if (move.fromPost.type === 'unassigned') return;
    const incomingMoves = (movesByToPost[move.fromPostId] || []).filter(m => !usedToMoves.has(m));
    let successor = null;
    if (incomingMoves.length > 0) {
      successor = incomingMoves[0];
      usedToMoves.add(successor);
    }
    const reason = move.toPost.type === 'retired' ? '退職' : `異動(${move.toPost.label})`;
    listRows.push({ predecessor: move, successor, reason });
  });

  moves.forEach(move => {
    if (!usedToMoves.has(move)) {
      if (move.toPost.type === 'retired' || move.toPost.type === 'unassigned') return; // 退職予定者や未配置は後任者として扱わない
      listRows.push({
        predecessor: null, successor: move,
        reason: move.fromPost.type === 'unassigned' ? '新採' : '新設'
      });
    }
  });

  retentions.forEach(ret => {
    listRows.push({
      predecessor: ret,
      successor: null,
      reason: '',
      isRetention: true
    });
  });

  listRows = listRows.map(row => {
    const pred = row.predecessor?.emp || {};
    const succ = row.successor?.emp || {};
    const predPost = row.predecessor?.fromPost || row.successor?.toPost || {};
    const succPost = row.successor?.fromPost || {};
    
    let succName = '';
    if (succ.name) {
      succName = getFormattedNameWithPrefix(succ, true);
    } else if (row.predecessor && !row.successor) {
      succName = row.isRetention ? '' : '後任なし';
    }
    
    const isPromoted = row.successor?.isPromoted || row.successor?.isPromotedToFukuShunin || row.successor?.isPromotedToShocho ? '〇' : '';

    let predEmpNo = getEmpNo(pred);
    if (pred.note && String(pred.note).includes('再フル')) {
      predEmpNo = '';
    }
    let succEmpNo = getEmpNo(succ);
    if (succ.note && String(succ.note).includes('再フル')) {
      succEmpNo = '';
    }

    let orgOrder = 999999;
    if (row.predecessor && currOrderMap[row.predecessor.emp.id] !== undefined) {
      orgOrder = currOrderMap[row.predecessor.emp.id];
    } else if (row.successor && nextOrderMap[row.successor.emp.id] !== undefined) {
      orgOrder = nextOrderMap[row.successor.emp.id];
    }

    return {
      orgOrder,
      predDeptTitle: (predPost.dept || '') + (predPost.title || ''),
      predGroup: predPost.group || '',
      predEmpNo,
      predName: pred.name ? getFormattedNameWithPrefix(pred, false) : '',
      predAge: pred.ageNextYear ?? pred.age ?? '',
      reason: row.reason,
      currentYears: getEmpCurrentYears(pred, targetYear - 1, false) || '',
      succEmpNo,
      succName,
      isPromoted,
      succAge: succ.ageNextYear ?? succ.age ?? '',
      succPostLabel: succPost.type === 'unassigned' ? '' : (succPost.label || ''),
      noteStr: succ.note || pred.note || ''
    };
  });

  listRows.sort((a, b) => a.orgOrder - b.orgOrder);

  const targetYearR = toReiwa(targetYear);
  const prevYearR = targetYearR - 1;

  const cols = [
    '所属・職名', '班係', '職員番号', '氏名', `年齢\nR${targetYearR}.4.1時点`, '事由', '現所属\n年数', 
    '後任者\n職員番号', '後任者 氏名', '昇任\n昇格', `年齢\nR${targetYearR}.4.1時点`, `R${prevYearR}年度所属・職名`, '特記事項'
  ];

  const headerRow = sheet.addRow(cols);
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: colNumber === 7 ? {style:'medium'} : {style:'thin'} };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
  });

  listRows.forEach(r => {
    const row = sheet.addRow([
      r.predDeptTitle, r.predGroup, r.predEmpNo, r.predName, r.predAge, r.reason, r.currentYears ? r.currentYears + '年' : '',
      r.succEmpNo, r.succName, r.isPromoted, r.succAge, r.succPostLabel, r.noteStr
    ]);
    row.eachCell((cell, colNumber) => {
      cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: colNumber === 7 ? {style:'medium'} : {style:'thin'} };
      if ((colNumber === 3 || colNumber === 8) && cell.value !== null && cell.value !== undefined && cell.value.toString().trim() !== '') {
        const num = Number(cell.value);
        if (!isNaN(num)) {
          cell.value = num;
          cell.numFmt = '[$-411]000000';
        }
      }
      if ([3, 5, 7, 8, 10, 11].includes(colNumber)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      }
    });
  });

  sheet.columns = [
    { width: 25 }, { width: 12 }, { width: 12 }, { width: 15 }, { width: 8 }, { width: 18 }, { width: 10 },
    { width: 12 }, { width: 15 }, { width: 8 }, { width: 8 }, { width: 25 }, { width: 25 }
  ];
};

// 4. 3年未満特記
const addModalShortTenureSheet = (workbook, sheetName, targetYear, moves) => {
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  
  let shortRows = [];
  moves.forEach(move => {
    if (move.fromPost.type === 'unassigned' || move.fromPost.type === 'retired') return;
    if (move.toPost.type === 'unassigned' && !move.toPost.dept) return;
    if (move.toPost.type === 'retired') return;
    if (move.emp && move.emp.note && String(move.emp.note).includes('臨任')) return;
    
    const currentYearsStr = getEmpCurrentYears(move.emp, targetYear - 1, false);
    const currentYears = Number(currentYearsStr);
    
    if (currentYears < 3 && !isNaN(currentYears)) {
      shortRows.push({
        name: move.emp.name || '',
        oldPost: (move.fromPost.fullDept || move.fromPost.dept || '') + ' ' + (move.fromPost.title || ''),
        newPost: move.toPost.type === 'unassigned' ? '未配置' : ((move.toPost.fullDept || move.toPost.dept || '') + ' ' + (move.toPost.title || '')),
        years: currentYears
      });
    }
  });

  shortRows.sort((a, b) => a.oldPost.localeCompare(b.oldPost));

  const headers = ['氏名', '旧所属名及び職名', '新所属名及び職名', '異動理由', '年数'];
  const headerRow = sheet.addRow(headers);
  headerRow.eachCell(cell => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
  });

  shortRows.forEach(r => {
    const row = sheet.addRow([r.name, r.oldPost, r.newPost, '', r.years]);
    row.eachCell((cell, colNumber) => {
      cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
      cell.alignment = { vertical: 'middle', horizontal: [1, 5].includes(colNumber) ? 'center' : 'left', wrapText: true };
    });
  });

  sheet.columns = [
    { width: 15 }, { width: 30 }, { width: 30 }, { width: 40 }, { width: 8 }
  ];
};

// 5. 6年以上特記
const addModalLongTenureSheet = (workbook, sheetName, targetYear, employees, deptMap) => {
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  
  let longRows = [];
  employees.forEach(emp => {
    const cDeptName = deptMap[emp.currentDeptId]?.name || '';
    const nDeptName = deptMap[emp.departmentId]?.name || '';
    const currentPostStr = cDeptName + (cDeptName && emp.currentTitle ? '　' : '') + (emp.currentTitle || '');
    const nextPostStr = nDeptName + (nDeptName && emp.nextTitle ? '　' : '') + (emp.nextTitle || '');
    
    const isRetained = currentPostStr === nextPostStr;
    if (!isRetained) return;
    
    if (emp.note && String(emp.note).includes('臨任')) return;
    if (emp.nextDept === '退職' || emp.currentDept === '退職') return;
    
    const currentYearsStr = getEmpCurrentYears(emp, targetYear - 1, false);
    const currentYears = Number(currentYearsStr);
    
    if (currentYears >= 5 && !isNaN(currentYears)) {
      longRows.push({
        name: emp.name || '',
        post: currentPostStr,
        years: currentYears + 1
      });
    }
  });

  longRows.sort((a, b) => a.post.localeCompare(b.post));

  const headers = ['氏名', '所属名及び職名', '特記事項', '年数'];
  const headerRow = sheet.addRow(headers);
  headerRow.eachCell(cell => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
  });

  longRows.forEach(r => {
    const row = sheet.addRow([r.name, r.post, '', r.years]);
    row.eachCell((cell, colNumber) => {
      cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
      cell.alignment = { vertical: 'middle', horizontal: [1, 4].includes(colNumber) ? 'center' : 'left', wrapText: true };
    });
  });

  sheet.columns = [
    { width: 15 }, { width: 35 }, { width: 50 }, { width: 8 }
  ];
};

const writePromoFormatTable = (sheet, headerRowIndex, headers, rows, mapRowValues, leftAlignedCols, dataRowHeight, minSlots, grayFill) => {
  sheet.getRow(headerRowIndex).height = 30;
  headers.forEach((h, idx) => {
    const cell = sheet.getCell(headerRowIndex, idx + 1);
    cell.value = h;
    cell.font = { bold: true };
    cell.fill = grayFill;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'medium' },
      bottom: { style: 'medium' },
      left: { style: idx === 0 ? 'medium' : 'thin' },
      right: { style: idx === 6 ? 'medium' : 'thin' }
    };
  });

  const totalSlots = Math.max(rows.length, minSlots);
  for (let i = 0; i < totalSlots; i++) {
    const rIdx = headerRowIndex + 1 + i;
    const rowData = rows[i];
    const row = sheet.getRow(rIdx);
    row.height = dataRowHeight;

    const vals = rowData ? mapRowValues(rowData) : ['', '', '', '', '', '', ''];

    vals.forEach((val, cIdx) => {
      const colNumber = cIdx + 1;
      const cell = sheet.getCell(rIdx, colNumber);
      cell.value = val;
      cell.alignment = {
        vertical: 'middle',
        horizontal: leftAlignedCols.includes(colNumber) ? 'left' : 'center',
        wrapText: true
      };
      cell.border = {
        top: { style: 'thin' },
        bottom: { style: i === totalSlots - 1 ? 'medium' : 'thin' },
        left: { style: colNumber === 1 ? 'medium' : 'thin' },
        right: { style: colNumber === 7 ? 'medium' : 'thin' }
      };
    });
  }

  return totalSlots;
};

// 6-1. 昇任者一覧（■指定職昇任者一覧様式）
const addModalPromotionSheet = (workbook, sheetName, targetYear, employees, departments, currentFileName = '') => {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const { promotionRows, nonDesignatedPromotionRows } = extractDesignatedPromoLists(employees, departments, targetYear);
  const targetYearR = toReiwa(targetYear);
  const ownJob = formatJobWithSuffix(inferOwnJobName(currentFileName));
  const jobText = ownJob ? `　${ownJob}　` : '　　　　　　　　　　';
  const grayFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };

  sheet.columns = [
    { width: 10 }, // A: 昇任後格付
    { width: 18 }, // B: 氏　　名
    { width: 25 }, // C: 旧所属名及び職名
    { width: 25 }, // D: 新所属名及び職名
    { width: 8 },  // E: R9.4 年齢
    { width: 8 },  // F: 現格付年数
    { width: 46 }  // G: 理　　　　　　由
  ];

  sheet.getCell('A1').value = '■指定職昇任者一覧様式';
  sheet.getCell('A1').font = { bold: true, size: 12 };
  sheet.getRow(1).height = 20;

  sheet.getCell('A3').value = '※　格付順に記載して下さい。';
  sheet.mergeCells('D3:G3');
  sheet.getCell('D3').value = `職種（${jobText}）　　担当者所属・氏名（　　　　　　　　　　　　　　　　　　　）`;
  sheet.getCell('D3').alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getRow(3).height = 18;
  sheet.getRow(4).height = 6;

  const headers = [
    '昇任後\n格付',
    '氏　　名',
    '旧所属名及び職名',
    '新所属名及び職名',
    `R${targetYearR}.4\n年齢`,
    '現格付\n年数',
    '理　　　　　　由'
  ];
  const mapRowValues = (rowData) => [rowData.gradeLabel, rowData.name, rowData.oldPost, rowData.newPost, rowData.age, rowData.gradeYears, ''];
  const totalSlots = writePromoFormatTable(sheet, 5, headers, promotionRows, mapRowValues, [3, 4, 7], 30.75, 8, grayFill);

  const noteStartRow = 6 + totalSlots + 1;
  const notesLines = [
    '①　新指定職（補佐級（班長級）以上）の職員のうち、昇任を推薦する者について記載してください。',
    '②　格付欄は、昇任後の格付（「部長級・次長級・課長級・補佐級」の別）を記載してください。',
    '③　理由については、これまでの実績・成果を含め詳細に記載願います。'
  ];
  notesLines.forEach((line, idx) => {
    const r = noteStartRow + idx;
    sheet.getCell(r, 1).value = line;
    sheet.getCell(r, 1).font = { size: 9.5 };
    sheet.getRow(r).height = 17;
  });

  if (nonDesignatedPromotionRows.length > 0) {
    const refTitleRow = noteStartRow + notesLines.length + 1;
    sheet.getCell(refTitleRow, 1).value = '■指定職昇任者一覧様式（指定職以外）';
    sheet.getCell(refTitleRow, 1).font = { bold: true, size: 11 };
    sheet.getRow(refTitleRow).height = 22;
    writePromoFormatTable(sheet, refTitleRow + 1, headers, nonDesignatedPromotionRows, mapRowValues, [3, 4, 7], 30.75, 0, grayFill);
  }
};

// 6-2. 昇格者一覧（■指定職昇格者一覧様式）
const addModalAdvancementSheet = (workbook, sheetName, targetYear, employees, departments, currentFileName = '') => {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const { advancementRows, nonDesignatedAdvancementRows } = extractDesignatedPromoLists(employees, departments, targetYear);
  const targetYearR = toReiwa(targetYear);
  const ownJob = formatJobWithSuffix(inferOwnJobName(currentFileName));
  const jobText = ownJob ? `　${ownJob}　` : '　　　　　　　　　　';
  const grayFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };

  sheet.columns = [
    { width: 10 }, // A: 格付
    { width: 18 }, // B: 氏　　名
    { width: 8 },  // C: R9.4 年齢
    { width: 25 }, // D: 旧所属名及び職名
    { width: 8 },  // E: 職年数
    { width: 25 }, // F: 新所属名及び職名
    { width: 50 }  // G: 理　　由
  ];

  sheet.getCell('A1').value = '■指定職昇格者一覧様式';
  sheet.getCell('A1').font = { bold: true, size: 12 };
  sheet.getRow(1).height = 20;

  sheet.getCell('A3').value = '※　格付順に記載して下さい。';
  sheet.mergeCells('F3:G3');
  sheet.getCell('F3').value = `職種（${jobText}）　　担当者所属・氏名（　　　　　　　　　　　　　　　　　　　）`;
  sheet.getCell('F3').alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getRow(3).height = 18;
  sheet.getRow(4).height = 6;

  const headers = [
    '格付',
    '氏　　名',
    `R${targetYearR}.4\n年齢`,
    '旧所属名及び職名',
    '職年数',
    '新所属名及び職名',
    '理　　由'
  ];
  const mapRowValues = (rowData) => [rowData.gradeLabel, rowData.name, rowData.age, rowData.oldPost, rowData.titleYears, rowData.newPost, ''];
  const totalSlots = writePromoFormatTable(sheet, 5, headers, advancementRows, mapRowValues, [4, 6, 7], 31.5, 8, grayFill);

  const noteStartRow = 6 + totalSlots + 1;
  const notesLines = [
    [1, '①　新指定職（補佐級（班長級）以上）の職員のうち、昇格を推薦する者について記載してください。'],
    [1, '②　ここでいう「昇格者」とは、同一の格付内で現に任用している職より上位の職へ任用する者をいいます。'],
    [2, '※ 「スタッフ職　→　ポスト職　　例えば　主任　→　本庁班長又は出先課長」を記載して下さい。'],
    [2, '※ 「課長級　→　所属長級　例えば　本庁副課長又は振興局副部長　→　本庁課長又は振興局部長」を記載して下さい。'],
    [2, '※本庁の「◯◯班長　→　課長補佐兼◯◯班長」も記載して下さい。　※対象者は、「課長補佐級経験5年以上かつ本庁班長・出先課長3年以上経験」の職員です。'],
    [1, '③　格付欄は、「部長級・次長級・課長級・補佐級」の別を記載して下さい。'],
    [1, `④　年齢は令和${targetYearR}年４月１日現在で、職年数は現在（昇格前）の職の年数を記載願います。`],
    [1, '⑤　理由については、これまでの実績・成果を含め詳細に記載願います。']
  ];
  notesLines.forEach(([col, line], idx) => {
    const r = noteStartRow + idx;
    sheet.getCell(r, col).value = line;
    sheet.getCell(r, col).font = { size: 9.5 };
    sheet.getRow(r).height = 17;
  });

  if (nonDesignatedAdvancementRows.length > 0) {
    const refTitleRow = noteStartRow + notesLines.length + 1;
    sheet.getCell(refTitleRow, 1).value = '【参考】昇格者一覧（指定職以外）';
    sheet.getCell(refTitleRow, 1).font = { bold: true, size: 11 };
    sheet.getRow(refTitleRow).height = 22;
    writePromoFormatTable(sheet, refTitleRow + 1, headers, nonDesignatedAdvancementRows, mapRowValues, [4, 6, 7], 31.5, 0, grayFill);
  }
};

const estimateWrappedLines = (text, charsPerLine) => {
  const str = String(text ?? '');
  if (!str) return 1;
  return str.split('\n').reduce((total, line) => {
    let width = 0;
    for (const ch of line) {
      width += ch.charCodeAt(0) <= 0x7f ? 0.55 : 1;
    }
    return total + Math.max(1, Math.ceil(width / charsPerLine));
  }, 0);
};

// 6-3. 臨時的任用協議
const addModalTempAppointmentSheet = (workbook, sheetName, targetYear, employees, departments, currentFileName = '') => {
  const data = generateTempAppointmentData(employees, departments, targetYear, currentFileName);
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
    properties: { defaultRowHeight: 18 },
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.24,
        right: 0.24,
        top: 0.35,
        bottom: 0.35,
        header: 0.31,
        footer: 0.31
      }
    }
  });

  const colWidths = [9, 9, 9.5, 9.5, 9, 12.6, 10, 10, 13.5];
  sheet.columns = colWidths.map(width => ({ width }));

  const fontFamily = '游ゴシック';
  const inputFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDD7EE' } };
  const thinSide = { style: 'thin', color: { argb: 'FF000000' } };

  const setSpanHorizontalBorder = (rowIdx, startCol, endCol) => {
    for (let c = startCol; c <= endCol; c++) {
      sheet.getCell(rowIdx, c).border = { top: thinSide, bottom: thinSide };
    }
  };

  const setMergedBoxBorder = (rowIdx, startCol, _endCol) => {
    // ExcelJSは結合先セルへのスタイル設定をmasterセルへ委譲するため、外枠4辺をmasterセルへ直接設定する
    sheet.getCell(rowIdx, startCol).border = {
      top: thinSide,
      bottom: thinSide,
      left: thinSide,
      right: thinSide
    };
  };

  const setTableRowBorders = (rowIdx) => {
    setMergedBoxBorder(rowIdx, 1, 2);
    for (let c = 3; c <= 6; c++) {
      sheet.getCell(rowIdx, c).border = { top: thinSide, bottom: thinSide, left: thinSide, right: thinSide };
    }
    setMergedBoxBorder(rowIdx, 7, 9);
  };

  // 行1〜3: タイトル
  sheet.getRow(1).height = 30;
  sheet.getRow(2).height = 14.25;
  sheet.getRow(3).height = 12;
  sheet.mergeCells('A1:F2');
  const titleCell = sheet.getCell('A1');
  titleCell.value = data.title;
  titleCell.font = { name: fontFamily, size: 14, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.mergeCells('G1:I1');
  sheet.mergeCells('G2:I2');
  sheet.mergeCells('G3:I3');

  // 行4: ① 前年度4月時点の欠員
  sheet.mergeCells('A4:D4');
  const vacLabelCell = sheet.getCell('A4');
  vacLabelCell.value = data.currentVacancyLabel;
  vacLabelCell.font = { name: fontFamily, size: 11, bold: true };
  vacLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };

  const vacCountCell = sheet.getCell('E4');
  vacCountCell.value = data.currentVacancyCount;
  vacCountCell.font = { name: fontFamily, size: 11, bold: true };
  vacCountCell.fill = inputFill;
  vacCountCell.alignment = { horizontal: 'right', vertical: 'middle' };
  vacCountCell.note = '欠員がある場合「－」で入力';

  const vacUnitCell = sheet.getCell('F4');
  vacUnitCell.value = '名････①';
  vacUnitCell.font = { name: fontFamily, size: 11, bold: true };
  vacUnitCell.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.mergeCells('G4:I4');
  const vacDetailCell = sheet.getCell('G4');
  vacDetailCell.value = data.currentVacancyDetail;
  vacDetailCell.font = { name: fontFamily, size: 8 };
  vacDetailCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  sheet.getRow(4).height = Math.max(30, estimateWrappedLines(data.currentVacancyDetail, 26) * 14 + 8);

  // 行5: 余白
  sheet.getRow(5).height = 16.5;

  // 行6: ② 見出し
  sheet.getRow(6).height = 30;
  sheet.mergeCells('A6:I6');
  const changeTitleCell = sheet.getCell('A6');
  changeTitleCell.value = data.changeSectionTitle;
  changeTitleCell.font = { name: fontFamily, size: 11, bold: true };
  changeTitleCell.alignment = { horizontal: 'left', vertical: 'middle' };

  // 行7〜16: ② 増減内訳10行
  data.changeRows.forEach((item, idx) => {
    const r = 7 + idx;
    sheet.mergeCells(r, 1, r, 4);
    sheet.mergeCells(r, 7, r, 9);

    const lblCell = sheet.getCell(r, 1);
    lblCell.value = item.label;
    lblCell.font = { name: fontFamily, size: 11 };
    lblCell.alignment = { horizontal: 'left', vertical: 'middle', shrinkToFit: true };
    if (item.comment) {
      lblCell.note = item.comment;
    }

    const valCell = sheet.getCell(r, 5);
    valCell.value = item.value;
    valCell.font = { name: fontFamily, size: 11 };
    valCell.fill = inputFill;
    valCell.alignment = { horizontal: 'right', vertical: 'middle' };
    if (item.countComment) {
      valCell.note = item.countComment;
    }

    const unitCell = sheet.getCell(r, 6);
    unitCell.value = '名';
    unitCell.font = { name: fontFamily, size: 11 };
    unitCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const detailCell = sheet.getCell(r, 7);
    detailCell.value = item.detail;
    detailCell.font = { name: fontFamily, size: 8 };
    detailCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    setSpanHorizontalBorder(r, 1, 9);
    sheet.getRow(r).height = Math.max(30, estimateWrappedLines(item.detail, 26) * 13.5 + 8);
  });

  // 行17: 増減計
  sheet.getRow(17).height = 30;
  sheet.mergeCells('A17:D17');
  const netLblCell = sheet.getCell('A17');
  netLblCell.value = '　増減';
  netLblCell.font = { name: fontFamily, size: 11 };
  netLblCell.alignment = { horizontal: 'left', vertical: 'middle' };

  const netValCell = sheet.getCell('E17');
  netValCell.value = { formula: 'SUM(E7:E16)', result: data.netChange };
  netValCell.font = { name: fontFamily, size: 11, bold: true };
  netValCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const netUnitCell = sheet.getCell('F17');
  netUnitCell.value = '名･･･②';
  netUnitCell.font = { name: fontFamily, size: 11, bold: true };
  netUnitCell.alignment = { horizontal: 'left', vertical: 'middle' };

  // 行18: 余白
  sheet.getRow(18).height = 12.75;

  // 行19: 欠員見込み
  sheet.getRow(19).height = 30;
  sheet.mergeCells('A19:D19');
  const projLblCell = sheet.getCell('A19');
  projLblCell.value = data.projectedVacancyLabel;
  projLblCell.font = { name: fontFamily, size: 11, bold: true };
  projLblCell.alignment = { horizontal: 'left', vertical: 'middle' };

  const projValCell = sheet.getCell('E19');
  projValCell.value = { formula: 'E4+E17', result: data.projectedVacancy };
  projValCell.font = { name: fontFamily, size: 11, bold: true };
  projValCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const projUnitCell = sheet.getCell('F19');
  projUnitCell.value = '名････①＋②';
  projUnitCell.font = { name: fontFamily, size: 11, bold: true };
  projUnitCell.alignment = { horizontal: 'left', vertical: 'middle', shrinkToFit: true };

  // 行20: 余白
  sheet.getRow(20).height = 15;

  // 行21〜22: 職種の要望
  sheet.getRow(21).height = 30;
  sheet.mergeCells('A21:I21');
  const reqTitleCell = sheet.getCell('A21');
  reqTitleCell.value = data.requestSectionTitle;
  reqTitleCell.font = { name: fontFamily, size: 11, bold: true };
  reqTitleCell.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getRow(22).height = 30;
  sheet.mergeCells('A22:I22');
  const reqSentCell = sheet.getCell('A22');
  reqSentCell.value = data.requestSentence;
  reqSentCell.font = { name: fontFamily, size: 11, bold: true, underline: true };
  reqSentCell.alignment = { horizontal: 'left', vertical: 'middle' };

  // 行23: 余白
  sheet.getRow(23).height = 12;

  // 行24: 要望表ヘッダー
  sheet.getRow(24).height = 40;
  sheet.mergeCells('A24:B24');
  sheet.mergeCells('G24:I24');
  sheet.getCell('A24').value = '所属';
  sheet.getCell('C24').value = `R${data.prevEraNum}.4時点\n職員数`;
  sheet.getCell('D24').value = `R${data.nextEraNum}.4時点の職員数`;
  sheet.getCell('E24').value = '増員数';
  sheet.getCell('F24').value = '募集人数';
  sheet.getCell('G24').value = '備    考';

  for (let c = 1; c <= 9; c++) {
    const cell = sheet.getCell(24, c);
    cell.font = { name: fontFamily, size: 11 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }
  setTableRowBorders(24);

  // 行25〜: 要望表明細（最低3行）
  const rowCount = Math.max(data.requestRows.length, 3);
  for (let idx = 0; idx < rowCount; idx++) {
    const r = 25 + idx;
    const item = data.requestRows[idx] || null;
    sheet.mergeCells(r, 1, r, 2);
    sheet.mergeCells(r, 7, r, 9);

    const deptCell = sheet.getCell(r, 1);
    deptCell.value = item ? item.deptLabel : '';
    deptCell.font = { name: fontFamily, size: 10 };
    deptCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const currCell = sheet.getCell(r, 3);
    currCell.value = item ? item.currInclCount : null;
    currCell.font = { name: fontFamily, size: 11 };
    currCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nextCell = sheet.getCell(r, 4);
    nextCell.value = item ? item.nextExclCount : null;
    nextCell.font = { name: fontFamily, size: 11 };
    nextCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const incCell = sheet.getCell(r, 5);
    if (!item) {
      incCell.value = { formula: `C${r}-D${r}`, result: 0 };
    } else if (item.useDiffFormula) {
      incCell.value = { formula: `C${r}-D${r}`, result: item.nextTempCount };
    } else {
      incCell.value = item.nextTempCount;
    }
    incCell.font = { name: fontFamily, size: 11 };
    incCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const recCell = sheet.getCell(r, 6);
    recCell.value = { formula: `E${r}`, result: item ? item.nextTempCount : 0 };
    recCell.font = { name: fontFamily, size: 11 };
    recCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const remCell = sheet.getCell(r, 7);
    remCell.value = item ? item.remark : '';
    remCell.font = { name: fontFamily, size: 10 };
    remCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    setTableRowBorders(r);
    sheet.getRow(r).height = item
      ? Math.max(30, Math.max(estimateWrappedLines(item.deptLabel, 10), estimateWrappedLines(item.remark, 22)) * 14 + 8)
      : 40;
  }

  // 計行
  const rTotal = 25 + rowCount;
  sheet.getRow(rTotal).height = 30;
  sheet.mergeCells(rTotal, 1, rTotal, 2);
  sheet.mergeCells(rTotal, 7, rTotal, 9);

  const totalLblCell = sheet.getCell(rTotal, 1);
  totalLblCell.value = '計';
  totalLblCell.font = { name: fontFamily, size: 11 };
  totalLblCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const totalIncCell = sheet.getCell(rTotal, 5);
  totalIncCell.value = { formula: `SUM(E25:E${rTotal - 1})`, result: data.totalNextTemp };
  totalIncCell.font = { name: fontFamily, size: 11 };
  totalIncCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const totalRecCell = sheet.getCell(rTotal, 6);
  totalRecCell.value = { formula: `SUM(F25:F${rTotal - 1})`, result: data.totalNextTemp };
  totalRecCell.font = { name: fontFamily, size: 11 };
  totalRecCell.alignment = { horizontal: 'center', vertical: 'middle' };

  setTableRowBorders(rTotal);

  // 注釈行
  const rFootnote = rTotal + 1;
  sheet.getRow(rFootnote).height = 28;
  sheet.mergeCells(rFootnote, 3, rFootnote, 9);
  const footCell = sheet.getCell(rFootnote, 3);
  footCell.value = data.footnote;
  footCell.font = { name: fontFamily, size: 9 };
  footCell.alignment = { horizontal: 'left', vertical: 'top' };

  // 対応案行
  const rProposal = rTotal + 2;
  sheet.getRow(rProposal).height = 24;
  sheet.mergeCells(rProposal, 1, rProposal, 9);
  const propCell = sheet.getCell(rProposal, 1);
  propCell.value = data.proposalText;
  propCell.font = { name: fontFamily, size: 11, bold: true };
  propCell.alignment = { horizontal: 'left', vertical: 'middle' };
};

// 7. つなぎ表 (List style, max 4 chain links)
const addModalChainSheet = (workbook, sheetName, chains, movesByFromPost, movesByToPost) => {
  const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  
  const headers = ['事由・氏名', '異動内容1', '異動内容2', '異動内容3', '異動内容4'];
  const headerRow = sheet.addRow(headers);
  headerRow.eachCell(cell => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
  });

  chains.forEach(chain => {
    const firstMove = chain[0];
    const lastMove = chain[chain.length - 1];
    const isLastEmpty = !(movesByToPost[lastMove.fromPostId]?.length) && lastMove.fromPost.type !== 'unassigned';
    const isRetired = firstMove.toPost.type === 'retired';
    
    const cells = [];
    chain.forEach((move, i) => {
      if (isRetired && i === 0) return;
      cells.push({ type: 'move', move });
    });
    if (isLastEmpty) cells.push({ type: 'empty', move: lastMove });

    const chunks = chunkArray(cells, 4);
    const reason = getReason(chain, movesByFromPost);
    
    chunks.forEach((chunk, idx) => {
      let rowData = ['', '', '', '', ''];
      
      if (idx === 0) {
         let reasonStr = reason + '\n';
         const post = isRetired ? firstMove.fromPost : firstMove.toPost;
         reasonStr += (post.dept || '') + '\n' + (post.title || '');
         if (isRetired) reasonStr += '\n' + (firstMove.emp?.name || '');
         rowData[0] = reasonStr;
      }
      
      chunk.forEach((cell, cIdx) => {
        if (cell.type === 'move') {
           const postTo = cell.move.toPost.type === 'retired' ? '退職' : (cell.move.toPost.type === 'unassigned' ? '未配置' : ((cell.move.toPost.dept || '') + ' ' + (cell.move.toPost.title || '')));
           const postFrom = cell.move.fromPost.type === 'unassigned' ? '未配置' : ((cell.move.fromPost.dept || '') + ' ' + (cell.move.fromPost.title || ''));
           rowData[cIdx + 1] = postTo + '\n' + (cell.move.emp?.name || '') + '\n' + postFrom;
        } else if (cell.type === 'empty') {
           rowData[cIdx + 1] = '後任なし\n' + (cell.move.fromPost.dept || '') + ' ' + (cell.move.fromPost.title || '');
        }
      });
      
      const row = sheet.addRow(rowData);
      row.eachCell(c => {
        c.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      });
    });
  });

  sheet.columns = [
    { width: 25 }, { width: 30 }, { width: 30 }, { width: 30 }, { width: 30 }
  ];
};

export const exportModalExcel = async (fileName, targetYear, employees, departments, notes = []) => {
  const mod = await import('exceljs');
  const ExcelJS = mod.default || mod;
  const workbook = new ExcelJS.Workbook();
  const data = analyzeChainTransfers(employees, departments, targetYear);
  const { chains, movesByToPost, movesByFromPost, moves, retentions } = data;

  addModalDesignatedChangeSheet(workbook, '指定職の増減', targetYear, departments, employees, fileName);
  addModalDesignatedSheet(workbook, '指定職人事異動', targetYear, moves, retentions, movesByToPost, fileName, departments, employees);
  addModalPromotionSheet(workbook, '昇任者一覧', targetYear, employees, departments, fileName);
  addModalAdvancementSheet(workbook, '昇格者一覧', targetYear, employees, departments, fileName);
  addModalListSheet(workbook, '異動案リスト', targetYear, moves, movesByToPost, departments, retentions, employees);
  
  const deptMap = {};
  departments.forEach(d => { deptMap[d.id] = d; });
  const currMap = {};
  const nextMap = {};
  
  addReasonSheet(workbook, '増減理由', targetYear, departments, deptMap, currMap, nextMap, employees, notes);
  addModalShortTenureSheet(workbook, '3年未満特記', targetYear, moves);
  addModalLongTenureSheet(workbook, '6年以上特記', targetYear, employees, deptMap);
  addModalTempAppointmentSheet(workbook, '臨時的任用協議', targetYear, employees, departments, fileName);
  addModalChainSheet(workbook, 'つなぎ表', chains, movesByFromPost, movesByToPost);

  await saveWorkbook(workbook, fileName);
};
