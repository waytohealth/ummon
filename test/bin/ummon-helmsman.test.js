var { expect, test } = require('@jest/globals');
var childProcess = require('child_process');
var path = require('path');


// Runs the real bin/ummon with the real helmsman (ummon.test.js mocks it), so
// this fails on Node versions where helmsman calls a util function Node removed
test('helmsman rejects an unknown command instead of crashing', function () {
  var result = childProcess.spawnSync(
    process.execPath,
    [path.resolve(__dirname, '../../bin/ummon'), 'not-a-command'],
    {encoding: 'utf8'}
  );

  expect(result.stderr).toContain('There are no commands by the name of "not-a-command"');
  expect(result.stderr).not.toContain('BLERG');
});
