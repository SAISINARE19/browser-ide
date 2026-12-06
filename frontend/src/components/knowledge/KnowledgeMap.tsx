import { useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { CheckCircle2, Lock, RotateCcw } from "lucide-react";
import { SIGNAL_META } from "@/lib/format";
import type { KnowledgeMapData, MapNode, MapState } from "@/lib/types";
import { cn } from "@/lib/utils";

type TopicNodeData = {
  node: MapNode;
  reviseFirst: boolean;
  onOpen?: (id: string) => void;
};
type TopicFlowNode = Node<TopicNodeData, "topic">;

function TopicNode({ data }: NodeProps<TopicFlowNode>) {
  const { node, reviseFirst, onOpen } = data;
  const meta = SIGNAL_META[node.state];
  return (
    <div
      className={cn(
        "relative w-[210px] rounded-xl border-2 bg-slate-100 p-3.5 shadow-xl backdrop-blur-md transition-shadow duration-200",
        meta.border,
        reviseFirst && "animate-pulse-ring border-brand",
        !node.unlocked && "opacity-60",
      )}
      data-testid={`map-node-${node.id}`}
      data-state={node.state}
    >
      <Handle type="target" position={Position.Left} />
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
          {String(node.order).padStart(2, "0")} · {node.subject}
        </span>
        {!node.unlocked ? (
          <Lock className="size-3.5 text-slate-500" />
        ) : node.mastered ? (
          <CheckCircle2 className="size-3.5 text-emerald-600" />
        ) : null}
      </div>
      <p className="mt-1 font-heading text-[15px] font-semibold text-ink">{node.title}</p>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <span className={cn("size-2 rounded-full", meta.dot)} />
        <span className={meta.text}>{meta.label}</span>
      </div>
      {reviseFirst && (
        <button
          type="button"
          onClick={() => onOpen?.(node.id)}
          disabled={!onOpen}
          className="nodrag mt-3 flex w-full items-center justify-center gap-1.5 rounded-md bg-brand px-2 py-1.5 text-xs font-semibold text-ink transition-transform duration-100 hover:bg-amber-300 active:scale-[0.98] disabled:cursor-default disabled:hover:bg-brand"
          data-testid={`revise-first-btn-${node.id}`}
        >
          <RotateCcw className="size-3.5" /> Revise this first
        </button>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { topic: TopicNode };

function layout(nodes: MapNode[]): Map<string, { x: number; y: number }> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depth = new Map<string, number>();
  const visit = (id: string, trail: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (trail.has(id)) return 0;
    trail.add(id);
    const prereqs = (byId.get(id)?.prerequisites ?? []).filter((p) => byId.has(p));
    const d = prereqs.length ? Math.max(...prereqs.map((p) => visit(p, trail) + 1)) : 0;
    depth.set(id, d);
    return d;
  };
  nodes.forEach((n) => visit(n.id, new Set()));

  const positions = new Map<string, { x: number; y: number }>();
  const subjects = [...new Set(nodes.map((n) => n.subject))];
  let offsetY = 0;
  for (const subject of subjects) {
    const columns = new Map<number, MapNode[]>();
    nodes
      .filter((n) => n.subject === subject)
      .sort((a, b) => a.order - b.order)
      .forEach((n) => {
        const d = depth.get(n.id) ?? 0;
        columns.set(d, [...(columns.get(d) ?? []), n]);
      });
    const tallest = Math.max(...[...columns.values()].map((c) => c.length));
    for (const [d, col] of columns) {
      col.forEach((n, i) => {
        positions.set(n.id, { x: d * 270, y: offsetY + (i - (col.length - 1) / 2) * 150 + ((tallest - 1) / 2) * 150 });
      });
    }
    offsetY += tallest * 150 + 80;
  }
  return positions;
}

const LEGEND: MapState[] = ["green", "yellow", "red", "not started"];

export default function KnowledgeMap({
  data,
  onOpenTopic,
  height = 440,
  testId = "knowledge-map",
}: {
  data: KnowledgeMapData;
  onOpenTopic?: (id: string) => void;
  height?: number;
  testId?: string;
}) {
  const { nodes, edges } = useMemo(() => {
    const pos = layout(data.nodes);
    const flowNodes: TopicFlowNode[] = data.nodes.map((n) => ({
      id: n.id,
      type: "topic",
      position: pos.get(n.id) ?? { x: 0, y: 0 },
      data: { node: n, reviseFirst: data.reviseFirstIds.includes(n.id), onOpen: onOpenTopic },
    }));
    const flowEdges: Edge[] = data.nodes.flatMap((n) =>
      n.prerequisites.map((p) => {
        const weak = n.weakPrerequisiteId === p;
        return {
          id: `${p}->${n.id}`,
          source: p,
          target: n.id,
          type: "smoothstep",
          animated: weak,
          style: { stroke: weak ? "#FFD000" : "#3F3F46", strokeWidth: weak ? 2.5 : 1.5 },
        };
      }),
    );
    return { nodes: flowNodes, edges: flowEdges };
  }, [data, onOpenTopic]);

  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      <div className="lt-flow overflow-hidden rounded-xl border border-slate-200 bg-surface-muted" style={{ height }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          panOnScroll={false}
          preventScrolling={false}
          minZoom={0.35}
          maxZoom={1.4}
          onNodeClick={(_, node) => onOpenTopic?.(node.id)}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1.5} color="#27272A" />
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600" data-testid={`${testId}-legend`}>
        {LEGEND.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", SIGNAL_META[s].dot)} />
            {SIGNAL_META[s].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-brand" /> Revise this first
        </span>
      </div>
    </div>
  );
}
