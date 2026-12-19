import type { Paper } from "./types";

export const dimensions = ["技术路线", "输入与输出", "损失函数", "数据集与指标", "创新点", "局限与评测边界"];
export type Cell = { text: string; page?: number; source: string; url?: string };
type Guide = { name: string; arxiv?: string; rows: [string,number][] };
export const guides: Record<string, Guide> = {
  rf9e8f85fb73d: { name: "TransFuser", rows: [
    ["在多个尺度用 Transformer 融合图像和激光雷达特征，以模仿学习预测路径点。", 3],
    ["前视图像、激光雷达鸟瞰图及导航目标 → 自车未来路径点。", 4],
    ["路径点 L1 损失，辅以深度、语义分割和目标检测等监督。", 5],
    ["CARLA 闭环驾驶，考察驾驶得分、路线完成率及违规情况。", 8],
    ["让不同视角的特征通过注意力交换信息，保留多尺度上下文。", 4],
    ["在高密度车流中，即使路线完成率较高，车辆碰撞仍是难点。", 10],
  ]},
  r8f0467cd5836: { name: "UniAD", arxiv:"2212.10156", rows: [
    ["以规划为目标，用查询向量串联跟踪、建图、运动预测与占用预测。", 3],
    ["多视角相机序列与导航指令 → 中间场景预测及自车规划轨迹。", 4],
    ["分阶段训练，联合跟踪、地图、运动、占用和规划五项损失。", 19],
    ["nuScenes 上相对 ST-P3，规划 L2 误差下降 51.2%，碰撞率下降 56.3%。", 7],
    ["让上游感知与预测任务为最终规划共同优化。", 3],
    ["离线轨迹误差与碰撞率无法单独验证其他车辆对自车动作的反应。", 7],
  ]},
  rbaa83ace114f: { name: "VAD", arxiv:"2303.12077", rows: [
    ["把地图元素与交通参与者的运动表示为向量，用作规划约束。", 3],
    ["多视角图像及导航信息 → 矢量地图、周围车辆运动和自车轨迹。", 4],
    ["场景学习、向量化规划约束和模仿损失加权求和。", 6],
    ["nuScenes 开环表 1，VAD-Base 平均位移误差 0.72 m，平均碰撞率 0.22%。", 6],
    ["直接用实例级运动与车道边界约束轨迹，减少稠密栅格计算。", 5],
    ["表 1 的 VAD 与 UniAD 使用不同 GPU，帧率差异不能全归因于架构。", 6],
  ]},
  p26: { name: "MeanFuser", rows: [
    ["用高斯混合噪声初始化候选，借助 MeanFlow 一步生成，再自适应重建。", 5],
    ["RGB 图像和自车状态 → 多条候选轨迹及最终规划。", 5],
    ["轨迹、平均速度场和地图损失加权，速度场采用 L1 监督。", 6],
    ["NAVSIM v2 报告 EPDMS 89.5，综合评估多项驾驶表现。", 7],
    ["候选都不够好时，利用注意力重建轨迹，降低对固定轨迹库的依赖。", 1],
    ["EPDMS 是仿真综合分，不能直接与 nuScenes 位移误差比较。", 7],
  ]},
};
const patterns = [
  /we (?:propose|introduce|present)|framework|architecture|提出|架构/i,
  /\b(?:inputs?|outputs?|takes? as input|predicts?|takes? in)\b|输入|输出/i,
  /\bloss (?:function|term|is defined)|\b(?:training|total|classification|regression|focal|entropy|l[12]|auxiliary|planning|imitation|reconstruction|weighted) loss(?:es)?\b|training objective|损失函数/i,
  /nuScenes|NAVSIM|CARLA|Waymo|KITTI|benchmark|dataset|数据集|基准/i,
  /novel|key idea|contribution|创新|首次/i,
  /our (?:main )?limitation|we (?:fail|struggle)|future work|局限|未来工作/i,
];
export function compareRows(paper: Paper, pages: string[] = []): (Cell | null)[] {
  const guide = guides[paper.id];
  if (guide) return guide.rows.map(([text,page]) => ({text,page,source:"整理",url:guide.arxiv ? "https://arxiv.org/pdf/"+guide.arxiv+"#page="+page : undefined}));
  const sentences = [paper.abstract_zh, paper.abstract,...pages].flatMap((body,i) =>
    (body || "").split(/(?<=[。！？])|(?<=[.!?])\s+/).filter(s=>s.length>=12 && s.length<550)
      .map(text=>({text,source:i<2?"摘要":"原文",page:i<2?undefined:i-1})));
  return patterns.map((pattern,i)=>{
    const idea = i===0 ? paper.summary_zh : i===4 ? paper.key_idea_zh : "";
    if (idea && !paper.referenceImport) return {text:idea,source:"文库"};
    return sentences.find(s=>pattern.test(s.text)) ?? null;
  });
}
