// Extra alert conditions for the ummon-nagios --alertfile tests
module.exports = [
  {
    level: 'UNKNOWN',
    name: 'No tasks configured',
    isTrue: function (result) {
      return result.totalTasks === 0;
    }
  }
];
