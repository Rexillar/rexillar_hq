#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  STRATEGIES,
  VERDICT_EXIT_CODES,
  chunkDocument,
  evaluateSuite,
  parseSuite,
  sha256Hex,
} from '../lib/recallgate.ts';

function printHelp() {
  console.log(`Usage: node scripts/recallgate.mjs --suite <path> --doc <version> <path> [--doc <version> <path>...] [options]

Options:
  --suite <path>             Path to JSON suite file (1-100 cases)
  --doc <version> <path>     Versioned Markdown/text document (repeatable)
  --strategy <name>          One of: ${STRATEGIES.join(', ')} (default: route_version)
  --top-k <n>                Retrieval depth 1..10 (default: 3)
  --allow-tuned-preset       Allow benchmark-specific 'expanded' preset
  --json                     Output full JSON report
  --help                     Show this help message`);
}

function parseArgs(argv) {
  const opts = {
    suite: '',
    docs: [],
    strategy: 'route_version',
    topK: 3,
    allowTunedPreset: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--allow-tuned-preset') opts.allowTunedPreset = true;
    else if (arg === '--suite') opts.suite = argv[++i] ?? '';
    else if (arg === '--strategy') opts.strategy = argv[++i] ?? 'route_version';
    else if (arg === '--top-k') opts.topK = Number(argv[++i]);
    else if (arg === '--doc') {
      const version = argv[++i];
      const filePath = argv[++i];
      if (!version || !filePath) throw new Error('--doc requires <version> <path>');
      opts.docs.push({ version, filePath });
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

try {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (!opts.suite) throw new Error('--suite <path> is required');
  if (opts.docs.length === 0) throw new Error('At least one --doc <version> <path> is required');

  const suiteRaw = JSON.parse(fs.readFileSync(path.resolve(opts.suite), 'utf8'));
  const cases = parseSuite(suiteRaw);

  const passages = [];
  const corpusHashes = {};
  const seenVersions = new Set();

  for (const { version, filePath } of opts.docs) {
    if (seenVersions.has(version)) {
      throw new Error(`Duplicate release label '${version}'`);
    }
    seenVersions.add(version);
    const text = fs.readFileSync(path.resolve(filePath), 'utf8');
    passages.push(...chunkDocument(version, text, filePath));
    corpusHashes[version] = sha256Hex(text);
  }

  const report = evaluateSuite(cases, passages, {
    strategy: opts.strategy,
    topK: opts.topK,
    allowTunedPreset: opts.allowTunedPreset,
    corpusHashes,
  });

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `Verdict: ${report.verdict} | Strategy: ${report.strategy} | Pass: ${report.counts.pass}/${report.counts.total} | Hold: ${report.counts.hold} | Unknown: ${report.counts.unknown}`,
    );
  }
  process.exit(report.exitCode);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`ERROR: ${message}`);
  process.exit(VERDICT_EXIT_CODES.UNKNOWN);
}
