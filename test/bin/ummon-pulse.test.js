var { afterEach, beforeEach, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


beforeEach(function () {
  jest.useFakeTimers();
});

afterEach(function () {
  jest.useRealTimers();
  jest.restoreAllMocks();
});


test('prints worker and queue counts every second', function () {
  var status = {workers: ['a'], maxWorkers: 4, queue: ['b', 'c']};
  var result = runCli('ummon-pulse', [], {client: fakeClient({getStatus: [null, status]})});
  expect(result.client.getStatus).not.toHaveBeenCalled();

  jest.advanceTimersByTime(2000);
  expect(result.client.getStatus).toHaveBeenCalledTimes(2);
  expect(result.output).toContain('Workers: 1/4 - Queue: 2');
  expect(result.exited).toBe(false);
});


test('exits with an error', function () {
  var result = runCli('ummon-pulse', [], {client: fakeClient({getStatus: [new Error('boom')]})});
  result.capture(function () {
    jest.advanceTimersByTime(1000);
  });
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
