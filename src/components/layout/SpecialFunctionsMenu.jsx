import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Wrench, ChevronDown, TrendingUp, Download, RefreshCw } from 'lucide-react';
import { cx } from '../../utils/helpers.js';

export const SpecialFunctionsMenu = ({
  onOpenRecruitmentSim,
  onPartialImport,
  onRollOver
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [panelLayout, setPanelLayout] = useState({ top: 0, left: 12, width: 320 });

  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const computeLayout = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const vw = window.innerWidth;
    const width = Math.min(320, Math.max(260, vw - 24));
    const maxLeft = Math.max(12, vw - width - 12);
    const left = Math.min(Math.max(12, rect.right - width), maxLeft);
    return {
      top: rect.bottom,
      left,
      width
    };
  }, []);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const layout = computeLayout();
    if (layout) {
      setPanelLayout(layout);
    }
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    const handlePointerDown = (e) => {
      const target = e.target;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleResize = () => {
      setIsOpen(false);
    };

    const handleScroll = (e) => {
      if (
        e.target instanceof Element &&
        triggerRef.current &&
        e.target.contains(triggerRef.current)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [isOpen]);

  return (
    <div className="relative flex items-center shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={cx(
          "px-2 2xl:px-3 py-1.5 rounded border text-xs font-bold flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap shrink-0",
          isOpen
            ? "bg-white text-[#2d5f91] border-white shadow-md"
            : "bg-slate-900/20 hover:bg-slate-900/35 border-white/30 text-white shadow-sm"
        )}
        title="使用頻度の低い補助・年次処理機能を開く"
      >
        <Wrench className="w-3.5 h-3.5 shrink-0" />
        <span>特殊機能</span>
        <ChevronDown
          className={cx(
            "w-3.5 h-3.5 shrink-0 transition-transform duration-150",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          style={{
            top: `${panelLayout.top}px`,
            left: `${panelLayout.left}px`,
            width: `${panelLayout.width}px`
          }}
          className="fixed z-[120] pt-1.5"
        >
          <div className="bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 overflow-hidden animate-in zoom-in-95">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#2d5f91] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                特殊機能
              </span>
              <span className="text-[10px] text-slate-500 whitespace-nowrap">補助・年次処理</span>
            </div>

            <div className="p-1.5 flex flex-col gap-1" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onOpenRecruitmentSim?.();
                }}
                className="group w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg border border-transparent hover:bg-indigo-50 hover:border-indigo-200 transition-colors text-left"
                title="現在表示中の案をもとに中長期採用計画・人員構成シミュレーターを別ウィンドウで開く"
              >
                <span className="mt-0.5 p-1.5 rounded-md bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 group-hover:text-indigo-900">採用計画</span>
                    <span className="text-[10px] font-bold px-1.5 py-0 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">別ウィンドウ</span>
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                    現在表示中の案をもとに中長期採用計画・人員構成シミュレーターを開く
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onPartialImport?.();
                }}
                className="group w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg border border-transparent hover:bg-orange-50 hover:border-orange-200 transition-colors text-left"
                title="他のデータファイル（.jinji / .json）から「特記事項」「配属希望」「特殊事情」の3項目のみを読み込んで上書きします（氏名・職員番号で突合）"
              >
                <span className="mt-0.5 p-1.5 rounded-md bg-orange-100 text-orange-700 border border-orange-200 shrink-0">
                  <Download className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-800 group-hover:text-orange-900">一部インポート</span>
                  <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                    他のデータファイル（.jinji / .json）から「特記事項」「配属希望」「特殊事情」のみ上書き（氏名・職員番号で突合）
                  </span>
                </span>
              </button>

              <div className="border-t border-slate-200 my-0.5" role="separator" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onRollOver?.();
                }}
                className="group w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg border border-transparent hover:bg-rose-50 hover:border-rose-300 transition-colors text-left"
                title="来年度の配置を今年度に確定し、新しい年度へ移行する"
              >
                <span className="mt-0.5 p-1.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                  <RefreshCw className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 group-hover:text-rose-900">次年度移行</span>
                    <span className="text-[10px] font-bold px-1.5 py-0 rounded bg-rose-100 text-rose-700 border border-rose-200">年度確定</span>
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                    来年度の配置を今年度に確定し、新しい年度へ移行する
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
