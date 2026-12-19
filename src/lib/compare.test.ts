import test from "node:test";
import assert from "node:assert/strict";
import {compareRows, guides, dimensions} from "./compare";
import {getPaper} from "./papers";

test("example papers have six sourced rows",()=>{
  for(const id of Object.keys(guides)){
    const rows=compareRows(getPaper(id)!);
    assert.equal(rows.length,dimensions.length);
    assert.ok(rows.every(c=>c?.text && c.page));
  }
});
test("missing material stays empty and PDF evidence keeps page numbers",()=>{
  const p={...getPaper("p0")!,abstract:"",abstract_zh:"",key_idea_zh:"",summary_zh:""};
  assert.ok(compareRows(p).every(row=>row===null));
  const rows=compareRows(p,["This leads to a loss of visual information.","We optimize a weighted loss function."]);
  assert.equal(rows[2]?.page,2);
  assert.equal(rows[5],null);
});
