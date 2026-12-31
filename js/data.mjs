// 資料層不重算健康狀態。舊格式的 pos 是固定槽位，不是拼圖順序。
const statuses = ['OK', 'AT_RISK', 'CRITICAL', 'DEAD'];
const unique = (items, key) => {
  const values = items.map(row => row[key]);
  if (values.some(value => value == null || value === '') ||
      new Set(values).size !== values.length) throw Error('重複或缺少 ' + key);
};

export function buildBanner(info, rows, snapshot) {
  unique(rows, 'id');
  unique(rows, 'displayOrder');
  if (rows.length !== info.count || rows.some(row =>
    !/^[a-z0-9-]+$/.test(row.id) || !Number.isInteger(row.displayOrder) ||
    row.displayOrder < 1 || row.displayOrder > rows.length)) {
    throw Error('任務清單或排列錯誤 ' + info.id);
  }
  const legacy = info.source === 'legacy';
  const key = legacy ? 'pos' : 'id';
  if (legacy) unique(rows, key);
  const records = snapshot?.missions ?? [];
  unique(records, key);
  const byKey = new Map(records.map(record => [record[key], record]));
  const counts = Object.fromEntries(statuses.map(s => [s, 0]));
  let unknown = 0;
  const missions = rows.map(row => {
    const record = byKey.get(row[key]);
    byKey.delete(row[key]);
    const name = legacy ? record?.name ?? row.name : row.name;
    if (typeof name !== 'string' || !name.trim()) throw Error('缺少原名 ' + row.id);
    const status = record?.status ?? null;
    if (status === null) unknown++;
    else if (statuses.includes(status)) counts[status]++;
    else throw Error('未知狀態 ' + status);
    return {
      ...row, name, missingGuids: record?.missingGuids, picture: record?.picture ?? row.picture ?? null,
      number: row.number ?? null, playOrder: row.playOrder ?? null,
      status, missing: status === null ? null : record.missing ?? null,
      total: status === null ? null : record.total ?? null
    };
  });
  if (byKey.size) throw Error('存在未對應的任務 ' + info.id);
  return { ...info, missions, counts, unknown, generatedAt: snapshot?.generatedAt ?? null };
}

async function read(path) {
  const response = await fetch(new URL('../data/' + path, import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw Error(path + ' HTTP ' + response.status);
  return response.json();
}

export async function catalog() {
  const banners = await read('banners.json');
  unique(banners, 'id');
  if (banners.some(b => !/^[a-z0-9-]+$/.test(b.id))) throw Error('作品 ID 格式錯誤');
  return banners.filter(entry => !entry.hidden);
}

let legacyRequest;
function legacyData() {
  if (typeof missions !== 'undefined') return Promise.resolve({ missions, generatedAt });
  return legacyRequest ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../data.js', import.meta.url);
    script.onload = () => {
      if (typeof missions === 'undefined' || typeof generatedAt === 'undefined') {
        reject(Error('舊資料格式錯誤'));
      } else resolve({ missions, generatedAt });
    };
    script.onerror = () => reject(Error('無法載入 data.js'));
    document.head.append(script);
  });
}

// 保留原始步驟序號供問答對應；畫面只顯示可用步驟。
export function activeSteps(steps, missingGuids) {
  const missing = Array.isArray(missingGuids) ? new Set(missingGuids) : null;
  return steps.map((step, i) => ({ ...step, originalStep: i + 1 }))
    .filter(step => missing ? !missing.has(step.guid) : !step.unavailable);
}

export function assignLocations(missions, { ranges, overrides = {} }) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let previous = 0;
  for (const range of sorted) {
    if (!Number.isInteger(range.start) || !Number.isInteger(range.end) ||
        range.start <= previous || range.end < range.start) {
      throw Error('地點區間重疊或格式錯誤');
    }
    previous = range.end;
  }
  for (const mission of missions) {
    const place = Object.hasOwn(overrides, mission.id) ? overrides[mission.id]
      : sorted.find(r => mission.number >= r.start && mission.number <= r.end);
    if (place) mission.location = [...new Set([place.area, place.place].filter(Boolean))].join('・');
  }
}

export function applyContributions(guide, contributions) {
  for (const item of guide) {
    const changes = contributions[item.id];
    if (!changes || changes.portal !== item.portal) continue;
    for (const key of ['question','answer','hint']) {
      const change = changes[key];
      if (!change?.value?.trim()) continue;
      item[key] = change.value;
      (item.sources ??= {})[key] = ['player'];
      if (change.agent) (item.credits ??= {})[key] = change.agent;
    }
  }
}

export async function loadBanner(id) {
  const entry = (await catalog()).find(b => b.id === id);
  if (!entry) throw Error('找不到作品 ' + id);
  const [info, rows] = await Promise.all(['info', 'missions'].map(
    file => read(id + '/' + file + '.json')
  ));
  const snapshot = info.source === 'legacy' ? await legacyData()
    : info.source === 'health' ? await read(id + '/health.json') : null;
  const banner = buildBanner({ ...info, ...entry }, rows, snapshot);
  const [guide, steps, locations] = await Promise.all([
    info.passphrases ? read(id + '/passphrases.json') : [],
    info.steps ? read(id + '/steps.json') : null,
    info.locations ? read(id + '/locations.json') : null
  ]);
  if (locations) {
    assignLocations(banner.missions,locations);
    banner.locationSource = locations.source;
  }
  if (info.passphrases) {
    const [form, changes] = await Promise.all([
      read('feedback.json'), read(id + '/contributions.json')
    ]);
    banner.feedbackForm ??= form;
    applyContributions(guide, changes);
  }
  if (steps) {
    for (const m of banner.missions) {
      if (!Array.isArray(steps[m.id])) throw Error('未對應任務步驟 ' + m.id);
      m.steps = activeSteps(steps[m.id], m.missingGuids);
    }
  }
  unique(guide, 'id');
  const missionsById = new Map(banner.missions.map(m => [m.id, m]));
  banner.guide = guide.filter(item => {
    const mission = missionsById.get(item.missionId);
    if (!mission || !/^[a-z0-9-]+$/.test(item.id)) throw Error('問答對應錯誤 ' + item.id);
    if (mission.steps) {
      const index = mission.steps.findIndex(s => s.originalStep === item.step);
      if (index < 0) return false;
      item.displayStep = index + 1;
    }
    (mission.questions ??= []).push(item);
    return true;
  });
  return banner;
}
