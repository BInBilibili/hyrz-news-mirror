// 官网接口的公共部分：6 个标签页 + 列表查询 + 变化签名
// 被 build.mjs（全量构建）和 check.mjs（只查有没有变化）共用
export const BASE = 'https://apps.game.qq.com/wmp/v3.1/';

export const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://hyrz.qq.com/web202003/newsList.html',
};

export const TABS = [
  { file: 'index', text: '最新',   tagId: 18807,  pagesize: 10, layout: 'text',  tag: 'first' },
  { file: 'tab1',  text: '公告',   tagId: 18812,  pagesize: 9,  layout: 'text',  tag: 'fixed' },
  { file: 'tab2',  text: '攻略',   tagId: 18808,  pagesize: 10, layout: 'text',  tag: 'fixed' },
  { file: 'tab3',  text: '赛事',   tagId: 18813,  pagesize: 10, layout: 'text',  tag: 'match' },
  { file: 'tab4',  text: '视频',   tagId: 18806,  pagesize: 12, layout: 'video', tag: 'fixed' },
  { file: 'tab5',  text: '体验服', tagId: 138135, pagesize: 10, layout: 'text',  tag: 'fixed' },
];

export async function getJSON(url) {
  const res = await fetch(url, { headers: HEADERS });
  const json = JSON.parse((await res.text()).replace(/^\uFEFF/, ''));
  if (json.status === -2) return null;
  if (json.status !== 0) throw new Error(`API status=${json.status} ${url}`);
  return json.msg;
}

export async function list(tab) {
  const p1 = tab.layout === 'video' ? 'searchKeywordsList'
    : tab.tagId === 18813 ? 'searchKeywordsList' : 'searchNewsKeywordsList';
  const url = `${BASE}?p0=25&p1=${p1}&page=1&pagesize=${tab.pagesize}` +
    `&order=sIdxTime&r0=cors&r1=NewsObj&type=iTag&id=${tab.tagId}&source=web_ingame`;
  return (await getJSON(url)) || { result: [], totalpage: 0 };
}

// 只取「会改变页面」的字段：id、标题、发布时间；任何一条变了签名就变
export function signature(data) {
  return JSON.stringify(data.map((d) => (d.result || []).map((it) => [it.iNewsId ?? it.iVideoId, it.sTitle, it.sCreated])));
}
