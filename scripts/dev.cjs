const http = require('node:http');
const net = require('node:net');
const { execFileSync, spawn } = require('node:child_process');
const path = require('node:path');
const electronPath = require('electron');

const ROOT = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function findAvailablePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      // Preferred port is busy; let OS assign a free ephemeral port
      const fallback = net.createServer();
      fallback.unref();
      fallback.on('error', reject);
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 5174;
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      server.close(() => resolve(preferredPort));
    });
  });
}

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for dev server at ${url}`));
          return;
        }
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: ROOT,
      stdio: 'inherit',
      shell: isWin,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

function killTree(child) {
  if (!child || child.killed) return;
  if (isWin && child.pid) {
    try {
      execFileSync('taskkill', ['/pid', String(child.pid), '/f', '/t'], {
        stdio: 'ignore',
        windowsHide: true,
        timeout: 4000,
      });
    } catch {
      // Already exited
    }
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // Ignore
    }
  }
}

async function main() {
  const port = await findAvailablePort(5173);
  const devUrl = `http://127.0.0.1:${port}`;
  console.log(`[GameOS] Starting Vite dev server on ${devUrl}...`);

  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const viteProc = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT,
      stdio: 'inherit',
    }
  );

  const cleanup = () => {
    killTree(viteProc);
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });

  try {
    await Promise.all([
      waitForServer(devUrl),
      runCommand(npmCmd, ['run', 'build:electron']),
    ]);

    console.log('[GameOS] Launching Electron...');
    const electronEnv = {
      ...process.env,
      VITE_DEV_SERVER_URL: devUrl,
    };
    delete electronEnv.ELECTRON_RUN_AS_NODE;

    const electronProc = spawn(electronPath, ['.'], {
      cwd: ROOT,
      stdio: 'inherit',
      env: electronEnv,
    });

    electronProc.on('exit', (code) => {
      cleanup();
      process.exit(code ?? 0);
    });
  } catch (err) {
    console.error('[GameOS] Dev startup failed:', err instanceof Error ? err.message : err);
    cleanup();
    process.exit(1);
  }
}

main();
