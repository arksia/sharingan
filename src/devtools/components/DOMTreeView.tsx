import React, { useState, useMemo, useEffect } from 'react';
import type { DOMTreeNode, StyleChange, DOMChange, TrackedEvent } from '@/shared/types';

interface DOMTreeViewProps {
  tree: DOMTreeNode;
  styleChanges: StyleChange[];
  domChanges: DOMChange[];
  events: TrackedEvent[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string, selector: string) => void;
}

interface NodeChangeInfo {
  styleCount: number;
  domCount: number;
  childrenStyleCount: number;
  childrenDomCount: number;
  hasChanges: boolean;
  hasChildrenChanges: boolean;
  eventTypes: Set<string>;  // 触发该节点变化的事件类型
}

/**
 * DOM 树视图组件
 */
export function DOMTreeView({
  tree,
  styleChanges,
  domChanges,
  events,
  selectedNodeId,
  onSelectNode,
}: DOMTreeViewProps) {
  // 构建事件ID到事件类型的映射
  const eventTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    events.forEach(e => map.set(e.id, e.type));
    return map;
  }, [events]);

  // 按 selector 统计变化数量和事件类型
  const changeInfoMap = useMemo(() => {
    const map = new Map<string, NodeChangeInfo>();
    
    // 收集每个 selector 的事件类型
    const selectorEventTypes = new Map<string, Set<string>>();
    styleChanges.forEach(c => {
      if (!selectorEventTypes.has(c.selector)) {
        selectorEventTypes.set(c.selector, new Set());
      }
      if (c.triggeredBy) {
        const eventType = eventTypeMap.get(c.triggeredBy);
        if (eventType) {
          selectorEventTypes.get(c.selector)!.add(eventType);
        }
      }
    });
    
    // 递归计算每个节点及其子节点的变化数量
    const calculateCounts = (node: DOMTreeNode): NodeChangeInfo => {
      const selector = node.selector;
      
      // 当前节点的直接变化
      const styleCount = styleChanges.filter(c => c.selector === selector).length;
      const domCount = domChanges.filter(c => c.target === selector).length;
      const eventTypes = selectorEventTypes.get(selector) || new Set();
      
      // 子节点的变化总数
      let childrenStyleCount = 0;
      let childrenDomCount = 0;
      
      for (const child of node.children) {
        const childInfo = calculateCounts(child);
        childrenStyleCount += childInfo.styleCount + childInfo.childrenStyleCount;
        childrenDomCount += childInfo.domCount + childInfo.childrenDomCount;
      }
      
      const hasChanges = styleCount > 0 || domCount > 0;
      const hasChildrenChanges = childrenStyleCount > 0 || childrenDomCount > 0;
      
      const info: NodeChangeInfo = {
        styleCount,
        domCount,
        childrenStyleCount,
        childrenDomCount,
        hasChanges,
        hasChildrenChanges,
        eventTypes,
      };
      map.set(node.id, info);
      return info;
    };
    
    calculateCounts(tree);
    return map;
  }, [tree, styleChanges, domChanges, eventTypeMap]);

  // 计算需要自动展开的节点（有变化或子节点有变化的）
  const autoExpandIds = useMemo(() => {
    const ids = new Set<string>();
    
    const collectExpandIds = (node: DOMTreeNode): boolean => {
      const info = changeInfoMap.get(node.id);
      let shouldExpand = info?.hasChanges || false;
      
      for (const child of node.children) {
        if (collectExpandIds(child)) {
          shouldExpand = true;
        }
      }
      
      if (shouldExpand) {
        ids.add(node.id);
      }
      
      return shouldExpand;
    };
    
    collectExpandIds(tree);
    return ids;
  }, [tree, changeInfoMap]);

  return (
    <div className="font-mono text-sm">
      {/* 图例 */}
      <div className="flex items-center gap-4 px-2 py-1.5 mb-2 bg-gray-800/50 rounded text-xs">
        <span className="text-gray-400">图例:</span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-purple-500/30 border-l-2 border-purple-500"></span>
          <span className="text-gray-300">有样式变化</span>
        </span>
        <span className="flex items-center gap-1">
          <span className="px-1 py-0.5 bg-purple-600 text-white text-xs rounded">3</span>
          <span className="text-gray-300">变化数</span>
        </span>
        <span className="flex items-center gap-1">
          <span className="px-1 py-0.5 bg-green-600 text-white text-xs rounded">click</span>
          <span className="text-gray-300">触发事件</span>
        </span>
      </div>
      
      <TreeNode
        node={tree}
        depth={0}
        changeInfoMap={changeInfoMap}
        autoExpandIds={autoExpandIds}
        selectedNodeId={selectedNodeId}
        onSelectNode={onSelectNode}
      />
    </div>
  );
}

interface TreeNodeProps {
  node: DOMTreeNode;
  depth: number;
  changeInfoMap: Map<string, NodeChangeInfo>;
  autoExpandIds: Set<string>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string, selector: string) => void;
}

/**
 * 单个树节点组件
 */
function TreeNode({
  node,
  depth,
  changeInfoMap,
  autoExpandIds,
  selectedNodeId,
  onSelectNode,
}: TreeNodeProps) {
  const hasChildren = node.children.length > 0;
  const isSelected = selectedNodeId === node.id;
  const shouldAutoExpand = autoExpandIds.has(node.id);
  
  // 默认展开：前两层 或 有变化的路径
  const [expanded, setExpanded] = useState(depth < 2 || shouldAutoExpand);
  
  // 当 autoExpandIds 变化时更新展开状态
  useEffect(() => {
    if (shouldAutoExpand) {
      setExpanded(true);
    }
  }, [shouldAutoExpand]);
  
  const info = changeInfoMap.get(node.id) || {
    styleCount: 0,
    domCount: 0,
    childrenStyleCount: 0,
    childrenDomCount: 0,
    hasChanges: false,
    hasChildrenChanges: false,
    eventTypes: new Set(),
  };
  
  const totalChanges = info.styleCount + info.domCount;
  const childrenTotalChanges = info.childrenStyleCount + info.childrenDomCount;

  // 获取显示属性
  const displayId = node.attributes.id;
  const displayClass = node.attributes.class;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectNode(node.id, node.selector);
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded(!expanded);
  };

  // 事件类型颜色
  const getEventColor = (eventType: string) => {
    const colors: Record<string, string> = {
      click: 'bg-green-600',
      dblclick: 'bg-green-700',
      mousedown: 'bg-blue-600',
      mouseup: 'bg-blue-500',
      keydown: 'bg-yellow-600',
      keyup: 'bg-yellow-500',
      input: 'bg-orange-500',
      change: 'bg-orange-600',
      focus: 'bg-cyan-500',
      blur: 'bg-cyan-600',
      submit: 'bg-red-500',
    };
    return colors[eventType] || 'bg-gray-500';
  };

  return (
    <div>
      {/* 节点行 */}
      <div
        className={`
          flex items-center gap-1 py-0.5 px-1 cursor-pointer rounded relative
          hover:bg-gray-700/50
          ${isSelected ? 'bg-blue-600/30 ring-1 ring-blue-500' : ''}
          ${info.hasChanges ? 'bg-purple-500/10' : ''}
        `}
        style={{ paddingLeft: `${depth * 16 + 4}px` }}
        onClick={handleClick}
      >
        {/* 左侧变化指示条 */}
        {info.hasChanges && (
          <div 
            className="absolute left-0 top-0 bottom-0 w-1 bg-purple-500 rounded-l"
            style={{ left: `${depth * 16}px` }}
          />
        )}
        
        {/* 展开/折叠按钮 */}
        {hasChildren ? (
          <button
            className="w-4 h-4 flex items-center justify-center text-gray-500 hover:text-white shrink-0"
            onClick={handleToggle}
          >
            <svg
              className={`w-3 h-3 transition-transform ${expanded ? 'rotate-90' : ''}`}
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}

        {/* 标签名 */}
        <span className={`${info.hasChanges ? 'text-purple-300 font-semibold' : 'text-pink-400'}`}>
          &lt;{node.tagName}
        </span>
        
        {/* ID 属性 */}
        {displayId && (
          <span>
            <span className="text-yellow-300"> id</span>
            <span className="text-gray-400">=</span>
            <span className="text-green-300">"{displayId}"</span>
          </span>
        )}
        
        {/* Class 属性 */}
        {displayClass && (
          <span>
            <span className="text-yellow-300"> class</span>
            <span className="text-gray-400">=</span>
            <span className="text-green-300 truncate max-w-40" title={displayClass}>
              "{displayClass.length > 30 ? displayClass.slice(0, 30) + '...' : displayClass}"
            </span>
          </span>
        )}
        
        <span className={`${info.hasChanges ? 'text-purple-300 font-semibold' : 'text-pink-400'}`}>
          &gt;
        </span>

        {/* 变化徽标和事件类型 */}
        <div className="flex items-center gap-1 ml-auto shrink-0">
          {/* 触发事件类型 */}
          {info.eventTypes.size > 0 && (
            <div className="flex gap-0.5">
              {Array.from(info.eventTypes).slice(0, 3).map(eventType => (
                <span 
                  key={eventType}
                  className={`px-1 py-0.5 text-white text-xs rounded ${getEventColor(eventType)}`}
                >
                  {eventType}
                </span>
              ))}
            </div>
          )}
          
          {/* 当前节点变化数 */}
          {totalChanges > 0 && (
            <span className="px-1.5 py-0.5 bg-purple-600 text-white text-xs rounded font-bold">
              {totalChanges}
            </span>
          )}
          
          {/* 子节点变化数（折叠时显示） */}
          {childrenTotalChanges > 0 && !expanded && (
            <span className="px-1.5 py-0.5 bg-purple-600/40 text-purple-300 text-xs rounded">
              +{childrenTotalChanges}
            </span>
          )}
        </div>
      </div>

      {/* 子节点 */}
      {expanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              changeInfoMap={changeInfoMap}
              autoExpandIds={autoExpandIds}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      )}

      {/* 闭合标签（只在展开且有子节点时显示） */}
      {expanded && hasChildren && (
        <div
          className="text-pink-400 py-0.5 px-1"
          style={{ paddingLeft: `${depth * 16 + 24}px` }}
        >
          &lt;/{node.tagName}&gt;
        </div>
      )}
    </div>
  );
}
