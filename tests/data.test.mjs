import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeSteps, assignLocations, buildBanner } from '../js/data.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const json = file => JSON.parse(read('data/' + file + '.json'));
const entries = json('banners');
const [qing, cats, opera] = ['qing-ming-festival', 'feline-arcana', 'moonlit-opera-house'].map(id => entries.find(b => b.id === id));
const config = entry => ({ ...json(entry.id + '/info'), ...entry });
const list = entry => json(entry.id + '/missions');
const data = read('data.js');
const snapshot = {
  generatedAt: JSON.parse(data.match(/const generatedAt = (.*);/)[1]),
  missions: JSON.parse(data.match(/const missions = (.*);/)[1])
};

test('舊格式逐欄保留，來源順序不影響對應', () => {
  const banner = buildBanner({ ...config(qing), source: 'legacy' }, list(qing), {
    ...snapshot, missions: snapshot.missions.slice().reverse()
  });
  assert.equal(banner.missions.length, 1152);
  assert.equal(banner.generatedAt, snapshot.generatedAt);
  for (const [index, original] of snapshot.missions.entries()) {
    const actual = banner.missions[index];
    assert.equal(actual.id, String(original.pos).padStart(4, '0'));
    for (const key of Object.keys(original)) assert.equal(actual[key], original[key]);
  }
  for (const [status, count] of Object.entries(banner.counts)) {
    assert.equal(count, snapshot.missions.filter(m => m.status === status).length);
  }
});

test('審核中六張無編號、無指定遊玩順序、無健康資料', () => {
  const result = buildBanner(config(cats), list(cats));
  assert.equal(result.publication, 'review');
  assert.equal(result.unknown, 6);
  assert.equal(result.generatedAt, null);
  for (const m of result.missions) {
    assert.deepEqual([m.number, m.playOrder, m.status, m.total, m.missing], Array(5).fill(null));
    assert.equal(cats.hidden, true);
    assert.equal(m.picture, null);
  }
});

test('改名、改排列、消失及缺資料各自獨立', () => {
  const rows = list(cats);
  rows[0].name = '改名測試';
  [rows[0].displayOrder, rows[1].displayOrder] = [2, 1];
  const result = buildBanner(config(cats), rows, { missions: [{ id: rows[0].id, status: 'DEAD' }] });
  assert.equal(result.missions[0].name, '改名測試');
  assert.equal(result.missions[0].status, 'DEAD');
  assert.equal(result.missions[1].status, null);
  assert.equal(result.counts.DEAD, 1);
  assert.equal(result.unknown, 5);
  assert.throws(() => buildBanner(config(cats), rows, { missions: [{ id: 'unmapped' }] }), /未對應/);
  rows[1].id = rows[0].id;
  assert.throws(() => buildBanner(config(cats), rows), /重複/);
});

test('公開清單、長卷方向與歌劇院任務來源', () => {
  const published = entries.filter(b => !b.hidden);
  assert.deepEqual(published.map(b => b.id), [qing.id, opera.id, ...entries.filter(b => b.id.startsWith('bg-')).map(b => b.id)]);
  assert.equal(new Set(entries.map(b => b.id)).size, entries.length);
  for (const added of published.slice(2)) {
    assert.match(added.id, /^bg-[a-f0-9]{16}$/);
    const info = config(added);
    assert.equal(info.publication, 'published');
    assert.equal(info.source, 'health');
    assert.equal(new URL(info.cover).origin, 'https://api.bannergress.com');
    const imported = buildBanner(info, list(added), json(added.id + '/health'));
    const steps = json(added.id + '/steps');
    const guide = json(added.id + '/passphrases');
    assert.equal(typeof json(added.id + '/contributions'), 'object');
    assert.equal(new Set(imported.missions.map(m => m.guid)).size, added.count);
    const expected = [];
    for (const m of imported.missions) {
      assert.equal(new URL(m.picture).origin, 'https://lh3.googleusercontent.com');
      assert.ok(steps[m.id].length);
      steps[m.id].forEach((s, i) => {
        if (s.objective === 'enterPassphrase') expected.push([m.id, i + 1, s.portal]);
      });
    }
    assert.deepEqual(guide.map(q => [q.missionId, q.step, q.portal]), expected);
  }
  const scroll = list(qing).sort((a,b) => a.displayOrder - b.displayOrder);
  assert.deepEqual(scroll.map(m=>m.pos), snapshot.missions.map(m=>m.pos).reverse());
  const banner = buildBanner(config(opera), list(opera));
  assert.equal(banner.unknown, 18);
  assert.equal(new Set(banner.missions.map(m=>m.guid)).size, 18);
  for (const m of banner.missions) {
    assert.equal(m.displayOrder, 19 - m.playOrder);
    assert.equal(m.name, '月光下的歌劇院 (' + m.id + ' / 18)');
    assert.equal(new URL(m.picture).origin, 'https://lh3.googleusercontent.com');
  }
  assert.equal(new URL(banner.cover).origin, 'https://api.bannergress.com');
  assert.equal(config(qing).scroll.local, undefined);
  assert.ok(scroll.every(m => new URL(m.picture).origin === 'https://lh3.googleusercontent.com'));
});

test('每個任務的操作摘要、順序與問答點一致', () => {
  for (const entry of [qing, opera]) {
    const steps = json(entry.id + '/steps');
    const guide = json(entry.id + '/passphrases');
    const totals = {};
    const questions = [];
    for (const m of list(entry)) {
      steps[m.id].forEach(({ portal, objective }, index) => {
        totals[objective] = (totals[objective] || 0) + 1;
        if (objective === 'enterPassphrase') questions.push([m.id, index + 1, portal]);
      });
    }
    assert.deepEqual(questions, guide.map(q => [q.missionId, q.step, q.portal]));
    assert.deepEqual(totals, entry === qing ? {
      hack:5905, captureOrUpgrade:644, enterPassphrase:254, installMod:81,
      createLink:76, createField:13, viewWaypoint:5
    } : {hack:102, enterPassphrase:6});
    if (entry === qing) {
      assert.equal(steps['0423'].length, 11);
      assert.equal(steps['0003'][1].portal, '至聖先師孔子造像');
      assert.equal(steps['0003'][1].objective, 'enterPassphrase');
    }
  }
});

test('明確消失才略過，CSV 優先，問答仍對應原步驟', () => {
  const steps = json(opera.id + '/steps')['18'];
  assert.deepEqual(activeSteps(steps).map(s => s.originalStep), [1,2,4,5,6]);
  assert.deepEqual(activeSteps(steps, [steps[0].guid]).map(s => s.originalStep), [2,3,4,5,6]);
  assert.equal(activeSteps(steps, []).length, 6);
  assert.equal(activeSteps([{portal:null}]).length, 1);
});

test('維基地點區間涵蓋全部任務，邊界正確，個別設定優先', () => {
  const locations = json(qing.id + '/locations');
  const rows = list(qing);
  assert.equal(locations.ranges.length,120);
  assignLocations(rows,locations);
  assert.ok(rows.every(m=>m.location));
  assert.deepEqual([430,431,438,439,922,924,1152].map(n=>rows[n-1].location),
    ['台中・移動','台中・科博館','台中・科博館','台中・台中市政府','高雄・高鐵左營','高雄・高鐵左營','台北・國立故宮博物院']);
  const sample = [{id:'0431',number:431},{id:'unnumbered',number:null}];
  assignLocations(sample,{...locations,overrides:{'0431':{place:'個別設定'}}});
  assert.equal(sample[0].location,'個別設定');
  assert.equal(sample[1].location,undefined);
  assert.throws(()=>assignLocations([], {ranges:[locations.ranges[0],locations.ranges[0]]}),/重疊/);
});

test('題目、答案和提示可分別追溯', () => {
  const items = json(qing.id + '/passphrases');
  for (const item of items) {
    for (const key of ['question','answer','hint']) {
      if (item[key]) assert.ok(item.sources[key].length);
    }
  }
  const mixed = items.find(item=>item.id==='0695-5');
  assert.deepEqual(mixed.sources.question,['excel']);
  assert.deepEqual(mixed.sources.answer,['excel','wiki']);
});
