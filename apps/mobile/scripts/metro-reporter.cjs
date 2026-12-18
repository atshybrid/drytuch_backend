const TerminalReporter = require('metro/src/lib/TerminalReporter');

const RNSVG = /Codegen didn't run for RNSVG/i;

class FilteredMetroReporter extends TerminalReporter {
  update(event) {
    if (event.type === 'client_log') {
      const data = event.data;
      const line = Array.isArray(data) ? data.join(' ') : String(data ?? '');
      if (RNSVG.test(line)) return;
    }
    super.update(event);
  }
}

module.exports = FilteredMetroReporter;
