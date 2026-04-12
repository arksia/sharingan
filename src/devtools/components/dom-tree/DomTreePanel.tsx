import type { SessionDomTreeNode, SessionDomTreeViewModel } from '@/shared/session-view';
import type { UiTranslator } from '@/shared/i18n';

function formatMarkerLabel(marker: SessionDomTreeNode['markers'][number], translator: UiTranslator): string {
  switch (marker) {
    case 'selected-root':
      return translator.t('sessionView.domTree.marker.selectedRoot');
    case 'active-target':
      return translator.t('sessionView.domTree.marker.activeTarget');
    case 'related-target':
      return translator.t('sessionView.domTree.marker.relatedTarget');
    case 'changed':
      return translator.t('sessionView.domTree.marker.changed');
  }
}

function TreeNode({
  node,
  onSelectNode,
  translator,
}: {
  node: SessionDomTreeNode;
  onSelectNode: (nodeId: string) => void;
  translator: UiTranslator;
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
                {formatMarkerLabel(marker, translator)}
              </span>
            ))}
          </span>
        ) : null}
      </button>
      {node.children.length > 0 ? (
        <ul className="tree-node-children">
          {node.children.map((child) => (
            <TreeNode
              key={child.nodeId}
              node={child}
              onSelectNode={onSelectNode}
              translator={translator}
            />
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
    <section className="workspace-column workspace-column-elements" data-panel-column="dom-tree">
      <div className="workspace-column-header">
        <h2>{translator.t('sessionView.domTree.title')}</h2>
        {domTree?.selectedNodeId ? (
          <span className="workspace-column-meta">
            {translator.t('sessionView.filter.selectedNode')}: {domTree.selectedNodeId}
          </span>
        ) : null}
      </div>
      <div className="workspace-card workspace-card-scroll workspace-card-elements">
        {domTree ? (
          <ul className="tree-root">
            <TreeNode node={domTree.root} onSelectNode={onSelectNode} translator={translator} />
          </ul>
        ) : (
          <p className="workspace-empty">{translator.t('sessionView.domTree.empty')}</p>
        )}
      </div>
    </section>
  );
}
