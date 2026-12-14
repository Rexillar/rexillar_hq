import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  chunkDocument,
  compareReports,
  evaluateObservations,
  evaluateSuite,
  parseSuite,
  reevaluateReport,
  validateReportBundle,
  validateTopK,
} from '@/lib/recallgate';
import { PYTHON_BENCHMARK_PRESET, RETRY_POLICY_SAMPLE } from '@/lib/recallgate-samples';

describe('RecallGate engine', () => {
  it('evaluates Python benchmark across mixed, newest, and route_version strategies', () => {
    const passages = [
      ...chunkDocument(PYTHON_BENCHMARK_PRESET.baselineVersion, PYTHON_BENCHMARK_PRESET.baselineText),
      ...chunkDocument(PYTHON_BENCHMARK_PRESET.candidateVersion, PYTHON_BENCHMARK_PRESET.candidateText),
    ];
    const cases = parseSuite(PYTHON_BENCHMARK_PRESET.cases);

    const mixed = evaluateSuite(cases, passages, { strategy: 'mixed', topK: 3 });
    expect(mixed.verdict).toBe('HOLD');
    expect(mixed.exitCode).toBe(1);

    const newest = evaluateSuite(cases, passages, { strategy: 'newest', topK: 3 });
    expect(newest.verdict).toBe('HOLD');
    expect(newest.results.find(r => r.caseId === 'pool-312')?.verdict).toBe('HOLD');
    expect(newest.results.find(r => r.caseId === 'pool-313')?.verdict).toBe('PASS');

    const routed = evaluateSuite(cases, passages, { strategy: 'route_version', topK: 3 });
    expect(routed.verdict).toBe('PASS');
    expect(routed.exitCode).toBe(0);

    const diff = compareReports(newest, routed);
    expect(diff.repairs).toContain('pool-312');
    expect(diff.regressions).toEqual([]);
  });

  it('works on second non-Python corpus (API retry policy)', () => {
    const passages = [
      ...chunkDocument(RETRY_POLICY_SAMPLE.baselineVersion, RETRY_POLICY_SAMPLE.baselineText),
      ...chunkDocument(RETRY_POLICY_SAMPLE.candidateVersion, RETRY_POLICY_SAMPLE.candidateText),
    ];
    const cases = parseSuite(RETRY_POLICY_SAMPLE.cases);
    const routed = evaluateSuite(cases, passages, { strategy: 'route_version', topK: 3 });
    expect(routed.verdict).toBe('PASS');
  });

  it('enforces HOLD > UNKNOWN > PASS and blocks invalid inputs', () => {
    expect(() => validateTopK(0)).toThrow(ValidationError);
    expect(() => validateTopK(11)).toThrow(ValidationError);

    const passages = chunkDocument('3.12', 'Uses os.cpu_count().');
    const badCases = parseSuite([
      {
        id: 'missing-req',
        question: 'Default?',
        targetVersion: '3.12',
        requiredText: 'os.process_cpu_count()',
        forbiddenVersions: ['3.13'],
      },
    ]);
    expect(() => evaluateSuite(badCases, passages)).toThrow(ValidationError);

    const testCase = PYTHON_BENCHMARK_PRESET.cases[0];
    expect(evaluateObservations(testCase, []).verdict).toBe('HOLD');
    expect(evaluateObservations(testCase, null).verdict).toBe('UNKNOWN');

    const mixedVerdict = evaluateSuite(
      PYTHON_BENCHMARK_PRESET.cases.slice(0, 2),
      passages,
      {
        retriever: c => (c.id === 'pool-312' ? [] : null),
      },
    );
    expect(mixedVerdict.verdict).toBe('HOLD');
    expect(mixedVerdict.exitCode).toBe(1);
    expect(mixedVerdict.counts.incomplete).toBe(1);
  });

  it('warns when saved verdict differs from recomputed observation verdict', () => {
    const passages = [
      ...chunkDocument(PYTHON_BENCHMARK_PRESET.baselineVersion, PYTHON_BENCHMARK_PRESET.baselineText),
      ...chunkDocument(PYTHON_BENCHMARK_PRESET.candidateVersion, PYTHON_BENCHMARK_PRESET.candidateText),
    ];
    const cases = parseSuite(PYTHON_BENCHMARK_PRESET.cases);
    const report = evaluateSuite(cases, passages, { strategy: 'mixed', topK: 3 });
    const tampered = { ...report, verdict: 'PASS', exitCode: 0 };
    const { report: recomputed, warnings } = reevaluateReport(tampered, cases);
    expect(recomputed.verdict).toBe('HOLD');
    expect(warnings.some(w => w.includes('differs'))).toBe(true);
  });

  it('validates report bundles, version aliases, supported versions, and configChanges', () => {
    const passages = [
      ...chunkDocument('py312', PYTHON_BENCHMARK_PRESET.baselineText),
      ...chunkDocument('py313', PYTHON_BENCHMARK_PRESET.candidateText),
    ];
    const cases = parseSuite(PYTHON_BENCHMARK_PRESET.cases);

    const routed = evaluateSuite(cases, passages, {
      strategy: 'route_version',
      topK: 3,
      supportedVersions: ['3.12', '3.13'],
      versionAliases: { py312: '3.12', py313: '3.13' },
    });
    expect(routed.verdict).toBe('PASS');
    expect(validateReportBundle(routed).suiteHash).toBe(routed.suiteHash);

    expect(() =>
      validateReportBundle({ ...routed, schemaVersion: '0.0.1' }),
    ).toThrow(ValidationError);

    expect(() =>
      evaluateSuite(cases, passages, {
        strategy: 'route_version',
        supportedVersions: ['3.13'],
        versionAliases: { py312: '3.12', py313: '3.13' },
      }),
    ).toThrow(ValidationError);

    const mixed = evaluateSuite(cases, passages, {
      strategy: 'mixed',
      topK: 3,
      versionAliases: { py312: '3.12', py313: '3.13' },
    });
    const diff = compareReports(mixed, routed);
    expect(diff.configChanges).toContain('strategy: mixed -> route_version');
  });
});
