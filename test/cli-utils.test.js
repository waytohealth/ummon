var { afterEach, beforeEach, describe, expect, jest, test } = require('@jest/globals');

jest.mock('rc', function () {
  return jest.fn();
});

var rc = require('rc');
var Command = require('commander').Command;
var u = require('../cli-utils');

var log;
var error;


// Everything console.log'd, joined into one string
function output() {
  return log.mock.calls.map(function (args) { return args.join(' '); }).join('\n');
}


beforeEach(function () {
  log = jest.spyOn(console, 'log').mockImplementation(function () {});
  error = jest.spyOn(console, 'error').mockImplementation(function () {});
  jest.spyOn(process, 'exit').mockImplementation(function () {});
});

afterEach(function () {
  jest.restoreAllMocks();
});


describe('formatTask', function () {
  function task(overrides) {
    return Object.assign({id: 'c.t', command: 'ls', recentExitCodes: []}, overrides);
  }

  test('prints a minimal task', function () {
    u.formatTask(task());
    expect(output()).toContain('c.t');
    expect(output()).toContain('ls');
    expect(output()).not.toContain('disabled');
    expect(output()).not.toContain('Trigger');
    expect(output()).not.toContain('Success rate');
  });

  test('prints disabled state, cwd, description and last run', function () {
    u.formatTask(task({
      enabled: false,
      cwd: '/home',
      description: 'Lists things',
      lastSuccessfulRun: new Date().toISOString()
    }));
    expect(output()).toContain('(disabled)');
    expect(output()).toContain('ls (in /home)');
    expect(output()).toContain('Description: ');
    expect(output()).toContain('Lists things');
    expect(output()).toContain('Last successful run: ');
  });

  test.each([
    [{afterFailed: 'c.other'}, 'Trigger after Failed: c.other'],
    [{time: '* * * * *'}, 'Trigger: * * * * *'],
    [{after: 'c.other'}, 'Trigger: c.other'],
    ['c.other', 'Trigger: c.other']
  ])('prints trigger %p', function (trigger, expected) {
    u.formatTask(task({trigger: trigger}));
    expect(output()).toContain(expected);
  });

  test.each([
    [[0, 0], '100'],
    [[0, 1], '50'],
    [[1, 1], '0'],
    [[0, 1, 1, 1, 1, 1], '16.6']
  ])('prints the success rate for %p', function (codes, expected) {
    u.formatTask(task({recentExitCodes: codes}));
    expect(output()).toContain('Success rate (last 10): ');
    expect(output()).toContain(expected);
  });
});


test('formatJson inspects the data', function () {
  u.formatJson({a: {b: {c: {d: 1}}}});
  expect(output()).toContain('d: 1');
});


test('formatKeyVal prints key: val', function () {
  u.formatKeyVal('key', 'val');
  expect(log).toHaveBeenCalledWith('key: val');
});


describe('errorIfBadTaskID', function () {
  test('accepts collection.name', function () {
    u.errorIfBadTaskID('c.t');
    expect(process.exit).not.toHaveBeenCalled();
  });

  test('exits on a missing collection', function () {
    u.errorIfBadTaskID('t');
    expect(error.mock.calls.join('\n')).toContain('(t) is not a correct task id');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});


describe('ifError', function () {
  test('does nothing without an error', function () {
    u.ifError(null);
    expect(error).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
  });

  test('prints the status code and message', function () {
    var err = new Error('boom');
    err.statusCode = 500;
    u.ifError(err);
    expect(error.mock.calls.join('\n')).toContain(' (500)');
    expect(error.mock.calls.join('\n')).toContain('boom');
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  test('prints a string error', function () {
    u.ifError('boom');
    expect(error.mock.calls.join('\n')).toContain('boom');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});


test('addGlobalOptions adds connection options with defaults', function () {
  var program = u.addGlobalOptions(new Command());
  expect(program.url).toBe('http://localhost:8888');
  expect(program.retry).toBe(3);
  expect(program.timeout).toBe(1);
});


describe('loadLocalConfig', function () {
  var config = {
    defaultEnv: 'development',
    development: {url: 'http://dev'},
    production: {url: 'http://prod'}
  };

  beforeEach(function () {
    rc.mockReturnValue(config);
  });

  test('uses the default env from .ummonrc', function () {
    var program = u.loadLocalConfig({});
    expect(rc).toHaveBeenCalledWith('ummon', {}, {});
    expect(program.env).toBe('development');
    expect(program.url).toBe('http://dev');
  });

  test('respects an explicit env', function () {
    var program = u.loadLocalConfig({env: 'production'});
    expect(program.url).toBe('http://prod');
  });
});


test('parse adds options, parses argv and loads config', function () {
  rc.mockReturnValue({production: {username: 'admin'}});
  var program = u.parse(new Command(), ['node', 'ummon', '--env', 'production', '-r', '5']);
  expect(program.env).toBe('production');
  expect(program.retry).toBe('5');
  expect(program.username).toBe('admin');
});
