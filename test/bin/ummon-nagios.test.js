var { afterEach, expect, jest, test } = require('@jest/globals');
var path = require('path');
var { fakeClient, runCli } = require('../helpers/cli');


var alertFile = path.join(__dirname, '../fixtures/nagios-alerts.js');


function nagios(args, status) {
  var healthy = {isPaused: false, maxWorkers: 2, workers: [], queue: [], totalTasks: 5};
  return runCli('ummon-nagios', args, {
    client: fakeClient({getStatus: [null, Object.assign(healthy, status)]})
  });
}


afterEach(function () {
  jest.restoreAllMocks();
});


test('reports OK with perfdata', function () {
  var result = nagios([], {});
  expect(result.output).toBe('OK|queue:0;workers_active:0;workers_total:2;tasks_total:5');
  expect(result.code).toBe(0);
});


test('warns when paused', function () {
  var result = nagios([], {isPaused: true, queue: ['c.t']});
  expect(result.output).toBe('WARNING: Nagios is paused|queue:1;workers_active:0;workers_total:2;tasks_total:5');
  expect(result.code).toBe(1);
});


test('is critical when the queue is stuck', function () {
  var result = nagios([], {queue: ['c.t']});
  expect(result.output).toContain('CRITICAL: Queue is stuck|');
  expect(result.code).toBe(2);
});


test('is not stuck when the queued task is already running', function () {
  var result = nagios([], {queue: ['c.t'], workers: ['c.t']});
  expect(result.output).toContain('OK|');
  expect(result.code).toBe(0);
});


test('reports UNKNOWN when the server is unreachable', function () {
  var result = runCli('ummon-nagios', [], {client: fakeClient({getStatus: [new Error('ECONNREFUSED')]})});
  expect(result.output).toBe('UNKNOWN: Ummon is unreachable');
  expect(result.code).toBe(3);
});


test.each([
  ['an absolute', alertFile],
  ['a relative', path.relative(process.cwd(), alertFile)]
])('loads alerts from %s --alertfile path, most severe first', function (kind, file) {
  var result = nagios(['--alertfile', file], {totalTasks: 0, queue: ['c.t']});
  expect(result.output).toContain('UNKNOWN: No tasks configured;CRITICAL: Queue is stuck|');
  expect(result.code).toBe(3);
});


// BUG: _.extend() overwrites the built-in alerts by index instead of appending,
// so the alert file's first alert replaces "Nagios is paused"
test.failing('keeps the built-in alerts when an --alertfile is given', function () {
  var result = nagios(['--alertfile', alertFile], {isPaused: true});
  expect(result.output).toContain('WARNING: Nagios is paused');
});
