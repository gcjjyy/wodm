module.exports = {
  apps: [
    {
      name: 'wodm',
      cwd: __dirname,
      script: process.execPath,
      args: ['--import', 'tsx', 'server/index.ts'],
      interpreter: 'none',
      exec_mode: 'fork',
      instances: 1,
      kill_timeout: 6000,
      env: { PORT: '8823', WODM_DATA: './data', NODE_ENV: 'production' },
    },
  ],
}
