var { afterEach, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


afterEach(function () {
  jest.restoreAllMocks();
});


test.each([
  [['--pause'], {pause: true}, 'Ummon has been paused'],
  [['--unpause'], {pause: false}, 'Ummon is no longer paused'],
  [['--autoSave', 'false'], {autoSave: 'false'}, 'autoSave updated']
])('%p sets %p', function (args, config, message) {
  var result = runCli('ummon-config', args);
  expect(result.client.setConfig.mock.calls[0][0]).toEqual(config);
  expect(result.output).toContain(message);
  expect(result.code).toBe(0);
});


test('prints the config without options', function () {
  var result = runCli('ummon-config', [], {client: fakeClient({getConfig: [null, {port: 8888}]})});
  expect(result.client.setConfig).not.toHaveBeenCalled();
  expect(result.output).toContain('port: 8888');
  expect(result.code).toBe(0);
});


test('exits with an error', function () {
  var result = runCli('ummon-config', ['--pause'], {client: fakeClient({setConfig: [new Error('boom')]})});
  expect(result.output).toContain('boom');
  expect(result.code).toBe(1);
});
