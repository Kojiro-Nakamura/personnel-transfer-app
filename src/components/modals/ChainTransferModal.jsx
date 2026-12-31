import React, { useState, useMemo, useEffect } from 'react';
import { X, GitMerge, List, Award, ArrowLeftRight, RotateCcw, Calculator, FileSpreadsheet, Printer, AlertCircle, TrendingUp, ChevronsUp, UserPlus } from 'lucide-react';
import { analyzeChainTransfers, getReason, toReiwa, chunkArray } from '../../utils/chainTransferParser.js';
import { generateReasonStats } from '../../utils/reasonUtils.js';
import { generateDesignatedChangeStats } from '../../utils/designatedChangeUtils.js';
import { extractDesignatedPromoLists } from '../../utils/promotionUtils.js';
import { buildDesignatedTransferRows, groupDesignatedTransferRowsByGrade, inferOfficialJobCategory, inferOwnJobName, formatJobWithSuffix } from '../../utils/designatedTransferUtils.js';
import { generateTempAppointmentData } from '../../utils/tempAppointmentUtils.js';
import { getEmpCurrentYears, getFormattedNameWithPrefix, buildDeptMap, traverseOrgTree } from '../../utils/helpers.js';

const COLORS = {
  RETIRING: 'text-[#FF4B00]', // CUD 赤
  RETAINING: 'text-[#03AF7A]', // CUD 緑（青緑）
  NEW: 'text-[#F6AA00]',      // CUD 黄（オレンジ系）
  NEW_HIRE: 'text-[#990099]', // CUD 紫
  TRANSFER: 'text-[#005AFF]'  // CUD 青
};

const getReasonColorClass = (reason) => {
  if (!reason) return '';
  if (reason.includes('退職') || reason.includes('廃止')) return COLORS.RETIRING;
  if (reason.includes('留任')) return COLORS.RETAINING;
  if (reason.includes('新設')) return COLORS.NEW;
  if (reason.includes('新採')) return COLORS.NEW_HIRE;
  if (reason.includes('転任') || reason.includes('異動')) return COLORS.TRANSFER;
  return 'text-gray-800';
};

const formatPostInfo = (post) => {
  if (['retired', 'unassigned'].includes(post.type)) return <span>{post.label}</span>;
  return <><span className="text-gray-700">{post.dept}</span><span>{post.title}</span></>;
};

const renderMultilineText = (text) => {
  const lines = String(text ?? '').split('\n');
  return lines.map((line, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && <br />}
      {line}
    </React.Fragment>
  ));
};

const getDisplayName = (move) => {
  let prefix = move.isPromotedToFukuShunin ? "E! " : 
               move.isPromotedToShocho ? "! " : 
               move.isPromoted ? "*! " : 
               move.isTitleChanged ? "! " : "";
  return prefix + move.emp.name + (move.promotedSuffix || "");
};

const sortData = (rows, sortKey, sortOrder) => {
  if (!sortKey) {
    if (rows.length > 0 && 'orgOrder' in rows[0]) {
      return [...rows].sort((a, b) => a.orgOrder - b.orgOrder);
    }
    return rows;
  }
  return [...rows].sort((a, b) => {
    let valA = a[sortKey];
    let valB = b[sortKey];

    const isEmptyA = (valA === '' || valA == null);
    const isEmptyB = (valB === '' || valB == null);
    if (isEmptyA && !isEmptyB) return 1;
    if (!isEmptyA && isEmptyB) return -1;
    if (isEmptyA && isEmptyB) return 0;

    const numA = Number(valA);
    const numB = Number(valB);

    let cmp = 0;
    if (!isNaN(numA) && !isNaN(numB) && valA !== '' && valB !== '') {
      cmp = numA - numB;
    } else {
      cmp = String(valA).localeCompare(String(valB), 'ja');
    }

    return sortOrder === 'asc' ? cmp : -cmp;
  });
};

export const ChainTransferModal = ({ isOpen, onClose, employees, departments, targetYear, currentFileName, notes = [], onExportExcel }) => {
  const [currentTab, setCurrentTab] = useState('designated_change');
  const [sortKey, setSortKey] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc');
  const [chainSortOrder, setChainSortOrder] = useState(null);
  const [designatedSortKey, setDesignatedSortKey] = useState(null);
  const [designatedSortOrder, setDesignatedSortOrder] = useState('asc');



  const data = useMemo(() => {
    if (!isOpen) return null;
    return analyzeChainTransfers(employees, departments, targetYear);
  }, [isOpen, employees, departments, targetYear]);

  const reasonStats = useMemo(() => {
    if (!isOpen) return [];
    return generateReasonStats(departments, employees, notes);
  }, [isOpen, departments, employees, notes]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !data) return null;

  const { chains, movesByToPost, movesByFromPost, moves, retentions } = data;


  const handlePrint = (e) => {
    // Print the window where the event occurred (useful if rendered in a Portal/new window)
    const targetWindow = e?.currentTarget?.ownerDocument?.defaultView || window;
    targetWindow.print();
  };

  const tabs = [
    { id: 'designated_change', icon: <ArrowLeftRight className="w-4 h-4" />, label: '指定職の増減' },
    { id: 'designated', icon: <Award className="w-4 h-4" />, label: '指定職人事異動' },
    { id: 'promotion', icon: <TrendingUp className="w-4 h-4" />, label: '昇任者一覧' },
    { id: 'advancement', icon: <ChevronsUp className="w-4 h-4" />, label: '昇格者一覧' },
    { id: 'list', icon: <List className="w-4 h-4" />, label: '異動案リスト' },
    { id: 'reason', icon: <Calculator className="w-4 h-4" />, label: '増減理由' },
    { id: 'short_tenure', icon: <AlertCircle className="w-4 h-4" />, label: '3年未満特記' },
    { id: 'long_tenure', icon: <AlertCircle className="w-4 h-4" />, label: '6年以上特記' },
    { id: 'temp_appointment', icon: <UserPlus className="w-4 h-4" />, label: '臨時的任用協議' },
    { id: 'chain', icon: <GitMerge className="w-4 h-4" />, label: 'つなぎ表' }
  ];

  const hasSort = (currentTab === 'chain' && !!chainSortOrder) || 
                  (currentTab === 'list' && !!sortKey) || 
                  (currentTab === 'designated' && !!designatedSortKey);

  const handleResetSort = () => {
    if (currentTab === 'chain') setChainSortOrder(null);
    else if (currentTab === 'list') { setSortKey(null); setSortOrder('asc'); }
    else if (currentTab === 'designated') { setDesignatedSortKey(null); setDesignatedSortOrder('asc'); }
  };

  const renderTh = (label, key, sortHandler, isDesig = false, extraClass = '', rowspan = '') => {
    const currentSortKey = isDesig ? designatedSortKey : sortKey;
    const currentSortOrder = isDesig ? designatedSortOrder : sortOrder;
    const isSorted = currentSortKey === key;
    const plainTextLabel = String(label || '').replace(/\n/g, '');

    let sortIcon = <span className="inline-flex"><span className="w-3 h-3 text-gray-300">↕</span></span>;
    if (isSorted) {
      sortIcon = currentSortOrder === 'asc' 
        ? <span className="inline-flex"><span className="w-3 h-3 text-blue-600">↑</span></span>
        : <span className="inline-flex"><span className="w-3 h-3 text-blue-600">↓</span></span>;
    }

    let bgClass = extraClass;
    if (isSorted) {
       bgClass = extraClass.replace(/bg-[a-zA-Z0-9/-]+/g, '').trim() + ' bg-blue-50';
    } else if (!bgClass.includes('bg-')) {
       bgClass += ' bg-white';
    }

    return (
      <th 
        key={key} 
        rowSpan={rowspan || undefined}
        className={`${isDesig ? 'border-r border-b border-black px-1.5 py-1.5' : 'border-r border-black px-1.5 py-2'} font-normal cursor-pointer hover:bg-gray-100 active:bg-gray-200 transition-colors select-none group ${bgClass}`}
        onClick={() => sortHandler(key)}
        title={`${plainTextLabel}で並べ替え`}
      >
        <div className="flex items-center justify-between gap-1">
          <span>{renderMultilineText(label)}</span>
          {sortIcon}
        </div>
      </th>
    );
  };

  const renderChainTable = () => {
    let displayChains = [...chains];
    if (chainSortOrder) {
      displayChains.sort((a, b) => {
        const reasonA = getReason(a, movesByFromPost) || '';
        const reasonB = getReason(b, movesByFromPost) || '';
        const nameA = a[0]?.emp?.name || '';
        const nameB = b[0]?.emp?.name || '';
        
        let cmp = reasonA.localeCompare(reasonB, 'ja');
        if (cmp === 0) cmp = nameA.localeCompare(nameB, 'ja');
        return chainSortOrder === 'asc' ? cmp : -cmp;
      });
    }

    const MAX_COLS = 4;
    
    return (
      <div className="bg-white">
        <div className="mb-2 flex items-baseline gap-4">
          <div className="text-lg font-bold tracking-widest">つなぎ表</div>
          <div className="text-xs text-gray-600 font-normal">
            <span className="mr-3"><span className="font-bold text-black">＊</span>：昇任</span>
            <span className="mr-3"><span className="font-bold text-black">！</span>：昇格・職名変更</span>
            <span className="mr-3"><span className="font-bold text-black">E</span>：副主任</span>
          </div>
        </div>
        <div className="overflow-auto border-t-[3px] border-black max-h-[calc(100vh-220px)] print:max-h-none print:overflow-visible">
          <table className="border-collapse w-full min-w-max bg-white text-black relative">
            <thead className="sticky top-0 z-10 shadow-[0_2px_0_0_black] print:static print:shadow-none print:border-b-2 print:border-black">
              <tr>
                <th className={`border-r border-black px-2 py-1.5 text-center font-normal w-24 text-[13px] bg-clip-padding cursor-pointer hover:bg-gray-100 active:bg-gray-200 transition-colors select-none group ${chainSortOrder ? 'bg-blue-50' : 'bg-white'}`}
                    onClick={() => setChainSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')} title="事由・氏名で並べ替え">
                  <div className="flex items-center justify-between gap-1">
                    <span>事由・氏名</span>
                    <span className="inline-flex">
                      {chainSortOrder === 'asc' ? <span className="w-3 h-3 text-blue-600">↑</span> : chainSortOrder === 'desc' ? <span className="w-3 h-3 text-blue-600">↓</span> : <span className="w-3 h-3 text-gray-300">↕</span>}
                    </span>
                  </div>
                </th>
                {Array.from({ length: MAX_COLS }).map((_, i) => (
                  <th key={i} className="border-r border-black px-2 py-1.5 text-center font-normal w-40 min-w-[10rem] text-[13px] bg-white bg-clip-padding"></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayChains.map((chain, chainIdx) => {
                const firstMove = chain[0];
                const lastMove = chain[chain.length - 1];
                const isLastEmpty = !(movesByToPost[lastMove.fromPostId]?.length) && lastMove.fromPost.type !== 'unassigned';
                const isRetired = firstMove.toPost.type === 'retired';
                
                const cells = [];
                chain.forEach((move, i) => {
                  if (isRetired && i === 0) return;
                  cells.push({ type: 'move', move, showArrow: isRetired ? true : i > 0 });
                });
                if (isLastEmpty) cells.push({ type: 'empty', move: lastMove });
                if (cells.length === 0) cells.push({ type: 'placeholder' });

                const chunks = chunkArray(cells, MAX_COLS);
                const reason = getReason(chain, movesByFromPost);

                return chunks.map((chunk, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === chunks.length - 1;
                  const reasonColor = getReasonColorClass(reason);

                  return (
                    <tr key={`${chainIdx}-${idx}`} className={`border-black print-break-inside-avoid ${isLast ? 'border-b-2' : 'border-b'}`}>
                      {isFirst ? (
                        <td className="border-r border-black px-1 py-3 text-center align-top relative bg-gray-50/40 min-w-[7rem]" rowSpan={chunks.length}>
                          <div className={`text-[12px] font-bold mb-3 pb-1 border-b border-gray-400 border-dashed inline-block px-1 ${reasonColor}`}>{reason}</div>
                          <div className="text-[11px] leading-snug flex flex-col justify-start">
                            <span className="text-gray-600">{(isRetired ? firstMove.fromPost : firstMove.toPost).dept || ''}</span>
                            <span className="text-gray-800 font-medium">{(isRetired ? firstMove.fromPost : firstMove.toPost).title || ''}</span>
                          </div>
                          {isRetired && (
                            <div className="text-[12px] tracking-wider font-bold mt-2 pt-2 border-t border-gray-300 border-dashed">
                              {getDisplayName(firstMove)}
                            </div>
                          )}
                        </td>
                      ) : null}
                      
                      {chunk.map((cell, cIdx) => {
                        if (cell.type === 'move') {
                          return (
                            <td key={cIdx} className="border-r border-black px-2 py-2 text-center align-top relative">
                              {cell.showArrow && <div className="absolute top-1/2 left-1 -translate-y-1/2 z-10 text-[15px] font-sans">←</div>}
                              <div className="text-[11px] leading-snug mb-3 min-h-[2.5em] flex flex-col justify-end">{formatPostInfo(cell.move.toPost)}</div>
                              <div className="text-[14px] tracking-widest font-bold my-1 border-t border-b border-dashed border-gray-300 py-1">{getDisplayName(cell.move)}</div>
                              <div className="text-[11px] leading-snug mt-3 min-h-[2.5em] flex flex-col justify-start">{formatPostInfo(cell.move.fromPost)}</div>
                            </td>
                          );
                        }
                        if (cell.type === 'empty') {
                          return (
                            <td key={cIdx} className="border-r border-black px-2 py-2 text-center align-middle relative bg-gray-50/50">
                              <div className="absolute top-1/2 left-1 -translate-y-1/2 z-10 text-[15px] font-sans text-gray-500">←</div>
                              <div className={`text-[12px] ${COLORS.RETIRING} mb-2 tracking-widest font-bold`}>廃止</div>
                              <div className="text-[11px] leading-snug">
                                <div className="text-gray-500">{cell.move.fromPost.fullDept || cell.move.fromPost.dept}</div>
                                <div className="text-gray-700">{cell.move.fromPost.title}</div>
                              </div>
                            </td>
                          );
                        }
                        return null;
                      })}

                      {Array.from({ length: MAX_COLS - chunk.filter(c => c.type !== 'placeholder').length }).map((_, eIdx) => (
                        <td key={`empty-${eIdx}`} className="border-r border-black px-2 py-2"></td>
                      ))}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderListTable = () => {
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
      const reason = move.toPost.type === 'retired' ? '退職' : `異動\n(${move.toPost.label})`;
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
      
      const isPromoted = row.successor?.isPromoted || row.successor?.isPromotedToFukuShunin || row.successor?.isPromotedToShocho ? '○' : '';
      const getEmpNo = (emp) => {
        const no = emp.employeeNumber || emp.employeeId || emp['職員番号'] || emp.id || '';
        const str = String(no).trim();
        return /[a-zA-Z_-]/.test(str) ? '' : str;
      };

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

      let noteStr = '';
      if (succ && succ.nextEmploymentType) {
        const notes = [];
        if (String(succ.nextEmploymentType).includes('育代')) notes.push('育児休業中');
        if (String(succ.nextEmploymentType).includes('役職定年')) notes.push('役職定年');
        noteStr = notes.join(' / ');
      }

      return {
        orgOrder,
        predDept: predPost.dept || '',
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
        noteStr
      };
    });

    listRows = sortData(listRows, sortKey, sortOrder);

    const targetYearR = toReiwa(targetYear);
    const prevYearR = targetYearR - 1;

    const cols = [
      { label: '所属・職名', key: 'predDeptTitle', cls: 'text-left' },
      { label: '班係', key: 'predGroup', cls: 'text-left' },
      { label: '職員番号', key: 'predEmpNo', cls: 'text-center min-w-[5rem] w-20 leading-tight' },
      { label: '氏名', key: 'predName', cls: 'text-left' },
      { label: `年齢\nR${targetYearR}.4.1時点`, key: 'predAge', cls: 'text-center leading-tight' },
      { label: '事由', key: 'reason', cls: 'text-left' },
      { label: '現所属\n年数', key: 'currentYears', cls: 'text-center leading-tight !border-r-[3px]' },
      { label: '後任者\n職員番号', key: 'succEmpNo', cls: 'text-center min-w-[5rem] w-20 leading-tight' },
      { label: '後任者 氏名', key: 'succName', cls: 'text-left leading-tight' },
      { label: '昇任\n昇格', key: 'isPromoted', cls: 'text-center leading-tight' },
      { label: `年齢\nR${targetYearR}.4.1時点`, key: 'succAge', cls: 'text-center leading-tight' },
      { label: `R${prevYearR}年度所属・職名`, key: 'succPostLabel', cls: 'text-left leading-tight' },
      { label: '特記事項', key: 'noteStr', cls: 'text-left' }
    ];

    const handleSortClick = (key) => {
      let newOrder = 'asc';
      if (sortKey === key) newOrder = sortOrder === 'asc' ? 'desc' : 'asc';
      setSortKey(key); setSortOrder(newOrder);
    };

    return (
      <div className="bg-white">
        <div className="mb-2"><div className="text-lg font-bold tracking-widest">異動案リスト</div></div>
        <div className="overflow-auto border-t-[3px] border-black max-h-[calc(100vh-220px)] print:max-h-none print:overflow-visible">
          <table className="border-collapse w-full min-w-max bg-white text-black border-b-2 border-black text-[12px]">
            <thead className="sticky top-0 z-10 shadow-[0_2px_0_0_black] print:static print:shadow-none print:border-b-2 print:border-black bg-white">
              <tr>
                {cols.map(c => renderTh(c.label, c.key, handleSortClick, false, c.cls))}
              </tr>
            </thead>
            <tbody>
              {listRows.map((r, i) => {
                const reasonColor = getReasonColorClass(r.reason);
                const succNameClass = r.succName === '後任なし' ? `${COLORS.RETIRING} font-bold` : '';
                const showGroup = i === 0 || !listRows[i - 1] || r.predGroup !== listRows[i - 1].predGroup || r.predDeptTitle !== listRows[i - 1].predDeptTitle || !!sortKey;
                const isDeptChanged = i > 0 && !sortKey && r.predDept !== listRows[i - 1].predDept;
                const borderTopClass = isDeptChanged ? 'border-t-[3px] border-black' : '';
                return (
                  <tr key={i} className={`border-b border-black text-[11px] hover:bg-gray-50 print-break-inside-avoid ${borderTopClass}`}>
                    <td className="border-r border-black p-1.5 max-w-[120px] break-words">{r.predDeptTitle}</td>
                    <td className="border-r border-black p-1.5 max-w-[100px] break-words">{showGroup ? r.predGroup : ''}</td>
                    <td className="border-r border-black p-1.5 text-center min-w-[5rem] w-20">{r.predEmpNo}</td>
                    <td className="border-r border-black p-1.5 whitespace-pre-wrap">{r.predName}</td>
                    <td className="border-r border-black p-1.5 text-center">{r.predAge}</td>
                    <td className={`border-r border-black p-1.5 max-w-[120px] break-words font-bold ${reasonColor}`}>{renderMultilineText(r.reason)}</td>
                    <td className="border-r-[3px] border-black p-1.5 text-center whitespace-nowrap">{r.currentYears ? r.currentYears + '年' : ''}</td>
                    <td className="border-r border-black p-1.5 text-center min-w-[5rem] w-20">{r.succEmpNo}</td>
                    <td className={`border-r border-black p-1.5 whitespace-pre-wrap ${succNameClass}`}>{r.succName}</td>
                    <td className={`border-r border-black p-1.5 text-center ${COLORS.RETIRING} font-bold`}>{r.isPromoted}</td>
                    <td className="border-r border-black p-1.5 text-center">{r.succAge}</td>
                    <td className="border-r border-black p-1.5 max-w-[140px] break-words">{r.succPostLabel}</td>
                    <td className="p-1.5 max-w-[140px] break-words">{r.noteStr}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderDesignatedTable = () => {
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

    const handleSortClick = (key) => {
      let newOrder = 'asc';
      if (designatedSortKey === key) newOrder = designatedSortOrder === 'asc' ? 'desc' : 'asc';
      setDesignatedSortKey(key); setDesignatedSortOrder(newOrder);
    };

    const headerColsBottom = [
      { label: '氏　名', key: 'predName', cls: 'text-center bg-gray-50' },
      { label: `年齢\nR${targetYearR}.4.1\n時点`, key: 'predAge', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `現所属\n年数\nR${targetYearR}.3.31\n時点`, key: 'predCurrentYears', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `在職\n年数\nR${targetYearR}.3.31\n時点`, key: 'predTitleYears', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `現格付\n年数\nR${targetYearR}.3.31\n時点`, key: 'predGradeYears', cls: `text-center bg-[#03AF7A]/10 ${COLORS.RETAINING} font-bold leading-tight` },
      { label: '異動案', key: 'predReason', cls: 'text-center bg-blue-100/50 !border-r-[3px]' },
      { label: '氏名', key: 'succName', cls: 'text-center bg-gray-50' },
      { label: `年齢\nR${targetYearR}.4.1\n時点`, key: 'succAge', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `現所属\n年数\nR${targetYearR}.3.31\n時点`, key: 'succCurrentYears', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `在職\n年数\nR${targetYearR}.3.31\n時点`, key: 'succTitleYears', cls: 'text-center bg-gray-50 leading-tight' },
      { label: `現格付\n年数\nR${targetYearR}.3.31\n時点`, key: 'succGradeYears', cls: `text-center bg-[#03AF7A]/10 ${COLORS.RETAINING} font-bold leading-tight` },
      { label: `R${prevYearR}年度 所属・職名`, key: 'succPostLabel', cls: 'text-center min-w-[120px]' },
      { label: '備　考', key: 'succRemark', cls: 'text-center min-w-[80px]' }
    ];

    return (
      <div className="overflow-auto max-h-[calc(100vh-220px)] print:max-h-none print:overflow-visible w-full text-sm bg-white">
        <div className="space-y-6 pb-4">
          <div className="flex justify-between items-baseline">
            <div className="text-lg font-bold tracking-widest">■指定職人事異動様式</div>
          </div>

          {sections.map(section => {
            const sortedSectionRows = sortData(section.rows, designatedSortKey, designatedSortOrder);
            const rowCount = sortedSectionRows.length > 0 ? sortedSectionRows.length : 3;
            const rowIndices = Array.from({ length: rowCount }, (_, i) => i);

            return (
              <div
                key={section.grade}
                className="border border-gray-300 rounded p-4 bg-white shadow-xs print:shadow-none print:border-gray-400"
              >
                {/* 上部：職種区分と格付 */}
                <div className="flex flex-wrap justify-between items-end gap-4 mb-2.5">
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="font-bold text-gray-700">職種区分：</span>
                    <span className="border-2 border-black bg-white px-4 py-1 font-bold text-sm text-center min-w-[8rem]">
                      {officialJobCategory || '\u00A0'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="font-bold text-gray-700">格付：</span>
                    <span className="border-2 border-black bg-white px-5 py-1 font-bold text-base text-center min-w-[6rem]">
                      {section.grade}
                    </span>
                  </div>
                </div>

                {/* テーブル */}
                <div className="overflow-x-auto border-2 border-black">
                  <table className="border-collapse w-full min-w-max bg-white text-black text-[11px]">
                    <thead className="bg-white border-b-2 border-black">
                      <tr>
                        <th rowSpan="2" className="w-9 min-w-[2.25rem] border-r-[3px] border-b border-black px-1 py-1.5 font-normal text-center bg-gray-50"></th>
                        {renderTh('所属・職名', 'postLabel', handleSortClick, true, 'text-left min-w-[120px] bg-gray-50 !border-r-[3px]', '2')}
                        <th colSpan="6" className="border-r-[3px] border-b border-black px-1.5 py-1.5 font-normal text-center bg-gray-50">{currentConfigTitle}</th>
                        <th colSpan="7" className="border-b border-black px-1.5 py-1.5 font-normal text-center bg-gray-50">令和{targetYearR}年度配置（案）</th>
                      </tr>
                      <tr>
                        {headerColsBottom.map(c => renderTh(c.label, c.key, handleSortClick, true, c.cls))}
                      </tr>
                    </thead>
                    <tbody>
                      {rowIndices.map(idx => {
                        const r = sortedSectionRows[idx];
                        const isLastRow = idx === rowCount - 1;
                        const borderClass = isLastRow ? '' : 'border-b border-gray-400';

                        if (!r) {
                          return (
                            <tr key={idx} className={`${borderClass} h-9 print-break-inside-avoid`}>
                              <td className="border-r-[3px] border-black p-1.5 text-center text-gray-600">{idx + 1}</td>
                              <td className="border-r-[3px] border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5 bg-[#03AF7A]/10"></td>
                              <td className="border-r-[3px] border-black p-1.5 bg-blue-50/50"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="border-r border-black p-1.5 bg-[#03AF7A]/10"></td>
                              <td className="border-r border-black p-1.5"></td>
                              <td className="p-1.5"></td>
                            </tr>
                          );
                        }

                        const reasonColor = getReasonColorClass(r.predReason);
                        const isPredParenStatus = Boolean(
                          r.predName &&
                          r.predName.split('\n').every(line => line.startsWith('（') && line.endsWith('）'))
                        );
                        const predNameClass = isPredParenStatus ? `${COLORS.RETIRING} font-bold text-center` : '';
                        const isParenStatus = r.succName === '（廃止）' || (r.succName.startsWith('（') && r.succName.endsWith('）'));
                        const succNameClass = isParenStatus ? `${COLORS.RETIRING} font-bold text-center` : '';

                        return (
                          <tr key={idx} className={`${borderClass} hover:bg-gray-50 print-break-inside-avoid`}>
                            <td className="border-r-[3px] border-black p-1.5 text-center text-gray-600">{idx + 1}</td>
                            <td className="border-r-[3px] border-black p-1.5 break-words font-bold">{r.postLabel}</td>
                            <td className={`border-r border-black p-1.5 whitespace-pre-wrap ${predNameClass}`}>{r.predName}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.predAge}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.predCurrentYears}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.predTitleYears}</td>
                            <td className={`border-r border-black p-1.5 text-center font-bold ${COLORS.RETAINING} bg-[#03AF7A]/10`}>
                              {r.predGradeYears}
                            </td>
                            <td className={`border-r-[3px] border-black p-1.5 text-center font-bold bg-blue-50/50 ${reasonColor}`}>{r.predReason}</td>
                            <td className={`border-r border-black p-1.5 whitespace-pre-wrap ${succNameClass}`}>{r.succName}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.succAge}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.succCurrentYears}</td>
                            <td className="border-r border-black p-1.5 text-center">{r.succTitleYears}</td>
                            <td className={`border-r border-black p-1.5 text-center font-bold ${COLORS.RETAINING} bg-[#03AF7A]/10`}>
                              {r.succGradeYears}
                            </td>
                            <td className="border-r border-black p-1.5 break-words">{r.succPostLabel}</td>
                            <td className={`p-1.5 break-words whitespace-pre-line ${COLORS.RETIRING} font-bold`}>{r.succRemark}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderDesignatedChangeTable = () => {
    const gradeStats = generateDesignatedChangeStats(departments, employees, currentFileName);
    const targetYearR = toReiwa(targetYear);
    const prevYearR = targetYearR - 1;

    return (
      <div className="overflow-auto max-h-[calc(100vh-220px)] print:max-h-none print:overflow-visible w-full text-sm bg-white">
        <div className="max-w-[1300px] mx-auto space-y-6 pb-4">
          <div className="flex justify-between items-baseline">
            <div className="text-lg font-bold tracking-widest">■指定職の増減様式</div>
          </div>

          {gradeStats.map(block => {
            const slotCount = Math.max(block.abolishedItems.length, block.createdItems.length, 3);
            const rowIndices = Array.from({ length: slotCount }, (_, i) => i);

            return (
              <div
                key={block.grade}
                className="border border-gray-300 rounded p-4 bg-white shadow-xs print:shadow-none print:border-gray-400 print-break-inside-avoid"
              >
                {/* 上部：今年度指定職数（A）と格付 */}
                <div className="flex flex-wrap justify-between items-end gap-4 mb-2.5">
                  <div className="flex items-center">
                    <div className="border border-black bg-gray-50 px-3 py-1 font-bold text-xs">
                      令和{prevYearR}年度 指定職数　（Ａ）
                    </div>
                    <div className="border-t border-r border-b border-black px-5 py-1 font-bold text-sm text-center min-w-[4rem] bg-white">
                      {block.currCount}
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1 text-sm">
                    <span className="font-bold text-gray-700">格付：</span>
                    <span className="font-bold text-base border-b-2 border-black px-4 pb-0.5 text-center min-w-[6rem]">
                      {block.grade}
                    </span>
                  </div>
                </div>

                {/* 中央：廃止・新設テーブル */}
                <div className="border-2 border-black">
                  <table className="w-full border-collapse bg-white text-xs table-fixed">
                    <thead>
                      <tr className="bg-gray-100">
                        <th colSpan="3" className="border-r-[3px] border-b border-black py-1.5 font-bold text-center tracking-[0.5em]">
                          廃　　止
                        </th>
                        <th colSpan="3" className="border-b border-black py-1.5 font-bold text-center tracking-[0.5em]">
                          新　　設
                        </th>
                      </tr>
                      <tr className="bg-gray-50">
                        <th className="border-r border-b border-black py-1.5 px-2 font-bold text-center w-[18%]">所　属　・　職　名</th>
                        <th className="border-r border-b border-black py-1.5 px-2 font-bold text-center w-[27%]">理　　　由</th>
                        <th className="border-r-[3px] border-b border-black py-1.5 px-1 font-bold text-center w-[5%]">人数</th>
                        <th className="border-r border-b border-black py-1.5 px-2 font-bold text-center w-[18%]">所　属　・　職　名</th>
                        <th className="border-r border-b border-black py-1.5 px-2 font-bold text-center w-[27%]">理　　　由</th>
                        <th className="border-b border-black py-1.5 px-1 font-bold text-center w-[5%]">人数</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowIndices.map(idx => {
                        const ab = block.abolishedItems[idx];
                        const cr = block.createdItems[idx];
                        return (
                          <tr key={idx} className="border-b border-black">
                            <td className="border-r border-black p-2 align-middle whitespace-pre-line break-words min-h-[2.75rem] h-11">
                              {ab ? ab.postLabel : ''}
                            </td>
                            <td className="border-r border-black p-2 align-top bg-yellow-50/20"></td>
                            <td className="border-r-[3px] border-black p-2 text-center align-middle font-medium">
                              {ab ? ab.count : ''}
                            </td>
                            <td className="border-r border-black p-2 align-middle whitespace-pre-line break-words min-h-[2.75rem] h-11">
                              {cr ? cr.postLabel : ''}
                            </td>
                            <td className="border-r border-black p-2 align-top bg-yellow-50/20"></td>
                            <td className="p-2 text-center align-middle font-medium">
                              {cr ? cr.count : ''}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-gray-50 font-bold border-t-2 border-black">
                        <td colSpan="2" className="border-r border-black py-1.5 px-2 text-center">
                          合　　　計　　（Ｂ）
                        </td>
                        <td className="border-r-[3px] border-black py-1.5 px-1 text-center">
                          {block.abolishedTotal}
                        </td>
                        <td colSpan="2" className="border-r border-black py-1.5 px-2 text-center">
                          合　　　計　　（Ｃ）
                        </td>
                        <td className="py-1.5 px-1 text-center">
                          {block.createdTotal}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 下部：来年度指定職数（A - B + C） */}
                <div className="flex justify-end mt-2">
                  <div className="flex items-center border-2 border-black">
                    <div className="bg-gray-50 px-4 py-1.5 font-bold text-xs border-r border-black">
                      令和{targetYearR}年度 指定職数（Ａ－Ｂ＋Ｃ）
                    </div>
                    <div className="px-5 py-1.5 font-bold text-sm text-center min-w-[4rem] bg-white">
                      {block.nextCount}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* 記載上の留意事項 */}
          <div className="text-xs text-gray-600 space-y-1 border p-3 bg-gray-50 rounded">
            <p>１　《格付》欄は、「部長級・次長級・所属長級・課長級・班長級」の別を記載してください。</p>
            <p className="pl-6">なお、次長級の所属長職は、「次長級」に分類してください。</p>
            <p className="pl-6">課長補佐級は、本庁班長、出先課長ポスト以上について記載してください。</p>
            <p>２　職種変更の場合も記載してください。</p>
            <p className="pl-6">また、格付変更の場合は、各々の格付の「廃止」「新設」欄に記載してください。</p>
            <p>３　理由欄は、その必要性が分かるよう詳細に記載してください（必要に応じて資料を添付してください。）。</p>
          </div>
        </div>
      </div>
    );
  };

  const renderReasonTable = () => {
    return (
      <div className="overflow-auto max-h-[75vh] w-full text-sm">
        <div className="mb-4 text-gray-700">
          <p className="font-bold mb-1">〇所属毎の増減理由</p>
          <p className="text-xs">令和{targetYear - 2018}年</p>
        </div>
        <table className="w-full text-left border-collapse min-w-[1000px]">
          <thead className="bg-gray-100 sticky top-0 z-10 whitespace-nowrap shadow-sm text-gray-700">
            <tr>
              <th className="border border-gray-300 p-2 font-bold w-[25%] text-center">所属名</th>
              <th className="border border-gray-300 p-2 font-bold w-[15%] text-center">{targetYear - 1}年度現員数 4/1時点</th>
              <th className="border border-gray-300 p-2 font-bold w-[15%] text-center">{targetYear}年度 配置予定数</th>
              <th className="border border-gray-300 p-2 font-bold w-[10%] text-center">増減数</th>
              <th className="border border-gray-300 p-2 font-bold w-[35%] text-center">増減理由</th>
            </tr>
          </thead>
          <tbody className="bg-white">
            {reasonStats.map(stat => (
              <tr key={stat.id} className="hover:bg-gray-50">
                <td className="border border-gray-300 p-2">{stat.deptName}</td>
                <td className="border border-gray-300 p-2 text-right">{stat.currCount}</td>
                <td className="border border-gray-300 p-2 text-right">{stat.nextCount}</td>
                <td className="border border-gray-300 p-2 text-right">{stat.diff > 0 ? `+${stat.diff}` : stat.diff}</td>
                <td className="border border-gray-300 p-2 whitespace-pre-line text-[13px]">{stat.reasonText}</td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-bold border-t-2 border-gray-400">
              <td className="border border-gray-300 p-2 text-center">合　計</td>
              <td className="border border-gray-300 p-2 text-right">{reasonStats.reduce((sum, s) => sum + s.currCount, 0)}</td>
              <td className="border border-gray-300 p-2 text-right">{reasonStats.reduce((sum, s) => sum + s.nextCount, 0)}</td>
              <td className="border border-gray-300 p-2 text-right">{reasonStats.reduce((sum, s) => sum + s.diff, 0) > 0 ? `+${reasonStats.reduce((sum, s) => sum + s.diff, 0)}` : reasonStats.reduce((sum, s) => sum + s.diff, 0)}</td>
              <td className="border border-gray-300 p-2"></td>
            </tr>
          </tbody>
        </table>
        <div className="mt-4 text-xs text-gray-600 space-y-1">
          <p>★ R{targetYear - 1 - 2018}年度またはR{targetYear - 2018}年度に配置されている所属すべてについて記載してください。（増減が無い所属も含みます）</p>
          <p>★ 増減理由については、相殺せず、増要素と減要素をそれぞれ計上し、個々の理由を詳細に記載して下さい。</p>
          <p>★ 再任用(フル)、副主任、一般任期付職員(ポスト職のみ)、国からの割愛派遣職員は含み、再任用(短)、臨時的任用職員、育休代替職員等は含みません。</p>
          <p className="text-red-500 font-bold mt-2">異動案リストでは再任用職員を含めませんが、本様式では再任用(フルのみ)を含みますのでご注意ください。</p>
        </div>
      </div>
    );
  };

  const renderShortTenureTable = () => {
    let shortRows = [];
    
    moves.forEach(move => {
      if (move.fromPost.type === 'unassigned' || move.fromPost.type === 'retired') return;
      if (move.toPost.type === 'unassigned' && !move.toPost.dept) return;
      if (move.toPost.type === 'retired') return; // 退職を除外
      if (move.emp && move.emp.note && String(move.emp.note).includes('臨任')) return; // 臨任を除外
      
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

    return (
      <div className="overflow-auto max-h-[75vh] w-full text-sm">
        <div className="mb-4 text-gray-700 max-w-[1000px] mx-auto">
          <div className="flex justify-between items-end mb-1">
            <p className="font-bold text-lg">〇所属年数3年未満での異動特記理由</p>
            <p className="text-xs">令和{targetYear - 2018}年2月5日</p>
          </div>
          <div className="flex justify-end text-xs mt-2">
            <p>職種（　　　　） 担当者所属・氏名（　　　　　　　　　　　　　　）</p>
          </div>
        </div>
        <div className="max-w-[1000px] mx-auto border-2 border-black">
          <table className="w-full text-left border-collapse bg-white">
            <thead className="sticky top-0 z-10 whitespace-nowrap">
              <tr>
                <th className="border border-black p-2 font-bold w-[15%] text-center bg-white shadow-sm">氏名</th>
                <th className="border border-black p-2 font-bold w-[25%] text-center bg-white shadow-sm">旧所属名及び職名</th>
                <th className="border border-black p-2 font-bold w-[25%] text-center bg-white shadow-sm">新所属名及び職名</th>
                <th className="border border-black p-2 font-bold w-[30%] text-center bg-white shadow-sm">異動理由</th>
                <th className="border border-black p-2 font-bold w-[5%] text-center bg-white shadow-sm">年数</th>
              </tr>
            </thead>
            <tbody>
              {shortRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-gray-50 border-b border-black">
                  <td className="border-r border-black p-2 text-center align-top">{row.name}</td>
                  <td className="border-r border-black p-2 align-top">{row.oldPost}</td>
                  <td className="border-r border-black p-2 align-top">{row.newPost}</td>
                  <td className="border-r border-black p-2 bg-yellow-50/20 align-top text-xs min-h-[4rem]"></td>
                  <td className="border-r border-black p-2 text-center align-top">{row.years}</td>
                </tr>
              ))}
              {shortRows.length === 0 && (
                <tr><td colSpan="5" className="text-center p-8 text-gray-500">3年未満の異動者はいません</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4 text-xs text-gray-600 space-y-1 max-w-[1000px] mx-auto">
          <p>※ 異動理由については、適宜ご記入ください。</p>
        </div>
      </div>
    );
  };
  const renderLongTenureTable = () => {
    let longRows = [];
    
    employees.forEach(emp => {
      const cDeptName = departments.find(d => d.id === emp.currentDeptId)?.name || '';
      const nDeptName = departments.find(d => d.id === emp.departmentId)?.name || '';
      
      const currentPostStr = cDeptName + (cDeptName && emp.currentTitle ? '　' : '') + (emp.currentTitle || '');
      const nextPostStr = nDeptName + (nDeptName && emp.nextTitle ? '　' : '') + (emp.nextTitle || '');
      
      const isRetained = currentPostStr === nextPostStr;
      if (!isRetained) return; // 留任でない人は除外
      
      // 臨任や退職を除外
      if (emp.note && String(emp.note).includes('臨任')) return;
      if (emp.nextDept === '退職' || emp.currentDept === '退職') return;
      
      const currentYearsStr = getEmpCurrentYears(emp, targetYear - 1, false);
      const currentYears = Number(currentYearsStr);
      
      // R8年度に6年以上となる -> 現在（R7末）で5年以上
      if (currentYears >= 5 && !isNaN(currentYears)) {
        longRows.push({
          name: emp.name || '',
          post: currentPostStr,
          years: currentYears + 1
        });
      }
    });

    // 部署でソート、または元の並び順を利用
    longRows.sort((a, b) => a.post.localeCompare(b.post));

    return (
      <div className="overflow-auto max-h-[75vh] w-full text-sm">
        <div className="mb-4 text-gray-700 max-w-[1000px] mx-auto">
          <div className="flex justify-between items-end mb-1">
            <p className="font-bold text-lg">〇所属年数6年以上となる職員の特記理由</p>
            <p className="text-xs">令和{targetYear - 2018}年2月5日</p>
          </div>
          <p className="text-xs font-bold mb-2">※対象は、R{targetYear - 2018}年度に所属年数6年以上となる職員</p>
          <div className="flex justify-end text-xs mt-2">
            <p>職種（　　　　） 担当者所属・氏名（　　　　　　　　　　　　　　）</p>
          </div>
        </div>
        <div className="max-w-[1000px] mx-auto border-2 border-black">
          <table className="w-full text-left border-collapse bg-white">
            <thead className="sticky top-0 z-10 whitespace-nowrap">
              <tr>
                <th className="border border-black p-2 font-bold w-[15%] text-center bg-white shadow-sm">氏名</th>
                <th className="border border-black p-2 font-bold w-[30%] text-center bg-white shadow-sm">所属名及び職名</th>
                <th className="border border-black p-2 font-bold w-[50%] text-center bg-white shadow-sm">特記事項</th>
                <th className="border border-black p-2 font-bold w-[5%] text-center bg-white shadow-sm">年数</th>
              </tr>
            </thead>
            <tbody>
              {longRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-gray-50 border-b border-black">
                  <td className="border-r border-black p-2 text-center align-top">{row.name}</td>
                  <td className="border-r border-black p-2 align-top">{row.post}</td>
                  <td className="border-r border-black p-2 bg-yellow-50/20 align-top text-xs min-h-[4rem]"></td>
                  <td className="border-r border-black p-2 text-center align-top">{row.years}</td>
                </tr>
              ))}
              {longRows.length === 0 && (
                <tr><td colSpan="4" className="text-center p-8 text-gray-500">6年以上の対象者はいません</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4 text-xs text-gray-600 space-y-1 max-w-[1000px] mx-auto">
          <p>※ 特記事項については、適宜ご記入ください。</p>
        </div>
      </div>
    );
  };

  const renderPromotionTable = () => {
    const { promotionRows, nonDesignatedPromotionRows } = extractDesignatedPromoLists(employees, departments, targetYear);
    const targetYearR = toReiwa(targetYear);
    const ownJob = formatJobWithSuffix(inferOwnJobName(currentFileName));
    const jobText = ownJob ? `　${ownJob}　` : '　　　　　　　　　　';

    const renderTable = (rows, emptyText = '') => (
      <div className="max-w-[1250px] mx-auto border-2 border-black">
        <table className="w-full text-left border-collapse bg-white">
          <thead className="sticky top-0 z-10 whitespace-nowrap">
            <tr>
              <th className="border border-black p-2 font-bold w-[8%] text-center bg-gray-50 shadow-sm leading-tight">昇任後<br/>格付</th>
              <th className="border border-black p-2 font-bold w-[13%] text-center bg-gray-50 shadow-sm">氏　　名</th>
              <th className="border border-black p-2 font-bold w-[22%] text-center bg-gray-50 shadow-sm">旧所属名及び職名</th>
              <th className="border border-black p-2 font-bold w-[22%] text-center bg-gray-50 shadow-sm">新所属名及び職名</th>
              <th className="border border-black p-2 font-bold w-[6%] text-center bg-gray-50 shadow-sm leading-tight">R{targetYearR}.4<br/>年齢</th>
              <th className="border border-black p-2 font-bold w-[6%] text-center bg-gray-50 shadow-sm leading-tight">現格付<br/>年数</th>
              <th className="border border-black p-2 font-bold w-[23%] text-center bg-gray-50 shadow-sm">理　　　　　　由</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-gray-50 border-b border-black print-break-inside-avoid">
                <td className="border-r border-black p-2 text-center align-middle">{row.gradeLabel}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.name}</td>
                <td className="border-r border-black p-2 align-middle">{row.oldPost}</td>
                <td className="border-r border-black p-2 align-middle">{row.newPost}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.age}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.gradeYears}</td>
                <td className="p-2 bg-yellow-50/20 align-top text-xs min-h-[3.5rem] h-12"></td>
              </tr>
            ))}
            {rows.length === 0 && emptyText && (
              <tr><td colSpan="7" className="text-center p-8 text-gray-500">{emptyText}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );

    return (
      <div className="overflow-auto max-h-[75vh] print:max-h-none print:overflow-visible w-full text-sm">
        <div className="mb-3 text-gray-800 max-w-[1250px] mx-auto">
          <p className="font-bold text-lg mb-2">■指定職昇任者一覧様式</p>
          <div className="flex flex-wrap justify-between items-end gap-2 text-xs">
            <p className="font-bold">※　格付順に記載して下さい。</p>
            <p>職種（{jobText}）　　担当者所属・氏名（　　　　　　　　　　　　　　　　　　　）</p>
          </div>
        </div>
        {renderTable(promotionRows, '該当する昇任者はいません')}
        <div className="mt-4 text-xs text-gray-600 space-y-1 max-w-[1250px] mx-auto border p-2.5 bg-gray-50 rounded">
          <p>①　新指定職（補佐級（班長級）以上）の職員のうち、昇任を推薦する者について記載してください。</p>
          <p>②　格付欄は、昇任後の格付（「部長級・次長級・課長級・補佐級」の別）を記載してください。</p>
          <p>③　理由については、これまでの実績・成果を含め詳細に記載願います。</p>
        </div>
        {nonDesignatedPromotionRows.length > 0 && (
          <div className="mt-8">
            <div className="mb-2 text-gray-800 max-w-[1250px] mx-auto">
              <p className="font-bold text-lg">■指定職昇任者一覧様式（指定職以外）</p>
            </div>
            {renderTable(nonDesignatedPromotionRows)}
          </div>
        )}
      </div>
    );
  };

  const renderAdvancementTable = () => {
    const { advancementRows, nonDesignatedAdvancementRows } = extractDesignatedPromoLists(employees, departments, targetYear);
    const targetYearR = toReiwa(targetYear);
    const ownJob = formatJobWithSuffix(inferOwnJobName(currentFileName));
    const jobText = ownJob ? `　${ownJob}　` : '　　　　　　　　　　';

    const renderTable = (rows, emptyText = '') => (
      <div className="max-w-[1250px] mx-auto border-2 border-black">
        <table className="w-full text-left border-collapse bg-white">
          <thead className="sticky top-0 z-10 whitespace-nowrap">
            <tr>
              <th className="border border-black p-2 font-bold w-[8%] text-center bg-gray-50 shadow-sm">格付</th>
              <th className="border border-black p-2 font-bold w-[13%] text-center bg-gray-50 shadow-sm">氏　　名</th>
              <th className="border border-black p-2 font-bold w-[6%] text-center bg-gray-50 shadow-sm leading-tight">R{targetYearR}.4<br/>年齢</th>
              <th className="border border-black p-2 font-bold w-[22%] text-center bg-gray-50 shadow-sm">旧所属名及び職名</th>
              <th className="border border-black p-2 font-bold w-[6%] text-center bg-gray-50 shadow-sm">職年数</th>
              <th className="border border-black p-2 font-bold w-[22%] text-center bg-gray-50 shadow-sm">新所属名及び職名</th>
              <th className="border border-black p-2 font-bold w-[23%] text-center bg-gray-50 shadow-sm">理　　由</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-gray-50 border-b border-black print-break-inside-avoid">
                <td className="border-r border-black p-2 text-center align-middle">{row.gradeLabel}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.name}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.age}</td>
                <td className="border-r border-black p-2 align-middle">{row.oldPost}</td>
                <td className="border-r border-black p-2 text-center align-middle">{row.titleYears}</td>
                <td className="border-r border-black p-2 align-middle">{row.newPost}</td>
                <td className="p-2 bg-yellow-50/20 align-top text-xs min-h-[3.5rem] h-12"></td>
              </tr>
            ))}
            {rows.length === 0 && emptyText && (
              <tr><td colSpan="7" className="text-center p-8 text-gray-500">{emptyText}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    );

    return (
      <div className="overflow-auto max-h-[75vh] print:max-h-none print:overflow-visible w-full text-sm">
        <div className="mb-3 text-gray-800 max-w-[1250px] mx-auto">
          <p className="font-bold text-lg mb-2">■指定職昇格者一覧様式</p>
          <div className="flex flex-wrap justify-between items-end gap-2 text-xs">
            <p className="font-bold">※　格付順に記載して下さい。</p>
            <p>職種（{jobText}）　　担当者所属・氏名（　　　　　　　　　　　　　　　　　　　）</p>
          </div>
        </div>
        {renderTable(advancementRows, '該当する昇格者はいません')}
        <div className="mt-4 text-xs text-gray-600 space-y-1 max-w-[1250px] mx-auto border p-2.5 bg-gray-50 rounded">
          <p>①　新指定職（補佐級（班長級）以上）の職員のうち、昇格を推薦する者について記載してください。</p>
          <p>②　ここでいう「昇格者」とは、同一の格付内で現に任用している職より上位の職へ任用する者をいいます。</p>
          <p className="pl-6">※ 「スタッフ職　→　ポスト職　　例えば　主任　→　本庁班長又は出先課長」を記載して下さい。</p>
          <p className="pl-6">※ 「課長級　→　所属長級　例えば　本庁副課長又は振興局副部長　→　本庁課長又は振興局部長」を記載して下さい。</p>
          <p className="pl-6">※本庁の「◯◯班長　→　課長補佐兼◯◯班長」も記載して下さい。　※対象者は、「課長補佐級経験5年以上かつ本庁班長・出先課長3年以上経験」の職員です。</p>
          <p>③　格付欄は、「部長級・次長級・課長級・補佐級」の別を記載して下さい。</p>
          <p>④　年齢は令和{targetYearR}年4月1日現在で、職年数は現在（昇格前）の職の年数を記載願います。</p>
          <p>⑤　理由については、これまでの実績・成果を含め詳細に記載願います。</p>
        </div>
        {nonDesignatedAdvancementRows.length > 0 && (
          <div className="mt-8">
            <div className="mb-2 text-gray-800 max-w-[1250px] mx-auto">
              <p className="font-bold text-lg">【参考】昇格者一覧（指定職以外）</p>
            </div>
            {renderTable(nonDesignatedAdvancementRows)}
          </div>
        )}
      </div>
    );
  };

  const renderTempAppointmentTable = () => {
    const data = generateTempAppointmentData(employees, departments, targetYear, currentFileName);
    const displayRows = data.requestRows.length >= 3
      ? data.requestRows
      : [
          ...data.requestRows,
          ...Array.from({ length: 3 - data.requestRows.length }, () => null)
        ];

    return (
      <div className="overflow-auto max-h-[calc(100vh-220px)] print:max-h-none print:overflow-visible w-full text-sm bg-white">
        <div className="max-w-[960px] mx-auto bg-white text-black px-2 sm:px-4 pb-6 space-y-3">
          {/* タイトル */}
          <div className="text-center py-2">
            <h2 className="text-lg font-bold tracking-wide">{data.title}</h2>
          </div>

          {/* ① 前年度4月時点の欠員 */}
          <table className="w-full border-collapse table-fixed text-sm">
            <colgroup>
              <col className="w-[41%]" />
              <col className="w-[9%]" />
              <col className="w-[13%]" />
              <col className="w-[37%]" />
            </colgroup>
            <tbody>
              <tr>
                <td className="py-1.5 font-bold align-middle">{data.currentVacancyLabel}</td>
                <td
                  className="py-1.5 px-2 text-right font-bold bg-[#BDD7EE] align-middle"
                  title="欠員がある場合「－」で入力"
                >
                  {data.currentVacancyCount}
                </td>
                <td className="py-1.5 pl-1.5 font-bold align-middle whitespace-nowrap">名････①</td>
                <td className="py-1.5 pl-2 text-[11px] leading-snug align-middle break-words">
                  {data.currentVacancyDetail}
                </td>
              </tr>
            </tbody>
          </table>

          {/* ② 退職及び採用予定等の状況 */}
          <div>
            <div className="font-bold py-1.5">{data.changeSectionTitle}</div>
            <table className="w-full border-collapse table-fixed text-sm">
              <colgroup>
                <col className="w-[41%]" />
                <col className="w-[9%]" />
                <col className="w-[13%]" />
                <col className="w-[37%]" />
              </colgroup>
              <tbody>
                {data.changeRows.map(item => (
                  <tr key={item.key} className="border-t border-b border-black">
                    <td className="py-2 pr-2 align-middle" title={item.comment}>
                      {item.label}
                    </td>
                    <td
                      className="py-2 px-2 text-right bg-[#BDD7EE] align-middle"
                      title={item.countComment || undefined}
                    >
                      {item.value}
                    </td>
                    <td className="py-2 pl-1.5 align-middle whitespace-nowrap">名</td>
                    <td className="py-2 pl-2 text-[11px] leading-snug align-middle whitespace-pre-line break-words">
                      {item.detail}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2 pr-2 align-middle">　増減</td>
                  <td className="py-2 px-2 text-right font-bold align-middle">{data.netChange}</td>
                  <td className="py-2 pl-1.5 font-bold align-middle whitespace-nowrap">名･･･②</td>
                  <td className="py-2 pl-2"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* ①＋② 欠員見込み */}
          <table className="w-full border-collapse table-fixed text-sm">
            <colgroup>
              <col className="w-[41%]" />
              <col className="w-[9%]" />
              <col className="w-[13%]" />
              <col className="w-[37%]" />
            </colgroup>
            <tbody>
              <tr>
                <td className="py-1.5 font-bold align-middle">{data.projectedVacancyLabel}</td>
                <td className="py-1.5 px-2 text-right font-bold align-middle">{data.projectedVacancy}</td>
                <td className="py-1.5 pl-1.5 font-bold align-middle whitespace-nowrap">名････①＋②</td>
                <td></td>
              </tr>
            </tbody>
          </table>

          {/* 要望 */}
          <div className="pt-2 space-y-1.5">
            <div className="font-bold">{data.requestSectionTitle}</div>
            <div className="font-bold underline">{data.requestSentence}</div>
          </div>

          {/* 要望表 */}
          <div className="pt-1">
            <table className="w-full border-collapse table-fixed text-sm border border-black">
              <thead>
                <tr className="h-12">
                  <th className="border border-black px-2 py-1 font-normal text-center w-[20%]">所属</th>
                  <th className="border border-black px-1.5 py-1 font-normal text-center w-[11%] whitespace-pre-line leading-tight">
                    {`R${data.prevEraNum}.4時点\n職員数`}
                  </th>
                  <th className="border border-black px-1.5 py-1 font-normal text-center w-[12%] leading-tight">
                    {`R${data.nextEraNum}.4時点の職員数`}
                  </th>
                  <th className="border border-black px-1.5 py-1 font-normal text-center w-[9%]">増員数</th>
                  <th className="border border-black px-1.5 py-1 font-normal text-center w-[11%]">募集人数</th>
                  <th className="border border-black px-2 py-1 font-normal text-center w-[37%]">備    考</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map((item, idx) => (
                  <tr key={item ? item.deptId : `empty-${idx}`} className="min-h-[2.5rem] h-10">
                    <td className="border border-black px-2 py-1.5 text-[13px] align-middle whitespace-pre-line leading-tight">
                      {item ? item.deptLabel : ''}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center align-middle">
                      {item ? item.currInclCount : ''}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center align-middle">
                      {item ? item.nextExclCount : ''}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center align-middle">
                      {item ? item.nextTempCount : 0}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center align-middle">
                      {item ? item.nextTempCount : 0}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-[13px] align-middle whitespace-pre-line break-words leading-snug">
                      {item ? item.remark : ''}
                    </td>
                  </tr>
                ))}
                <tr className="h-10">
                  <td className="border border-black px-2 py-1.5 text-center align-middle">計</td>
                  <td className="border border-black px-1.5 py-1.5"></td>
                  <td className="border border-black px-1.5 py-1.5"></td>
                  <td className="border border-black px-1.5 py-1.5 text-center align-middle">{data.totalNextTemp}</td>
                  <td className="border border-black px-1.5 py-1.5 text-center align-middle">{data.totalNextTemp}</td>
                  <td className="border border-black px-2 py-1.5"></td>
                </tr>
              </tbody>
            </table>
            <div className="text-xs pt-1 pl-[20%]">{data.footnote}</div>
          </div>

          {/* 対応案 */}
          <div className="font-bold pt-2">{data.proposalText}</div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[180] flex items-center justify-center animate-in fade-in duration-200 print:bg-white print:static print:block">
      <div className="bg-white rounded-xl shadow-2xl w-[98vw] h-[96vh] max-w-[1920px] flex flex-col font-sans text-black overflow-hidden animate-in zoom-in-95 duration-200 print:w-full print:h-auto print:rounded-none print:shadow-none print:border-none print:block">
        {/* Header */}
      <header className="bg-white border-b border-gray-300 shadow-sm shrink-0 print:border-none print:shadow-none">
        <div className="w-full px-4 sm:px-8 h-14 flex items-center justify-between print:h-auto print:py-2 print:px-0">
          <div className="flex items-center gap-2">
            <GitMerge className="w-5 h-5 text-gray-700 print:hidden" />
            <h1 className="text-lg font-bold text-gray-800 print:text-xl">
              {targetYear}年度(R{toReiwa(targetYear)})人事異動案{currentFileName ? `（${currentFileName}）` : ''}
            </h1>
          </div>
          <div className="flex items-center gap-3 print:hidden">
            {onExportExcel && (
              <button onClick={onExportExcel} className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded text-sm transition-colors">
                <FileSpreadsheet className="w-4 h-4" />Excel 出力
              </button>
            )}
            <button onClick={handlePrint} className="flex items-center gap-1 bg-gray-800 hover:bg-gray-700 text-white px-3 py-1.5 rounded text-sm transition-colors">
              <Printer className="w-4 h-4" />印刷 / PDF化
            </button>
            <button onClick={onClose} className="flex items-center gap-1 bg-red-500 hover:bg-red-600 text-white px-3 py-1.5 rounded text-sm transition-colors shadow-sm ml-2">
              <X className="w-4 h-4" /> 閉じる
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-8 w-full print:p-0 print:overflow-visible">
        {/* Tabs */}
        <div className="flex justify-between items-end border-b-2 border-gray-300 mb-4 no-print">
          <div className="flex gap-1 flex-wrap">
            {tabs.map(t => (
              <button 
                key={t.id}
                onClick={() => setCurrentTab(t.id)} 
                className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-t-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${currentTab === t.id ? 'bg-gray-800 text-white' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          <button 
            onClick={handleResetSort} 
            disabled={!hasSort} 
            className={`flex items-center gap-1.5 text-xs transition-colors px-2.5 py-1.5 rounded border mb-1.5 mr-1 shrink-0 ${hasSort ? 'text-gray-700 hover:text-black bg-white hover:bg-gray-100 border-gray-300 cursor-pointer shadow-sm' : 'text-gray-400 bg-gray-50 border-gray-200 cursor-not-allowed opacity-70'}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />並べ替えリセット
          </button>
        </div>

        {/* Tab Content */}
        {currentTab === 'chain' && renderChainTable()}
        {currentTab === 'list' && renderListTable()}
        {currentTab === 'reason' && renderReasonTable()}
        {currentTab === 'short_tenure' && renderShortTenureTable()}
        {currentTab === 'long_tenure' && renderLongTenureTable()}
        {currentTab === 'temp_appointment' && renderTempAppointmentTable()}
        {currentTab === 'promotion' && renderPromotionTable()}
        {currentTab === 'advancement' && renderAdvancementTable()}
        {currentTab === 'designated' && renderDesignatedTable()}
        {currentTab === 'designated_change' && renderDesignatedChangeTable()}
      </main>

      {/* Print Style Injections */}
      <style>{`
        @media print {
          @page { size: landscape; margin: 10mm; }
          body { background-color: white; overflow: visible !important; }
          .no-print { display: none !important; }
          .print-break-inside-avoid { page-break-inside: avoid; }
          #app-header, #app-main, #app-floating-bar { display: none !important; }
        }
      `}</style>
      </div>
    </div>
  );
};
