var { afterEach, beforeEach, describe, expect, jest, test } = require('@jest/globals');
var util = require('util');


var cli;
var domain;
var output;


beforeEach(function () {
  output = [];
  cli = {on: jest.fn(), parse: jest.fn()};
  domain = {
    on: jest.fn(),
    run: jest.fn(function (fn) { fn(); })
  };
  jest.spyOn(console, 'log').mockImplementation(function () {
    output.push(util.format.apply(util, arguments));
  });
  jest.spyOn(process, 'exit').mockImplementation(function () {});

  jest.isolateModules(function () {
    jest.doMock('helmsman', function () { return jest.fn(function () { return cli; }); });
    jest.doMock('domain', function () { return {create: function () { return domain; }}; });
    require('../../bin/ummon');
  });
});

afterEach(function () {
  jest.restoreAllMocks();
});


// Everything console.error'd, without colors
function errorOutput() {
  return console.error.mock.calls.join(' ').replace(/\u001b\[\d+m/g, '');
}


// The handler bin/ummon registered for uncaught errors
function errorHandler() {
  return domain.on.mock.calls.find(function (call) { return call[0] === 'error'; })[1];
}


test('hands process.argv to helmsman inside the error domain', function () {
  expect(domain.run).toHaveBeenCalled();
  expect(cli.parse).toHaveBeenCalledWith(process.argv);
});


test('adds extra --help output', function () {
  var help = cli.on.mock.calls.find(function (call) { return call[0] === '--help'; })[1];
  help();
  expect(output).toContain('DOUBLE EXTRA HELP');
});


test('reports a refused connection without exiting', function () {
  jest.spyOn(console, 'error').mockImplementation(function () {});
  cli.url = 'http://localhost:8888';
  errorHandler()({code: 'ECONNREFUSED'});
  expect(errorOutput()).toContain('ERROR: Cannot connect to specified ummon server at (http://localhost:8888) Connection Refused');
  expect(process.exit).not.toHaveBeenCalled();
});


describe('util.isError shim for helmsman', function () {
  var original = util.isError;

  afterEach(function () {
    if (original) {
      util.isError = original;
    } else {
      delete util.isError;
    }
  });

  // Like Node 23+, where util.isError was removed
  test('adds util.isError when it is missing', function () {
    delete util.isError;
    jest.isolateModules(function () { require('../../bin/ummon'); });
    expect(util.isError(new Error('x'))).toBe(true);
    expect(util.isError(new TypeError('x'))).toBe(true);
    expect(util.isError({message: 'x'})).toBe(false);
    expect(util.isError('x')).toBe(false);
  });

  test('keeps an existing util.isError', function () {
    var existing = jest.fn();
    util.isError = existing;
    jest.isolateModules(function () { require('../../bin/ummon'); });
    expect(util.isError).toBe(existing);
  });
});


test('reports any other error and exits', function () {
  jest.spyOn(console, 'error').mockImplementation(function () {});
  errorHandler()(new Error('boom'));
  expect(errorOutput()).toContain('BLERG! An uncaught error!');
  expect(process.exit).toHaveBeenCalledWith(1);
});
