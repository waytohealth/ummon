var { afterEach, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


afterEach(function () {
  jest.restoreAllMocks();
});


test('shows an empty queue by default', function () {
  var result = runCli('ummon-queue', [], {client: fakeClient({getQueue: [null, {queue: []}]})});
  expect(result.client.configure).toHaveBeenCalled();
  expect(result.output).toContain('Your queue is currently empty');
  expect(result.code).toBe(0);
});


test('lists queued runs with show', function () {
  var result = runCli('ummon-queue', ['show'], {client: fakeClient({getQueue: [null, {queue: ['c.a', 'c.b']}]})});
  expect(result.output).toContain('Your queue currently has 2 runs:');
  expect(result.output).toContain('   |- c.a');
  expect(result.output).toContain('   |- c.b');
  expect(result.client.getQueue).toHaveBeenCalledTimes(1);
});


test('clears the whole queue, then shows it', function () {
  var result = runCli('ummon-queue', ['clear'], {client: fakeClient({getQueue: [null, {queue: []}]})});
  expect(result.client.clearQueue.mock.calls[0][0]).toBeUndefined();
  expect(result.output).toContain('Queue successfully cleared');
  expect(result.output).toContain('Your queue is currently empty');
  expect(result.code).toBe(0);
});


test('clears a single task', function () {
  var result = runCli('ummon-queue', ['clear', 'c.t'], {client: fakeClient({getQueue: [null, {queue: []}]})});
  expect(result.client.clearQueue.mock.calls[0][0]).toBe('c.t');
});


test('prints examples with --help', function () {
  var result = runCli('ummon-queue', ['--help']);
  expect(result.output).toContain('ummon queue clear task.name');
});


test.each([
  ['clearing', ['clear'], {clearQueue: [new Error('boom')]}],
  ['showing', ['show'], {getQueue: [new Error('boom')]}]
])('exits with an error when %s fails', function (kind, args, responses) {
  var result = runCli('ummon-queue', args, {client: fakeClient(responses)});
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
