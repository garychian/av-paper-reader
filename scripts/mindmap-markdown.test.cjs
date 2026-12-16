const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMarkdownOutline, toMarkdownOutline } = require('../public/mindmap-markdown.js');

function tree(markdown, options) {
  const map = parseMarkdownOutline(markdown, options);
  assert.ok(map && Array.isArray(map.nodes));
  const nodes = map.nodes;
  assert.ok(nodes.length >= 1 && nodes.length <= 1000);
  const lookup = new Map(nodes.map(node => [node.id, node]));
  assert.equal(lookup.size, nodes.length, 'node IDs must be unique');
  const roots = nodes.filter(node => node.parent === null);
  assert.equal(roots.length, 1);
  for (const node of nodes) {
    assert.match(node.id, /^[a-zA-Z0-9-]{1,80}$/);
    assert.equal(typeof node.text, 'string');
    assert.ok(node.text.length <= 120);
    assert.ok(Number.isFinite(node.x) && Math.abs(node.x) <= 1000000);
    assert.ok(Number.isFinite(node.y) && Math.abs(node.y) <= 1000000);
    assert.ok(Number.isInteger(node.color) && node.color >= 0 && node.color <= 3);
    const visited = new Set();
    let current = node;
    while (current) {
      assert.ok(!visited.has(current.id), 'tree must not contain cycles');
      visited.add(current.id);
      if (current.parent === null) break;
      assert.ok(lookup.has(current.parent), 'every parent must exist');
      current = lookup.get(current.parent);
    }
  }
  const shape = node => ({ text: node.text, children: nodes.filter(child => child.parent === node.id).map(shape) });
  return { map, shape: shape(roots[0]) };
}
const n = (text, ...children) => ({ text, children });
const rejects = (markdown, options) => assert.throws(() => parseMarkdownOutline(markdown, options), /[\u3400-\u9fff]/);

test('headings and mixed nested lists retain their actual hierarchy', () => {
  assert.deepEqual(tree('# 论文\n## 方法\n- 感知\n  1. 图像\n  2. 雷达\n- 规划\n## 实验\n- [x] 已验证\n- [ ] 待验证').shape,
    n('论文', n('方法', n('感知', n('图像'), n('雷达')), n('规划')), n('实验', n('已验证'), n('待验证'))));
});

test('list dedent and tab indentation return to the right parents', () => {
  assert.deepEqual(tree('- 根\n\t- 一级\n\t\t- 二级\n\t- 同级\n        - 子项\n- 另一个根', { rootText: '主题' }).shape,
    n('主题', n('根', n('一级', n('二级')), n('同级', n('子项'))), n('另一个根')));
});

test('a single top-level node is the center; multiple roots receive a center', () => {
  assert.deepEqual(tree('- 单中心\n  - 内容', { rootText: '备用标题' }).shape, n('单中心', n('内容')));
  assert.deepEqual(tree('# 甲\n- 内容\n# 乙').shape, n('脑图大纲', n('甲', n('内容')), n('乙')));
  assert.deepEqual(tree('- 甲\n- 乙', { rootText: '自定义中心' }).shape, n('自定义中心', n('甲'), n('乙')));
});

test('plain first line and Setext headings can define the center', () => {
  assert.deepEqual(tree('论文阅读\n\n- 背景\n- 结论').shape, n('论文阅读', n('背景'), n('结论')));
  assert.deepEqual(tree('论文阅读\n========\n方法\n----\n- 步骤').shape, n('论文阅读', n('方法', n('步骤'))));
});

test('inline formatting and links yield readable node labels', () => {
  assert.deepEqual(tree('# **论文**\n- [方法](https://example.org/paper) 与 `代码`\n- ~~旧版~~ 和 *新版*\n- 字面量 \\*星号\\*').shape,
    n('论文', n('方法 与 代码'), n('旧版 和 新版'), n('字面量 *星号*')));
});

test('copied Markdown fences are accepted and ordinary code blocks are skipped', () => {
  assert.deepEqual(tree('```markdown\n# 中心\n- 方法\n```').shape, n('中心', n('方法')));
  assert.deepEqual(tree('# 中心\n```python\n# 不是节点\n- 不是节点\n```\n- 真正节点').shape, n('中心', n('真正节点')));
  assert.deepEqual(tree('# 中心\n~~~js\n- 不是节点\n~~~\n- 真正节点').shape, n('中心', n('真正节点')));
  rejects('```python\n# 代码\n```');
  rejects('   \n\n');
});

test('node limit includes a synthetic root and never silently truncates', () => {
  const many = count => Array.from({ length: count }, (_, i) => `- 节点${i}`).join('\n');
  assert.equal(tree(many(999)).map.nodes.length, 1000);
  rejects(many(1000));
  assert.equal(tree('# 中心\n- 一\n- 二', { maxNodes: 3 }).map.nodes.length, 3);
  rejects('# 中心\n- 一\n- 二', { maxNodes: 2 });
  rejects('# 中心\n' + many(1000), { maxNodes: 9999 });
});

test('overlong node labels fail without losing the trailing text', () => {
  assert.equal(tree('# ' + '字'.repeat(120)).shape.text.length, 120);
  rejects('# ' + '字'.repeat(121));
  rejects('# 中心\n- ' + '字'.repeat(121));
});

test('Markdown export can be imported without changing labels or hierarchy', () => {
  const source = tree('# 阅读\n- A & B\n  - 字面量 \\*星号\\*\n  - [链接](https://example.org)\n- `代码`\n  - 中文结论');
  const exported = toMarkdownOutline(source.map);
  assert.equal(typeof exported, 'string');
  assert.ok(exported.trim().length > 0);
  assert.deepEqual(tree(exported).shape, source.shape);
});

test('duplicate labels are distinct nodes and skipped heading levels stay connected', () => {
  const result = tree('# 根\n### 同名\n- 重复\n- 重复\n## 同名\n- 结束');
  assert.deepEqual(result.shape, n('根', n('同名', n('重复'), n('重复')), n('同名', n('结束'))));
});

test('GPT math delimiters, underscores and TeX commands survive Markdown round trips', () => {
  for (const formula of [String.raw`\(u_t(x_t)\)`, String.raw`\(x_i + y_j\)`, String.raw`\[\frac{a_b}{c_d}\]`, '$x_i + y_j$', '$$x_i+y_j$$']) {
    const source=tree('# 公式\n- 速度 '+formula+' 保持原样');
    assert.equal(source.map.nodes[1].text,'速度 '+formula+' 保持原样');
    assert.deepEqual(tree(toMarkdownOutline(source.map)).shape,source.shape);
  }
});
