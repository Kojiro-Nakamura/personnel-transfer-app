import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { REMARK_CANDIDATES } from '../../constants/config.js';
import { getRemarkBgClass, cx } from '../../utils/helpers.js';

/**
 * 職員カード（編集モーダル）用 備考入力コンポーネント
 * テキスト自由入力 + datalist補完 + 明示的な候補ドロップダウン選択
 */
export const RemarkInput = ({
  label = "備考",
  value = "",
  onChange,
  disabled = false,
  placeholder = "臨任No.1、役職定年No.1など",
  className = "",
  inputClassName = "",
  candidates = REMARK_CANDIDATES,
  menuTitle = "備考の候補",
  compact = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const containerRef = useRef(null);
  const inputWrapperRef = useRef(null);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  const updateMenuPos = useCallback(() => {
    const anchor = inputWrapperRef.current || containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = Math.min(Math.max(rect.width, 160), Math.max(140, vw - 16));
    const left = Math.min(Math.max(8, rect.left), Math.max(8, vw - menuWidth - 8));
    const spaceBelow = vh - rect.bottom;
    const openUpward = spaceBelow < 230 && rect.top > spaceBelow;
    const top = openUpward ? Math.max(8, rect.top - 4) : Math.min(vh - 8, rect.bottom + 4);
    setMenuPos({
      left,
      top,
      menuWidth,
      openUpward
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPos(null);
      return;
    }
    updateMenuPos();
  }, [isOpen, updateMenuPos]);

  useEffect(() => {
    if (disabled && isOpen) {
      setIsOpen(false);
    }
  }, [disabled, isOpen]);

  // 外側クリック・リサイズ・スクロール・Escapeでドロップダウンを制御
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e) => {
      const inContainer = containerRef.current && containerRef.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inContainer && !inMenu) {
        setIsOpen(false);
      }
    };
    const handleReposition = () => updateMenuPos();
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, updateMenuPos]);

  const handleSelect = (candidate) => {
    onChange(candidate);
    setIsOpen(false);
    // 入力欄にフォーカスを当てて末尾にカーソルを移動
    if (inputRef.current) {
      inputRef.current.focus();
      const len = candidate.length;
      inputRef.current.setSelectionRange(len, len);
    }
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  return (
    <div className={cx("relative", className)} ref={containerRef}>
      <label
        className={cx(
          "block mb-0.5",
          compact ? "text-[10px] leading-tight truncate" : "text-[11px]",
          disabled ? "text-slate-400" : "text-slate-600 font-medium"
        )}
        title={compact && typeof label === 'string' ? label : undefined}
      >
        {label}
      </label>

      <div className="relative flex items-center" ref={inputWrapperRef}>
        <input
          ref={inputRef}
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className={cx(
            "w-full border rounded px-1.5 pr-6 text-xs outline-none focus:ring-1 focus:ring-[#0F828C]",
            compact ? "h-[26px] py-0.5" : "h-[28px] py-1",
            disabled ? "bg-slate-100 text-slate-500" : (inputClassName || "bg-white"),
            placeholder ? "placeholder:text-slate-400" : ""
          )}
        />
        {!disabled && (
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            tabIndex={-1}
            className="absolute right-1.5 text-slate-500 hover:text-slate-800 text-[10px] leading-none p-0.5 rounded cursor-pointer"
            title="候補一覧を開く"
          >
            ▼
          </button>
        )}
      </div>

      {/* ドロップダウンメニュー */}
      {isOpen && menuPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            left: `${menuPos.left}px`,
            top: `${menuPos.top}px`,
            width: `${menuPos.menuWidth}px`,
            transform: menuPos.openUpward ? 'translateY(-100%)' : 'none'
          }}
          className="bg-white border border-slate-300 rounded-lg shadow-xl z-[250] py-1 max-h-56 overflow-y-auto text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-2 py-1 text-[10px] text-slate-400 font-bold border-b border-slate-100 flex justify-between items-center">
            <span>{menuTitle}</span>
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="text-rose-600 hover:text-rose-800 flex items-center gap-0.5 text-[10px] cursor-pointer"
              >
                <X className="w-2.5 h-2.5" /> クリア
              </button>
            )}
          </div>
          {candidates.map((cand) => {
            const bgClass = getRemarkBgClass(cand);
            return (
              <button
                key={cand}
                type="button"
                onClick={() => handleSelect(cand)}
                className="w-full text-left px-2.5 py-1.5 hover:bg-teal-50 flex items-center justify-between transition cursor-pointer text-slate-700"
              >
                <span className="font-medium">{cand}</span>
                {bgClass && (
                  <span className={cx("text-[10px] px-1.5 py-0.5 rounded border border-black/10 font-bold", bgClass)}>
                    色見本
                  </span>
                )}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

/**
 * 職員一括編集（テーブルセル）用 備考入力コンポーネント
 */
export const RemarkCellInput = ({
  value = "",
  onChange,
  placeholder = "新採No.1など",
  className = "",
  candidates = REMARK_CANDIDATES,
  initialOpen = false,
  autoFocus = false,
  onBlurCell,
  onKeyDown
}) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [menuPos, setMenuPos] = useState(null);
  const cellRef = useRef(null);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const updateMenuPos = useCallback(() => {
    if (!cellRef.current) return;
    const rect = cellRef.current.getBoundingClientRect();
    const menuWidth = 192;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, vw - menuWidth - 8));
    const spaceBelow = vh - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > spaceBelow;
    setMenuPos({
      left,
      top: openUpward ? Math.max(8, rect.top - 2) : Math.min(vh - 8, rect.bottom + 2),
      openUpward
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPos(null);
      return;
    }
    updateMenuPos();
  }, [isOpen, updateMenuPos]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e) => {
      const inCell = cellRef.current && cellRef.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inCell && !inMenu) {
        setIsOpen(false);
        onBlurCell?.(e);
      }
    };
    const handleReposition = () => updateMenuPos();

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, onBlurCell, updateMenuPos]);

  const handleSelect = (candidate) => {
    onChange(candidate);
    setIsOpen(false);
    if (inputRef.current) {
      inputRef.current.focus();
      const len = candidate.length;
      inputRef.current.setSelectionRange(len, len);
    }
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleInputBlur = (e) => {
    const nextFocus = e.relatedTarget;
    if (
      (cellRef.current && nextFocus && cellRef.current.contains(nextFocus)) ||
      (menuRef.current && nextFocus && menuRef.current.contains(nextFocus))
    ) {
      return;
    }
    if (!isOpen) {
      onBlurCell?.(e);
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      return;
    }
    if (e.key === 'Tab') {
      setIsOpen(false);
    }
    onKeyDown?.(e);
  };

  const bgClass = getRemarkBgClass(value);

  return (
    <div className="relative w-full h-full flex items-center" ref={cellRef}>
      <input
        ref={inputRef}
        type="text"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        onBlur={handleInputBlur}
        onKeyDown={handleInputKeyDown}
        placeholder={placeholder}
        className={cx(className, "w-full pr-5", bgClass)}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setIsOpen(prev => !prev)}
        tabIndex={-1}
        className="absolute right-1 text-slate-500 hover:text-slate-800 text-[9px] leading-none p-0.5 rounded cursor-pointer"
        title="候補一覧から選択"
      >
        ▼
      </button>

      {isOpen && menuPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: 'fixed',
            left: `${menuPos.left}px`,
            top: `${menuPos.top}px`,
            transform: menuPos.openUpward ? 'translateY(-100%)' : 'none'
          }}
          className="w-48 bg-white border border-slate-300 rounded shadow-xl z-[9990] py-1 max-h-52 overflow-y-auto text-xs"
        >
          <div className="px-2 py-0.5 text-[10px] text-slate-400 font-bold border-b border-slate-100 flex justify-between items-center">
            <span>備考候補</span>
            {value && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleClear}
                className="text-rose-500 hover:text-rose-700 text-[10px] cursor-pointer"
              >
                クリア
              </button>
            )}
          </div>
          {candidates.map((cand) => {
            const itemBg = getRemarkBgClass(cand);
            return (
              <button
                key={cand}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(cand)}
                className="w-full text-left px-2 py-1 hover:bg-teal-50 flex items-center justify-between text-slate-700 cursor-pointer"
              >
                <span>{cand}</span>
                {itemBg && <span className={cx("w-3 h-3 rounded-full border border-black/10 inline-block", itemBg)} />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};
