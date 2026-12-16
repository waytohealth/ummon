var { afterEach, describe, expect, jest, test } = require('@jest/globals');
var { fakeClient, runCli } = require('../helpers/cli');


function task(overrides) {
  return Object.assign({id: 'c.t', command: 'ls', recentExitCodes: []}, overrides);
}


// getTasks() response containing a single task named `name` in collection c
function tasksResult(name, trigger) {
  var tasks = {};
  tasks[name] = {collection: 'c', name: name, command: 'ls', trigger: trigger};
  return {collections: [{collection: 'c', tasks: tasks}]};
}


afterEach(function () {
  jest.restoreAllMocks();
});


describe('show', function () {
  test('lists every collection and task by default', function () {
    var result = runCli('ummon-task', [], {
      client: fakeClient({getTasks: [null, {collections: [
        {collection: 'a', config: {enabled: false}, defaults: {cwd: '/a'}, tasks: {t: task({id: 'a.t'})}},
        {collection: 'b', config: {}, defaults: {}, tasks: {}}
      ]}]})
    });
    expect(result.client.getTasks.mock.calls[0][0].task).toBeUndefined();
    expect(result.output).toContain('Collection: a (disabled)');
    expect(result.output).toContain('Default cwd: /a');
    expect(result.output).toContain('a.t: $ ls');
    expect(result.output).toContain('Collection: b');
    expect(result.output).not.toContain('Collection: b (disabled)');
    expect(result.code).toBe(0);
  });

  test('shows a single task', function () {
    var result = runCli('ummon-task', ['c.t'], {client: fakeClient({getTasks: [null, {task: task()}]})});
    expect(result.client.getTasks.mock.calls[0][0].task).toBe('c.t');
    expect(result.output).toContain('c.t: $ ls');
    expect(result.output).not.toContain('Collection:');
    expect(result.code).toBe(0);
  });

  test('prints raw json with --raw', function () {
    var result = runCli('ummon-task', ['--raw'], {client: fakeClient({getTasks: [null, {task: task()}]})});
    expect(result.output).toContain("command: 'ls'");
    expect(result.output).not.toContain('c.t: $ ls');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-task', [], {client: fakeClient({getTasks: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });

  test('prints examples with --help', function () {
    var result = runCli('ummon-task', ['--help']);
    expect(result.output).toContain('$ ummon task create app1.name --command "deploy --prod"');
  });
});


describe('create', function () {
  var created = [null, {message: 'Task c.t successfully created', task: task()}];

  test('creates a task from the options', function () {
    var result = runCli('ummon-task', [
      'create', 'c.t', '--command', 'ls', '--cwd', '/home', '--description', 'Lists', '--trigger.time', '* * * * *'
    ], {client: fakeClient({createTask: created})});
    expect(result.client.configure).toHaveBeenCalled();
    expect(result.client.createTask.mock.calls[0][0]).toEqual({
      collection: 'c',
      name: 't',
      command: 'ls',
      cwd: '/home',
      description: 'Lists',
      trigger: {time: '* * * * *'}
    });
    expect(result.output).toContain('Task c.t successfully created');
    expect(result.output).toContain('c.t: $ ls');
    expect(result.code).toBe(0);
  });

  test('accepts a plain trigger', function () {
    var result = runCli('ummon-task', ['create', 'c.t', '--command', 'ls', '--trigger', 'c.other'], {
      client: fakeClient({createTask: created})
    });
    expect(result.client.createTask.mock.calls[0][0].trigger).toBe('c.other');
  });

  test('rejects a task id without a collection', function () {
    var result = runCli('ummon-task', ['create', 't', '--command', 'ls']);
    expect(result.output).toContain('(t) is not a correct task id');
    expect(result.client.createTask).not.toHaveBeenCalled();
    expect(result.code).toBe(1);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-task', ['create', 'c.t'], {client: fakeClient({createTask: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('update', function () {
  test('updates only the given options', function () {
    var result = runCli('ummon-task', ['update', 'c.t', '--command', 'pwd', '--trigger.after', 'c.other'], {
      client: fakeClient({updateTask: [null, {message: 'Task c.t successfully updated', task: task()}]})
    });
    expect(result.client.updateTask.mock.calls[0].slice(0, 2)).toEqual([
      'c.t', {command: 'pwd', trigger: {after: 'c.other'}}
    ]);
    expect(result.output).toContain('Task c.t successfully updated');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-task', ['update', 'c.t'], {client: fakeClient({updateTask: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe.each([
  ['copy', false],
  ['rename', true]
])('%s', function (command, deletesSource) {
  var created = [null, {message: 'created', task: task()}];

  test('points dependent triggers at the new task', function () {
    var result = runCli('ummon-task', [command, 'c.src', 'd.dst'], {
      client: fakeClient({
        getTasks: [null, tasksResult('src', {after: 'c.src', afterFailed: 'c.src'})],
        createTask: created
      })
    });
    expect(result.client.getTasks.mock.calls[0][0]).toEqual({task: 'c.src'});
    var newTask = result.client.createTask.mock.calls[0][0];
    expect(newTask.collection).toBe('d');
    expect(newTask.name).toBe('dst');
    expect(newTask.trigger).toEqual({after: 'd.dst', afterFailed: 'd.dst'});
    expect(result.client.deleteTask.mock.calls.length).toBe(deletesSource ? 1 : 0);
    expect(result.output).toContain('created');
    expect(result.code).toBe(0);
  });

  test('rewrites a plain trigger and leaves a timer alone', function () {
    var result = runCli('ummon-task', [command, 'c.src', 'd.dst'], {
      client: fakeClient({getTasks: [null, tasksResult('src', 'c.src')], createTask: created})
    });
    expect(result.client.createTask.mock.calls[0][0].trigger).toBe('d.dst');

    result = runCli('ummon-task', [command, 'c.src', 'd.dst'], {
      client: fakeClient({getTasks: [null, tasksResult('src', {time: '* * * * *'})], createTask: created})
    });
    expect(result.client.createTask.mock.calls[0][0].trigger).toEqual({time: '* * * * *'});
  });

  test('exits with an error', function () {
    var result = runCli('ummon-task', [command, 'c.src', 'd.dst'], {client: fakeClient({getTasks: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


test('copy disables the new task', function () {
  var result = runCli('ummon-task', ['copy', 'c.src', 'd.dst'], {
    client: fakeClient({getTasks: [null, tasksResult('src', 'x')], createTask: [null, {message: '', task: task()}]})
  });
  expect(result.client.createTask.mock.calls[0][0].enabled).toBe(false);
});


test('copy rejects a task id without a collection', function () {
  var result = runCli('ummon-task', ['copy', 'c.src', 'dst']);
  expect(result.output).toContain('(dst) is not a correct task id');
  expect(result.client.getTasks).not.toHaveBeenCalled();
  expect(result.code).toBe(1);
});


test('rename deletes the old task before creating the new one', function () {
  var result = runCli('ummon-task', ['rename', 'c.src', 'c.dst'], {
    client: fakeClient({getTasks: [null, tasksResult('src', 'x')], createTask: [null, {message: '', task: task()}]})
  });
  expect(result.client.deleteTask.mock.calls[0][0]).toBe('c.src');
  expect(result.client.deleteTask.mock.invocationCallOrder[0])
    .toBeLessThan(result.client.createTask.mock.invocationCallOrder[0]);
});


describe.each([
  ['disable', 'disableTasks', []],
  ['enable', 'enableTasks', ['The following tasks have been enabled:']]
])('%s', function (command, method, extraOutput) {
  test('prints the server message', function () {
    var responses = {};
    responses[method] = [null, {message: 'Task c.t ' + command + 'd'}];
    var result = runCli('ummon-task', [command, 'c.t'], {client: fakeClient(responses)});
    expect(result.client[method].mock.calls[0][0]).toEqual({task: 'c.t'});
    expect(result.output).toContain('Task c.t ' + command + 'd');
    extraOutput.forEach(function (line) {
      expect(result.output).toContain(line);
    });
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var responses = {};
    responses[method] = [new Error('boom')];
    var result = runCli('ummon-task', [command, 'c.t'], {client: fakeClient(responses)});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});


describe('delete', function () {
  test('deletes the task', function () {
    var result = runCli('ummon-task', ['delete', 'c.t']);
    expect(result.client.deleteTask.mock.calls[0][0]).toBe('c.t');
    expect(result.output).toContain('Task successfully deleted');
    expect(result.code).toBe(0);
  });

  test('exits with an error', function () {
    var result = runCli('ummon-task', ['delete', 'c.t'], {client: fakeClient({deleteTask: [new Error('boom')]})});
    expect(result.output).toContain('boom');
    expect(result.code).toBe(1);
  });
});
