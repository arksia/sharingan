import { useEffect, useState, useMemo } from 'react';
import { storage } from '@/shared/storage';
import type { RecordingSession, TrackedEvent, DOMChange, StyleChange } from '@/shared/types';
import { DOMTreeView } from './components/DOMTreeView';
import { NodeDetailPanel } from './components/NodeDetailPanel';

interface SessionData {
  session: RecordingSession | undefined;
  events: TrackedEvent[];
  domChanges: DOMChange[];
  styleChanges: StyleChange[];
}

export default function PanelApp() {
  const [sessions, setSessions] = useState<RecordingSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 选中的 DOM 树节点
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeSelector, setSelectedNodeSelector] = useState<string | null>(null);

  // 加载会话列表
  useEffect(() => {
    loadSessions();
  }, []);

  // 加载选中会话的数据
  useEffect(() => {
    if (selectedSessionId) {
      loadSessionData(selectedSessionId);
      // 重置选中节点
      setSelectedNodeId(null);
      setSelectedNodeSelector(null);
    }
  }, [selectedSessionId]);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const allSessions = await storage.getAllSessions();
      setSessions(allSessions);
      if (allSessions.length > 0 && !selectedSessionId) {
        setSelectedSessionId(allSessions[0].id);
      }
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
    setLoading(false);
  };

  const loadSessionData = async (sessionId: string) => {
    try {
      const data = await storage.getSessionData(sessionId);
      setSessionData(data as SessionData);
    } catch (err) {
      console.error('Failed to load session data:', err);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!confirm('确定要删除这个录制会话吗？')) return;
    
    await storage.deleteSession(sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    
    if (selectedSessionId === sessionId) {
      setSelectedSessionId(sessions[0]?.id ?? null);
      setSessionData(null);
    }
  };

  const handleSelectNode = (nodeId: string, selector: string) => {
    setSelectedNodeId(nodeId);
    setSelectedNodeSelector(selector);
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('zh-CN');
  };

  // 统计信息
  const stats = useMemo(() => {
    if (!sessionData) return null;
    return {
      totalEvents: sessionData.events.length,
      domChanges: sessionData.domChanges.length,
      styleChanges: sessionData.styleChanges.length,
    };
  }, [sessionData]);

  // DOM 树
  const domTree = sessionData?.session?.domTree;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-900">
        <div className="text-gray-400">加载中...</div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-900 text-white">
      {/* 左侧边栏 - 会话列表 */}
      <aside className="w-56 border-r border-gray-700 flex flex-col shrink-0">
        <div className="p-3 border-b border-gray-700">
          <h2 className="font-bold text-sm">录制会话</h2>
        </div>
        <div className="flex-1 overflow-auto">
          {sessions.length === 0 ? (
            <div className="p-4 text-sm text-gray-500">暂无录制会话</div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className={`p-2 border-b border-gray-800 cursor-pointer hover:bg-gray-800 ${
                  selectedSessionId === session.id ? 'bg-gray-800' : ''
                }`}
                onClick={() => setSelectedSessionId(session.id)}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium truncate flex-1">
                    {session.targetSelector?.split(' > ').pop() || '未选择'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSession(session.id);
                    }}
                    className="text-gray-500 hover:text-red-500 ml-1 p-1"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {formatTime(session.startTime)}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="p-2 border-t border-gray-700">
          <button
            onClick={() => storage.clearAll().then(loadSessions)}
            className="w-full py-1.5 text-xs text-gray-400 hover:text-red-400"
          >
            清空所有
          </button>
        </div>
      </aside>

      {/* 主内容区 */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* 统计栏 */}
        {stats && (
          <div className="px-4 py-2 bg-gray-800 border-b border-gray-700 flex items-center gap-4 shrink-0">
            <div className="text-xs">
              <span className="text-gray-400">事件:</span>
              <span className="ml-1 text-green-400 font-bold">{stats.totalEvents}</span>
            </div>
            <div className="text-xs">
              <span className="text-gray-400">DOM:</span>
              <span className="ml-1 text-blue-400 font-bold">{stats.domChanges}</span>
            </div>
            <div className="text-xs">
              <span className="text-gray-400">样式:</span>
              <span className="ml-1 text-purple-400 font-bold">{stats.styleChanges}</span>
            </div>
            {selectedNodeSelector && (
              <div className="text-xs text-gray-400 ml-auto truncate max-w-md" title={selectedNodeSelector}>
                选中: <code className="text-blue-400">{selectedNodeSelector.split(' > ').slice(-2).join(' > ')}</code>
              </div>
            )}
          </div>
        )}

        {/* 双栏布局：DOM 树 + 详情 */}
        <div className="flex-1 flex overflow-hidden">
          {/* 左侧：DOM 树 */}
          <div className="w-1/2 border-r border-gray-700 overflow-auto">
            {!sessionData ? (
              <div className="p-4 text-gray-500">选择一个会话查看详情</div>
            ) : !domTree ? (
              <div className="p-4 text-gray-500 text-center">
                <div className="mb-2">该会话没有 DOM 树数据</div>
                <div className="text-xs text-gray-600">请重新录制以生成 DOM 树</div>
              </div>
            ) : (
              <div className="p-2">
                <DOMTreeView
                  tree={domTree}
                  styleChanges={sessionData.styleChanges}
                  domChanges={sessionData.domChanges}
                  events={sessionData.events}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={handleSelectNode}
                />
              </div>
            )}
          </div>

          {/* 右侧：详情面板 */}
          <div className="w-1/2 overflow-auto">
            {!sessionData ? (
              <div className="p-4 text-gray-500">选择一个会话查看详情</div>
            ) : !selectedNodeSelector ? (
              <div className="p-4 text-gray-500 text-center">
                <div className="mb-2">点击左侧 DOM 树节点</div>
                <div className="text-xs text-gray-600">查看该节点的样式和 DOM 变化</div>
              </div>
            ) : (
              <NodeDetailPanel
                selector={selectedNodeSelector}
                styleChanges={sessionData.styleChanges}
                domChanges={sessionData.domChanges}
                events={sessionData.events}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
