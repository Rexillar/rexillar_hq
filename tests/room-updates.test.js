import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRoomUpdates } from '@/lib/use-room-updates';

const connections = [];
let cleanup;
vi.mock('react', () => ({
  useEffect: effect => { cleanup = effect(); },
  useRef: vi.fn(),
}));
class TestSource {
  close = vi.fn();
  constructor(url) {
    this.url = url;
    connections.push(this);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  connections.length = 0;
  vi.stubGlobal('window', Object.assign(new EventTarget(), { EventSource:TestSource }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden:false }));
  vi.stubGlobal('EventSource', TestSource);
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('checks for missed messages immediately on disconnect, then polls within two seconds', () => {
  const refresh = vi.fn();
  useRoomUpdates('reviews', true, refresh);
  connections[0].onerror();
  expect(refresh).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1500);
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('ignores stale events after reconnecting and stops polling once streaming resumes', () => {
  const refresh = vi.fn();
  useRoomUpdates('welcome', true, refresh);
  const first = connections[0];
  first.onerror();
  window.dispatchEvent(new Event('online'));
  expect(first.close).toHaveBeenCalledTimes(1);
  expect(connections[1].url).toContain('channel=welcome');
  refresh.mockClear();
  first.onerror();
  first.onmessage({ data:'refresh' });
  vi.advanceTimersByTime(2000);
  expect(refresh).not.toHaveBeenCalled();
  connections[1].onmessage({ data:'ready' });
  expect(refresh).toHaveBeenCalledTimes(1);
  cleanup();
  expect(connections[1].close).toHaveBeenCalledTimes(1);
});
