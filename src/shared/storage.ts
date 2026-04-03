import Dexie, { type Table } from 'dexie';
import type {
  RecordingSession,
  TrackedEvent,
  DOMChange,
  StyleChange,
  AnimationCapture,
  DOMTreeNode,
} from './types';

/**
 * Sharingan 数据库
 */
class SharinganDatabase extends Dexie {
  // Use 'any' to avoid circular type reference issues with DOMTreeNode and NodeSnapshot
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sessions!: Table<any, string>;
  events!: Table<TrackedEvent & { sessionId: string }, string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  domChanges!: Table<any, string>;
  styleChanges!: Table<StyleChange & { sessionId: string }, string>;
  animations!: Table<AnimationCapture & { sessionId: string }, string>;

  constructor() {
    super('SharinganDB');
    
    this.version(1).stores({
      sessions: 'id, status, startTime',
      events: 'id, sessionId, type, timestamp',
      domChanges: 'id, sessionId, type, timestamp, triggeredBy',
      styleChanges: 'id, sessionId, timestamp, triggeredBy',
      animations: 'id, sessionId, type, timestamp',
    });
  }
}

export const db = new SharinganDatabase();

/**
 * 存储操作封装
 */
export const storage = {
  /**
   * 创建新的录制会话
   */
  async createSession(session: RecordingSession): Promise<string> {
    await db.sessions.add(session);
    return session.id;
  },

  /**
   * 更新会话状态
   */
  async updateSession(id: string, updates: Partial<RecordingSession>): Promise<void> {
    await db.sessions.update(id, updates);
  },

  /**
   * 更新会话的 DOM 树快照
   */
  async updateDOMTree(sessionId: string, domTree: DOMTreeNode): Promise<void> {
    await db.sessions.update(sessionId, { domTree });
  },

  /**
   * 获取会话
   */
  async getSession(id: string): Promise<RecordingSession | undefined> {
    return db.sessions.get(id);
  },

  /**
   * 获取所有会话
   */
  async getAllSessions(): Promise<RecordingSession[]> {
    return db.sessions.orderBy('startTime').reverse().toArray();
  },

  /**
   * 添加事件记录
   */
  async addEvent(sessionId: string, event: TrackedEvent): Promise<void> {
    await db.events.add({ ...event, sessionId });
  },

  /**
   * 添加 DOM 变化记录
   */
  async addDOMChange(sessionId: string, change: DOMChange): Promise<void> {
    await db.domChanges.add({ ...change, sessionId });
  },

  /**
   * 添加样式变化记录
   */
  async addStyleChange(sessionId: string, change: StyleChange): Promise<void> {
    await db.styleChanges.add({ ...change, sessionId });
  },

  /**
   * 添加动画记录
   */
  async addAnimation(sessionId: string, animation: AnimationCapture): Promise<void> {
    await db.animations.add({ ...animation, sessionId });
  },

  /**
   * 获取会话的所有数据
   */
  async getSessionData(sessionId: string) {
    const [session, events, domChanges, styleChanges, animations] = await Promise.all([
      db.sessions.get(sessionId),
      db.events.where('sessionId').equals(sessionId).toArray(),
      db.domChanges.where('sessionId').equals(sessionId).toArray(),
      db.styleChanges.where('sessionId').equals(sessionId).toArray(),
      db.animations.where('sessionId').equals(sessionId).toArray(),
    ]);

    return {
      session,
      events,
      domChanges,
      styleChanges,
      animations,
    };
  },

  /**
   * 删除会话及其所有数据
   */
  async deleteSession(sessionId: string): Promise<void> {
    await Promise.all([
      db.sessions.delete(sessionId),
      db.events.where('sessionId').equals(sessionId).delete(),
      db.domChanges.where('sessionId').equals(sessionId).delete(),
      db.styleChanges.where('sessionId').equals(sessionId).delete(),
      db.animations.where('sessionId').equals(sessionId).delete(),
    ]);
  },

  /**
   * 清空所有数据
   */
  async clearAll(): Promise<void> {
    await Promise.all([
      db.sessions.clear(),
      db.events.clear(),
      db.domChanges.clear(),
      db.styleChanges.clear(),
      db.animations.clear(),
    ]);
  },
};
