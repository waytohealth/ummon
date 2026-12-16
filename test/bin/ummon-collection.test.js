var { afterEach, describe, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


// getTasks() response for collection `name` with tasks that depend on each other
function collectionResult(name) {
  return {collections: [{
    collection: name,
    config: {enabled: true},
    tasks: {
      a: {id: name + '.a', collection: name, trigger: {time: '* * * * *'}},
      b: {id: name + '.b', collection: name, trigger: {after: name + '.a', afterFailed: name + '.a'}},
      c: {id: name + '.c', collection: name, trigger: name + '.b'}
    }
  }]};
}


afterEach(function () {
  jest.restoreAllMocks();
});


describe('list', function () {
  test('lists every collection by default', function () {
    var result = runCli('ummon-collection', [], {
      client: fakeClient({getTasks: [null, {collections: [
        {collection: 'a', config: {enabled: true}, tasks: {x: {}, y: {}}},
        {collection: 'b', config: {enabled: false}, tasks: {}}
      ]}]})
    });
    expect(result.client.getTasks.mock.calls[0][0].all).toBe(true);
    expect(result.output).toContain('There are currently 2 configured collections');
    expect(result.output).toContain(' - a - 2 tasks - (enabled)');
    expect(result.output).toContain(' - b - 0 tasks - (disabled)');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-collection', [], {client: fakeClient({getTasks: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('get-config', function () {
  var config = {tasks: {a: {command: 'ls'}}};

  test('prints compact json', function () {
    var result = runCli('ummon-collection', ['get-config', 'c'], {client: fakeClient({getCollectionConfig: [null, config]})});
    expect(result.client.getCollectionConfig.mock.calls[0][0]).toBe('c');
    expect(result.output).toBe(JSON.stringify(config));
    expect(result.code).toBe(0);
  });

  test('prints indented json with --pretty', function () {
    var result = runCli('ummon-collection', ['get-config', 'c', '--pretty'], {client: fakeClient({getCollectionConfig: [null, config]})});
    expect(result.output).toBe(JSON.stringify(config, null, 2));
  });

  test('exits with an error', function () {
    var result = runCli('ummon-collection', ['get-config', 'c'], {client: fakeClient({getCollectionConfig: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('set-config', function () {
  // Run set-config and feed `chunks` through a fake stdin
  function setConfig(chunks, responses) {
    var handlers = {};
    jest.spyOn(process.stdin, 'resume').mockImplementation(function () {});
    jest.spyOn(process.stdin, 'setEncoding').mockImplementation(function () {});
    jest.spyOn(process.stdin, 'on').mockImplementation(function (event, handler) {
      handlers[event] = handler;
    });

    var result = runCli('ummon-collection', ['set-config', 'c'], {client: fakeClient(responses)});
    expect(result.client.setCollectionConfig).not.toHaveBeenCalled();

    return result.capture(function () {
      chunks.forEach(function (chunk) { handlers.data(chunk); });
      handlers.end();
    });
  }

  test('sets the config from json on stdin', function () {
    var result = setConfig(['{"tasks":', '{}}'], {
      setCollectionConfig: [null, {collections: [{collection: 'c'}]}]
    });
    expect(result.client.setCollectionConfig.mock.calls[0].slice(0, 2)).toEqual(['c', {tasks: {}}]);
    expect(result.output).toContain('Config for c collection successfully set');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = setConfig(['{}'], {setCollectionConfig: [new Error('boom')]});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('set-defaults', function () {
  test('sets the cwd', function () {
    var result = runCli('ummon-collection', ['set-defaults', 'c', '--cwd', '/srv'], {
      client: fakeClient({setCollectionDefaults: [null, {message: 'Defaults set', collection: 'c', defaults: {cwd: '/srv'}}]})
    });
    expect(result.client.setCollectionDefaults.mock.calls[0].slice(0, 2)).toEqual(['c', {cwd: '/srv'}]);
    expect(result.output).toContain('Defaults set');
    expect(result.output).toContain('Defaults for collection: c');
    expect(result.output).toContain('cwd: /srv');
    expect(result.code).toBe(0);
  });

  test('prints nothing when no defaults come back', function () {
    var result = runCli('ummon-collection', ['set-defaults', 'c', '--cwd', '/srv'], {
      client: fakeClient({setCollectionDefaults: [null, {}]})
    });
    expect(result.output).toBe('');
    expect(result.code).toBe(0);
  });

  test('requires a collection', function () {
    var result = runCli('ummon-collection', ['set-defaults']);
    expect(result.output).toContain('You must specify a collection');
    expect(result.code).toBe(1);
  });

  test('requires something to set', function () {
    var result = runCli('ummon-collection', ['set-defaults', 'c']);
    expect(result.output).toContain('You didn\'t provide any arguments to set');
    expect(result.client.setCollectionDefaults).not.toHaveBeenCalled();
    expect(result.code).toBe(1);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-collection', ['set-defaults', 'c', '--cwd', '/srv'], {
      client: fakeClient({setCollectionDefaults: [new Error('boom')]})
    });
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('get-defaults', function () {
  test('prints the defaults', function () {
    var result = runCli('ummon-collection', ['get-defaults', 'c'], {
      client: fakeClient({getCollectionDefaults: [null, {collection: 'c', defaults: {cwd: '/srv'}}]})
    });
    expect(result.client.getCollectionDefaults.mock.calls[0][0]).toBe('c');
    expect(result.output).toContain('Defaults for collection: c');
    expect(result.output).toContain('cwd: /srv');
    expect(result.code).toBe(0);
  });

  test('prints nothing when there are no defaults', function () {
    var result = runCli('ummon-collection', ['get-defaults', 'c'], {client: fakeClient({getCollectionDefaults: [null, {}]})});
    expect(result.output).toBe('');
  });

  test('exits with an error', function () {
    var result = runCli('ummon-collection', ['get-defaults', 'c'], {client: fakeClient({getCollectionDefaults: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe.each([
  ['copy'],
  ['rename']
])('%s', function (command) {
  test('moves tasks and dependent triggers to the new collection', function () {
    var result = runCli('ummon-collection', [command, 'src', 'dst'], {
      client: fakeClient({getTasks: [null, collectionResult('src')]})
    });
    expect(result.client.getTasks.mock.calls[0][0]).toEqual({collection: 'src'});
    var call = result.client.setTasks.mock.calls[0];
    expect(call[0]).toBe('dst');
    expect(call[1].collection).toBe('dst');
    expect(call[1].tasks.a.trigger).toEqual({time: '* * * * *'});
    expect(call[1].tasks.b.trigger).toEqual({after: 'dst.a', afterFailed: 'dst.a'});
    expect(call[1].tasks.c.trigger).toBe('dst.b');
    Object.keys(call[1].tasks).forEach(function (name) {
      expect(call[1].tasks[name].collection).toBe('dst');
    });
    expect(result.code).toBe(0);
  });

  test('exits when the source can\'t be read', function () {
    var result = runCli('ummon-collection', [command, 'src', 'dst'], {client: fakeClient({getTasks: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.client.setTasks).not.toHaveBeenCalled();
    expect(result.code).toBe(1);
  });

  test('exits when the new collection can\'t be saved', function () {
    var result = runCli('ummon-collection', [command, 'src', 'dst'], {
      client: fakeClient({getTasks: [null, collectionResult('src')], setTasks: [new Error('boom')]})
    });
    expect(result.output).toContain('boom');
    expect(result.client.deleteCollection).not.toHaveBeenCalled();
    expect(result.code).toBe(1);
  });
});


test('copy disables the new collection and keeps the source', function () {
  var result = runCli('ummon-collection', ['copy', 'src', 'dst'], {
    client: fakeClient({getTasks: [null, collectionResult('src')]})
  });
  var copy = result.client.setTasks.mock.calls[0][1];
  expect(copy.config.enabled).toBe(false);
  expect(copy.tasks.a.id).toBe('src.a');
  expect(result.client.deleteCollection).not.toHaveBeenCalled();
  expect(result.output).toContain('Collection dst created from src');
});


test('rename drops task ids and deletes the old collection', function () {
  var result = runCli('ummon-collection', ['rename', 'src', 'dst'], {
    client: fakeClient({getTasks: [null, collectionResult('src')]})
  });
  var renamed = result.client.setTasks.mock.calls[0][1];
  expect(renamed.config.enabled).toBe(true);
  expect(renamed.tasks.a.id).toBeUndefined();
  expect(result.client.deleteCollection.mock.calls[0][0]).toBe('src');
  expect(result.output).toContain('Collection src renamed to dst');
});


describe.each([
  ['disable', 'disableTasks', 'tasksDisabled'],
  ['enable', 'enableTasks', 'tasksEnabled']
])('%s', function (command, method, key) {
  test('lists the affected tasks', function () {
    var response = {message: 'Collection c ' + command + 'd'};
    response[key] = ['c.a', 'c.b'];
    var responses = {};
    responses[method] = [null, response];
    var result = runCli('ummon-collection', [command, 'c'], {client: fakeClient(responses)});
    expect(result.client[method].mock.calls[0][0]).toEqual({collection: 'c'});
    expect(result.output).toContain('Collection c ' + command + 'd');
    expect(result.output).toContain('The following tasks have been ' + command + 'd:');
    expect(result.output).toContain(' - c.a\n - c.b');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var responses = {};
    responses[method] = [new Error('boom')];
    var result = runCli('ummon-collection', [command, 'c'], {client: fakeClient(responses)});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('delete', function () {
  test('deletes the collection', function () {
    var result = runCli('ummon-collection', ['delete', 'c']);
    expect(result.client.deleteCollection.mock.calls[0][0]).toBe('c');
    expect(result.output).toContain('Collection succesfully deleted');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-collection', ['delete', 'c'], {client: fakeClient({deleteCollection: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});
