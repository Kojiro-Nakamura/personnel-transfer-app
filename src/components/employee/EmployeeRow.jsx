import React from 'react';
import { CornerDownRight, ArrowUp, ArrowDown, Edit2, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext.jsx';
import { cx } from '../../utils/helpers.js';
import { CommentButton } from '../ui/CommonUI.jsx';
import { EmployeeCell } from './EmployeeCell.jsx';

export const EmployeeRow = ({ isFirst, titleIcon, titleText, onTitleEdit, onTitleDelete, onMoveUp, onMoveDown, currentEmp, nextEmp, onCurrentClick, onNextClick, isIndent = false, isPost = false, currentMove, nextMove, currConflict, nextConflict, rowAnchorId, placement }) => {
  const { filterLevel, showContextMenu } = useApp();
  const applyPostStyle = isPost && filterLevel === 0;
  const isNewlyAssigned = !currentEmp && !!nextEmp;
  
  return (
  <div className={cx("flex border-b relative group/row", applyPostStyle ? "border-sky-400 bg-sky-50" : "border-slate-500 hover:bg-slate-50")}>
    <div 
      onContextMenu={(e) => {
        if (isPost && (onTitleEdit || onTitleDelete || onMoveUp || onMoveDown)) {
          showContextMenu(e, 'post', {
            deptId: placement?.dId ?? null,
            postId: placement?.pId ?? null,
            groupId: placement?.gId ?? null,
            groupPostId: placement?.gpId ?? null,
            postName: titleText,
            onTitleEdit,
            onTitleDelete,
            onMoveUp,
            onMoveDown,
          });
        }
      }}
      className={cx("w-[140px] px-2 py-1.5 border-r flex items-center shrink-0 relative", applyPostStyle ? "border-sky-400 bg-sky-100 border-l-4 border-l-sky-600" : "border-slate-500 bg-slate-50 border-l-4 border-l-transparent")}
    >
      <div className="flex items-center gap-1.5 truncate w-full" title={titleText}>
        {isIndent && isFirst && <CornerDownRight className="w-3 h-3 text-slate-400 ml-4 shrink-0" />}
        {isFirst && titleIcon}
        {isFirst && <span className={cx("text-[11px] font-bold truncate", applyPostStyle ? "text-sky-900" : "text-slate-900")}>{titleText}</span>}
      </div>
      
      {isFirst && (onTitleEdit || onTitleDelete || (isPost && (onMoveUp || onMoveDown))) && (
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex gap-0.5 opacity-0 group-hover/row:opacity-100 z-30 bg-slate-400/60 p-1 rounded-lg">
          {isPost && (onMoveUp || onMoveDown) && (
            <>
              <button 
                onClick={onMoveUp} 
                className={cx("p-1 rounded text-white transition-colors", onMoveUp ? "hover:bg-slate-500/70" : "invisible")} 
                title={onMoveUp ? "上に移動" : ""}
              >
                <ArrowUp className="w-3.5 h-3.5"/>
              </button>
              <button 
                onClick={onMoveDown} 
                className={cx("p-1 rounded text-white transition-colors", onMoveDown ? "hover:bg-slate-500/70" : "invisible")} 
                title={onMoveDown ? "下に移動" : ""}
              >
                <ArrowDown className="w-3.5 h-3.5"/>
              </button>
            </>
          )}
          {onTitleEdit && (
            <button 
              onClick={onTitleEdit} 
              className="p-1 rounded text-white hover:bg-slate-500/70 transition-colors" 
              title="名前を編集"
            >
              <Edit2 className="w-3.5 h-3.5"/>
            </button>
          )}
          {onTitleDelete && (
            <button 
              onClick={onTitleDelete} 
              className="p-1 rounded text-white hover:bg-rose-500/80 transition-colors" 
              title="削除"
            >
              <Trash2 className="w-3.5 h-3.5"/>
            </button>
          )}
        </div>
      )}
    </div>
    
    <EmployeeCell 
      emp={currentEmp} 
      isNext={false} 
      isEmpty={!currentEmp} 
      onClick={onCurrentClick} 
      isPost={isPost} 
      moveProps={currentMove} 
      isConflict={currConflict} 
      placement={placement}
    />
    
    <EmployeeCell 
      emp={nextEmp} 
      isNext={true} 
      isEmpty={!nextEmp} 
      onClick={onNextClick} 
      isPost={isPost} 
      moveProps={nextMove} 
      isConflict={nextConflict} 
      isIncreased={isNewlyAssigned} 
      placement={placement}
    />
    
      <div className={cx("w-[40px] border-l border-slate-500 flex items-center justify-center shrink-0 bg-white/50 z-20", applyPostStyle ? "border-sky-400" : "border-slate-500")}>
      {isFirst && <CommentButton targetId={rowAnchorId} tooltipPos="left" />}
    </div>
    </div>
  );
};
