import type { SessionDomTreeNode, SessionDomTreeViewModel } from '@/shared/session-view';
import type { UiTranslator } from '@/shared/i18n';

function TreeNode({
  node,
  onSelectNode,
}: {
  node: SessionDomTreeNode;
  onSelectNode: (nodeId: string) => void;
}) {
  return (
    <li className="tree-node">
      <button
        type="button"
        className={`tree-node-button${node.selected ? ' is-selected' : ''}`}
        data-node-id={node.nodeId}
        onClick={() => onSelectNode(node.nodeId)}
      >
        <span className="tree-node-label">{node.label}</span>
        {node.markers.length > 0 ? (
          <span className="tree-node-markers">
            {node.markers.map((marker) => (
              <span key={marker} className="tree-node-marker">
                {marker}
              </span>
            ))}
          </span>
        ) : null}
      </button>
      {node.children.length > 0 ? (
        <ul className="tree-node-children">
          {node.children.map((child) => (
            <TreeNode key={child.nodeId} node={child} onSelectNode={onSelectNode} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function DomTreePanel({
  domTree,
  translator,
  onSelectNode,
}: {
  domTree: SessionDomTreeViewModel | null;
  translator: UiTranslator;
  onSelectNode: (nodeId: string) => void;
}) {
  return (
    <section className="workspace-column" data-panel-column="dom-tree">
      <div className="workspace-column-header">
        <h2>{translator.t('sessionView.domTree.title')}</h2>
        {domTree?.selectedNodeId ? (
          <span className="workspace-column-meta">
            {translator.t('sessionView.filter.selectedNode')}: {domTree.selectedNodeId}
          </span>
        ) : null}
      </div>
      <div className="workspace-card workspace-card-scroll">
        {domTree ? (
          <ul className="tree-root">
            <TreeNode node={domTree.root} onSelectNode={onSelectNode} />
          </ul>
        ) : (
          <p className="workspace-empty">{translator.t('sessionView.domTree.empty')}</p>
        )}
      </div>
    </section>
  );
}
