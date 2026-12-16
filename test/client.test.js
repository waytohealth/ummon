var { beforeAll, afterAll, expect, test } = require('@jest/globals');
var http = require('http');
var spawnSync = require('child_process').spawnSync;


var testCollection = 'ummon-client-test';
var ummon = require('../client')({url: 'http://localhost:8888'});
var config;


// These are integration tests against a live ummon server on localhost:8888.
// Jest registers tests synchronously, so probe for the server in a child
// process up front and skip the whole suite if nothing is listening.
// Set UMMON_REQUIRE_SERVER=1 (e.g. in CI with a server) to never skip.
function serverIsUp() {
  var probe = spawnSync(process.execPath, ['-e',
    "var r = require('http').get({port: 8888, path: '/status', timeout: 2000}," +
    "  function () { process.exit(0); });" +
    "r.on('timeout', function () { process.exit(1); });" +
    "r.on('error', function () { process.exit(1); });"
  ], {timeout: 5000});
  return probe.status === 0;
}

var serverUp = process.env.UMMON_REQUIRE_SERVER === '1' || serverIsUp();
var testIfServer = serverUp ? test : test.skip;


// Clear out the test collection on the server. Rejects on connection
// error -- probably no server running
function deleteTestCollection() {
  return new Promise(function (resolve, reject) {
    http.request({
      port: 8888,
      method: 'DELETE',
      path: '/collections/' + testCollection
    }, function (res) {
      res.resume();
      res.on('end', resolve);
    }).on('error', reject).end();
  });
}


if (serverUp) {
  beforeAll(function () {
    return deleteTestCollection();
  });

  afterAll(function () {
    return deleteTestCollection();
  });
}


testIfServer('Create a task', function (done) {
  var task = {
    name: 'hello',
    collection: testCollection,
    command: 'echo hello',
    trigger: {time: '* * * * *'}
  };
  ummon.createTask(task, function (err, data) {
    try {
      expect(err).toBeFalsy();
      expect(data.message).toBe('Task ' + testCollection + '.hello successfully created');
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Get a task', function (done) {
  ummon.getTasks({task: testCollection + '.hello'}, function (err, data) {
    try {
      expect(err).toBeFalsy();
      expect(data.collections[0].tasks.hello.command).toBe('echo hello');
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Get collection config', function (done) {
  ummon.getCollectionConfig(testCollection, function (err, data) {
    try {
      expect(err).toBeFalsy();
      expect(data.tasks.hello.command).toBe('echo hello');
      // Save config for the set config test
      config = data;
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Delete the collection', function (done) {
  ummon.deleteCollection(testCollection, function (err) {
    try {
      expect(err).toBeFalsy();
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Set collection config', function (done) {
  ummon.setCollectionConfig(testCollection, config, function (err, data) {
    try {
      expect(err).toBeFalsy();
      expect(data.collections[0].tasks.hello.command).toBe('echo hello');
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Manually run a task', function (done) {
  ummon.run(testCollection + '.hello', function (err) {
    try {
      expect(err).toBeFalsy();
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Manually run a one-off command', function (done) {
  ummon.run('echo hello', function (err) {
    try {
      expect(err).toBeFalsy();
      done();
    } catch (e) {
      done(e);
    }
  });
});


testIfServer('Return logs', function (done) {
  // Only grab the logs from a second ago
  var aSecondAgo = new Date(Date.now() - 1000);
  ummon.showLog({from: aSecondAgo.toISOString()}, function (err) {
    try {
      expect(err).toBeFalsy();
      done();
    } catch (e) {
      done(e);
    }
  });
});
