var { expect, test } = require('@jest/globals');
var path = require('path');
var spawnSync = require('child_process').spawnSync;


// End-to-end check that `ummon <sub-command>` reaches the sub-command
// through the real helmsman dispatcher, which the other bin tests mock
// out. This is what catches a Node upgrade breaking helmsman (e.g.
// util.isError being removed in Node 23).
//
// helmsman starts sub-commands through their `#!/usr/bin/env node` line,
// so put the node running the tests first on PATH to keep the whole chain
// on the version under test.
var UMMON = path.resolve(__dirname, '../../bin/ummon');

function ummon(args) {
  var env = Object.assign({}, process.env, {
    PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH
  });
  var result = spawnSync(process.execPath, [UMMON].concat(args), {
    env: env,
    encoding: 'utf8',
    timeout: 10000
  });
  // Strip colors
  result.stdout = result.stdout.replace(/\u001b\[\d+m/g, '');
  result.stderr = result.stderr.replace(/\u001b\[\d+m/g, '');
  return result;
}


test.each([
  'collection', 'config', 'log', 'nagios', 'pulse',
  'queue', 'run', 'status', 'task'
])('dispatches `ummon %s --help` to its sub-command', function (sub) {
  var result = ummon([sub, '--help']);
  expect(result.stderr).not.toContain('BLERG');
  expect(result.stdout).toContain('Usage: ummon-' + sub);
  expect(result.status).toBe(0);
});


test('dispatches `ummon help <sub-command>`', function () {
  var result = ummon(['help', 'status']);
  expect(result.stdout).toContain('Usage: ummon-status');
  expect(result.status).toBe(0);
});


// No exit status check: helmsman's showHelp() exits 0 before its own
// process.exit(1) is reached, so an unknown command exits 0.
test('reports an unknown sub-command', function () {
  var result = ummon(['nope']);
  expect(result.stderr).not.toContain('BLERG');
  expect(result.stderr).toContain('There are no commands by the name of "nope"');
});
