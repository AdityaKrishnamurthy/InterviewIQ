const { spawnSync } = require('node:child_process');

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error('Run this script through npm test.');
  process.exit(1);
}

for (const workspace of ['server', 'client']) {
  const args = workspace === 'server' ? process.argv.slice(2) : [];
  const result = spawnSync(process.execPath, [npmCli, 'run', 'test', `--workspace=${workspace}`, '--', ...args], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
