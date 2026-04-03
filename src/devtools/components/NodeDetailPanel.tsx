import { useMemo } from 'react';
import type { StyleChange, DOMChange, TrackedEvent } from '@/shared/types';

interface NodeDetailPanelProps {
  selector: string;
  styleChanges: StyleChange[];
  domChanges: DOMChange[];
  events: TrackedEvent[];
}

/**
 * 节点详情面板 - 显示选中节点的所有变化
 */
export function NodeDetailPanel({
  selector,
  styleChanges,
  domChanges,
  events,
}: NodeDetailPanelProps) {
  // 筛选该节点的变化
  const nodeStyleChanges = useMemo(
    () => styleChanges.filter(c => c.selector === selector),
    [styleChanges, selector]
  );

  const nodeDomChanges = useMemo(
    () => domChanges.filter(c => c.target === selector),
    [domChanges, selector]
  );

  // 创建事件ID到事件的映射
  const eventMap = useMemo(() => {
    const map = new Map<string, TrackedEvent>();
    events.forEach(e => map.set(e.id, e));
    console.log('[Sharingan Panel] Events loaded:', events.length, 'events');
    console.log('[Sharingan Panel] Event IDs:', events.map(e => `${e.id} (${e.type})`));
    return map;
  }, [events]);

  // 按属性分组样式变化
  const styleChangesByProperty = useMemo(() => {
    const grouped = new Map<string, StyleChange[]>();
    nodeStyleChanges.forEach(change => {
      const existing = grouped.get(change.property) || [];
      existing.push(change);
      grouped.set(change.property, existing);
    });
    
    // 调试：显示所有 triggeredBy 值
    const triggeredByValues = nodeStyleChanges
      .map(c => c.triggeredBy)
      .filter(Boolean);
    if (triggeredByValues.length > 0) {
      console.log('[Sharingan Panel] Style changes triggeredBy values:', triggeredByValues);
    }
    
    return grouped;
  }, [nodeStyleChanges]);

  // 获取触发来源标签
  const getTriggerLabel = (triggeredBy?: string) => {
    if (!triggeredBy) return null;
    
    // 检查特殊来源
    if (triggeredBy === '__timer__') {
      return { text: 'setTimeout', color: 'bg-yellow-600' };
    }
    if (triggeredBy === '__interval__') {
      return { text: 'setInterval', color: 'bg-orange-600' };
    }
    if (triggeredBy === '__raf__') {
      return { text: 'rAF', color: 'bg-cyan-600' };
    }
    if (triggeredBy === '__event__') {
      return { text: 'event', color: 'bg-green-600' };
    }
    if (triggeredBy === '__sync__') {
      return { text: 'sync', color: 'bg-green-600' };
    }
    if (triggeredBy === '__unknown__') {
      return { text: '?', color: 'bg-gray-600' };
    }
    
    // 事件触发 - 查找具体事件类型
    const event = eventMap.get(triggeredBy);
    if (event) {
      console.log('[Sharingan Panel] Found event for triggeredBy:', triggeredBy, '→', event.type);
      return { text: event.type, color: 'bg-green-600' };
    }
    
    // 如果是其他格式的 ID，可能是事件 ID 但不在 map 中
    if (triggeredBy.startsWith('evt-')) {
      console.log('[Sharingan Panel] Event ID not found in map:', triggeredBy);
      console.log('[Sharingan Panel] Available event IDs:', Array.from(eventMap.keys()));
      return { text: 'event', color: 'bg-green-500' };
    }
    
    return null;
  };

  if (nodeStyleChanges.length === 0 && nodeDomChanges.length === 0) {
    return (
      <div className="p-4 text-gray-500 text-center">
        <div className="mb-2">该节点没有变化记录</div>
        <code className="text-xs text-gray-600 break-all">{selector}</code>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 overflow-auto">
      {/* 节点 selector */}
      <div>
        <div className="text-xs text-gray-500 mb-1">选择器</div>
        <code className="text-xs text-gray-300 break-all block bg-gray-800 p-2 rounded">
          {selector}
        </code>
      </div>

      {/* 统计 */}
      <div className="flex gap-4 text-sm">
        <div>
          <span className="text-gray-400">样式变化:</span>
          <span className="ml-1 text-purple-400 font-bold">{nodeStyleChanges.length}</span>
        </div>
        <div>
          <span className="text-gray-400">DOM 变化:</span>
          <span className="ml-1 text-blue-400 font-bold">{nodeDomChanges.length}</span>
        </div>
      </div>

      {/* 样式变化 - 按属性分组 */}
      {styleChangesByProperty.size > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
            <span className="w-2 h-2 bg-purple-500 rounded-full"></span>
            样式变化
          </h3>
          <div className="space-y-2">
            {Array.from(styleChangesByProperty.entries()).map(([property, changes]) => (
              <PropertyChangeGroup
                key={property}
                property={property}
                changes={changes}
                getTriggerLabel={getTriggerLabel}
              />
            ))}
          </div>
        </div>
      )}

      {/* DOM 变化 */}
      {nodeDomChanges.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
            <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
            DOM 节点变化
          </h3>
          <div className="space-y-2">
            {nodeDomChanges.map(change => (
              <DOMChangeItem
                key={change.id}
                change={change}
                triggerLabel={getTriggerLabel(change.triggeredBy)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 属性变化分组
 */
function PropertyChangeGroup({
  property,
  changes,
  getTriggerLabel,
}: {
  property: string;
  changes: StyleChange[];
  getTriggerLabel: (triggeredBy?: string) => { text: string; color: string } | null;
}) {
  // 按时间排序
  const sortedChanges = [...changes].sort((a, b) => a.timestamp - b.timestamp);

  return (
    <div className="bg-gray-800 rounded p-2">
      <div className="text-xs text-purple-400 font-medium mb-2">{property}</div>
      <div className="space-y-1">
        {sortedChanges.map((change, index) => {
          const trigger = getTriggerLabel(change.triggeredBy);
          return (
            <div key={change.id} className="flex items-center gap-2 text-xs">
              <span className="text-gray-500 w-6 shrink-0">#{index + 1}</span>
              <span className="text-red-400 truncate max-w-20" title={change.oldValue}>
                {change.oldValue || '(none)'}
              </span>
              <span className="text-gray-500">→</span>
              <span className="text-green-400 truncate max-w-20" title={change.newValue}>
                {change.newValue || '(none)'}
              </span>
              {trigger && (
                <span className={`px-1.5 py-0.5 ${trigger.color} text-white text-xs rounded ml-auto shrink-0`}>
                  {trigger.text}
                </span>
              )}
              <span className="text-gray-600 shrink-0">{change.timestamp.toFixed(0)}ms</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * DOM 变化条目
 */
function DOMChangeItem({
  change,
  triggerLabel,
}: {
  change: DOMChange;
  triggerLabel: { text: string; color: string } | null;
}) {
  const addedCount = change.addedNodes?.length || 0;
  const removedCount = change.removedNodes?.length || 0;

  return (
    <div className="bg-gray-800 rounded p-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="text-gray-500">{change.timestamp.toFixed(0)}ms</span>
        {addedCount > 0 && (
          <span className="text-green-400">+{addedCount} 节点</span>
        )}
        {removedCount > 0 && (
          <span className="text-red-400">-{removedCount} 节点</span>
        )}
        {triggerLabel && (
          <span className={`px-1.5 py-0.5 ${triggerLabel.color} text-white text-xs rounded ml-auto`}>
            {triggerLabel.text}
          </span>
        )}
      </div>
      
      {/* 添加的节点 */}
      {change.addedNodes && change.addedNodes.length > 0 && (
        <div className="mt-2 pl-2 border-l-2 border-green-600">
          <div className="text-xs text-gray-500 mb-1">添加:</div>
          {change.addedNodes.map((node, i) => (
            <div key={i} className="text-xs text-green-400">
              &lt;{node.tagName.toLowerCase()}
              {node.id && <span className="text-yellow-300"> id="{node.id}"</span>}
              {node.className && <span className="text-yellow-300"> class="{node.className}"</span>}
              &gt;
            </div>
          ))}
        </div>
      )}
      
      {/* 移除的节点 */}
      {change.removedNodes && change.removedNodes.length > 0 && (
        <div className="mt-2 pl-2 border-l-2 border-red-600">
          <div className="text-xs text-gray-500 mb-1">移除:</div>
          {change.removedNodes.map((node, i) => (
            <div key={i} className="text-xs text-red-400">
              &lt;{node.tagName.toLowerCase()}
              {node.id && <span className="text-yellow-300"> id="{node.id}"</span>}
              {node.className && <span className="text-yellow-300"> class="{node.className}"</span>}
              &gt;
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
