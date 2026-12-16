var { jest } = require('@jest/globals');
var util = require('util');


var CLIENT_METHODS = [
  'getStatus', 'getConfig', 'setConfig', 'getQueue', 'clearQueue', 'showLog',
  'getCollectionConfig', 'setCollectionConfig', 'getCollectionDefaults',
  'setCollectionDefaults', 'setTasks', 'enableTasks', 'disableTasks',
  'getTasks', 'createTask', 'updateTask', 'deleteTask', 'deleteCollection', 'run'
];


// Thrown in place of process.exit so execution stops where the CLI would
function Exit(code) {
  this.code = code;
}


/**
 * A fake API client whose methods call back synchronously
 *
 * @param  {Object} responses Callback args per method, eg: {getStatus: [null, status]}
 */
exports.fakeClient = function (responses) {
  responses = responses || {};
  var client = {configure: jest.fn(), basicAuth: jest.fn()};
  CLIENT_METHODS.forEach(function (method) {
    client[method] = jest.fn(function () {
      var callback = arguments[arguments.length - 1];
      callback.apply(null, responses[method] || [null, {}]);
    });
  });
  return client;
};


/**
 * Run a bin script in-process with a fake client and captured output
 *
 * Returns a result whose `exited`/`code` say whether and how process.exit was
 * called, and whose `output` is everything printed (without colors). Use
 * `result.capture(fn)` to trigger async work (timers, stdin) that may exit.
 *
 * @param  {String} name    The bin script, eg: 'ummon-status'
 * @param  {Array}  args    CLI arguments
 * @param  {Object} options client: fake client, rc: ~/.ummonrc contents
 */
exports.runCli = function (name, args, options) {
  options = options || {};
  var client = options.client || exports.fakeClient();
  var lines = [];
  var result = {client: client, exited: false, code: undefined};

  function record() {
    lines.push(util.format.apply(util, arguments));
  }

  jest.spyOn(console, 'log').mockImplementation(record);
  jest.spyOn(console, 'error').mockImplementation(record);
  jest.spyOn(console, 'warn').mockImplementation(function () {});
  jest.spyOn(process.stdout, 'write').mockImplementation(function (s) {
    lines.push(String(s));
    return true;
  });
  jest.spyOn(process, 'exit').mockImplementation(function (code) {
    throw new Exit(code);
  });

  result.capture = function (fn) {
    try {
      fn();
    } catch (e) {
      if (!(e instanceof Exit)) { throw e; }
      result.exited = true;
      result.code = e.code || 0;
    }
    return result;
  };

  Object.defineProperty(result, 'output', {
    get: function () {
      return lines.join('\n').replace(/\u001b\[\d+m/g, '');
    }
  });

  return result.capture(function () {
    jest.isolateModules(function () {
      result.ummon = jest.fn(function () { return client; });
      jest.doMock('../../client', function () { return result.ummon; });
      jest.doMock('rc', function () {
        return jest.fn(function () { return options.rc || {}; });
      });
      require('../../bin/' + name).run(['node', name].concat(args || []));
    });
  });
};
