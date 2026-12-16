var { afterEach, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


afterEach(function () {
  jest.restoreAllMocks();
});


test('queues a task', function () {
  var result = runCli('ummon-run', ['c.t']);
  expect(result.client.run.mock.calls[0][0]).toBe('c.t');
  expect(result.output).toContain('Task or command succesfully added to the queue');
  expect(result.code).toBe(0);
});


test('prints help without a task', function () {
  var result = runCli('ummon-run', []);
  expect(result.output).toContain('Usage: ummon-run <task_id | command>');
  expect(result.client.run).not.toHaveBeenCalled();
  expect(result.exited).toBe(false);
});


test('exits with an error', function () {
  var result = runCli('ummon-run', ['c.t'], {client: fakeClient({run: [new Error('boom')]})});
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
