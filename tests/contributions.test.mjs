import test from 'node:test';
import assert from 'node:assert/strict';
import {applyContributions} from '../js/data.mjs';

test('核准只替換指定欄位，保留其他來源並忽略不符的 Portal',()=>{
  const item = {id:'01',portal:'塔',question:'問題',sources:{question:['excel']}};
  const change = {portal:'塔',answer:{value:'001',agent:'Player'}};
  applyContributions([item],{'01':change});
  assert.equal(item.answer,'001');
  assert.deepEqual(item.sources,{question:['excel'],answer:['player']});
  assert.equal(item.credits.answer,'Player');
  applyContributions([item],{'01':{portal:'別處',question:{value:'修改'}}});
  assert.equal(item.question,'問題');
});
