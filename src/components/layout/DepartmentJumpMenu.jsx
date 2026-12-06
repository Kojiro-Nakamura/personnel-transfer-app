import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Building2, ChevronDown, AlertTriangle, ArrowUpToLine } from 'lucide-react';
import { cx, getCounts, formatCountTransition, isDeptVisible } from '../../utils/helpers.js';

export const DepartmentJumpMenu = ({
  departments,
  deptMap,
  filterLevel,
  filterName,
  collapsedDepts,
  isPickingMode,
  onSelectDept
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [panelLayout, setPanelLayout] = useState({ top: 0, left: 12, width: 320, cols: 1 });

  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const suppressHoverUntilRef = useRef(0);

  const { items, shortageCount, increaseCount, conflictDeptCount } = useMemo(() => {
    const visibleItems = [];
    let shortage = 0;
    let increase = 0;
    let conflictDepts = 0;

    (departments || []).forEach((dept) => {
      if (dept.type !== 'regular') return;
      const dm = deptMap?.[dept.id];
      if (!dm || !isDeptVisible(dept, dm, filterLevel)) return;

      const deptCurrEmps = [...dm.direct.current];
      const deptNextEmps = [...dm.direct.next];
      let nextConflictCount = 0;

      Object.values(dm.posts || {}).forEach((p) => {
        deptCurrEmps.push(...p.current);
        deptNextEmps.push(...p.next);
        if ((p.next || []).length > 1) {
          nextConflictCount += 1;
        }
      });

      Object.values(dm.groups || {}).forEach((g) => {
        deptCurrEmps.push(...g.direct.current);
        deptNextEmps.push(...g.direct.next);
        Object.values(g.posts || {}).forEach((gp) => {
          deptCurrEmps.push(...gp.current);
          deptNextEmps.push(...gp.next);
          if ((gp.next || []).length > 1) {
            nextConflictCount += 1;
          }
        });
      });

      const cCounts = getCounts(deptCurrEmps, false);
      const nCounts = getCounts(deptNextEmps, true);
      const diff = nCounts.main - cCounts.main;

      if (diff < 0) shortage += 1;
      else if (diff > 0) increase += 1;
      if (nextConflictCount > 0) conflictDepts += 1;

      visibleItems.push({
        id: dept.id,
        displayName: dept.nextName && dept.nextName !== dept.name ? `${dept.name} / ${dept.nextName}` : dept.name,
        cMain: cCounts.main,
        nMain: nCounts.main,
        diff,
        countTooltip: formatCountTransition(cCounts, nCounts, true),
        nextConflictCount
      });
    });

    return {
      items: visibleItems,
      shortageCount: shortage,
      increaseCount: increase,
      conflictDeptCount: conflictDepts
    };
  }, [departments, deptMap, filterLevel]);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const computeLayout = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const count = items.length;
    const cols = count <= 6 ? 1 : count <= 14 ? 2 : 3;
    const preferredWidth = cols === 1 ? 320 : cols === 2 ? 620 : 900;
    const vw = window.innerWidth;
    const width = Math.min(preferredWidth, Math.max(240, vw - 24));
    const maxLeft = Math.max(12, vw - width - 12);
    const left = Math.min(Math.max(12, rect.right - width), maxLeft);
    return {
      top: rect.bottom,
      left,
      width,
      cols
    };
  }, [items.length]);

  const openMenu = useCallback(() => {
    if (items.length === 0) return;
    const layout = computeLayout();
    if (layout) {
      setPanelLayout(layout);
    }
    setIsOpen(true);
  }, [items.length, computeLayout]);

  const handleTriggerMouseEnter = () => {
    clearTimers();
    if (items.length === 0) return;
    if (Date.now() < suppressHoverUntilRef.current) return;
    if (isOpen) return;
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null;
      openMenu();
    }, 60);
  };

  const handleTriggerMouseLeave = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!isOpen) return;
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setIsOpen(false);
    }, 160);
  };

  const handlePanelMouseEnter = () => {
    clearTimers();
  };

  const handlePanelMouseLeave = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setIsOpen(false);
    }, 160);
  };

  const handleTriggerClick = () => {
    clearTimers();
    if (items.length === 0) return;
    if (isOpen) {
      suppressHoverUntilRef.current = Date.now() + 300;
      setIsOpen(false);
    } else {
      openMenu();
    }
  };

  const handleSelect = (deptId) => {
    clearTimers();
    suppressHoverUntilRef.current = Date.now() + 300;
    setIsOpen(false);
    onSelectDept?.(deptId);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        clearTimers();
        setIsOpen(false);
      }
    };

    const handlePointerDown = (e) => {
      const target = e.target;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      clearTimers();
      setIsOpen(false);
    };

    const handleResize = () => {
      clearTimers();
      setIsOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, clearTimers]);

  useEffect(() => {
    if (items.length === 0 && isOpen) {
      setIsOpen(false);
    }
  }, [items.length, isOpen]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const gridClass =
    panelLayout.cols === 1
      ? 'grid-cols-1'
      : panelLayout.cols === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        disabled={items.length === 0}
        onMouseEnter={handleTriggerMouseEnter}
        onMouseLeave={handleTriggerMouseLeave}
        onClick={handleTriggerClick}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className={cx(
          "px-2.5 py-1 rounded border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50",
          isOpen
            ? "bg-white text-[#2d5f91] border-white shadow-md"
            : "bg-white/20 hover:bg-white/30 border-white/35 text-white shadow-sm"
        )}
        title={items.length === 0 ? "表示中の部署がありません" : "マウスを乗せると部署一覧が開き、クリックで該当部署へ移動します"}
      >
        <Building2 className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">部署へ移動</span>
        <span
          className={cx(
            "text-[10px] px-1.5 py-0 rounded-full font-mono tabular-nums",
            isOpen ? "bg-[#3972ac]/15 text-[#2d5f91]" : "bg-white/25 text-white"
          )}
        >
          {items.length}
        </span>
        <ChevronDown
          className={cx(
            "w-3.5 h-3.5 shrink-0 transition-transform duration-150",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && items.length > 0 && (
        <div
          ref={panelRef}
          onMouseEnter={handlePanelMouseEnter}
          onMouseLeave={handlePanelMouseLeave}
          style={{
            top: `${panelLayout.top}px`,
            left: `${panelLayout.left}px`,
            width: `${panelLayout.width}px`
          }}
          className="fixed z-[120] pt-1.5"
        >
          <div className="bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 overflow-hidden animate-in zoom-in-95">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#2d5f91] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  部署へ移動（{items.length}部署）
                </span>
                {filterLevel > 0 && filterName && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200">
                    {filterName}以上
                  </span>
                )}
                {isPickingMode && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0F828C]/15 text-[#0F828C] border border-[#0F828C]/30">
                    配置先へ移動
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {shortageCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200" title="今年度より来年度の配置人数が減っている部署数">
                    減 {shortageCount}
                  </span>
                )}
                {increaseCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200" title="今年度より来年度の配置人数が増えている部署数">
                    増 {increaseCount}
                  </span>
                )}
                {conflictDeptCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-0.5" title="来年度のポストに複数名が重複配置されている部署数">
                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                    重複 {conflictDeptCount}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleSelect('__TOP__')}
                  className="text-[11px] font-bold px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 inline-flex items-center gap-1 transition-colors"
                  title="表の最上部へスクロールします"
                >
                  <ArrowUpToLine className="w-3 h-3" />
                  最上部へ
                </button>
              </div>
            </div>

            <div className={cx("p-2 grid gap-1 max-h-[70vh] overflow-y-auto", gridClass)}>
              {items.map((item, idx) => {
                const isCollapsed = !!collapsedDepts?.[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className="group/jumpitem w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border border-slate-200/80 bg-white hover:bg-sky-50 hover:border-sky-300 transition-colors text-left"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 w-5 text-right shrink-0">
                        {idx + 1}
                      </span>
                      <span
                        className="truncate font-bold text-xs text-slate-800 group-hover/jumpitem:text-[#2d5f91] flex-1 min-w-0"
                        title={item.displayName}
                      >
                        {item.displayName}
                      </span>
                      {isCollapsed && (
                        <span
                          className="text-[10px] px-1 py-0 rounded bg-slate-100 text-slate-500 border border-slate-200 shrink-0"
                          title="クリックで自動展開して移動"
                        >
                          折畳
                        </span>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {item.nextConflictCount > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0 rounded bg-amber-100 text-amber-800 border border-amber-300"
                          title={`来年度のポスト重複: ${item.nextConflictCount}件`}
                        >
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          重複
                        </span>
                      )}
                      <span
                        className={cx(
                          "text-[10px] font-mono tabular-nums font-bold px-1.5 py-0 rounded border",
                          item.diff < 0
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : item.diff > 0
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                        )}
                        title={item.countTooltip}
                      >
                        {item.cMain}→{item.nMain}
                        {item.diff < 0 ? ` (${item.diff})` : item.diff > 0 ? ` (+${item.diff})` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
