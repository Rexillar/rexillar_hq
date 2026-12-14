import type { TestCase } from '@/lib/recallgate';

export interface RecallGatePreset {
  id: string;
  label: string;
  description: string;
  baselineVersion: string;
  candidateVersion: string;
  baselineText: string;
  candidateText: string;
  cases: TestCase[];
  expansionTerms?: Record<string, string>;
}

export const PYTHON_BENCHMARK_PRESET: RecallGatePreset = {
  id: 'python-concurrency-sample',
  label: 'Python 3.12 vs 3.13 (concurrent.futures sample)',
  description:
    'Demonstrates cross-version retrieval errors when Python 3.12 and 3.13 documentation share headings and class names.',
  baselineVersion: '3.12',
  candidateVersion: '3.13',
  baselineText: `# ProcessPoolExecutor

In Python 3.12, ProcessPoolExecutor defaults max_workers to the number of processors on the machine, returned by os.cpu_count().

# ThreadPoolExecutor

In Python 3.12, ThreadPoolExecutor defaults max_workers to min(32, (os.cpu_count() or 1) + 4).

# InterpreterPoolExecutor

Not available in Python 3.12.
`,
  candidateText: `# ProcessPoolExecutor

In Python 3.13, ProcessPoolExecutor defaults max_workers to os.process_cpu_count() to respect CPU affinity and cgroups.

# ThreadPoolExecutor

In Python 3.13, ThreadPoolExecutor defaults max_workers to min(32, (os.process_cpu_count() or 1) + 4).

# InterpreterPoolExecutor

Added in Python 3.13? No — InterpreterPoolExecutor is not yet in 3.13 standard library.
`,
  cases: [
    {
      id: 'pool-312',
      question: 'What determines the default ProcessPoolExecutor max_workers on Python 3.12?',
      targetVersion: '3.12',
      requiredText: 'os.cpu_count()',
      forbiddenVersions: ['3.13'],
      targetClass: 'ProcessPoolExecutor',
    },
    {
      id: 'pool-313',
      question: 'What determines the default ProcessPoolExecutor max_workers on Python 3.13?',
      targetVersion: '3.13',
      requiredText: 'os.process_cpu_count()',
      forbiddenVersions: ['3.12'],
      targetClass: 'ProcessPoolExecutor',
    },
    {
      id: 'thread-312',
      question: 'What is the default ThreadPoolExecutor max_workers formula in Python 3.12?',
      targetVersion: '3.12',
      requiredText: 'min(32, (os.cpu_count() or 1) + 4)',
      forbiddenVersions: ['3.13'],
      targetClass: 'ThreadPoolExecutor',
    },
    {
      id: 'thread-313',
      question: 'What is the default ThreadPoolExecutor max_workers formula in Python 3.13?',
      targetVersion: '3.13',
      requiredText: 'min(32, (os.process_cpu_count() or 1) + 4)',
      forbiddenVersions: ['3.12'],
      targetClass: 'ThreadPoolExecutor',
    },
  ],
  expansionTerms: {
    'pool-312': 'processors cpu_count',
    'pool-313': 'affinity cgroups process_cpu_count',
  },
};

export const RETRY_POLICY_SAMPLE: RecallGatePreset = {
  id: 'api-retry-sample',
  label: 'API Retry Policy (v1 vs v2)',
  description:
    'Second non-Python corpus verifying that RecallGate works without Python-specific keywords.',
  baselineVersion: 'v1',
  candidateVersion: 'v2',
  baselineText: `# Retry Policy

For v1 clients, transient 503 responses are retried up to five times with exponential backoff.

# Rate Limits

v1 endpoints allow 60 requests per minute per API key.
`,
  candidateText: `# Retry Policy

For v2 clients, transient 503 responses are retried up to three times with jittered backoff.

# Rate Limits

v2 endpoints allow 120 requests per minute per API key.
`,
  cases: [
    {
      id: 'retry-v1',
      question: 'How many times should a v1 client retry a 503 response?',
      targetVersion: 'v1',
      requiredText: 'five times',
      forbiddenVersions: ['v2'],
      targetClass: 'Retry Policy',
    },
    {
      id: 'retry-v2',
      question: 'How many times should a v2 client retry a 503 response?',
      targetVersion: 'v2',
      requiredText: 'three times',
      forbiddenVersions: ['v1'],
      targetClass: 'Retry Policy',
    },
  ],
};
