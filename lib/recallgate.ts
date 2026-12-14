export type Verdict = 'PASS' | 'HOLD' | 'UNKNOWN';

export type Strategy =
  | 'mixed'
  | 'newest'
  | 'route_version'
  | 'route_version_class'
  | 'expanded';

export const STRATEGIES: readonly Strategy[] = [
  'mixed',
  'newest',
  'route_version',
  'route_version_class',
  'expanded',
] as const;

export const STRATEGY_LABELS: Record<Strategy, string> = {
  mixed: 'Mixed index',
  newest: 'Keep newest only',
  route_version: 'Route by version',
  route_version_class: 'Route by version and class',
  expanded: 'Add worker-specific terms (tuned preset)',
};

export const VERDICT_EXIT_CODES: Record<Verdict, number> = {
  PASS: 0,
  HOLD: 1,
  UNKNOWN: 2,
};

const VERDICT_PRIORITY: Record<Verdict, number> = {
  PASS: 0,
  UNKNOWN: 1,
  HOLD: 2,
};

export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
export const MIN_SUITE_CASES = 1;
export const MAX_SUITE_CASES = 100;
export const MIN_TOP_K = 1;
export const MAX_TOP_K = 10;
export const TOKENIZER_NAME = 'alnum_underscore_v1';
export const CHUNKING_NAME = 'markdown_paragraph_v1';
export const REPORT_SCHEMA_VERSION = '1.0.0';

export interface Passage {
  id: string;
  version: string;
  text: string;
  heading: string;
  line: number;
  sourcePath: string;
  sectionClass: string;
}

export interface TestCase {
  id: string;
  question: string;
  targetVersion: string;
  requiredText: string;
  forbiddenVersions: string[];
  targetClass?: string;
}

export interface RankedPassage {
  rank: number;
  score: number;
  passage: Passage;
}

export interface CaseResult {
  caseId: string;
  verdict: Verdict;
  reason: string;
  requiredFound: boolean;
  forbiddenFound: string[];
  rankedPassages: RankedPassage[];
  incomplete: boolean;
}

export interface Report {
  schemaVersion: string;
  verdict: Verdict;
  exitCode: number;
  strategy: Strategy;
  topK: number;
  tokenizer: string;
  chunking: string;
  corpusHashes: Record<string, string>;
  suiteHash: string;
  counts: {
    total: number;
    pass: number;
    hold: number;
    unknown: number;
    incomplete: number;
  };
  results: CaseResult[];
}

export interface ComparisonResult {
  suiteHash: string;
  baselineVerdict: Verdict;
  candidateVerdict: Verdict;
  baselineStrategy: Strategy;
  candidateStrategy: Strategy;
  configChanges: string[];
  regressions: string[];
  repairs: string[];
  continuingFailures: string[];
  unknowns: string[];
  stablePasses: string[];
}

export class ValidationError extends Error {
  caseId: string | null;
  field: string;

  constructor(caseId: string | null, field: string, message: string) {
    const prefix = caseId ? `Case '${caseId}' field '${field}'` : `Field '${field}'`;
    super(`${prefix}: ${message}`);
    this.name = 'ValidationError';
    this.caseId = caseId;
    this.field = field;
  }
}

/** Pure-JS synchronous SHA-256 for browser + Node parity without async crypto. */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, v => v.toString(16).padStart(8, '0')).join('');
}

export function canonicalSuiteHash(cases: TestCase[]): string {
  const payload = cases.map(c => ({
    forbiddenVersions: [...c.forbiddenVersions],
    id: c.id,
    question: c.question,
    requiredText: c.requiredText,
    targetClass: c.targetClass || '',
    targetVersion: c.targetVersion,
  }));
  return sha256Hex(JSON.stringify(payload));
}

export function validateTopK(topK: number): number {
  if (!Number.isInteger(topK) || topK < MIN_TOP_K || topK > MAX_TOP_K) {
    throw new ValidationError(null, 'topK', `must be an integer between ${MIN_TOP_K} and ${MAX_TOP_K}`);
  }
  return topK;
}

export function validateDocumentText(version: string, text: string): void {
  if (typeof version !== 'string' || !version.trim()) {
    throw new ValidationError(null, 'version', 'release label must be a non-empty string');
  }
  if (typeof text !== 'string') {
    throw new ValidationError(null, 'document', 'document content must be a UTF-8 string');
  }
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_DOCUMENT_BYTES) {
    throw new ValidationError(null, 'document', `version '${version}' exceeds 2 MB limit (${bytes} bytes)`);
  }
}

export function chunkDocument(version: string, text: string, sourcePath = ''): Passage[] {
  validateDocumentText(version, text);
  const lines = text.split(/\r?\n/);
  const passages: Passage[] = [];
  let currentHeading = '';
  let buf: string[] = [];
  let bufStartLine = 1;
  let idx = 0;

  const flush = () => {
    const body = buf.join('\n').trim();
    if (body) {
      idx += 1;
      passages.push({
        id: `${version}-p${idx}`,
        version: version.trim(),
        text: body,
        heading: currentHeading,
        line: bufStartLine,
        sourcePath,
        sectionClass: currentHeading,
      });
    }
    buf = [];
  };

  lines.forEach((rawLine, index) => {
    const lineNo = index + 1;
    const stripped = rawLine.trim();
    if (stripped.startsWith('#')) {
      flush();
      currentHeading = stripped.replace(/^#+\s*/, '').trim();
      bufStartLine = lineNo;
      return;
    }
    if (!stripped) {
      flush();
      bufStartLine = lineNo + 1;
      return;
    }
    if (buf.length === 0) bufStartLine = lineNo;
    buf.push(rawLine);
  });

  flush();
  return passages;
}

export function parseSuite(raw: unknown): TestCase[] {
  if (!Array.isArray(raw)) {
    throw new ValidationError(null, 'suite', 'suite must be a JSON array of cases');
  }
  if (raw.length < MIN_SUITE_CASES || raw.length > MAX_SUITE_CASES) {
    throw new ValidationError(
      null,
      'suite',
      `suite must contain between ${MIN_SUITE_CASES} and ${MAX_SUITE_CASES} cases, got ${raw.length}`,
    );
  }

  const seen = new Set<string>();
  const cases: TestCase[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ValidationError(null, 'case', 'each case must be a JSON object');
    }
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id) throw new ValidationError(null, 'id', 'case id must be a non-empty string');
    if (seen.has(id)) throw new ValidationError(id, 'id', 'duplicate case id');
    seen.add(id);

    const question = typeof obj.question === 'string' ? obj.question.trim() : '';
    if (!question) throw new ValidationError(id, 'question', 'question must be a non-empty string');

    const targetVersion = typeof obj.targetVersion === 'string' ? obj.targetVersion.trim() : '';
    if (!targetVersion) {
      throw new ValidationError(id, 'targetVersion', 'targetVersion must be a non-empty string');
    }

    const requiredText = typeof obj.requiredText === 'string' ? obj.requiredText : '';
    if (!requiredText.trim()) {
      throw new ValidationError(id, 'requiredText', 'requiredText must be a non-empty string');
    }

    const rawForbidden = obj.forbiddenVersions ?? [];
    if (!Array.isArray(rawForbidden) || rawForbidden.some(v => typeof v !== 'string' || !v.trim())) {
      throw new ValidationError(
        id,
        'forbiddenVersions',
        'forbiddenVersions must be an array of non-empty strings',
      );
    }
    const forbiddenVersions = rawForbidden.map(v => String(v).trim());
    if (forbiddenVersions.includes(targetVersion)) {
      throw new ValidationError(
        id,
        'forbiddenVersions',
        `targetVersion '${targetVersion}' cannot also be in forbiddenVersions`,
      );
    }

    const targetClass = typeof obj.targetClass === 'string' ? obj.targetClass.trim() : '';
    cases.push({ id, question, targetVersion, requiredText, forbiddenVersions, targetClass });
  }

  return cases;
}

export function normalizeVersionLabel(
  version: string,
  aliases: Record<string, string> = {},
): string {
  const trimmed = version.trim();
  return aliases[trimmed] ?? trimmed;
}

export function validateSuiteAgainstCorpus(
  cases: TestCase[],
  passages: Passage[],
  supportedVersions?: string[],
): void {
  const byVersion = new Map<string, Passage[]>();
  for (const p of passages) {
    if (!p.version || !p.version.trim()) {
      throw new ValidationError(null, 'version', `passage '${p.id}' has empty or ambiguous version metadata`);
    }
    const list = byVersion.get(p.version) ?? [];
    list.push(p);
    byVersion.set(p.version, list);
  }

  const allowed = supportedVersions ? new Set(supportedVersions.map(v => v.trim()).filter(Boolean)) : null;

  for (const c of cases) {
    if (allowed && !allowed.has(c.targetVersion)) {
      throw new ValidationError(
        c.id,
        'targetVersion',
        `target version '${c.targetVersion}' is not in confirmed supported versions (${Array.from(allowed).join(', ')})`,
      );
    }
    const pool = byVersion.get(c.targetVersion);
    if (!pool || pool.length === 0) {
      const available = Array.from(byVersion.keys()).join(', ') || 'none';
      throw new ValidationError(
        c.id,
        'targetVersion',
        `target version '${c.targetVersion}' is not present in the corpus (available: ${available})`,
      );
    }
    const needle = c.requiredText.toLowerCase();
    const found = pool.some(p => p.text.toLowerCase().includes(needle));
    if (!found) {
      throw new ValidationError(
        c.id,
        'requiredText',
        `requiredText '${c.requiredText}' does not appear in version '${c.targetVersion}' source`,
      );
    }
  }
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9_]+/g) ?? [];
}

function versionSortKey(version: string): Array<number | string> {
  return version
    .split(/([0-9]+)/)
    .filter(Boolean)
    .map(part => (/^\d+$/.test(part) ? Number(part) : part));
}

function compareVersionKeys(a: string, b: string): number {
  const ka = versionSortKey(a);
  const kb = versionSortKey(b);
  const len = Math.max(ka.length, kb.length);
  for (let i = 0; i < len; i++) {
    const va = ka[i];
    const vb = kb[i];
    if (va === undefined) return -1;
    if (vb === undefined) return 1;
    if (va === vb) continue;
    if (typeof va === 'number' && typeof vb === 'number') return va - vb;
    return String(va).localeCompare(String(vb));
  }
  return 0;
}

export function bm25Search(passages: Passage[], query: string, topK = 3, k1 = 1.5, b = 0.75): RankedPassage[] {
  if (passages.length === 0 || topK <= 0) return [];
  const qTerms = tokenize(query);
  if (qTerms.length === 0) return [];

  const docTfs: Array<Map<string, number>> = [];
  const docLens: number[] = [];
  const df = new Map<string, number>();

  for (const p of passages) {
    const toks = tokenize(`${p.heading} ${p.text}`);
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    docTfs.push(tf);
    docLens.push(toks.length);
    for (const term of tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  }

  const nDocs = passages.length;
  const avgdl = docLens.reduce((acc, n) => acc + n, 0) / nDocs || 1;
  const scored: Array<{ score: number; idx: number; passage: Passage }> = [];

  for (let i = 0; i < nDocs; i++) {
    const dl = docLens[i];
    if (dl === 0) continue;
    const tf = docTfs[i];
    let score = 0;
    for (const term of qTerms) {
      const freq = tf.get(term) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(term) ?? 0;
      const idf = Math.log(1 + (nDocs - docFreq + 0.5) / (docFreq + 0.5));
      const denom = freq + k1 * (1 - b + b * (dl / avgdl));
      score += idf * ((freq * (k1 + 1)) / denom);
    }
    if (score > 0) scored.push({ score, idx: i, passage: passages[i] });
  }

  scored.sort((a, c) => (c.score !== a.score ? c.score - a.score : a.idx - c.idx));
  return scored.slice(0, topK).map((entry, idx) => ({
    rank: idx + 1,
    score: Number(entry.score.toFixed(6)),
    passage: entry.passage,
  }));
}

export function retrieveForCase(
  passages: Passage[],
  testCase: TestCase,
  options: {
    strategy?: Strategy;
    topK?: number;
    allowTunedPreset?: boolean;
    expansionTerms?: Record<string, string>;
  } = {},
): RankedPassage[] {
  const strategy = options.strategy ?? 'route_version';
  const topK = options.topK ?? 3;
  const allowTunedPreset = options.allowTunedPreset ?? false;

  if (strategy === 'expanded' && !allowTunedPreset) {
    throw new ValidationError(
      testCase.id,
      'strategy',
      "tuned 'expanded' preset is disabled by default for imported material",
    );
  }

  let pool: Passage[];
  if (strategy === 'mixed') {
    pool = passages;
  } else if (strategy === 'newest') {
    const versions = Array.from(new Set(passages.map(p => p.version))).sort(compareVersionKeys);
    const newest = versions[versions.length - 1];
    pool = newest ? passages.filter(p => p.version === newest) : [];
  } else if (strategy === 'route_version') {
    pool = passages.filter(p => p.version === testCase.targetVersion);
  } else {
    const versioned = passages.filter(p => p.version === testCase.targetVersion);
    if (testCase.targetClass) {
      const cls = testCase.targetClass.toLowerCase();
      const classed = versioned.filter(
        p => p.sectionClass.toLowerCase() === cls || p.heading.toLowerCase().includes(cls),
      );
      pool = classed.length > 0 ? classed : versioned;
    } else {
      pool = versioned;
    }
  }

  let query = testCase.question;
  if (strategy === 'expanded' && options.expansionTerms?.[testCase.id]) {
    query = `${query} ${options.expansionTerms[testCase.id]}`;
  }

  return bm25Search(pool, query, topK);
}

export function evaluateObservations(
  testCase: TestCase,
  ranked: RankedPassage[] | null,
): CaseResult {
  if (ranked === null) {
    return {
      caseId: testCase.id,
      verdict: 'UNKNOWN',
      reason: 'retrieval result unavailable or incomplete',
      requiredFound: false,
      forbiddenFound: [],
      rankedPassages: [],
      incomplete: true,
    };
  }

  if (ranked.some(r => !r.passage.version || !r.passage.version.trim())) {
    return {
      caseId: testCase.id,
      verdict: 'UNKNOWN',
      reason: 'ambiguous or missing version metadata in ranked results',
      requiredFound: false,
      forbiddenFound: [],
      rankedPassages: ranked,
      incomplete: true,
    };
  }

  const forbiddenSet = new Set(testCase.forbiddenVersions);
  const forbiddenFound = Array.from(
    new Set(ranked.map(r => r.passage.version).filter(v => forbiddenSet.has(v))),
  );
  const needle = testCase.requiredText.toLowerCase();
  const requiredFound = ranked.some(
    r => r.passage.version === testCase.targetVersion && r.passage.text.toLowerCase().includes(needle),
  );

  if (forbiddenFound.length > 0 && !requiredFound) {
    return {
      caseId: testCase.id,
      verdict: 'HOLD',
      reason: `forbidden version(s) ${forbiddenFound.join(', ')} present and required evidence missing`,
      requiredFound: false,
      forbiddenFound,
      rankedPassages: ranked,
      incomplete: false,
    };
  }
  if (forbiddenFound.length > 0) {
    return {
      caseId: testCase.id,
      verdict: 'HOLD',
      reason: `forbidden version(s) ${forbiddenFound.join(', ')} appeared in top results`,
      requiredFound,
      forbiddenFound,
      rankedPassages: ranked,
      incomplete: false,
    };
  }
  if (!requiredFound) {
    return {
      caseId: testCase.id,
      verdict: 'HOLD',
      reason:
        ranked.length === 0
          ? 'completed search returned empty results while evidence is required'
          : `required evidence '${testCase.requiredText}' not found in top ${ranked.length} for ${testCase.targetVersion}`,
      requiredFound: false,
      forbiddenFound: [],
      rankedPassages: ranked,
      incomplete: false,
    };
  }

  return {
    caseId: testCase.id,
    verdict: 'PASS',
    reason: `required evidence observed for ${testCase.targetVersion} with no forbidden versions`,
    requiredFound: true,
    forbiddenFound: [],
    rankedPassages: ranked,
    incomplete: false,
  };
}

function combineVerdicts(verdicts: Verdict[]): Verdict {
  if (verdicts.length === 0) return 'UNKNOWN';
  return verdicts.reduce((best, cur) =>
    VERDICT_PRIORITY[cur] > VERDICT_PRIORITY[best] ? cur : best,
  );
}

export function computeCorpusHashes(passages: Passage[]): Record<string, string> {
  const byVersion = new Map<string, string[]>();
  for (const p of passages) {
    const list = byVersion.get(p.version) ?? [];
    list.push(`${p.id}:${p.line}:${p.heading}:${p.text}`);
    byVersion.set(p.version, list);
  }
  const out: Record<string, string> = {};
  for (const ver of Array.from(byVersion.keys()).sort()) {
    out[ver] = sha256Hex((byVersion.get(ver) ?? []).join('\n'));
  }
  return out;
}

export function evaluateSuite(
  cases: TestCase[],
  passages: Passage[],
  options: {
    strategy?: Strategy;
    topK?: number;
    allowTunedPreset?: boolean;
    expansionTerms?: Record<string, string>;
    corpusHashes?: Record<string, string>;
    supportedVersions?: string[];
    versionAliases?: Record<string, string>;
    retriever?: (testCase: TestCase, topK: number) => RankedPassage[] | null;
  } = {},
): Report {
  const strategy = options.strategy ?? 'route_version';
  const topK = validateTopK(options.topK ?? 3);
  const aliases = options.versionAliases ?? {};
  const normalizedPassages =
    Object.keys(aliases).length > 0
      ? passages.map(p => ({ ...p, version: normalizeVersionLabel(p.version, aliases) }))
      : passages;

  if (!options.retriever) {
    validateSuiteAgainstCorpus(cases, normalizedPassages, options.supportedVersions);
  }

  const results = cases.map(c => {
    const ranked = options.retriever
      ? options.retriever(c, topK)
      : retrieveForCase(normalizedPassages, c, {
          strategy,
          topK,
          allowTunedPreset: options.allowTunedPreset,
          expansionTerms: options.expansionTerms,
        });
    return evaluateObservations(c, ranked);
  });

  const verdict = combineVerdicts(results.map(r => r.verdict));
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    verdict,
    exitCode: VERDICT_EXIT_CODES[verdict],
    strategy,
    topK,
    tokenizer: TOKENIZER_NAME,
    chunking: CHUNKING_NAME,
    corpusHashes: options.corpusHashes ?? computeCorpusHashes(normalizedPassages),
    suiteHash: canonicalSuiteHash(cases),
    counts: {
      total: results.length,
      pass: results.filter(r => r.verdict === 'PASS').length,
      hold: results.filter(r => r.verdict === 'HOLD').length,
      unknown: results.filter(r => r.verdict === 'UNKNOWN').length,
      incomplete: results.filter(r => r.incomplete).length,
    },
    results,
  };
}

export function validateReportBundle(raw: unknown): Report {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError(null, 'report', 'report bundle must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== REPORT_SCHEMA_VERSION) {
    throw new ValidationError(
      null,
      'schemaVersion',
      `unsupported schemaVersion '${String(obj.schemaVersion ?? '')}' (expected '${REPORT_SCHEMA_VERSION}')`,
    );
  }
  if (!['PASS', 'HOLD', 'UNKNOWN'].includes(String(obj.verdict))) {
    throw new ValidationError(null, 'verdict', 'verdict must be PASS, HOLD, or UNKNOWN');
  }
  if (!STRATEGIES.includes(obj.strategy as Strategy)) {
    throw new ValidationError(null, 'strategy', `unknown strategy '${String(obj.strategy ?? '')}'`);
  }
  validateTopK(Number(obj.topK));
  if (typeof obj.suiteHash !== 'string' || !obj.suiteHash.trim()) {
    throw new ValidationError(null, 'suiteHash', 'missing suiteHash');
  }
  if (!obj.corpusHashes || typeof obj.corpusHashes !== 'object' || Array.isArray(obj.corpusHashes)) {
    throw new ValidationError(null, 'corpusHashes', 'missing corpusHashes map');
  }
  if (!Array.isArray(obj.results)) {
    throw new ValidationError(null, 'results', 'results must be an array');
  }
  return obj as unknown as Report;
}

export function compareReports(baseline: Report, candidate: Report): ComparisonResult {
  if (baseline.suiteHash !== candidate.suiteHash) {
    throw new Error('Cannot compare reports: suiteHash differs between baseline and candidate');
  }
  if (baseline.topK !== candidate.topK) {
    throw new Error('Cannot compare reports: topK differs between baseline and candidate');
  }

  const configChanges: string[] = [];
  if (baseline.strategy !== candidate.strategy) {
    configChanges.push(`strategy: ${baseline.strategy} -> ${candidate.strategy}`);
  }
  if (baseline.tokenizer !== candidate.tokenizer) {
    configChanges.push(`tokenizer: ${baseline.tokenizer} -> ${candidate.tokenizer}`);
  }
  if (JSON.stringify(baseline.corpusHashes) !== JSON.stringify(candidate.corpusHashes)) {
    configChanges.push('corpusHashes changed between baseline and candidate');
  }

  const candById = new Map(candidate.results.map(r => [r.caseId, r]));
  const regressions: string[] = [];
  const repairs: string[] = [];
  const continuingFailures: string[] = [];
  const unknowns: string[] = [];
  const stablePasses: string[] = [];

  for (const b of baseline.results) {
    const c = candById.get(b.caseId);
    if (!c || b.verdict === 'UNKNOWN' || c.verdict === 'UNKNOWN') {
      unknowns.push(b.caseId);
    } else if (b.verdict === 'PASS' && c.verdict === 'HOLD') {
      regressions.push(b.caseId);
    } else if (b.verdict === 'HOLD' && c.verdict === 'PASS') {
      repairs.push(b.caseId);
    } else if (b.verdict === 'HOLD' && c.verdict === 'HOLD') {
      continuingFailures.push(b.caseId);
    } else {
      stablePasses.push(b.caseId);
    }
  }

  return {
    suiteHash: baseline.suiteHash,
    baselineVerdict: baseline.verdict,
    candidateVerdict: candidate.verdict,
    baselineStrategy: baseline.strategy,
    candidateStrategy: candidate.strategy,
    configChanges,
    regressions,
    repairs,
    continuingFailures,
    unknowns,
    stablePasses,
  };
}

export function reevaluateReport(
  report: Report,
  cases: TestCase[],
): { report: Report; warnings: string[] } {
  if (report.suiteHash !== canonicalSuiteHash(cases)) {
    throw new Error('Suite does not match report suiteHash');
  }

  const caseById = new Map(cases.map(c => [c.id, c]));
  const warnings: string[] = [];
  const updatedResults: CaseResult[] = [];

  for (const saved of report.results) {
    const testCase = caseById.get(saved.caseId);
    if (!testCase) {
      warnings.push(`Case '${saved.caseId}' missing from suite`);
      continue;
    }
    const obs = saved.incomplete ? null : saved.rankedPassages;
    const recomputed = evaluateObservations(testCase, obs);
    if (recomputed.verdict !== saved.verdict) {
      warnings.push(
        `Case '${saved.caseId}' saved verdict ${saved.verdict} differs from recomputed ${recomputed.verdict}`,
      );
    }
    updatedResults.push(recomputed);
  }

  const overall = combineVerdicts(updatedResults.map(r => r.verdict));
  if (overall !== report.verdict) {
    warnings.push(`Overall saved verdict ${report.verdict} differs from recomputed ${overall}`);
  }

  return {
    report: {
      ...report,
      verdict: overall,
      exitCode: VERDICT_EXIT_CODES[overall],
      counts: {
        total: updatedResults.length,
        pass: updatedResults.filter(r => r.verdict === 'PASS').length,
        hold: updatedResults.filter(r => r.verdict === 'HOLD').length,
        unknown: updatedResults.filter(r => r.verdict === 'UNKNOWN').length,
        incomplete: updatedResults.filter(r => r.incomplete).length,
      },
      results: updatedResults,
    },
    warnings,
  };
}
