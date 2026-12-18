import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, MessageSquareText } from 'lucide-react';
import { useApp } from '../../contexts/AppContext.jsx';
import { cx } from '../../utils/helpers.js';


export const CommentButton = ({ targetId, theme = 'light', tooltipPos = 'right', hoverClass = 'group-hover/row:opacity-100', isHovered = false }) => {
  const { notes, notesMap, openModal } = useApp();
  const note = notesMap ? notesMap.get(targetId) : notes.find(n => n.targetId === targetId);
  const hasNote = !!(note && note.text);

  const btnClass = theme === 'dark' 
    ? (hasNote ? "text-amber-300 hover:text-amber-100" : "text-slate-400 hover:text-slate-200")
    : (hasNote ? "text-sky-500 hover:text-sky-600" : "text-slate-300 hover:text-slate-500");

  return (
    <div className={cx("flex items-center group/tooltip relative transition-opacity", !hasNote && (isHovered ? "opacity-100" : `opacity-0 ${hoverClass}`))}>
      <button 
        onClick={(e) => { e.stopPropagation(); openModal('note', { targetId, text: note?.text || '' }); }}
        className={cx("p-1 transition-colors rounded", btnClass)}
        title="コメントを追加/編集"
      >
        {hasNote ? <MessageSquareText className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
      </button>
      
      {hasNote && (
        <div className={cx(
          "absolute w-48 bg-slate-800 text-white text-[11px] p-2.5 rounded shadow-lg opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity z-[100] whitespace-pre-wrap break-words text-left", 
          tooltipPos === 'right' ? "top-1/2 -translate-y-1/2 left-full ml-2" : 
          tooltipPos === 'left' ? "top-1/2 -translate-y-1/2 right-full mr-2" : 
          tooltipPos === 'bottom-right' ? "top-full right-0 mt-2" : ""
        )}>
          {note.text}
          <div className={cx(
            "absolute border-4 border-transparent", 
            tooltipPos === 'right' ? "top-1/2 -translate-y-1/2 -left-1 border-r-slate-800" : 
            tooltipPos === 'left' ? "top-1/2 -translate-y-1/2 -right-1 border-l-slate-800" : 
            tooltipPos === 'bottom-right' ? "bottom-full right-2 border-b-slate-800" : ""
          )}></div>
        </div>
      )}
    </div>
  );
};

export const FormInput = ({ label, value, onChange, onBlur, type = "text", disabled = false, placeholder = "", className = "", inputClassName = "", compact = false }) => (
  <div className={className}>
    <label
      className={cx(
        "block mb-0.5",
        compact ? "text-[10px] leading-tight truncate" : "text-[11px]",
        disabled ? "text-slate-400" : "text-slate-600"
      )}
      title={compact && typeof label === 'string' ? label : undefined}
    >
      {label}
    </label>
    <input 
      type={type} 
      value={value !== undefined ? value : ''} 
      onChange={e => onChange(e.target.value)} 
      onBlur={onBlur}
      disabled={disabled} 
      placeholder={placeholder} 
      className={cx(
        "w-full border rounded px-1.5 text-xs outline-none focus:ring-1 focus:ring-[#0F828C]",
        compact ? "h-[26px] py-0.5" : "h-[28px] py-1",
        disabled ? "bg-slate-100 text-slate-500" : (inputClassName || "bg-white"),
        placeholder ? "placeholder:text-slate-400" : ""
      )} 
    />
  </div>
);

export const FormInputWithList = ({ label, value, onChange, disabled = false, placeholder = "", listId, options, className = "" }) => (
  <div className={className}>
    <label className={cx("block text-[11px] mb-0.5", disabled ? "text-slate-400" : "text-slate-600")}>{label}</label>
    <input 
      type="text" 
      list={listId} 
      value={value !== undefined ? value : ''} 
      onChange={e => onChange(e.target.value)} 
      disabled={disabled} 
      placeholder={placeholder} 
      className={cx("w-full h-[28px] border rounded px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[#0F828C]", disabled ? "bg-slate-100 text-slate-500" : "bg-white", placeholder ? "placeholder:text-slate-400" : "")} 
    />
    <datalist id={listId}>
      {options.map(o => <option key={o} value={o} />)}
    </datalist>
  </div>
);

export const FormSelect = ({ label, value, onChange, options, disabled = false, className = "", selectClassName = "", compact = false }) => (
  <div className={className}>
    <label
      className={cx(
        "block mb-0.5",
        compact ? "text-[10px] leading-tight truncate" : "text-[11px]",
        disabled ? "text-slate-400" : "text-slate-600"
      )}
      title={compact && typeof label === 'string' ? label : undefined}
    >
      {label}
    </label>
    <select 
      value={value !== undefined ? value : ''} 
      onChange={e => onChange(e.target.value)} 
      disabled={disabled} 
      className={cx(
        "w-full border rounded px-1.5 text-xs outline-none focus:ring-1 focus:ring-[#0F828C]",
        compact ? "h-[26px] py-0.5" : "h-[28px] py-1",
        disabled ? "bg-slate-100 text-slate-500" : (selectClassName || "bg-white")
      )}
    >
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

export const PlacementSelector = React.memo(({
  deptId,
  postId,
  groupId,
  groupPostId,
  departments,
  deptMap,
  isNext,
  onChange,
  disabled,
  className = "flex h-[28px] gap-1",
  autoFocusTarget = null,
  autoOpen = false,
  onFocusAny,
  onBlurContainer,
  onKeyDownDept,
  onKeyDownSub
}) => {
  const containerRef = useRef(null);
  const deptSelectRef = useRef(null);
  const subSelectRef = useRef(null);

  useEffect(() => {
    if (!autoFocusTarget) return;
    const el = autoFocusTarget === 'sub' ? subSelectRef.current : deptSelectRef.current;
    if (!el || el.disabled) return;
    if (document.activeElement !== el) {
      el.focus();
    }
    if (autoOpen && typeof el.showPicker === 'function') {
      try {
        el.showPicker();
      } catch {
        // Ignore if browser restricts programmatic showPicker without user gesture
      }
    }
  }, [autoFocusTarget, autoOpen]);

  const regularDepts = useMemo(
    () => (departments || []).filter(d => d.id !== 'retired' && d.id !== 'unassigned'),
    [departments]
  );

  const selectedDept = useMemo(
    () => (deptMap ? deptMap.get(deptId) : (departments || []).find(d => d.id === deptId)),
    [deptMap, departments, deptId]
  );

  const parse = (v) => { 
    if (v.startsWith('post:')) return { deptId, postId: v.split(':')[1], groupId: null, groupPostId: null }; 
    if (v.startsWith('groupPost:')) { const p = v.split(':'); return { deptId, postId: null, groupId: p[1], groupPostId: p[2] }; } 
    if (v.startsWith('group:')) return { deptId, postId: null, groupId: v.split(':')[1], groupPostId: null }; 
    return { deptId, postId: null, groupId: null, groupPostId: null }; 
  };
  
  const val = postId ? `post:${postId}` : groupPostId ? `groupPost:${groupId}:${groupPostId}` : groupId ? `group:${groupId}` : 'direct';
  const subDisabled = disabled || !deptId || deptId === 'unassigned' || deptId === 'retired';

  const handleBlur = (e) => {
    if (!onBlurContainer) return;
    if (containerRef.current && e.relatedTarget && containerRef.current.contains(e.relatedTarget)) {
      return;
    }
    onBlurContainer(e);
  };
  
  return (
    <div ref={containerRef} className={className} onBlur={handleBlur}>
      <select 
        ref={deptSelectRef}
        value={deptId || 'unassigned'} 
        onChange={e => onChange({ deptId: e.target.value, postId: null, groupId: null, groupPostId: null })} 
        onMouseDown={onFocusAny}
        onFocus={onFocusAny}
        onKeyDown={onKeyDownDept}
        disabled={disabled} 
        className={cx("w-1/2 px-1 border border-slate-300 rounded text-xs outline-none", disabled ? "bg-slate-100 text-slate-500" : "bg-white")}
      >
        <option value="unassigned">配置待ち</option>
        {regularDepts.map(d => (
          <option key={d.id} value={d.id}>{isNext ? (d.nextName && d.nextName !== d.name ? `${d.name} / ${d.nextName}` : (d.nextName || d.name)) : d.name}</option>
        ))}
        <option value="retired">退職・転出</option>
      </select>
      
      <select 
        ref={subSelectRef}
        value={val} 
        onChange={e => onChange(parse(e.target.value))} 
        onMouseDown={onFocusAny}
        onFocus={onFocusAny}
        onKeyDown={onKeyDownSub}
        disabled={subDisabled} 
        className={cx("w-1/2 px-1 border border-slate-300 rounded text-xs outline-none", subDisabled ? "bg-slate-100 text-slate-500" : "bg-white")}
      >
        <option value="direct">（未配置/直属）</option>
        {selectedDept?.posts?.length > 0 && (
          <optgroup label="課直属ポスト">
            {selectedDept.posts.map(p => (
              <option key={p.id} value={`post:${p.id}`}>{isNext ? (p.nextName && p.nextName !== p.name ? `${p.name} / ${p.nextName}` : (p.nextName || p.name)) : p.name}</option>
            ))}
          </optgroup>
        )}
        {selectedDept?.groups?.length > 0 && (
          <optgroup label="班・グループ">
            {selectedDept.groups.map(g => (
              <React.Fragment key={g.id}>
                {(g.posts || []).map(gp => (
                  <option key={gp.id} value={`groupPost:${g.id}:${gp.id}`}>■ {isNext ? (g.nextName && g.nextName !== g.name ? `${g.name} / ${g.nextName}` : (g.nextName || g.name)) : g.name} - {isNext ? (gp.nextName && gp.nextName !== gp.name ? `${gp.name} / ${gp.nextName}` : (gp.nextName || gp.name)) : gp.name}</option>
                ))}
                <option value={`group:${g.id}`}>└ {isNext ? (g.nextName || g.name) : g.name}（班員）</option>
              </React.Fragment>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );
});

export const EmployeeInfoBadge = ({ emp }) => {
  const [tooltipPos, setTooltipPos] = useState(null);

  const desired = (emp?.desiredAssignment || '').trim();
  const special = (emp?.specialCircumstances || '').trim();
  const memo = (emp?.note || '').trim();

  if (!desired && !special && !memo) return null;

  const handleMouseEnter = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const tooltipWidth = 280;
    const vw = window.innerWidth;
    const width = Math.min(tooltipWidth, Math.max(180, vw - 24));
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), Math.max(12, vw - width - 12));
    const showBelow = rect.top < 140;
    setTooltipPos({
      left,
      top: showBelow ? rect.bottom + 6 : rect.top - 6,
      showBelow,
      width
    });
  };

  const handleMouseLeave = () => {
    setTooltipPos(null);
  };

  return (
    <span
      title=""
      className="inline-flex items-center gap-0.5 shrink-0"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {desired && (
        <span className="bg-sky-100 text-sky-700 border border-sky-300 text-[9px] leading-none px-1 py-0.5 rounded font-bold select-none">
          希
        </span>
      )}
      {special && (
        <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[9px] leading-none px-1 py-0.5 rounded font-bold select-none">
          事
        </span>
      )}
      {memo && (
        <span className="bg-violet-100 text-violet-700 border border-violet-300 text-[9px] leading-none px-1 py-0.5 rounded font-bold select-none">
          特
        </span>
      )}
      {tooltipPos && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            left: `${tooltipPos.left}px`,
            top: `${tooltipPos.top}px`,
            width: `${tooltipPos.width}px`,
            transform: tooltipPos.showBelow ? 'none' : 'translateY(-100%)'
          }}
          className="z-[9990] pointer-events-none bg-slate-800 text-white text-[11px] p-2.5 rounded-lg shadow-xl border border-slate-700 space-y-1.5 text-left"
        >
          {desired && (
            <div>
              <div className="text-[10px] font-bold text-sky-300">配属希望</div>
              <div className="whitespace-pre-wrap break-words text-slate-100">{desired}</div>
            </div>
          )}
          {special && (
            <div>
              <div className="text-[10px] font-bold text-amber-300">特殊事情</div>
              <div className="whitespace-pre-wrap break-words text-slate-100">{special}</div>
            </div>
          )}
          {memo && (
            <div>
              <div className="text-[10px] font-bold text-violet-300">特記事項</div>
              <div className="whitespace-pre-wrap break-words text-slate-100">{memo}</div>
            </div>
          )}
        </div>,
        document.body
      )}
    </span>
  );
};

