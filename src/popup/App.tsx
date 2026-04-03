import { useEffect, useState } from 'react';
import { sendToBackground, onMessage } from '@/shared/messaging';
import type { RecordingStatus, RecordingSession } from '@/shared/types';

interface RecordingState {
  status: RecordingStatus;
  session: RecordingSession | null;
}

export default function App() {
  const [state, setState] = useState<RecordingState>({
    status: 'idle',
    session: null,
  });
  const [error, setError] = useState<string | null>(null);

  // 获取初始状态
  useEffect(() => {
    sendToBackground<undefined, RecordingState>('GET_RECORDING_DATA')
      .then((response) => {
        if (response) {
          setState(response);
        }
      })
      .catch(console.error);

    // 监听状态更新
    onMessage((message) => {
      if (message.type === 'RECORDING_DATA') {
        const payload = message.payload as RecordingState;
        setState(payload);
      }
    });
  }, []);

  // 开始录制
  const handleStart = async () => {
    try {
      setError(null);
      const response = await sendToBackground<undefined, { success: boolean; error?: string }>(
        'START_RECORDING'
      );
      
      if (!response.success) {
        setError(response.error ?? '启动失败');
      } else {
        setState((prev) => ({ ...prev, status: 'selecting' }));
      }
    } catch (err) {
      setError('无法连接到页面，请刷新后重试');
      console.error(err);
    }
  };

  // 停止录制
  const handleStop = async () => {
    try {
      setError(null);
      await sendToBackground('STOP_RECORDING');
      setState({ status: 'idle', session: null });
    } catch (err) {
      setError('停止录制失败');
      console.error(err);
    }
  };

  // 打开 DevTools
  const handleOpenDevTools = () => {
    chrome.tabs.create({
      url: chrome.runtime.getURL('src/devtools/panel.html'),
    });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <header className="p-4 border-b border-gray-700">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-600 to-red-800 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-white"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="12" cy="12" r="3" />
              <circle cx="12" cy="6" r="1.5" />
              <circle cx="17" cy="15" r="1.5" />
              <circle cx="7" cy="15" r="1.5" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold">Sharingan</h1>
            <p className="text-xs text-gray-400">DOM 变化分析器</p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 overflow-auto">
        {/* Status */}
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-2">
            <div
              className={`w-2 h-2 rounded-full ${
                state.status === 'recording'
                  ? 'bg-red-500 animate-pulse'
                  : state.status === 'selecting'
                  ? 'bg-yellow-500'
                  : 'bg-gray-500'
              }`}
            />
            <span className="text-sm">
              {state.status === 'idle' && '等待开始'}
              {state.status === 'selecting' && '请在页面上选择目标元素...'}
              {state.status === 'recording' && '正在录制'}
              {state.status === 'paused' && '已暂停'}
            </span>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Recording Stats */}
        {state.session && state.status === 'recording' && (
          <div className="mb-4 p-4 bg-gray-800 rounded-lg">
            <h3 className="text-sm font-medium mb-3">录制统计</h3>
            <div className="grid grid-cols-3 gap-3">
              <StatItem
                label="事件"
                value={state.session.events.length}
                color="green"
              />
              <StatItem
                label="DOM"
                value={state.session.domChanges.length}
                color="blue"
              />
              <StatItem
                label="样式"
                value={state.session.styleChanges.length}
                color="purple"
              />
            </div>
            {state.session.targetSelector && (
              <div className="mt-3 pt-3 border-t border-gray-700">
                <p className="text-xs text-gray-400 mb-1">监控目标</p>
                <code className="text-xs text-green-400 break-all">
                  {state.session.targetSelector}
                </code>
              </div>
            )}
          </div>
        )}

        {/* Instructions */}
        {state.status === 'idle' && (
          <div className="p-4 bg-gray-800 rounded-lg">
            <h3 className="text-sm font-medium mb-2">使用说明</h3>
            <ol className="text-xs text-gray-400 space-y-2">
              <li>1. 点击"开始录制"按钮</li>
              <li>2. 在页面上选择要监控的元素</li>
              <li>3. 与页面交互，触发 DOM 变化</li>
              <li>4. 停止录制后查看分析结果</li>
            </ol>
          </div>
        )}
      </main>

      {/* Footer / Actions */}
      <footer className="p-4 border-t border-gray-700">
        <div className="flex gap-2">
          {state.status === 'idle' ? (
            <button
              onClick={handleStart}
              className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors"
            >
              开始录制
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="flex-1 py-2.5 px-4 bg-gray-600 hover:bg-gray-700 text-white font-medium rounded-lg transition-colors"
            >
              停止录制
            </button>
          )}
          <button
            onClick={handleOpenDevTools}
            className="py-2.5 px-4 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded-lg transition-colors"
            title="打开详细分析面板"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
              />
            </svg>
          </button>
        </div>
      </footer>
    </div>
  );
}

/** 统计项组件 */
function StatItem({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: 'blue' | 'purple' | 'green' | 'yellow';
}) {
  const colorClasses = {
    blue: 'text-blue-400',
    purple: 'text-purple-400',
    green: 'text-green-400',
    yellow: 'text-yellow-400',
  };

  return (
    <div className="flex flex-col">
      <span className="text-xs text-gray-400">{label}</span>
      <span className={`text-lg font-bold ${colorClasses[color]}`}>{value}</span>
    </div>
  );
}
