(function (root) {
  "use strict";

  function protectMath(value) {
    const math=[];
    const text=value.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|(?<!\\)\$(?!\$)[^\n$]+?\$/g,formula=>{math.push(formula);return "\0math"+(math.length-1)+"\0";});
    return {text,restore:value=>value.replace(/\0math(\d+)\0/g,(_,index)=>math[Number(index)])};
  }

  function label(value) {
    const escaped = [];
    const protectedMath=protectMath(value);
    let text = protectedMath.text.replace(/\\([\\`*_{}\[\]()#+\-.!<>~])/g, (_, character) => {
      escaped.push(character);
      return "\0" + (escaped.length - 1) + "\0";
    });
    text = text
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
      .replace(/<(https?:\/\/[^>]+)>/g, "$1")
      .replace(/(`+)(.*?)\1/g, "$2")
      .replace(/(\*\*|__|~~)(.*?)\1/g, "$2")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")
      .replace(/\0(\d+)\0/g, (_, index) => escaped[Number(index)])
      .replace(/\s+/g, " ")
      .trim();
    text=protectedMath.restore(text);
    if (!text) throw new Error("节点文字不能为空，请检查空标题或列表项。");
    if (text.length > 120) throw new Error("节点文字超过 120 个字符，请把长段落拆成多个列表项。");
    return text;
  }

  function parseMarkdownOutline(markdown, options = {}) {
    if (typeof markdown !== "string" || !markdown.trim()) throw new Error("请先粘贴 Markdown 大纲。");
    if (markdown.length > 200000 || markdown.includes("\0")) throw new Error("大纲内容过长或包含无效字符，请分成几张脑图导入。");
    const limit = Math.min(1000, options.maxNodes || 1000);
    let lines = markdown.replace(/\r\n?/g, "\n").split("\n");
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines.at(-1).trim()) lines.pop();
    const wrapper = lines[0].match(/^\s*(`{3,}|~{3,})(?:markdown|md)?\s*$/i);
    if (wrapper && lines.length > 1 && new RegExp("^\\s*" + wrapper[1][0] + "{" + wrapper[1].length + ",}\\s*$").test(lines.at(-1))) lines = lines.slice(1, -1);

    const nodes = [], headings = [], lists = [];
    let implicitRoot = null, fence = null;
    function add(text, parent) {
      if (nodes.length >= limit) throw new Error("每张脑图最多 " + limit + " 个节点（含中心主题），请分批导入。");
      const node = { id: "md-" + nodes.length, parent: parent ? parent.id : null, text: label(text), x: 0, y: 0, color: 0 };
      nodes.push(node);
      return node;
    }
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !line.trim().slice(marker[1].length).trim()) fence = null;
        continue;
      }
      if (marker) { fence = marker[1]; continue; }
      if (!line.trim() || /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line) || /^\s*\[[^\]]+\]:\s+\S+/.test(line)) continue;
      let heading = line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*)|\s*)$/);
      if (!heading && index + 1 < lines.length && line.trim() && !/^\s*(?:[-+*]|\d+[.)])\s/.test(line)) {
        const underline = lines[index + 1].match(/^ {0,3}(={3,}|-{3,})\s*$/);
        if (underline) { heading = [line, underline[1][0] === "=" ? "#" : "##", line.trim()]; index++; }
      }
      if (heading) {
        const level = heading[1].length;
        while (headings.length && headings.at(-1).level >= level) headings.pop();
        const parent = headings.length ? headings.at(-1).node : implicitRoot;
        const node = add((heading[2] || "").replace(/\s+#+\s*$/, ""), parent);
        headings.push({ level, node });
        lists.length = 0;
        continue;
      }
      const item = line.match(/^([ \t]*)(?:[-+*]|\d+[.)])(?:[ \t]+(.*)|[ \t]*)$/);
      const section = headings.length ? headings.at(-1).node : implicitRoot;
      if (item) {
        const indent = item[1].replace(/\t/g, "    ").length;
        while (lists.length && lists.at(-1).indent >= indent) lists.pop();
        const parent = lists.length ? lists.at(-1).node : section;
        const node = add((item[2] || "").replace(/^\[[ xX]\]\s*/, ""), parent);
        lists.push({ indent, node });
      } else {
        const indent = line.match(/^[ \t]*/)[0].replace(/\t/g, "    ").length;
        if (lists.length && indent > lists.at(-1).indent) {
          const node = lists.at(-1).node;
          node.text = label(node.text + " " + line.trim());
        } else {
          lists.length = 0;
          const node = add(line.trim(), section);
          if (!nodes.slice(0, -1).length) implicitRoot = node;
        }
      }
    }
    if (!nodes.length) throw new Error("没有找到可生成节点的文字，请粘贴标题或列表大纲。");
    let roots = nodes.filter(node => node.parent === null);
    let center;
    if (roots.length === 1) center = roots[0];
    else {
      center = add(options.rootText || "脑图大纲", null);
      center.id = "md-root";
      roots.forEach(node => { node.parent = center.id; });
      nodes.splice(nodes.indexOf(center), 1);
      nodes.unshift(center);
    }
    const children = new Map(nodes.map(node => [node.id, []]));
    nodes.forEach(node => { if (node.parent) children.get(node.parent).push(node); });
    let leaf = 0;
    function arrange(node, depth, color) {
      node.x = 180 + depth * 300;
      node.color = color;
      const kids = children.get(node.id);
      if (!kids.length) node.y = 70 + leaf++ * 85;
      else {
        kids.forEach((child, index) => arrange(child, depth + 1, depth === 0 ? index % 4 : color));
        node.y = (kids[0].y + kids.at(-1).y) / 2;
      }
    }
    arrange(center, 0, 0);
    return { nodes };
  }

  function toMarkdownOutline(mindmap) {
    const nodes = mindmap && mindmap.nodes;
    if (!Array.isArray(nodes) || !nodes.length || nodes.length > 1000) throw new Error("脑图节点无效。");
    const roots = nodes.filter(node => node.parent === null);
    const ids = new Set(nodes.map(node => node.id));
    if (roots.length !== 1 || ids.size !== nodes.length || nodes.some(node => node.parent && !ids.has(node.parent))) throw new Error("脑图层级无效。");
    const children = new Map(nodes.map(node => [node.id, []]));
    nodes.forEach(node => { if (node.parent) children.get(node.parent).push(node); });
    const lines = [], visited = new Set();
    function visit(node, depth) {
      if (visited.has(node.id)) throw new Error("脑图层级存在循环。");
      visited.add(node.id);
      const protectedMath=protectMath(String(node.text));
      const text = protectedMath.restore(protectedMath.text.replace(/\s+/g, " ").trim().replace(/([\\`*_\[\]<>~])/g, "\\$1"));
      lines.push(depth === 0 ? "# " + text : "  ".repeat(depth - 1) + "- " + text);
      children.get(node.id).sort((a, b) => a.y - b.y).forEach(child => visit(child, depth + 1));
    }
    visit(roots[0], 0);
    if (visited.size !== nodes.length) throw new Error("脑图存在未连接的节点。");
    return lines.join("\n");
  }

  const api = { parseMarkdownOutline, toMarkdownOutline };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MindmapMarkdown = api;
})(globalThis);
