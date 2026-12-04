"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceRadial,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
} from "d3-force";
import { Button } from "@/components/ui/button";
import { getPaper } from "@/lib/papers";
import type { CitationGraphData, CitationGraphNode, PlacedCitationNode } from "@/lib/citation-map";
import { placeCitationNodes } from "@/lib/citation-map";
import { cn } from "cn";

type View = { x: number; y: number; k: number };
type Hover = { id: string; left: number; top: number };
type Drag = { id: string; pointerId: number; x: number; y: number; moved: boolean };

const MIN_ZOOM = 0.28;
const MAX_ZOOM = 3.4;

function canOpen(node: CitationGraphNode, paperId: string) {
  return Boolean(node.libraryId && node.libraryId !== paperId && getPaper(node.libraryId));
}

function drawGraph(layer: SVGGElement | null, nodes: PlacedCitationNode[] | null) {
  if (!layer || !nodes) return;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  layer.querySelectorAll<SVGGElement>("[data-node-id]").forEach((el) => {
    const node = byId.get(el.dataset.nodeId ?? "");
    if (!node) return;
    el.setAttribute("transform", `translate(${node.x},${node.y})`);
  });
  layer.querySelectorAll<SVGLineElement>("[data-edge]").forEach((el) => {
    const [sourceId, targetId] = (el.dataset.edge ?? "").split("|");
    const source = byId.get(sourceId);
    const target = byId.get(targetId);
    if (!source || !target) return;
    el.setAttribute("x1", String(source.x));
    el.setAttribute("y1", String(source.y));
    el.setAttribute("x2", String(target.x));
    el.setAttribute("y2", String(target.y));
  });
}

function rehomeNodes(nodes: PlacedCitationNode[]) {
  for (const node of nodes) {
    node.x = node.homeX;
    node.y = node.homeY;
    node.vx = 0;
    node.vy = 0;
    node.fx = null;
    node.fy = null;
  }
}

function fitView(nodes: PlacedCitationNode[], width: number, height: number): View {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x - 56);
    maxX = Math.max(maxX, node.x + 56);
    minY = Math.min(minY, node.y - 28);
    maxY = Math.max(maxY, node.y + 40);
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const k = Math.min(1.35, Math.max(MIN_ZOOM, Math.min(width / spanX, height / spanY)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { k, x: width / 2 - cx * k, y: height / 2 - cy * k };
}

function CitationGraph({ map }: { map: CitationGraphData }) {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const nodesRef = useRef<PlacedCitationNode[] | null>(null);
  const sizeRef = useRef<{ width: number; height: number } | null>(null);
  const viewRef = useRef<View>({ x: 0, y: 0, k: 1 });
  const simRef = useRef<Simulation<PlacedCitationNode, SimulationLinkDatum<PlacedCitationNode>> | null>(null);
  const radiusRef = useRef(180);
  const dragRef = useRef<Drag | null>(null);
  const movedRef = useRef(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [placed, setPlaced] = useState<PlacedCitationNode[] | null>(null);
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [hover, setHover] = useState<Hover | null>(null);
  const hiddenKey = hidden.join("|");

  function applyView() {
    const layer = layerRef.current;
    if (!layer) return;
    const { x, y, k } = viewRef.current;
    layer.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
  }

  function clientPoint(clientX: number, clientY: number) {
    const svg = svgRef.current;
    const box = sizeRef.current;
    if (!svg || !box) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      px: ((clientX - rect.left) / rect.width) * box.width,
      py: ((clientY - rect.top) / rect.height) * box.height,
    };
  }

  function clientToWorld(clientX: number, clientY: number) {
    const point = clientPoint(clientX, clientY);
    if (!point) return null;
    const { x, y, k } = viewRef.current;
    return { x: (point.px - x) / k, y: (point.py - y) / k };
  }

  function zoomAt(clientX: number, clientY: number, factor: number) {
    const point = clientPoint(clientX, clientY);
    const box = sizeRef.current;
    const px = point?.px ?? (box ? box.width / 2 : 0);
    const py = point?.py ?? (box ? box.height / 2 : 0);
    const { x, y, k } = viewRef.current;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k * factor));
    viewRef.current = { k: next, x: px - ((px - x) / k) * next, y: py - ((py - y) / k) * next };
    applyView();
  }

  function zoomBy(factor: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const width = Math.max(320, Math.round(svg.clientWidth));
      const height = Math.max(360, Math.round(svg.clientHeight));
      const previous = sizeRef.current;
      if (!nodesRef.current || !previous) {
        const placed = placeCitationNodes(map, width, height);
        nodesRef.current = placed;
        radiusRef.current = Math.max(Math.min(width, height) * 0.34, 26 * Math.sqrt(Math.max(placed.length - 1, 1)));
        viewRef.current = fitView(placed, width, height);
        sizeRef.current = { width, height };
        setPlaced(placed);
        setReady(true);
        setSize({ width, height });
        applyView();
        return;
      }
      if (previous.width === width && previous.height === height) return;
      sizeRef.current = { width, height };
      viewRef.current = fitView(nodesRef.current, width, height);
      setSize({ width, height });
      applyView();
      drawGraph(layerRef.current, nodesRef.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [map]);

  useLayoutEffect(() => {
    applyView();
  });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = sizeRef.current;
      if (!box) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = ((event.clientX - rect.left) / rect.width) * box.width;
      const py = ((event.clientY - rect.top) / rect.height) * box.height;
      const { x, y, k } = viewRef.current;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k * Math.exp(-event.deltaY * 0.0014)));
      viewRef.current = { k: next, x: px - ((px - x) / k) * next, y: py - ((py - y) / k) * next };
      const layer = layerRef.current;
      if (!layer) return;
      layer.setAttribute("transform", `translate(${viewRef.current.x} ${viewRef.current.y}) scale(${viewRef.current.k})`);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const all = nodesRef.current;
    const box = sizeRef.current;
    if (!ready || !all || !box) return;
    const hiddenSet = new Set(hiddenKey ? hiddenKey.split("|") : []);
    const visible = all.filter((node) => node.role === "center" || (node.groupId ? !hiddenSet.has(node.groupId) : true));
    const visibleIds = new Set(visible.map((node) => node.id));
    const links: SimulationLinkDatum<PlacedCitationNode>[] = map.edges
      .filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target))
      .map((edge) => ({ source: edge.source, target: edge.target }));
    const cx = box.width / 2;
    const cy = box.height / 2;
    const radius = radiusRef.current;
    const sim = forceSimulation(visible)
      .velocityDecay(0.45)
      .alphaDecay(0.028)
      .force(
        "link",
        forceLink<PlacedCitationNode, SimulationLinkDatum<PlacedCitationNode>>(links)
          .id((node) => node.id)
          .distance(radius * 0.92)
          .strength(0.2),
      )
      .force(
        "charge",
        forceManyBody<PlacedCitationNode>()
          .strength((node) => (node.role === "center" ? -280 : -64))
          .distanceMax(300),
      )
      .force(
        "collide",
        forceCollide<PlacedCitationNode>()
          .radius((node) => (node.role === "center" ? 42 : 28))
          .iterations(2),
      )
      .force(
        "radial",
        forceRadial<PlacedCitationNode>(
          (node) => (node.role === "center" ? 0 : radius),
          cx,
          cy,
        ).strength((node) => (node.role === "center" ? 0.22 : 0.13)),
      )
      .force(
        "x",
        forceX<PlacedCitationNode>((node) => (node.role === "center" ? cx : node.homeX)).strength((node) =>
          node.role === "center" ? 0.4 : 0.045,
        ),
      )
      .force(
        "y",
        forceY<PlacedCitationNode>((node) => (node.role === "center" ? cy : node.homeY)).strength((node) =>
          node.role === "center" ? 0.4 : 0.045,
        ),
      )
      .on("tick", () => drawGraph(layerRef.current, nodesRef.current));
    simRef.current = sim;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !hiddenKey) {
      sim.stop();
      for (let step = 0; step < (reduce ? 220 : 80); step += 1) sim.tick();
      const current = nodesRef.current?.filter((node) => node.role === "center" || (node.groupId ? !hiddenSet.has(node.groupId) : true));
      if (current && current.length > 0) {
        viewRef.current = fitView(current, box.width, box.height);
        const layer = layerRef.current;
        if (layer) {
          const { x, y, k } = viewRef.current;
          layer.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
        }
      }
      drawGraph(layerRef.current, nodesRef.current);
      if (!reduce) sim.alpha(0.18).restart();
    }
    return () => {
      sim.stop();
      if (simRef.current === sim) simRef.current = null;
    };
  }, [hiddenKey, map, ready]);

  const center = map.nodes.find((node) => node.role === "center");
  const hiddenSet = new Set(hidden);
  const visibleNodes = (placed ?? []).filter((node) => node.role === "center" || (node.groupId ? !hiddenSet.has(node.groupId) : true));
  const visibleIds = new Set(visibleNodes.map((node) => node.id));
  const visibleEdges = map.edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target));
  const colors = new Map(map.groups.map((group) => [group.id, group.color]));
  const groupLabels = new Map(map.groups.map((group) => [group.id, group.label]));
  const hoverNode = hover ? map.nodes.find((node) => node.id === hover.id) : undefined;
  const citedCount = map.nodes.length - 1;
  const shownCount = visibleNodes.filter((node) => node.role !== "center").length;

  function resetView() {
    const box = sizeRef.current;
    const all = nodesRef.current;
    if (!box || !all) return;
    rehomeNodes(all);
    const visible = all.filter((node) => node.role === "center" || (node.groupId ? !hiddenSet.has(node.groupId) : true));
    viewRef.current = fitView(visible, box.width, box.height);
    applyView();
    drawGraph(layerRef.current, all);
    simRef.current?.alpha(0.85).restart();
  }

  function toggleGroup(id: string) {
    setHover(null);
    setHidden((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function onBackgroundPointerDown(event: React.PointerEvent<SVGRectElement>) {
    if (event.button !== 0) return;
    const point = clientPoint(event.clientX, event.clientY);
    if (!point) return;
    dragRef.current = { id: "", pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onBackgroundPointerMove(event: React.PointerEvent<SVGRectElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    const box = sizeRef.current;
    const svg = svgRef.current;
    if (!box || !svg) return;
    const rect = svg.getBoundingClientRect();
    viewRef.current = {
      ...viewRef.current,
      x: viewRef.current.x + (dx / rect.width) * box.width,
      y: viewRef.current.y + (dy / rect.height) * box.height,
    };
    drag.x = event.clientX;
    drag.y = event.clientY;
    applyView();
  }

  function onBackgroundPointerUp(event: React.PointerEvent<SVGRectElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
  }

  function onNodePointerDown(node: PlacedCitationNode, event: React.PointerEvent<SVGGElement>) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const point = clientToWorld(event.clientX, event.clientY);
    if (!point) return;
    node.fx = point.x;
    node.fy = point.y;
    dragRef.current = { id: node.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    movedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    setHover(null);
    simRef.current?.alphaTarget(0.12).restart();
  }

  function onNodePointerMove(node: PlacedCitationNode, event: React.PointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== node.id || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) {
      drag.moved = true;
      movedRef.current = true;
    }
    const point = clientToWorld(event.clientX, event.clientY);
    if (!point) return;
    node.fx = point.x;
    node.fy = point.y;
    node.x = point.x;
    node.y = point.y;
    drawGraph(layerRef.current, nodesRef.current);
  }

  function finishNodeDrag(node: PlacedCitationNode, event: React.PointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== node.id || drag.pointerId !== event.pointerId) return;
    const moved = drag.moved;
    dragRef.current = null;
    if (!moved) {
      node.fx = null;
      node.fy = null;
    }
    simRef.current?.alphaTarget(0);
    if (!moved && canOpen(node, map.paperId) && node.libraryId) {
      const href = `/papers/${node.libraryId}`;
      if (event.metaKey || event.ctrlKey || event.shiftKey) window.open(href, "_blank", "noopener,noreferrer");
      else router.push(href);
    }
  }

  const ordered = [...visibleNodes].sort((a, b) => Number(a.role === "center") - Number(b.role === "center"));

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
          以当前论文为中心，只画出它直接引用的文献。拖动节点，拖动空白处平移，滚轮缩放。
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => zoomBy(1.2)}>
            放大
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => zoomBy(1 / 1.2)}>
            缩小
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={resetView}>
            重置视图
          </Button>
        </div>
      </div>

      <div className="relative mt-3 overflow-hidden rounded-2xl border border-border bg-[var(--graph-canvas)]">
        <svg
          ref={svgRef}
          viewBox={size ? `0 0 ${size.width} ${size.height}` : undefined}
          role="group"
          aria-label={`${center?.label ?? "当前论文"}的引用图谱，共 ${citedCount} 篇直接引用`}
          className="h-[min(70vh,640px)] min-h-[420px] w-full cursor-grab touch-none select-none active:cursor-grabbing"
        >
          <rect
            className="fill-[var(--graph-canvas)]"
            width={size?.width ?? "100%"}
            height={size?.height ?? "100%"}
            onPointerDown={onBackgroundPointerDown}
            onPointerMove={onBackgroundPointerMove}
            onPointerUp={onBackgroundPointerUp}
            onPointerCancel={onBackgroundPointerUp}
          />
          <g ref={layerRef}>
            {visibleEdges.map((edge) => {
              const source = visibleNodes.find((node) => node.id === edge.source);
              const target = visibleNodes.find((node) => node.id === edge.target);
              if (!source || !target) return null;
              const focused = !hover || hover.id === source.id || hover.id === target.id;
              return (
                <line
                  key={`${edge.source}|${edge.target}`}
                  data-edge={`${edge.source}|${edge.target}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke="var(--graph-edge)"
                  strokeWidth={focused ? 1.4 : 1}
                  opacity={focused ? 0.9 : 0.14}
                />
              );
            })}
            {ordered.map((node) => {
              const open = canOpen(node, map.paperId);
              const centerNode = node.role === "center";
              const color = centerNode ? "var(--graph-center)" : (colors.get(node.groupId ?? "") ?? "var(--muted-foreground)");
              const dimmed = hover && hover.id !== node.id && !centerNode && hover.id !== center?.id;
              const radius = centerNode ? 20 : 8;
              const prefix = node.label.split(/[:：]/)[0];
              const shortLabel = prefix.length > 2 && prefix.length <= 24 ? prefix : node.label;
              return (
                <g
                  key={node.id}
                  data-node-id={node.id}
                  data-navigable={open ? "true" : "false"}
                  transform={`translate(${node.x},${node.y})`}
                  tabIndex={open ? 0 : undefined}
                  role={open ? "link" : "img"}
                  aria-label={open ? `${node.label}，在文库中打开` : `${node.label}，${node.title}`}
                  className={cn("group outline-none", open ? "cursor-pointer" : "cursor-grab")}
                  opacity={dimmed ? 0.38 : 1}
                  onPointerDown={(event) => onNodePointerDown(node, event)}
                  onPointerMove={(event) => onNodePointerMove(node, event)}
                  onPointerUp={(event) => finishNodeDrag(node, event)}
                  onPointerCancel={(event) => finishNodeDrag(node, event)}
                  onPointerEnter={(event) => {
                    if (dragRef.current?.id) return;
                    const point = clientPoint(event.clientX, event.clientY);
                    if (!point) return;
                    setHover({ id: node.id, left: point.px, top: point.py });
                  }}
                  onPointerLeave={() => {
                    if (dragRef.current?.id === node.id) return;
                    setHover((current) => (current?.id === node.id ? null : current));
                  }}
                  onFocus={() => {
                    const box = sizeRef.current;
                    if (!box) return;
                    const left = node.x * viewRef.current.k + viewRef.current.x;
                    const top = node.y * viewRef.current.k + viewRef.current.y;
                    setHover({ id: node.id, left, top });
                  }}
                  onBlur={() => setHover((current) => (current?.id === node.id ? null : current))}
                  onKeyDown={(event) => {
                    if (!open || !node.libraryId) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(`/papers/${node.libraryId}`);
                    }
                  }}
                  onClick={(event) => {
                    if (movedRef.current) {
                      event.preventDefault();
                      movedRef.current = false;
                    }
                  }}
                >
                  <circle r={centerNode ? 30 : 16} fill="transparent" />
                  {open ? <circle r={radius + 4} fill="none" stroke={color} strokeWidth={1.6} /> : null}
                  <circle
                    r={radius}
                    fill={color}
                    fillOpacity={1}
                    stroke="var(--graph-canvas)"
                    strokeWidth={centerNode ? 2 : 1.5}
                    className="group-focus-visible:stroke-[var(--ring)]"
                  />
                  <circle r={radius + 6} fill="none" stroke="var(--ring)" strokeWidth={2} className="opacity-0 group-focus-visible:opacity-100" />
                  <text
                    y={centerNode ? 36 : 20}
                    textAnchor="middle"
                    fontSize={centerNode ? 13 : 11}
                    fontWeight={centerNode ? 700 : 600}
                    fill="var(--graph-label)"
                    stroke="var(--graph-canvas)"
                    strokeWidth={4}
                    paintOrder="stroke"
                    pointerEvents="none"
                    style={{ strokeLinejoin: "round" }}
                  >
                    {shortLabel.length > 26 ? `${shortLabel.slice(0, 23)}…` : shortLabel}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        {hover && hoverNode ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-10 w-[min(280px,calc(100%-16px))] rounded-xl border border-border bg-popover px-3 py-2 text-popover-foreground shadow-md"
            style={{
              left: Math.max(8, Math.min(hover.left + 14, (size?.width ?? 320) - 292)),
              top: Math.max(8, hover.top + (hover.top > (size?.height ?? 0) * 0.62 ? -150 : 16)),
            }}
          >
            <p className="text-xs" style={{ color: hoverNode.role === "center" ? "var(--graph-center)" : colors.get(hoverNode.groupId ?? "") }}>
              {hoverNode.role === "center" ? "当前论文" : groupLabels.get(hoverNode.groupId ?? "")}
            </p>
            <p className="mt-1 line-clamp-3 text-sm leading-5 font-medium">{hoverNode.title}</p>
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{hoverNode.authors}</p>
            <p className="text-xs leading-5 text-muted-foreground">
              {hoverNode.year} · {hoverNode.venue}
            </p>
            {hoverNode.noteZh ? <p className="mt-1.5 text-xs leading-5">{hoverNode.noteZh}</p> : null}
            {hoverNode.source ? <p className="mt-1 text-xs text-muted-foreground">出处：原 PDF 第 {hoverNode.source.pages.join("、")} 页参考文献</p> : null}
            {canOpen(hoverNode, map.paperId) ? <p className="mt-1.5 text-xs text-translation">在文库中打开</p> : null}
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="按引用角色筛选">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2.5 rounded-full bg-[var(--graph-center)]" />
          当前论文
        </span>
        {map.groups.map((group) => {
          const off = hiddenSet.has(group.id);
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={!off}
              onClick={() => toggleGroup(group.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-left text-xs leading-5 transition-opacity",
                off ? "border-border text-muted-foreground opacity-45" : "border-border bg-card text-foreground",
              )}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: group.color }} />
              <span>{group.label}</span>
              <span className="text-muted-foreground">{group.count}</span>
            </button>
          );
        })}
        {hidden.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setHidden([])}>
            显示全部
          </Button>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        直接引用 {citedCount} 篇，当前显示 {shownCount} 篇。带圈的节点可以打开文库中的论文；其他节点可查看文献信息。
      </p>
      {map.coverage ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{map.coverage.noteZh}</p> : null}
      {map.nodes.some((node) => node.source) ? (
        <details className="mt-3 rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">查看引用条目与原文出处</summary>
          <ul className="mt-3 space-y-3">
            {map.nodes.filter((node) => node.role === "cited").map((node) => (
              <li key={node.id} className="border-t border-border pt-3 first:border-0 first:pt-0">
                <p className="font-medium">{canOpen(node, map.paperId) && node.libraryId ? <a className="underline underline-offset-4" href={`/papers/${node.libraryId}`}>{node.title}</a> : node.title}</p>
                <p className="text-xs leading-5 text-muted-foreground">{node.authors} · {node.year} · {node.venue}</p>
                {node.source ? <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">原 PDF 第 {node.source.pages.join("、")} 页：{node.source.reference}</p> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <ul className="sr-only">
        {map.nodes.map((node) => (
          <li key={node.id}>
            {canOpen(node, map.paperId) && node.libraryId ? (
              <a href={`/papers/${node.libraryId}`}>{node.label}</a>
            ) : (
              node.label
            )}
            {`，${node.authors}，${node.year}，${node.venue}`}
            {node.noteZh ? `。${node.noteZh}` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CitationGraphSection({ map }: { map: CitationGraphData | null }) {
  return (
    <section className="mt-8" aria-labelledby="citation-graph-heading">
      <h2 id="citation-graph-heading" className="font-serif text-2xl">
        引用图谱
      </h2>
      {map ? <CitationGraph key={map.paperId} map={map} /> : <p className="mt-2 text-sm text-muted-foreground">暂无引用图谱</p>}
    </section>
  );
}
