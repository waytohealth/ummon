var { beforeEach, describe, expect, jest, test } = require('@jest/globals');

jest.mock('restify-clients', function () {
  return { createJsonClient: jest.fn() };
});

var restify = require('restify-clients');
var createClient = require('../client');

var api;
var client;


// Make api[method] invoke its callback with (err, req, res, result)
function respond(method, err, res, result) {
  api[method].mockImplementation(function () {
    var callback = arguments[arguments.length - 1];
    callback(err, {}, res, result);
  });
}


beforeEach(function () {
  api = {
    get: jest.fn(),
    put: jest.fn(),
    post: jest.fn(),
    del: jest.fn(),
    basicAuth: jest.fn()
  };
  restify.createJsonClient.mockReset();
  restify.createJsonClient.mockReturnValue(api);
  client = createClient();
});


describe('configure', function () {
  test('uses defaults when no options are given', function () {
    expect(restify.createJsonClient).toHaveBeenCalledWith({
      version: '*',
      url: 'http://localhost:8888',
      timeout: 1
    });
    expect(api.basicAuth).not.toHaveBeenCalled();
  });

  test('passes url, retry and timeout through', function () {
    client.configure({url: 'http://example.com', retry: 3, timeout: 5});
    expect(restify.createJsonClient).toHaveBeenLastCalledWith({
      version: '*',
      url: 'http://example.com',
      retry: {retries: 3},
      timeout: 5
    });
  });

  test('authenticates when username and password are given', function () {
    createClient({username: 'user', password: 'pass'});
    expect(api.basicAuth).toHaveBeenCalledWith('user', 'pass');
  });

  test('does not authenticate with only a username', function () {
    createClient({username: 'user'});
    expect(api.basicAuth).not.toHaveBeenCalled();
  });
});


test('basicAuth delegates to the restify client', function () {
  client.basicAuth('user', 'pass');
  expect(api.basicAuth).toHaveBeenCalledWith('user', 'pass');
});


describe('simple GET requests', function () {
  test.each([
    ['getStatus', '/status'],
    ['getConfig', '/config'],
    ['getQueue', '/queue']
  ])('%s requests %s', function (method, url) {
    var err = new Error('nope');
    respond('get', err, {}, {ok: true});
    var callback = jest.fn();
    client[method](callback);
    expect(api.get.mock.calls[0][0]).toBe(url);
    expect(callback).toHaveBeenCalledWith(err, {ok: true});
  });
});


test('setConfig puts options as a query string', function () {
  respond('put', null, {}, {paused: true});
  var callback = jest.fn();
  client.setConfig({pause: true}, callback);
  expect(api.put.mock.calls[0][0]).toBe('/config?pause=true');
  expect(callback).toHaveBeenCalledWith(null, {paused: true});
});


describe('clearQueue', function () {
  test('clears the whole queue without a task', function () {
    respond('del', null, {}, 'cleared');
    var callback = jest.fn();
    client.clearQueue(null, callback);
    expect(api.del.mock.calls[0][0]).toBe('/queue/clear');
    expect(callback).toHaveBeenCalledWith(null, 'cleared');
  });

  test('clears a single task', function () {
    respond('del', null, {}, 'cleared');
    client.clearQueue('ummon.hello', jest.fn());
    expect(api.del.mock.calls[0][0]).toBe('/queue/clear?task=ummon.hello');
  });
});


describe('showLog', function () {
  test('accepts just a callback', function () {
    respond('get', null, {body: 'log lines'});
    var callback = jest.fn();
    client.showLog(callback);
    expect(api.get.mock.calls[0][0]).toBe('/log');
    expect(callback).toHaveBeenCalledWith(null, 'log lines');
  });

  test('builds a query from known options only', function () {
    respond('get', null, {body: ''});
    client.showLog({filter: 'x', from: 'y', bogus: 'z'}, jest.fn());
    expect(api.get.mock.calls[0][0]).toBe('/log?filter=x&from=y');
  });

  test('passes errors through', function () {
    var err = new Error('nope');
    respond('get', err);
    var callback = jest.fn();
    client.showLog({}, callback);
    expect(callback).toHaveBeenCalledWith(err);
  });
});


describe('collections', function () {
  test.each([
    ['getCollectionConfig', 'get', '/collections/c'],
    ['getCollectionDefaults', 'get', '/collections/c/defaults']
  ])('%s requests %s', function (method, verb, url) {
    respond(verb, null, {}, {result: 1});
    var callback = jest.fn();
    client[method]('c', callback);
    expect(api[verb].mock.calls[0][0]).toBe(url);
    expect(callback).toHaveBeenCalledWith(null, {result: 1});
  });

  test.each([
    ['setCollectionConfig', '/collections/c'],
    ['setCollectionDefaults', '/collections/c/defaults'],
    ['setTasks', '/collections/c']
  ])('%s puts to %s', function (method, url) {
    respond('put', null, {}, {result: 1});
    var callback = jest.fn();
    client[method]('c', {cwd: '/'}, callback);
    expect(api.put.mock.calls[0][0]).toBe(url);
    expect(api.put.mock.calls[0][1]).toEqual({cwd: '/'});
    expect(callback).toHaveBeenCalledWith(null, {result: 1});
  });

  test('deleteCollection', function () {
    var err = new Error('nope');
    respond('del', err);
    var callback = jest.fn();
    client.deleteCollection('c', callback);
    expect(api.del.mock.calls[0][0]).toBe('/collections/c');
    expect(callback).toHaveBeenCalledWith(err);
  });
});


describe.each([
  ['enableTasks', 'enable'],
  ['disableTasks', 'disable']
])('%s', function (method, action) {
  test('targets a collection', function () {
    respond('put', null, {statusCode: 200}, 'ok');
    var callback = jest.fn();
    client[method]({collection: 'c'}, callback);
    expect(api.put.mock.calls[0][0]).toBe('/collections/c/' + action);
    expect(callback).toHaveBeenCalledWith(null, 'ok');
  });

  test('targets a task', function () {
    respond('put', null, {statusCode: 200}, 'ok');
    client[method]({task: 'c.t'}, jest.fn());
    expect(api.put.mock.calls[0][0]).toBe('/tasks/c.t/' + action);
  });

  test('errors without a collection or task', function () {
    var callback = jest.fn();
    client[method]({}, callback);
    expect(api.put).not.toHaveBeenCalled();
    expect(callback.mock.calls[0][0].message).toBe('You did not specify a collection or task to ' + action);
  });

  test('errors on a 304 response', function () {
    respond('put', null, {statusCode: 304}, undefined);
    var callback = jest.fn();
    client[method]({task: 'c.t'}, callback);
    expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
  });

  // BUG: res.statusCode is read before checking err, so a connection error
  // (no response) throws a TypeError instead of reaching the callback
  test.failing('passes connection errors through', function () {
    var err = new Error('ECONNREFUSED');
    respond('put', err, undefined, undefined);
    var callback = jest.fn();
    client[method]({task: 'c.t'}, callback);
    expect(callback).toHaveBeenCalledWith(err, undefined);
  });
});


test('enableTasks says the collection is already enabled on a 304', function () {
  respond('put', null, {statusCode: 304}, undefined);
  var callback = jest.fn();
  client.enableTasks({task: 'c.t'}, callback);
  expect(callback.mock.calls[0][0].message).toBe('Collection already enabled');
});


describe('getTasks', function () {
  test('accepts just a callback and lists all tasks', function () {
    respond('get', null, {}, ['task']);
    var callback = jest.fn();
    client.getTasks(callback);
    expect(api.get.mock.calls[0][0]).toBe('/tasks');
    expect(callback).toHaveBeenCalledWith(null, ['task']);
  });

  test('gets a collection', function () {
    respond('get', null, {}, {});
    client.getTasks({collection: 'c'}, jest.fn());
    expect(api.get.mock.calls[0][0]).toBe('/collections/c');
  });

  test('gets a task', function () {
    respond('get', null, {}, {});
    client.getTasks({task: 'c.t'}, jest.fn());
    expect(api.get.mock.calls[0][0]).toBe('/tasks/c.t');
  });

  test('strips a trailing wildcard from a task', function () {
    respond('get', null, {}, {});
    client.getTasks({task: 'c.*'}, jest.fn());
    expect(api.get.mock.calls[0][0]).toBe('/tasks/c');
  });

  test('passes errors through', function () {
    var err = new Error('nope');
    respond('get', err);
    var callback = jest.fn();
    client.getTasks({}, callback);
    expect(callback).toHaveBeenCalledWith(err);
  });
});


describe('tasks', function () {
  test('createTask posts the config', function () {
    respond('post', null, {}, {message: 'created'});
    var callback = jest.fn();
    client.createTask({name: 't'}, callback);
    expect(api.post.mock.calls[0].slice(0, 2)).toEqual(['/tasks/new', {name: 't'}]);
    expect(callback).toHaveBeenCalledWith(null, {message: 'created'});
  });

  test('createTask passes errors through', function () {
    var err = new Error('nope');
    respond('post', err);
    var callback = jest.fn();
    client.createTask({}, callback);
    expect(callback).toHaveBeenCalledWith(err);
  });

  test('updateTask puts the config', function () {
    respond('put', null, {}, {message: 'updated'});
    var callback = jest.fn();
    client.updateTask('c.t', {command: 'ls'}, callback);
    expect(api.put.mock.calls[0].slice(0, 2)).toEqual(['/tasks/c.t', {command: 'ls'}]);
    expect(callback).toHaveBeenCalledWith(null, {message: 'updated'});
  });

  test('updateTask passes errors through', function () {
    var err = new Error('nope');
    respond('put', err);
    var callback = jest.fn();
    client.updateTask('c.t', {}, callback);
    expect(callback).toHaveBeenCalledWith(err);
  });

  test('deleteTask', function () {
    respond('del', null);
    var callback = jest.fn();
    client.deleteTask('c.t', callback);
    expect(api.del.mock.calls[0][0]).toBe('/tasks/c.t');
    expect(callback).toHaveBeenCalledWith(null);
  });

  test('run posts the task', function () {
    respond('post', null);
    var callback = jest.fn();
    client.run('c.t', callback);
    expect(api.post.mock.calls[0].slice(0, 2)).toEqual(['/run', {task: 'c.t'}]);
    expect(callback).toHaveBeenCalledWith(null);
  });
});
