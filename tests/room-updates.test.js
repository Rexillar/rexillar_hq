// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRoomUpdates } from '@/lib/use-room-updates';

const connections = [];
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
  vi.stubGlobal('EventSource', TestSource);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('checks for missed messages immediately on disconnect, then polls within two seconds', () => {
  const refresh = vi.fn();
  renderHook(() => useRoomUpdates('reviews', true, refresh));
  act(() => connections[0].onerror());
  expect(refresh).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1500));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('ignores stale events after reconnecting and stops polling once streaming resumes', () => {
  const refresh = vi.fn();
  const { unmount } = renderHook(() => useRoomUpdates('welcome', true, refresh));
  const first = connections[0];
  act(() => first.onerror());
  act(() => window.dispatchEvent(new Event('online')));
  expect(first.close).toHaveBeenCalledTimes(1);
  expect(connections[1].url).toContain('channel=welcome');
  refresh.mockClear();
  act(() => {
    first.onerror();
    first.onmessage({ data:'refresh' });
    vi.advanceTimersByTime(2000);
  });
  expect(refresh).not.toHaveBeenCalled();
  act(() => connections[1].onmessage({ data:'ready' }));
  expect(refresh).toHaveBeenCalledTimes(1);
  unmount();
  expect(connections[1].close).toHaveBeenCalledTimes(1);
});
