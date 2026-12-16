import type { ProjectKind, StrategyGraph, StrategyNode, ValidationIssue } from './types';

export function validateStrategyGraph(graph: StrategyGraph, kind: ProjectKind): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodeMap = new Map<string, StrategyNode>();

  for (const node of graph.nodes) {
    nodeMap.set(node.id, node);
  }

  if (graph.nodes.length === 0) {
    issues.push({
      id: 'empty_graph',
      severity: 'error',
      message: 'Canvas is empty. Add a trigger block and at least one signal or execution node.',
    });
    return issues;
  }

  const triggers = graph.nodes.filter((n) => n.data.category === 'trigger');
  if (triggers.length === 0) {
    issues.push({
      id: 'missing_trigger',
      severity: 'error',
      message: 'Missing Market Trigger node (e.g. On Bar Close or On Tick Stream).',
    });
  }

  const orders = graph.nodes.filter((n) => n.data.category === 'order');
  if (kind === 'ea' && orders.length === 0) {
    issues.push({
      id: 'missing_order',
      severity: 'warning',
      message: 'Expert Advisor has no Order Management node. Add Market Order Execution or Position Management.',
    });
  }

  const riskNodes = graph.nodes.filter((n) => n.data.category === 'risk');
  if (kind === 'ea' && riskNodes.length === 0) {
    issues.push({
      id: 'missing_risk',
      severity: 'warning',
      message: 'No Risk Management node attached. Global inspector SL/TP and risk defaults will be used.',
    });
  }

  // Degree checks
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  for (const node of graph.nodes) {
    inDegree.set(node.id, 0);
    outDegree.set(node.id, 0);
  }

  for (const edge of graph.edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;
    outDegree.set(edge.source, (outDegree.get(edge.source) ?? 0) + 1);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  for (const node of graph.nodes) {
    const incoming = inDegree.get(node.id) ?? 0;
    const outgoing = outDegree.get(node.id) ?? 0;

    if (node.data.inputs > 0 && incoming === 0) {
      issues.push({
        id: `unconnected_in_${node.id}`,
        severity: 'warning',
        nodeId: node.id,
        message: `"${node.data.label}" has no incoming signal connection.`,
      });
    }

    if (node.data.category === 'logic' && incoming < 2 && node.data.catalogId === 'logic_and') {
      issues.push({
        id: `and_inputs_${node.id}`,
        severity: 'warning',
        nodeId: node.id,
        message: `AND Gate "${node.data.label}" normally expects 2+ incoming conditions (currently ${incoming}).`,
      });
    }

    if (node.data.outputs > 0 && outgoing === 0 && kind === 'ea') {
      issues.push({
        id: `dangling_out_${node.id}`,
        severity: 'info',
        nodeId: node.id,
        message: `"${node.data.label}" output is not routed downstream.`,
      });
    }
  }

  // Cycle detection via Kahn's algorithm
  const remainingIn = new Map(inDegree);
  const queue: string[] = [];
  for (const [id, deg] of remainingIn.entries()) {
    if (deg === 0) queue.push(id);
  }

  let visitedCount = 0;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visitedCount += 1;
    for (const edge of graph.edges) {
      if (edge.source === curr && remainingIn.has(edge.target)) {
        const nextDeg = (remainingIn.get(edge.target) ?? 0) - 1;
        remainingIn.set(edge.target, nextDeg);
        if (nextDeg === 0) queue.push(edge.target);
      }
    }
  }

  if (visitedCount < graph.nodes.length) {
    issues.push({
      id: 'graph_cycle',
      severity: 'error',
      message: 'Feedback cycle detected in strategy graph. Remove circular edges for deterministic execution.',
    });
  }

  return issues;
}

export function findSignalMatches(graph: StrategyGraph, query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return graph.nodes
    .filter((node) => {
      const text = [
        node.data.label,
        node.data.shortCode,
        node.data.category,
        node.data.catalogId,
        JSON.stringify(node.data.params),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    })
    .map((n) => n.id);
}

export interface GraphHistoryState {
  past: StrategyGraph[];
  present: StrategyGraph;
  future: StrategyGraph[];
}

export function pushGraphHistory(
  history: GraphHistoryState,
  nextGraph: StrategyGraph,
  maxDepth = 40,
): GraphHistoryState {
  const past = [...history.past, history.present].slice(-maxDepth);
  return {
    past,
    present: nextGraph,
    future: [],
  };
}

export function undoGraphHistory(history: GraphHistoryState): GraphHistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoGraphHistory(history: GraphHistoryState): GraphHistoryState {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
  };
}
