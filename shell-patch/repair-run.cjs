#!/usr/bin/env node
/* repair-run.cjs — machine-readable entrypoint for the settings-page repair button.
 *
 * The Desktop Host spawns this file without command-line switches. That is not
 * an accident: when `process.execPath` is Electron running as Node, extra
 * switches are rejected before the script starts (the same constraint the
 * runtime hook handles with DSH_THEME_AUTO_HOOK). The repair action is therefore
 * expressed as "just run this file", and `--json` is supplied here.
 *
 * It delegates every safety decision to auto.cjs: a stock shell is patched, a
 * stale revision is repaired only when the pristine backup proves that the
 * restore cannot lose another program's edits, and anything else is reported
 * without writing. No new patching logic lives here.
 */
'use strict';

const auto = require('./auto.cjs');

const args = ['--json'];
if (process.env.DSH_THEME_REPAIR_FORCE === '1') args.push('--repair');

try {
  process.exitCode = auto.main(args);
} catch (error) {
  const reason = error && error.message ? String(error.message) : String(error);
  process.stdout.write(JSON.stringify({
    tool: 'auto',
    state: 'error',
    action: 'none',
    exit: 1,
    reason,
  }) + '\n');
  process.exitCode = 1;
}
