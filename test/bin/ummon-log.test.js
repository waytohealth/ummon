var { afterEach, expect, jest, test } = require('@jest/globals');
var moment = require('moment');
var { fakeClient, runCli } = require('../helpers/cli');


afterEach(function () {
  jest.restoreAllMocks();
});


test('shows the last 24 hours of logs by default', function () {
  var before = moment().subtract(24, 'hours');
  var result = runCli('ummon-log', [], {client: fakeClient({showLog: [null, 'raw log output']})});
  var options = result.client.showLog.mock.calls[0][0];
  expect(moment(options.from).diff(before, 'seconds')).toBeLessThan(5);
  expect(options.to).toBeUndefined();
  expect(options.filter).toBeUndefined();
  expect(result.output).toContain('raw log output');
  expect(result.code).toBe(0);
});


test('filters by collection and time range', function () {
  var result = runCli('ummon-log', ['c', '--from', '2013-08-29 10:00', '--to', '2013-08-31 00:00'], {
    client: fakeClient({showLog: [null, '']})
  });
  var options = result.client.showLog.mock.calls[0][0];
  expect(options.filter).toBe('c');
  expect(options.from).toBe(moment('2013-08-29 10:00', 'YYYY-MM-DD HH:mm').toISOString());
  expect(options.to).toBe(moment('2013-08-31 00:00', 'YYYY-MM-DD HH:mm').toISOString());
});


test('summarizes runs with --runs-only', function () {
  var log = [
    {run: {exitCode: 0, completed: '2013-08-29T10:00:00.000Z', id: 'run1', task: {id: 'c.ok'}}},
    {run: {exitCode: 1, completed: '2013-08-29T11:00:00.000Z', id: 'run2', task: {id: 'c.bad'}}}
  ].map(JSON.stringify).join('\n') + '\n';
  var result = runCli('ummon-log', ['--runs-only'], {client: fakeClient({showLog: [null, log]})});
  expect(result.output).toContain('2013-08-29T10:00:00.000Z - SUCCESS - run1 - c.ok');
  expect(result.output).toContain('2013-08-29T11:00:00.000Z -  ERROR  - run2 - c.bad');
  expect(result.code).toBe(0);
});


test('prints examples with --help', function () {
  var result = runCli('ummon-log', ['--help']);
  expect(result.output).toContain('Pipe raw JSON to `bunyan`');
  expect(result.output).toContain('ummon log test --runs-only');
  expect(result.client.showLog).not.toHaveBeenCalled();
});


test('exits with an error', function () {
  var result = runCli('ummon-log', [], {client: fakeClient({showLog: [new Error('boom')]})});
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
