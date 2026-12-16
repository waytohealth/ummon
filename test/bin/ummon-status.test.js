var { afterEach, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


var status = {
  isPaused: false,
  totalTasks: 2,
  collections: ['c'],
  activeTimers: ['c.t'],
  workers: ['c.worker'],
  maxWorkers: 4,
  queue: ['c.queued']
};


afterEach(function () {
  jest.restoreAllMocks();
});


test('prints a summary of the server status', function () {
  var result = runCli('ummon-status', [], {client: fakeClient({getStatus: [null, status]})});
  expect(result.ummon.mock.calls[0][0].url).toBe('http://localhost:8888');
  expect(result.output).toContain('Connection successfully established with ummon-server');
  expect(result.output).toContain('     at http://localhost:8888');
  expect(result.output).not.toContain('with user');
  expect(result.output).not.toContain('paused');
  expect(result.output).toContain(' - 2 total tasks in 1 collections');
  expect(result.output).toContain(' - 1 active workers out of a maximum of 4');
  expect(result.output).toContain(' - 1 tasks in the queue');
  expect(result.output).not.toContain('|-');
  expect(result.exited).toBe(true);
  expect(result.code).toBe(0);
});


test('prints the user, paused state and verbose details', function () {
  var paused = Object.assign({}, status, {isPaused: true});
  var result = runCli('ummon-status', ['-v', '-u', 'bob'], {client: fakeClient({getStatus: [null, paused]})});
  expect(result.output).toContain('at http://localhost:8888 with user bob');
  expect(result.output).toContain('Ummon is currently paused');
  expect(result.output).toContain('   |- 1 of which will be triggered by a timer');
  expect(result.output).toContain('   |- c.worker');
  expect(result.output).toContain('   |- c.queued');
});


test('exits with an error', function () {
  var result = runCli('ummon-status', [], {client: fakeClient({getStatus: [new Error('boom')]})});
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
