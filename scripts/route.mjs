#!/usr/bin/env node
// dsh-skill-router 路由脚本：零依赖，只用 Node 标准库，不联网、不调模型。
//
// 它做的事：扫描 DSH 技能目录（默认 $DSH_HOME/skills）里每个技能的 SKILL.md，
// 读出 name / description（以及可选的 keywords），在本地给“这句话该用哪个技能”打分。
// 可选的 routes.json 用来补关键词、写第一步、写“不要读谁”、加纯插件/纯工具路线。
//
// 用法：
//   node route.mjs route "任务描述" [--dir 技能目录] [--routes routes.json] [--json]
//   node route.mjs list   [--dir 技能目录] [--routes routes.json]
//   node route.mjs check  [--dir 技能目录] [--routes routes.json]
//   node route.mjs budget [--dir 技能目录]
//   node route.mjs selftest
//
// 退出码：0 正常；1 检查/自测有失败；2 用法错误。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const baseDir = path.resolve(here, '..');
export const SELF_NAME = 'dsh-skill-router';

// ---------- 参数 ----------
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir') out.dir = argv[++i];
    else if (a === '--routes') out.routes = argv[++i];
    else if (a === '--json') out.json = true;
    else out._.push(a);
  }
  return out;
}

export function defaultSkillsDir() {
  if (process.env.DSH_HOME) return path.join(process.env.DSH_HOME, 'skills');
  // 本技能通常就放在技能目录里：<skills>/dsh-skill-router/scripts/route.mjs
  const parent = path.resolve(baseDir, '..');
  if (fs.existsSync(path.join(baseDir, 'SKILL.md')) && path.basename(baseDir) === SELF_NAME) return parent;
  return path.join(os.homedir(), '.dsh', 'skills');
}

export function defaultRoutesFile() {
  // 优先用户自己的 routes.json（放在本技能根目录），没有就用 examples 里的示例只做演示时手动指定
  const user = path.join(baseDir, 'routes.json');
  return fs.existsSync(user) ? user : null;
}

// ---------- 读 SKILL.md ----------
export function parseFrontmatter(text) {
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---/.exec(t);
  const fm = {};
  if (!m) return fm;
  const lines = m[1].split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    if (val === '' || val === '|' || val === '>' || val === '>-' || val === '|-') {
      // 多行值或列表
      const buf = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
        i++;
        buf.push(lines[i].trim());
      }
      if (buf.length && buf.every(b => b.startsWith('- '))) fm[key] = buf.map(b => unq(b.slice(2)));
      else fm[key] = buf.join(' ');
      continue;
    }
    if (val.startsWith('[') && val.endsWith(']')) {
      fm[key] = val.slice(1, -1).split(',').map(s => unq(s.trim())).filter(Boolean);
    } else fm[key] = unq(val);
  }
  return fm;
}
function unq(s) { return s.replace(/^["']|["']$/g, ''); }

export function scanSkills(dir) {
  const out = [];
  if (!dir || !fs.existsSync(dir)) return out;
  for (const d of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, d, 'SKILL.md');
    if (!fs.existsSync(f)) continue;
    let text = '';
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const fm = parseFrontmatter(text);
    let kw = fm.keywords || (fm.metadata && fm.metadata.keywords) || [];
    if (typeof kw === 'string') kw = kw.split(/[,，、]/).map(s => s.trim()).filter(Boolean);
    out.push({
      folder: d,
      name: fm.name || d,
      description: fm.description || '',
      keywords: kw,
      file: f,
      size: fs.statSync(f).size,
    });
  }
  return out;
}

export function loadRoutes(file) {
  if (!file) return { routes: [], named_only: [], chat: {} };
  const j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  return { routes: j.routes || [], named_only: j.named_only || [], chat: j.chat || {}, threshold: j.threshold };
}

// ---------- 分词与打分 ----------
const STOP_BIGRAMS = new Set(('什么 怎么 这个 那个 一个 一下 帮我 给我 我的 你的 可以 需要 时候 使用 用于 用来 进行 以及 或者 还是 如果 就是 没有 不是 这样 然后 先用 每个 一些 所有 自己 我们 你们 他们 现在 今天 已经 能不 不能 一段 一条 一张 '
  + '技能 使用 适用 支持 当用 用户 场景 时用 触发 本技 本技能').split(/\s+/));
const STOP_WORDS = new Set('the and for with use when this that from into your you are can will skill skills user'.split(' '));

export function grams(text) {
  const t = String(text || '').toLowerCase();
  const set = new Set();
  // 英文/数字词
  for (const w of t.match(/[a-z0-9][a-z0-9_.+-]{2,}/g) || []) if (!STOP_WORDS.has(w)) set.add(w);
  // 中文连续段 → 二元组
  for (const seg of t.match(/[\u4e00-\u9fff]+/g) || []) {
    for (let i = 0; i + 1 < seg.length; i++) {
      const g = seg.slice(i, i + 2);
      if (!STOP_BIGRAMS.has(g)) set.add(g);
    }
  }
  return set;
}

// 把扫描结果和 routes.json 合成候选路线
export function buildCandidates(skills, cfg) {
  const byName = new Map();
  for (const s of skills) { byName.set(s.name, s); byName.set(s.folder, s); }
  const named = new Set(cfg.named_only || []);
  const cands = [];
  const covered = new Set();
  for (const r of cfg.routes || []) {
    const skill = r.skill ? byName.get(r.skill) : null;
    if (r.skill) covered.add(skill ? skill.folder : r.skill);
    cands.push({
      id: r.id || r.skill,
      name: r.name || (skill ? skill.name : r.id),
      skill: skill ? skill.name : (r.skill || null),
      file: skill ? skill.file : null,
      missing: !!(r.skill && !skill),
      load: r.load || (r.skill ? [`skill:${r.skill}`] : []),
      keywords: [...(r.keywords || []), ...(skill ? skill.keywords : [])],
      text: [r.name || '', skill ? skill.name + ' ' + skill.description : ''].join(' '),
      first_step: r.first_step || (skill ? `只读 ${skill.name} 的 SKILL.md，按它的步骤开工` : ''),
      skip: r.skip || [],
      notes: r.notes || '',
      source: 'routes.json',
    });
  }
  for (const s of skills) {
    if (covered.has(s.folder) || s.name === SELF_NAME || s.folder === SELF_NAME) continue;
    if (named.has(s.name) || named.has(s.folder)) continue;
    cands.push({
      id: s.folder, name: s.name, skill: s.name, file: s.file, missing: false,
      load: [`skill:${s.name}`], keywords: s.keywords,
      text: s.name.replace(/[-_]/g, ' ') + ' ' + s.description,
      first_step: `只读 ${s.name} 的 SKILL.md，按它的步骤开工`, skip: [], notes: '', source: 'scan',
    });
  }
  // 预计算 gram 和 IDF
  const df = new Map();
  for (const c of cands) {
    c.grams = grams(c.text);
    for (const g of c.grams) df.set(g, (df.get(g) || 0) + 1);
  }
  const N = Math.max(cands.length, 1);
  for (const c of cands) c.idf = g => Math.log(1 + N / (df.get(g) || N));
  return cands;
}

export function scoreCandidate(c, text) {
  const t = String(text).toLowerCase();
  let s = 0; const hits = [];
  // 1) 直接点名技能
  if (c.skill && t.includes(c.skill.toLowerCase())) { s += 10; hits.push(c.skill); }
  // 2) 关键词（routes.json 或 SKILL.md 的 keywords）
  for (const k of c.keywords || []) {
    if (k && t.includes(String(k).toLowerCase())) { s += String(k).length >= 3 ? 4 : 3; hits.push(k); }
  }
  // 3) description 二元组重合（IDF 加权）
  const q = grams(text);
  let g = 0; const gh = [];
  for (const x of q) if (c.grams.has(x)) { g += c.idf(x); gh.push(x); }
  if (gh.length >= 2) { s += g; hits.push(...gh.slice(0, 4)); }
  else if (gh.length === 1 && gh[0].length >= 4) { s += g; hits.push(gh[0]); } // 单个英文长词
  return { s: Math.round(s * 100) / 100, hits: [...new Set(hits)] };
}

export function route(text, cands, cfg = {}) {
  const chatKw = (cfg.chat && cfg.chat.keywords) || [];
  const threshold = cfg.threshold || 2.5;
  const scored = cands.map(c => ({ c, ...scoreCandidate(c, text) })).filter(x => x.s >= threshold);
  scored.sort((a, b) => b.s - a.s);
  const t = String(text);
  if (!scored.length || (chatKw.some(k => t.includes(k)) && scored[0].s < threshold * 2)) {
    return { primary: null, also: [], hits: [], score: 0 };
  }
  const top = scored[0];
  const also = scored.slice(1).filter(x => x.s * 2 >= top.s && x.c.skill !== top.c.skill).slice(0, 1).map(x => x.c);
  return { primary: top.c, also, hits: top.hits, score: top.s };
}

function fmt(c) {
  return [
    `路线：${c.id}（${c.name}）${c.missing ? '  ⚠ 技能目录里没找到这个技能' : ''}`,
    `  只加载：${c.load.length ? c.load.join('、') : '不加载任何技能'}`,
    c.file ? `  只读：${c.file}` : null,
    `  第一步：${c.first_step}`,
    c.skip.length ? `  不要读：${c.skip.join('、')}` : null,
    c.notes ? `  注意：${c.notes}` : null,
  ].filter(Boolean).join('\n');
}

// ---------- 子命令 ----------
const estTok = bytes => Math.round(bytes / 2.6); // 中文为主的粗估

function ctx(args) {
  const dir = args.dir || defaultSkillsDir();
  const routesFile = args.routes || defaultRoutesFile();
  const skills = scanSkills(dir);
  const cfg = loadRoutes(routesFile);
  return { dir, routesFile, skills, cfg, cands: buildCandidates(skills, cfg) };
}

function cmdRoute(args) {
  const text = args._.join(' ');
  if (!text) { console.error('用法：node route.mjs route "任务描述" [--dir 技能目录]'); return 2; }
  const { cands, cfg, dir } = ctx(args);
  const r = route(text, cands, cfg);
  if (args.json) {
    const pick = c => c && { id: c.id, skill: c.skill, file: c.file, first_step: c.first_step, skip: c.skip };
    console.log(JSON.stringify({ text, dir, primary: pick(r.primary), also: r.also.map(pick), hits: r.hits, score: r.score }, null, 2));
    return 0;
  }
  if (!r.primary) {
    console.log('路线：chat（闲聊 / 简单问答）\n  只加载：不加载任何技能\n  第一步：直接回答');
  } else {
    console.log(fmt(r.primary));
    console.log(`  命中：${r.hits.join('、')}（分数 ${r.score}）`);
    for (const a of r.also) console.log('\n可能还要（用完上一个再读）：\n' + fmt(a));
  }
  console.log('\n除上面列出的，其余技能不读、其余插件工具不调。');
  return 0;
}

function cmdList(args) {
  const { cands, cfg, dir, routesFile } = ctx(args);
  console.log(`技能目录：${dir}`);
  console.log(`路由配置：${routesFile || '（没有 routes.json，只用自动扫描）'}`);
  for (const c of cands) console.log(`  ${String(c.id).padEnd(40)} ${c.source === 'scan' ? '[扫描]' : '[配置]'}  → ${c.load.join('、') || '（不加载）'}`);
  if (cfg.named_only.length) console.log(`只在用户点名时用：${cfg.named_only.join('、')}`);
  return 0;
}

function cmdCheck(args) {
  const { cands, skills, dir, cfg } = ctx(args);
  let bad = 0;
  console.log(`技能目录：${dir}（${skills.length} 个技能）`);
  if (!fs.existsSync(dir)) { console.log('  目录不存在'); return 1; }
  for (const c of cands.filter(c => c.source === 'routes.json' && c.skill)) {
    if (c.missing) { console.log(`  缺  ${c.skill}（routes.json 点名了，但目录里没有）`); bad++; }
    else console.log(`  OK  ${c.skill}`);
  }
  for (const s of skills) {
    if (!s.description) console.log(`  提示 ${s.folder}：SKILL.md 没写 description，自动路由很难命中它`);
    else if (Buffer.byteLength(s.description) < 30) console.log(`  提示 ${s.folder}：description 太短，建议补关键词（keywords:）`);
  }
  const auto = cands.filter(c => c.source === 'scan').length;
  console.log(`自动扫描路线 ${auto} 条，配置路线 ${cands.length - auto} 条；只在点名时用 ${cfg.named_only.length} 个`);
  return bad ? 1 : 0;
}

function cmdBudget(args) {
  const { skills, dir } = ctx(args);
  let all = 0, desc = 0;
  console.log(`技能目录：${dir}`);
  const rows = skills.map(s => [s.folder, s.size, Buffer.byteLength(s.description)]).sort((a, b) => b[1] - a[1]);
  for (const [d, s, db] of rows) { all += s; desc += db; console.log(`  ${d.padEnd(48)} SKILL.md ${String(s).padStart(7)}B ≈${String(estTok(s)).padStart(6)} tok   description ${db}B`); }
  console.log(`合计 ${rows.length} 个技能：全部 SKILL.md ${all}B ≈${estTok(all)} tok；常驻目录只放 description，约 ${desc}B ≈${estTok(desc)} tok`);
  if (rows.length) console.log(`按路由每次只读一个，最多读进 ≈${estTok(rows[0][1])} tok（最大那个），比全读少 ≈${estTok(all - rows[0][1])} tok`);
  return 0;
}

export function cmdSelftest() {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
  // 结构
  const skillMd = fs.readFileSync(path.join(baseDir, 'SKILL.md'), 'utf8');
  const fm = parseFrontmatter(skillMd);
  ok(fm.name === SELF_NAME, 'SKILL.md 的 name 不是 ' + SELF_NAME);
  ok(fm.description && Buffer.byteLength(fm.description) < 420, 'description 缺失或太长');
  ok(fs.statSync(path.join(baseDir, 'SKILL.md')).size >= 10000, 'SKILL.md 不足 10K 字节');
  for (const f of ['01-how-routing-works.md', '02-routes-json.md', '03-writing-descriptions.md', '04-context-hygiene.md', '05-plugins-and-commands.md', '06-examples.md', '07-maintenance.md', '08-troubleshooting.md'])
    ok(fs.existsSync(path.join(baseDir, 'references', f)), '缺 references/' + f);
  ok(fs.existsSync(path.join(baseDir, 'LICENSE')), '缺 LICENSE');
  ok(fs.existsSync(path.join(baseDir, 'README.md')), '缺 README.md');
  // frontmatter 解析
  const p = parseFrontmatter('---\nname: a\ndescription: "b c"\nkeywords: [x, y]\nmetadata:\n  version: 1\n---\n');
  ok(p.name === 'a' && p.description === 'b c' && p.keywords.length === 2, 'frontmatter 解析（行内列表）');
  const p2 = parseFrontmatter('---\nname: a\nkeywords:\n  - 甲\n  - 乙\n---\n');
  ok(Array.isArray(p2.keywords) && p2.keywords[1] === '乙', 'frontmatter 解析（多行列表）');
  ok(parseFrontmatter('\uFEFF---\r\nname: w\r\n---\r\n').name === 'w', 'frontmatter 解析（BOM + CRLF）');
  ok(grams('写打斗').has('打斗') && !grams('什么').has('什么'), 'grams 二元组/停用词');
  // 示例技能目录 + 示例 routes.json
  const exDir = path.join(baseDir, 'tests', 'fixtures', 'skills');
  const skills = scanSkills(exDir);
  ok(skills.length >= 6, `示例技能目录应有 ≥6 个技能，实际 ${skills.length}`);
  ok(skills.some(s => s.name === 'secret-tool'), '示例 named_only 技能存在');
  const cases = JSON.parse(fs.readFileSync(path.join(baseDir, 'tests', 'cases.json'), 'utf8'));
  for (const mode of ['scan', 'routes']) {
    const cfg = mode === 'routes' ? loadRoutes(path.join(baseDir, 'examples', 'routes.example.json')) : loadRoutes(null);
    const cands = buildCandidates(skills, cfg);
    if (mode === 'routes') ok(!cands.some(c => c.skill === 'secret-tool'), 'named_only 技能不应进自动路由');
    ok(!cands.some(c => c.skill === SELF_NAME), '本技能自己不应进路由');
    for (const c of cases[mode]) {
      const r = route(c.text, cands, cfg);
      const got = r.primary ? r.primary.id : 'chat';
      ok(got === c.expect, `[${mode}]「${c.text}」应走 ${c.expect}，实际 ${got}`);
      if (c.also) ok(r.also.some(a => a.id === c.also), `[${mode}]「${c.text}」应附带 ${c.also}`);
    }
  }
  // routes.json 点名但不存在的技能
  const cfgBad = { routes: [{ id: 'ghost', skill: 'no-such-skill', keywords: ['幽灵'] }], named_only: [] };
  const cb = buildCandidates(skills, cfgBad);
  ok(cb.find(c => c.id === 'ghost').missing === true, '不存在的技能应标记 missing');
  // 空目录
  ok(scanSkills(path.join(baseDir, 'no-such-dir')).length === 0, '不存在的目录返回空');
  ok(route('你好', buildCandidates([], loadRoutes(null))).primary === null, '没有技能时走 chat');
  console.log(`selftest: ${pass} pass, ${fail} fail`);
  return fail ? 1 : 0;
}

// ---------- 入口 ----------
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  let code = 0;
  if (cmd === 'route') code = cmdRoute(args);
  else if (cmd === 'list') code = cmdList(args);
  else if (cmd === 'check') code = cmdCheck(args);
  else if (cmd === 'budget') code = cmdBudget(args);
  else if (cmd === 'selftest') code = cmdSelftest();
  else {
    console.log('dsh-skill-router 路由脚本\n  node route.mjs route "任务描述" [--dir 技能目录] [--routes routes.json] [--json]\n  node route.mjs list   [--dir 技能目录]\n  node route.mjs check  [--dir 技能目录]\n  node route.mjs budget [--dir 技能目录]\n  node route.mjs selftest');
    code = cmd ? 2 : 0;
  }
  process.exit(code);
}
