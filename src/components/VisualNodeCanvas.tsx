import React, { useCallback, useMemo, useRef } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import { AlertTriangle, Copy, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS, findCatalogItem } from '../core/catalog';
import type {
  ComponentCategory,
  StrategyEdge,
  StrategyGraph,
  StrategyNode,
  StrategyNodeData,
  ValidationIssue,
} from '../core/types';

const CATEGORY_COLORS: Record<ComponentCategory, string> = {
  trigger: '#7350B5',
  indicator: '#5B3B96',
  candlestick: '#8C68CE',
  structure: '#4B2F7F',
  ml: '#251A30',
  logic: '#6E5A8A',
  risk: '#B45309',
  order: '#0F766E',
};

const StrategyFlowNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const nodeData = data as StrategyNodeData;
  const accent = CATEGORY_COLORS[nodeData.category] ?? '#7350B5';
  const paramEntries = Object.entries(nodeData.params ?? {}).slice(0, 3);
  const inputHandles = Array.from({ length: Math.max(0, nodeData.inputs) }, (_, idx) => idx);
  const outputHandles = Array.from({ length: Math.max(0, nodeData.outputs) }, (_, idx) => idx);

  return (
    <div
      data-testid={`strategy-node-${id}`}
      className={`w-52 rounded-lg bg-white border transition-shadow ${
        selected
          ? 'border-[#7350B5] ring-2 ring-[#A985E6]/40 shadow-md'
          : nodeData.highlighted
            ? 'border-[#0891B2] ring-2 ring-[#0891B2]/30 shadow-md'
            : 'border-[#DDD4EC] shadow-xs hover:border-[#A985E6]'
      }`}
    >
      {/* Input Handles */}
      {inputHandles.map((idx) => (
        <Handle
          key={`in-${idx}`}
          id={`in-${idx}`}
          type="target"
          position={Position.Left}
          style={{
            top:
              inputHandles.length === 1
                ? '50%'
                : `${Math.round(((idx + 1) / (inputHandles.length + 1)) * 100)}%`,
            width: 10,
            height: 10,
            background: '#7350B5',
            border: '2px solid #FFFFFF',
          }}
        />
      ))}

      {/* Node Header */}
      <div
        className="px-3 py-2 rounded-t-[7px] flex items-center justify-between gap-2 text-white"
        style={{ backgroundColor: accent }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[10px] font-semibold opacity-90 shrink-0">
            {nodeData.shortCode}
          </span>
          <span className="text-xs font-semibold truncate">{nodeData.label}</span>
        </div>
        {nodeData.validationStatus && nodeData.validationStatus !== 'ok' && (
          <AlertTriangle
            className="w-3.5 h-3.5 text-amber-200 shrink-0"
            aria-label={nodeData.validationMessage}
          />
        )}
      </div>

      {/* Node Body */}
      <div className="px-3 py-2 space-y-1 text-[11px] text-[#1B1324]">
        <div className="text-[10px] text-[#655975] font-medium">
          {CATEGORY_LABELS[nodeData.category]}
        </div>
        {paramEntries.length > 0 ? (
          <div className="space-y-0.5 pt-0.5">
            {paramEntries.map(([key, val]) => (
              <div key={key} className="flex items-center justify-between gap-2">
                <span className="text-[#655975] truncate">{key}</span>
                <span className="font-mono text-[#251A30] font-medium truncate">
                  {String(val)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[#8A7D9B] italic">Pass-through gate</div>
        )}
      </div>

      {/* Output Handles */}
      {outputHandles.map((idx) => (
        <Handle
          key={`out-${idx}`}
          id={`out-${idx}`}
          type="source"
          position={Position.Right}
          style={{
            top:
              outputHandles.length === 1
                ? '50%'
                : `${Math.round(((idx + 1) / (outputHandles.length + 1)) * 100)}%`,
            width: 10,
            height: 10,
            background: '#251A30',
            border: '2px solid #FFFFFF',
          }}
        />
      ))}
    </div>
  );
};

interface VisualNodeCanvasProps {
  graph: StrategyGraph;
  selectedNodeId: string | null;
  highlightedNodeIds: string[];
  validationIssues: ValidationIssue[];
  onGraphChange: (nextGraph: StrategyGraph, recordHistory: boolean) => void;
  onSelectNode: (nodeId: string | null) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
}

const InnerCanvas: React.FC<VisualNodeCanvasProps> = ({
  graph,
  selectedNodeId,
  highlightedNodeIds,
  validationIssues,
  onGraphChange,
  onSelectNode,
  onDuplicateNode,
  onDeleteNode,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const rfInstanceRef = useRef<ReactFlowInstance<StrategyNode, StrategyEdge> | null>(null);

  const nodeTypes = useMemo(() => ({ strategyNode: StrategyFlowNode }), []);

  const enrichedNodes = useMemo(() => {
    const issueMap = new Map<string, ValidationIssue>();
    for (const iss of validationIssues) {
      if (iss.nodeId && !issueMap.has(iss.nodeId)) {
        issueMap.set(iss.nodeId, iss);
      }
    }
    const highlightSet = new Set(highlightedNodeIds);

    return graph.nodes.map((node) => {
      const iss = issueMap.get(node.id);
      return {
        ...node,
        selected: node.id === selectedNodeId,
        data: {
          ...node.data,
          highlighted: highlightSet.has(node.id),
          validationStatus: iss ? (iss.severity === 'error' ? 'error' : 'warning') : 'ok',
          validationMessage: iss?.message,
        },
      } satisfies StrategyNode;
    });
  }, [graph.nodes, selectedNodeId, highlightedNodeIds, validationIssues]);

  const onNodesChange = useCallback(
    (changeset: NodeChangeset<StrategyNode>) => {
      const nextNodes = changeset.applyTo(graph.nodes);
      const hasStructuralChange =
        changeset.getByType('remove').length > 0 || changeset.getByType('add').length > 0;
      onGraphChange({ ...graph, nodes: nextNodes }, hasStructuralChange);
    },
    [graph, onGraphChange],
  );

  const onEdgesChange = useCallback(
    (changeset: EdgeChangeset<StrategyEdge>) => {
      const nextEdges = changeset.applyTo(graph.edges);
      const hasStructuralChange =
        changeset.getByType('remove').length > 0 || changeset.getByType('add').length > 0;
      onGraphChange({ ...graph, edges: nextEdges }, hasStructuralChange);
    },
    [graph, onGraphChange],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const nextEdges = addEdge(
        {
          ...connection,
          id: `e_${connection.source}_${connection.target}_${Date.now()}`,
        },
        graph.edges,
      );
      onGraphChange({ ...graph, edges: nextEdges }, true);
    },
    [graph, onGraphChange],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const catalogId = event.dataTransfer.getData('application/mevo-node');
      if (!catalogId) return;
      const item = findCatalogItem(catalogId);
      if (!item) return;

      const position = rfInstanceRef.current
        ? rfInstanceRef.current.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        : { x: 240, y: 180 };

      const newNode: StrategyNode = {
        id: `n_${item.shortCode.toLowerCase()}_${Date.now().toString(36)}`,
        type: 'strategyNode',
        position,
        data: {
          catalogId: item.id,
          category: item.category,
          label: item.name,
          shortCode: item.shortCode,
          params: { ...item.defaultParams },
          inputs: item.inputs,
          outputs: item.outputs,
        },
      };

      onGraphChange({ ...graph, nodes: [...graph.nodes, newNode] }, true);
      onSelectNode(newNode.id);
    },
    [graph, onGraphChange, onSelectNode],
  );

  return (
    <div
      ref={wrapperRef}
      data-testid="visual-node-canvas"
      className="relative w-full h-full bg-[#F7F5FA]"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {/* Floating quick action bar when a node is selected */}
      {selectedNodeId && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-white border border-[#E5DFF0] rounded-lg px-2.5 py-1.5 shadow-sm text-xs">
          <span className="text-[#655975] font-medium mr-1">Selected Block</span>
          <button
            type="button"
            onClick={() => onDuplicateNode(selectedNodeId)}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(selectedNodeId)}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-red-50 text-[#B91C1C] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Node / Edge Count Summary */}
      <div className="absolute top-3 right-3 z-10 bg-white/95 border border-[#E5DFF0] rounded-lg px-3 py-1.5 text-xs text-[#655975] font-mono tabular-nums">
        {graph.nodes.length} nodes · {graph.edges.length} links
      </div>

      <ReactFlow<StrategyNode, StrategyEdge>
        nodes={enrichedNodes}
        edges={graph.edges.map((e) => ({
          ...e,
          style: { stroke: '#7350B5', strokeWidth: 2 },
        }))}
        nodeTypes={nodeTypes}
        onInit={(inst) => {
          rfInstanceRef.current = inst;
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_evt, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
        fitView
        deleteKeyCode={['Backspace', 'Delete']}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} color="#D8CEE8" />
        <Controls />
        <MiniMap
          nodeColor={(n) => {
            const d = n.data as StrategyNodeData | undefined;
            return d ? (CATEGORY_COLORS[d.category] ?? '#7350B5') : '#7350B5';
          }}
          maskColor="rgba(247, 245, 250, 0.72)"
        />
      </ReactFlow>
    </div>
  );
};

export const VisualNodeCanvas: React.FC<VisualNodeCanvasProps> = (props) => (
  <ReactFlowProvider>
    <InnerCanvas {...props} />
  </ReactFlowProvider>
);
