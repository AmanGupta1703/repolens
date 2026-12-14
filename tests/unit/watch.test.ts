import { it, expect, vi, afterEach } from 'vitest';
import { RefreshQueue } from '../../src/core/watch.js';

afterEach(() => {
  vi.useRealTimers();
});

it('coalesces bursts and serializes changes arriving mid-refresh', async () => {
  vi.useFakeTimers();
  const first = Promise.withResolvers<void>();
  const job = vi.fn(async () => {}).mockReturnValueOnce(first.promise);
  const queue = new RefreshQueue(job, vi.fn(), 50);
  queue.request();
  queue.request();
  queue.request();
  await vi.advanceTimersByTimeAsync(55);
  expect(job).toHaveBeenCalledTimes(1);
  queue.request();
  queue.request();
  await vi.advanceTimersByTimeAsync(250);
  expect(job).toHaveBeenCalledTimes(1);
  first.resolve();
  await vi.advanceTimersByTimeAsync(55);
  expect(job).toHaveBeenCalledTimes(2);
  queue.request();
  await queue.close();
  queue.request();
  await vi.advanceTimersByTimeAsync(100);
  expect(job).toHaveBeenCalledTimes(2);
});

it('recovers after a failed refresh', async () => {
  const error = vi.fn();
  const job = vi.fn(async () => {}).mockRejectedValueOnce(new Error('failed'));
  const queue = new RefreshQueue(job, error);
  await queue.run();
  await queue.run();
  expect(error).toHaveBeenCalledOnce();
  expect(job).toHaveBeenCalledTimes(2);
  await queue.close();
});
