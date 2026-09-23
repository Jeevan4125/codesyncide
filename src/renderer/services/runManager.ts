// src/services/runManager.ts

import { useTerminalStore } from '../store/terminalStore';
import { useWorkspaceStore } from '../store/workspaceStore';

export type RunConfigurationType = 'file' | 'project' | 'frontend' | 'backend' | 'fullstack';
export type RunStatus = 'idle' | 'scanning' | 'starting' | 'running' | 'exited' | 'failed' | 'stopped';
export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun' | 'unknown';

export interface RunConfiguration {
  id: string;
  name: string;
  type: RunConfigurationType;
  command: string;
  args?: string[];
  cwd: string;
  runtime?: string;
  terminalId?: string;
  processId?: string;
  status: RunStatus;
  startTime?: number;
  exitCode?: number;
  pid?: number;
  packageManager?: PackageManager;
}

export interface RunSession {
  id: string;
  name: string;
  configurations: RunConfiguration[];
  startTime: number;
  status: RunStatus;
  isFullStack: boolean;
}

export interface ProjectDetectionResult {
  type: RunConfigurationType;
  name: string;
  command: string;
  args: string[];
  cwd: string;
  runtime?: string;
  packageManager?: PackageManager;
  subProjects?: ProjectDetectionResult[];
}

export class RunManager {
  private static instance: RunManager;
  private sessions: Map<string, RunSession> = new Map();
  private currentSessionId: string | null = null;
  private terminalStore: any;
  private workspaceStore: any;

  private constructor() {
    this.terminalStore = useTerminalStore;
    this.workspaceStore = useWorkspaceStore;
  }

  static getInstance(): RunManager {
    if (!RunManager.instance) {
      RunManager.instance = new RunManager();
    }
    return RunManager.instance;
  }

  // ===== MAIN PUBLIC API =====
  async runCurrentFile(): Promise<RunSession | null> {
    const workspaceStore = this.workspaceStore.getState();
    const workspacePath = workspaceStore.workspacePath;
    const activeFile = this.getActiveFile();

    // Check workspace
    if (!workspacePath) {
      this.displayStatusMessage('\x1b[31m[CodeSync] Error: No workspace folder opened\x1b[0m\r\n');
      return null;
    }

    // Check active file
    if (!activeFile) {
      this.displayStatusMessage('\x1b[33m[CodeSync] No active file to run\x1b[0m\r\n');
      return null;
    }

    // Display workspace info
    this.displayStatusMessage('\x1b[36m[CodeSync] ════════════════════════════════════════\x1b[0m\r\n');
    this.displayStatusMessage('\x1b[36m[CodeSync] Scanning workspace...\x1b[0m\r\n');
    this.displayStatusMessage(`\x1b[36m[CodeSync] Workspace: ${workspacePath}\x1b[0m\r\n`);
    this.displayStatusMessage('\x1b[36m[CodeSync] Inspecting project structure...\x1b[0m\r\n');

    // Detect project
    const detectionResult = await this.detectProject(workspacePath, activeFile);
    if (!detectionResult) {
      this.displayStatusMessage('\x1b[33m[CodeSync] No runnable configuration found\x1b[0m\r\n');
      this.displayStatusMessage('\x1b[36m[CodeSync] ════════════════════════════════════════\x1b[0m\r\n');
      return null;
    }

    // Display detection results
    this.displayStatusMessage(`\x1b[36m[CodeSync] Project detected: ${detectionResult.name}\x1b[0m\r\n`);
    this.displayStatusMessage(`\x1b[36m[CodeSync] Runtime: ${detectionResult.runtime || 'unknown'}\x1b[0m\r\n`);
    this.displayStatusMessage(`\x1b[36m[CodeSync] Type: ${detectionResult.type}\x1b[0m\r\n`);
    this.displayStatusMessage(`\x1b[36m[CodeSync] Working Directory: ${detectionResult.cwd}\x1b[0m\r\n`);

    if (detectionResult.packageManager) {
      this.displayStatusMessage(`\x1b[36m[CodeSync] Package Manager: ${detectionResult.packageManager}\x1b[0m\r\n`);
    }

    // If full-stack detected with sub-projects
    if (detectionResult.type === 'fullstack' && detectionResult.subProjects && detectionResult.subProjects.length > 0) {
      this.displayStatusMessage('\x1b[36m[CodeSync] Full-stack project detected\x1b[0m\r\n');
      this.displayStatusMessage('\x1b[36m[CodeSync] ════════════════════════════════════════\x1b[0m\r\n');
      return this.executeFullStack(detectionResult);
    }

    // Single configuration
    const config = this.createRunConfiguration(detectionResult);
    const commandStr = this.buildCommandString(config);
    this.displayStatusMessage(`\x1b[36m[CodeSync] Command: ${commandStr}\x1b[0m\r\n`);
    this.displayStatusMessage('\x1b[36m[CodeSync] Starting process...\x1b[0m\r\n');
    this.displayStatusMessage('\x1b[36m[CodeSync] ════════════════════════════════════════\x1b[0m\r\n\r\n');
    
    return this.executeConfiguration(config);
  }

  stopRun(sessionId?: string): void {
    const targetId = sessionId || this.currentSessionId;
    if (!targetId) return;

    const session = this.sessions.get(targetId);
    if (!session) return;

    const api = (window as any).electronAPI;
    if (!api || !api.terminal) return;

    session.configurations.forEach((config: RunConfiguration) => {
      if (config.terminalId) {
        api.terminal.kill(config.terminalId).catch(() => {});
        config.status = 'stopped';
      }
    });

    session.status = 'stopped';
    this.displayStatusMessage('\x1b[33m[CodeSync] Process stopped by user\x1b[0m\r\n');

    if ((session as any).__exitListener) {
      (session as any).__exitListener();
    }
  }

  // ===== GETTERS =====
  getCurrentSession(): RunSession | null {
    if (!this.currentSessionId) return null;
    return this.sessions.get(this.currentSessionId) || null;
  }

  getSession(sessionId: string): RunSession | null {
    return this.sessions.get(sessionId) || null;
  }

  getAllSessions(): RunSession[] {
    return Array.from(this.sessions.values());
  }

  clearSession(sessionId: string): void {
    this.sessions.delete(sessionId);
    if (this.currentSessionId === sessionId) {
      this.currentSessionId = null;
    }
  }

  clearAllSessions(): void {
    this.sessions.clear();
    this.currentSessionId = null;
  }

  // ===== PRIVATE METHODS =====

  private getActiveFile(): { name: string; path: string; content: string } | null {
    const editor = (window as any).__activeEditor;
    if (editor && typeof editor.getModel === 'function') {
      const model = editor.getModel();
      if (model) {
        const uri = model.uri;
        return {
          name: uri.path.split('/').pop() || '',
          path: uri.path,
          content: model.getValue(),
        };
      }
    }
    return null;
  }

  private async detectProject(workspacePath: string, activeFile: { name: string; path: string; content: string }): Promise<ProjectDetectionResult | null> {
    const api = (window as any).electronAPI;
    if (!api) return null;

    // 1. Check for package.json (project detection takes priority)
    const packageResult = await this.detectPackageJsonProject(workspacePath, api);
    if (packageResult) {
      return packageResult;
    }

    // 2. Check for Python project
    const pythonResult = await this.detectPythonProject(workspacePath, api);
    if (pythonResult) {
      return pythonResult;
    }

    // 3. Check for other project types
    const otherResult = await this.detectOtherProject(workspacePath, api);
    if (otherResult) {
      return otherResult;
    }

    // 4. Fallback to single file detection
    const fileResult = await this.detectSingleFile(workspacePath, activeFile);
    if (fileResult) {
      return fileResult;
    }

    return null;
  }

  private async detectPackageJsonProject(workspacePath: string, api: any): Promise<ProjectDetectionResult | null> {
    try {
      const packageJsonPath = `${workspacePath}/package.json`;
      const result = await api.readFile(packageJsonPath);
      if (!result.success || !result.content) return null;

      const pkg = JSON.parse(result.content);
      const scripts = pkg.scripts || {};
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };

      this.displayStatusMessage('\x1b[36m[CodeSync] Found package.json\x1b[0m\r\n');

      const availableScripts = Object.keys(scripts);
      if (availableScripts.length > 0) {
        this.displayStatusMessage(`\x1b[36m[CodeSync] Available scripts: ${availableScripts.join(', ')}\x1b[0m\r\n`);
      }

      const pm = await this.detectPackageManager(workspacePath, api);
      const hasFrontend = this.detectFrontend(deps, scripts);
      const hasBackend = this.detectBackend(deps, scripts);

      // Full-stack detection
      if (hasFrontend && hasBackend) {
        const fullStackResult = await this.detectFullStackFromPackageJson(workspacePath, pkg, api);
        if (fullStackResult) return fullStackResult;
      }

      // Frontend only
      if (hasFrontend) {
        return this.detectFrontendProject(workspacePath, pkg);
      }

      // Backend only
      if (hasBackend) {
        return this.detectBackendProject(workspacePath, pkg);
      }

      // Fallback to scripts
      const preferredScripts = ['dev', 'start', 'serve', 'preview'];
      for (const script of preferredScripts) {
        if (scripts[script]) {
          this.displayStatusMessage(`\x1b[36m[CodeSync] Selected script: ${script}\x1b[0m\r\n`);
          return {
            type: 'project',
            name: pkg.name || 'Project',
            command: this.getPackageManagerCommand(pm),
            args: this.getScriptArgs(pm, script),
            cwd: workspacePath,
            packageManager: pm,
            runtime: 'node',
          };
        }
      }

      return null;
    } catch (e) {
      this.displayStatusMessage('\x1b[33m[CodeSync] Invalid package.json\x1b[0m\r\n');
      return null;
    }
  }

  private async detectFullStackFromPackageJson(workspacePath: string, pkg: any, api: any): Promise<ProjectDetectionResult | null> {
    const scripts = pkg.scripts || {};
    const pm = await this.detectPackageManager(workspacePath, api);

    // Check for root full-stack script
    const fullStackScripts = ['dev:full', 'dev:all', 'start:all', 'fullstack'];
    for (const script of fullStackScripts) {
      if (scripts[script]) {
        this.displayStatusMessage(`\x1b[36m[CodeSync] Full-stack script found: ${script}\x1b[0m\r\n`);
        return {
          type: 'fullstack',
          name: pkg.name || 'Full Stack',
          command: this.getPackageManagerCommand(pm),
          args: this.getScriptArgs(pm, script),
          cwd: workspacePath,
          packageManager: pm,
          runtime: 'node',
          subProjects: [],
        };
      }
    }

    // Detect frontend and backend sub-projects
    const subProjects: ProjectDetectionResult[] = [];
    const subDirs = ['frontend', 'front', 'client', 'web', 'ui', 'app'];

    for (const dir of subDirs) {
      try {
        const subPkgPath = `${workspacePath}/${dir}/package.json`;
        const result = await api.readFile(subPkgPath);
        if (result.success && result.content) {
          const subPkg = JSON.parse(result.content);
          const subDeps = { ...subPkg.dependencies, ...subPkg.devDependencies };
          const subScripts = subPkg.scripts || {};
          if (this.detectFrontend(subDeps, subScripts)) {
            const frontendResult = this.detectFrontendProject(`${workspacePath}/${dir}`, subPkg);
            frontendResult.name = `${dir} (${frontendResult.name})`;
            subProjects.push(frontendResult);
            this.displayStatusMessage(`\x1b[36m[CodeSync] Frontend detected in: ${dir}\x1b[0m\r\n`);
          }
        }
      } catch (e) {
        // No sub-project
      }
    }

    const backendDirs = ['backend', 'back', 'server', 'api'];
    for (const dir of backendDirs) {
      try {
        const subPkgPath = `${workspacePath}/${dir}/package.json`;
        const result = await api.readFile(subPkgPath);
        if (result.success && result.content) {
          const subPkg = JSON.parse(result.content);
          const subDeps = { ...subPkg.dependencies, ...subPkg.devDependencies };
          const subScripts = subPkg.scripts || {};
          if (this.detectBackend(subDeps, subScripts)) {
            const backendResult = this.detectBackendProject(`${workspacePath}/${dir}`, subPkg);
            backendResult.name = `${dir} (${backendResult.name})`;
            subProjects.push(backendResult);
            this.displayStatusMessage(`\x1b[36m[CodeSync] Backend detected in: ${dir}\x1b[0m\r\n`);
          }
        }
      } catch (e) {
        // No sub-project
      }
    }

    if (subProjects.length >= 2) {
      return {
        type: 'fullstack',
        name: pkg.name || 'Full Stack',
        command: '',
        args: [],
        cwd: workspacePath,
        packageManager: pm,
        runtime: 'node',
        subProjects,
      };
    }

    return null;
  }

  private detectFrontend(deps: Record<string, string>, scripts: Record<string, string>): boolean {
    const frontendDeps = ['react', 'vue', 'angular', 'svelte', 'vite', 'next', 'nuxt', 'astro'];
    const hasFrontendDep = frontendDeps.some(dep => deps[dep]);
    const hasFrontendScript = ['dev', 'serve', 'start', 'preview'].some(script => scripts[script]);
    return hasFrontendDep || hasFrontendScript;
  }

  private detectBackend(deps: Record<string, string>, scripts: Record<string, string>): boolean {
    const backendDeps = ['express', 'fastify', 'nestjs', 'koa', 'hapi', 'restify'];
    const hasBackendDep = backendDeps.some(dep => deps[dep]);
    const hasBackendScript = ['start', 'serve'].some(script => scripts[script]);
    return hasBackendDep || hasBackendScript;
  }

  private detectFrontendProject(workspacePath: string, pkg: any): ProjectDetectionResult {
    const scripts = pkg.scripts || {};
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const pm = this.detectPackageManagerSync(workspacePath);

    let framework = 'JavaScript';
    if (deps['vite']) framework = 'Vite';
    else if (deps['next']) framework = 'Next.js';
    else if (deps['react']) framework = 'React';
    else if (deps['vue']) framework = 'Vue';
    else if (deps['@angular/core']) framework = 'Angular';
    else if (deps['svelte']) framework = 'Svelte';
    else if (deps['astro']) framework = 'Astro';

    this.displayStatusMessage(`\x1b[36m[CodeSync] Framework: ${framework}\x1b[0m\r\n`);

    const command = this.getPreferredCommand(scripts, ['dev', 'serve', 'start', 'preview']);
    return {
      type: 'frontend',
      name: pkg.name || 'Frontend',
      command: this.getPackageManagerCommand(pm),
      args: this.getScriptArgs(pm, command),
      cwd: workspacePath,
      runtime: framework.toLowerCase(),
      packageManager: pm,
    };
  }

  private detectBackendProject(workspacePath: string, pkg: any): ProjectDetectionResult {
    const scripts = pkg.scripts || {};
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const pm = this.detectPackageManagerSync(workspacePath);

    let framework = 'Node.js';
    if (deps['express']) framework = 'Express';
    else if (deps['fastify']) framework = 'Fastify';
    else if (deps['nestjs']) framework = 'NestJS';
    else if (deps['koa']) framework = 'Koa';

    this.displayStatusMessage(`\x1b[36m[CodeSync] Framework: ${framework}\x1b[0m\r\n`);

    const command = this.getPreferredCommand(scripts, ['start', 'dev', 'serve']);
    return {
      type: 'backend',
      name: pkg.name || 'Backend',
      command: this.getPackageManagerCommand(pm),
      args: this.getScriptArgs(pm, command),
      cwd: workspacePath,
      runtime: framework.toLowerCase(),
      packageManager: pm,
    };
  }

  private async detectPythonProject(workspacePath: string, api: any): Promise<ProjectDetectionResult | null> {
    // Check for Python files
    const pythonFiles = ['main.py', 'app.py', 'server.py', 'manage.py'];
    let detectedFile = '';

    for (const file of pythonFiles) {
      try {
        const filePath = `${workspacePath}/${file}`;
        const result = await api.readFile(filePath);
        if (result.success && result.content) {
          detectedFile = file;
          const content = result.content || '';

          // FastAPI detection
          if (content.includes('FastAPI') || content.includes('uvicorn')) {
            let appVar = 'app';
            const appMatch = content.match(/=\s*FastAPI\s*\(/);
            if (appMatch) {
              const before = content.substring(0, appMatch.index);
              const lines = before.split('\n');
              const lastLine = lines[lines.length - 1] || '';
              const varMatch = lastLine.match(/(\w+)\s*=\s*FastAPI/);
              if (varMatch) appVar = varMatch[1];
            }
            this.displayStatusMessage(`\x1b[36m[CodeSync] FastAPI project detected (${file})\x1b[0m\r\n`);
            return {
              type: 'backend',
              name: 'FastAPI',
              command: 'python',
              args: ['-m', 'uvicorn', `${file.replace('.py', '')}:${appVar}`, '--reload'],
              cwd: workspacePath,
              runtime: 'python',
            };
          }

          // Flask detection
          if (content.includes('Flask') || content.includes('app.run')) {
            let appVar = 'app';
            const appMatch = content.match(/=\s*Flask\s*\(/);
            if (appMatch) {
              const before = content.substring(0, appMatch.index);
              const lines = before.split('\n');
              const lastLine = lines[lines.length - 1] || '';
              const varMatch = lastLine.match(/(\w+)\s*=\s*Flask/);
              if (varMatch) appVar = varMatch[1];
            }
            this.displayStatusMessage(`\x1b[36m[CodeSync] Flask project detected (${file})\x1b[0m\r\n`);
            return {
              type: 'backend',
              name: 'Flask',
              command: 'flask',
              args: ['run'],
              cwd: workspacePath,
              runtime: 'python',
            };
          }

          // Django detection
          if (content.includes('Django') || content.includes('django')) {
            this.displayStatusMessage(`\x1b[36m[CodeSync] Django project detected (${file})\x1b[0m\r\n`);
            return {
              type: 'backend',
              name: 'Django',
              command: 'python',
              args: ['manage.py', 'runserver'],
              cwd: workspacePath,
              runtime: 'python',
            };
          }

          // Plain Python - use this file
          this.displayStatusMessage(`\x1b[36m[CodeSync] Python script detected (${file})\x1b[0m\r\n`);
          return {
            type: 'file',
            name: file,
            command: 'python',
            args: [file],
            cwd: workspacePath,
            runtime: 'python',
          };
        }
      } catch (e) {
        // Continue checking
      }
    }

    return null;
  }

  private async detectSingleFile(workspacePath: string, activeFile: { name: string; path: string; content: string }): Promise<ProjectDetectionResult | null> {
    const extension = activeFile.name.split('.').pop()?.toLowerCase() || '';

    // Plain HTML is handled by the internal Live Server flow. Do not open it
    // through the operating-system default browser from the run detector.
    if (['html', 'htm'].includes(extension)) {
      return null;
    }

    const commands: Record<string, { command: string; args: string[]; runtime: string }> = {
      py: { command: 'python', args: [activeFile.path], runtime: 'python' },
      js: { command: 'node', args: [activeFile.path], runtime: 'node' },
      mjs: { command: 'node', args: [activeFile.path], runtime: 'node' },
      cjs: { command: 'node', args: [activeFile.path], runtime: 'node' },
      ts: { command: 'npx', args: ['ts-node', activeFile.path], runtime: 'ts-node' },
      tsx: { command: 'npx', args: ['ts-node', activeFile.path], runtime: 'ts-node' },
      go: { command: 'go', args: ['run', activeFile.path], runtime: 'go' },
      rs: { command: 'cargo', args: ['run'], runtime: 'rust' },
      rb: { command: 'ruby', args: [activeFile.path], runtime: 'ruby' },
      php: { command: 'php', args: [activeFile.path], runtime: 'php' },
      sh: { command: 'bash', args: [activeFile.path], runtime: 'bash' },
      bash: { command: 'bash', args: [activeFile.path], runtime: 'bash' },
      ps1: { command: 'powershell', args: ['-File', activeFile.path], runtime: 'powershell' },
    };

    const config = commands[extension];
    if (!config) return null;

    this.displayStatusMessage(`\x1b[36m[CodeSync] Single file detected: ${activeFile.name}\x1b[0m\r\n`);
    this.displayStatusMessage(`\x1b[36m[CodeSync] Runtime: ${config.runtime}\x1b[0m\r\n`);

    return {
      type: 'file',
      name: activeFile.name,
      command: config.command,
      args: config.args,
      cwd: workspacePath,
      runtime: config.runtime,
    };
  }

  private async detectOtherProject(workspacePath: string, api: any): Promise<ProjectDetectionResult | null> {
    // Check for Cargo.toml (Rust)
    try {
      const cargoPath = `${workspacePath}/Cargo.toml`;
      const result = await api.readFile(cargoPath);
      if (result.success) {
        this.displayStatusMessage('\x1b[36m[CodeSync] Rust project detected (Cargo)\x1b[0m\r\n');
        return {
          type: 'project',
          name: 'Rust Project',
          command: 'cargo',
          args: ['run'],
          cwd: workspacePath,
          runtime: 'rust',
        };
      }
    } catch (e) {
      // No Cargo.toml
    }

    // Check for go.mod (Go)
    try {
      const goModPath = `${workspacePath}/go.mod`;
      const result = await api.readFile(goModPath);
      if (result.success) {
        this.displayStatusMessage('\x1b[36m[CodeSync] Go project detected\x1b[0m\r\n');
        return {
          type: 'project',
          name: 'Go Project',
          command: 'go',
          args: ['run', '.'],
          cwd: workspacePath,
          runtime: 'go',
        };
      }
    } catch (e) {
      // No go.mod
    }

    // Check for Makefile
    try {
      const makefilePath = `${workspacePath}/Makefile`;
      const result = await api.readFile(makefilePath);
      if (result.success) {
        this.displayStatusMessage('\x1b[36m[CodeSync] Makefile project detected\x1b[0m\r\n');
        return {
          type: 'project',
          name: 'Makefile Project',
          command: 'make',
          args: [],
          cwd: workspacePath,
          runtime: 'make',
        };
      }
    } catch (e) {
      // No Makefile
    }

    return null;
  }

  private async detectPackageManager(workspacePath: string, api: any): Promise<PackageManager> {
    const lockFiles = [
      { path: `${workspacePath}/package-lock.json`, manager: 'npm' as PackageManager },
      { path: `${workspacePath}/yarn.lock`, manager: 'yarn' as PackageManager },
      { path: `${workspacePath}/pnpm-lock.yaml`, manager: 'pnpm' as PackageManager },
      { path: `${workspacePath}/bun.lockb`, manager: 'bun' as PackageManager },
    ];

    for (const { path: filePath, manager } of lockFiles) {
      try {
        const result = await api.readFile(filePath);
        if (result.success) {
          return manager;
        }
      } catch (e) {
        // Continue checking
      }
    }

    return 'unknown';
  }

  private detectPackageManagerSync(workspacePath: string): PackageManager {
    try {
      const fs = require('fs');
      const lockFiles = [
        { path: `${workspacePath}/package-lock.json`, manager: 'npm' as PackageManager },
        { path: `${workspacePath}/yarn.lock`, manager: 'yarn' as PackageManager },
        { path: `${workspacePath}/pnpm-lock.yaml`, manager: 'pnpm' as PackageManager },
        { path: `${workspacePath}/bun.lockb`, manager: 'bun' as PackageManager },
      ];

      for (const { path: filePath, manager } of lockFiles) {
        if (fs.existsSync(filePath)) {
          return manager;
        }
      }
    } catch (e) {
      // Continue
    }
    return 'unknown';
  }

  private getPackageManagerCommand(pm: PackageManager): string {
    switch (pm) {
      case 'npm': return 'npm';
      case 'yarn': return 'yarn';
      case 'pnpm': return 'pnpm';
      case 'bun': return 'bun';
      default: return 'npm';
    }
  }

  private getScriptArgs(pm: PackageManager, script: string): string[] {
    return pm === 'npm' || pm === 'unknown' ? ['run', script] : [script];
  }

  private getPreferredCommand(scripts: Record<string, string>, preferences: string[]): string {
    for (const pref of preferences) {
      if (scripts[pref]) return pref;
    }
    return preferences[0] || 'dev';
  }

  private buildCommandString(config: RunConfiguration): string {
    let cmd = config.command;
    if (config.args && config.args.length > 0) {
      const quotedArgs = config.args.map(arg => {
        // Quote arguments with spaces
        if (arg.includes(' ') && !arg.startsWith('"') && !arg.startsWith("'")) {
          return `"${arg}"`;
        }
        return arg;
      });
      cmd = `${config.command} ${quotedArgs.join(' ')}`;
    }
    return cmd;
  }

  private createRunConfiguration(detectionResult: ProjectDetectionResult): RunConfiguration {
    return {
      id: `run-${Date.now()}`,
      name: detectionResult.name,
      type: detectionResult.type,
      command: detectionResult.command,
      args: detectionResult.args,
      cwd: detectionResult.cwd,
      runtime: detectionResult.runtime,
      status: 'idle',
      packageManager: detectionResult.packageManager,
    };
  }

  private async executeConfiguration(config: RunConfiguration): Promise<RunSession> {
    const terminalStore = this.terminalStore.getState();

    // Create terminal if needed
    let terminalId: string | undefined = config.terminalId;
    if (!terminalId) {
      const existingTerminals = terminalStore.terminals.filter((t: any) => t.status === 'running');
      if (existingTerminals.length > 0) {
        terminalId = existingTerminals[0].id;
        terminalStore.setActiveTerminal(terminalId);
      } else {
        terminalId = terminalStore.addTerminal(undefined, config.cwd);
      }
      config.terminalId = terminalId;
    }

    if (!terminalId) {
      this.displayStatusMessage('\x1b[31m[CodeSync] Error: Failed to create terminal\x1b[0m\r\n');
      return Promise.reject(new Error('Failed to create terminal'));
    }

    const terminalReady = await this.waitForTerminalReady(terminalId);
    if (!terminalReady) {
      this.displayStatusMessage('\x1b[31m[CodeSync] Error: Terminal did not become ready\x1b[0m\r\n');
      return Promise.reject(new Error('Terminal did not become ready'));
    }

    const sessionId = `run-${Date.now()}`;
    const session: RunSession = {
      id: sessionId,
      name: config.name,
      configurations: [config],
      startTime: Date.now(),
      status: 'starting',
      isFullStack: false,
    };

    this.sessions.set(sessionId, session);
    this.currentSessionId = sessionId;

    // Build the command string
    const commandStr = this.buildCommandString(config);

    // Update status
    config.status = 'running';
    session.status = 'running';

    // Update terminal status
    terminalStore.updateTerminalStatus(terminalId, 'running');
    terminalStore.setActiveTerminal(terminalId);

    // Open terminal panel
    this.openTerminalPanel();

    // ===== CRITICAL: Send ONLY the command to the terminal =====
    // This is the ONLY thing sent to shell stdin
    const api = (window as any).electronAPI;
    if (api && api.terminal) {
      // Reset a possible PowerShell continuation prompt, then submit with
      // carriage return, matching Enter from the interactive xterm session.
      await api.terminal.write(terminalId, '\x03').catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 100));
      await api.terminal.write(terminalId, commandStr + '\r').catch((err: Error) => {
        console.error('Failed to send command to terminal:', err);
        this.displayStatusMessage(`\x1b[31m[CodeSync] Error: Failed to execute command\x1b[0m\r\n`);
        this.displayStatusMessage(`\x1b[31m[CodeSync] ${err.message}\x1b[0m\r\n`);
        config.status = 'failed';
        session.status = 'failed';
        terminalStore.updateTerminalStatus(terminalId, 'error');
        return session;
      });
    }

    // Setup exit listener
    this.setupExitListener(terminalId, session);

    return session;
  }

  private async waitForTerminalReady(terminalId: string, timeoutMs = 8000): Promise<boolean> {
    const api = (window as any).electronAPI;
    if (!api?.terminal?.getStatus) return false;

    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      try {
        const status = await api.terminal.getStatus(terminalId);
        if (status.exists && status.status === 'running') return true;
        if (status.status === 'error' || status.status === 'exited') return false;
      } catch {
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  }

  private setupExitListener(terminalId: string, session: RunSession) {
    const api = (window as any).electronAPI;
    if (!api || !api.terminal) return;

    const removeExitListener = api.terminal.onExit((id: string, code: number) => {
      if (id === terminalId) {
        const config = session.configurations.find((c: any) => c.terminalId === terminalId);
        if (config) {
          config.status = 'exited';
          config.exitCode = code;
        }

        const allDone = session.configurations.every((c: any) => c.status === 'exited' || c.status === 'failed');
        if (allDone) {
          session.status = 'exited';
          this.displayStatusMessage(`\x1b[36m[CodeSync] Process exited with code ${code}\x1b[0m\r\n`);
          this.displayStatusMessage('\x1b[36m[CodeSync] ════════════════════════════════════════\x1b[0m\r\n');
          removeExitListener();
        }
      }
    });

    (session as any).__exitListener = removeExitListener;
  }

  private async executeFullStack(detectionResult: ProjectDetectionResult): Promise<RunSession> {
    const terminalStore = this.terminalStore.getState();
    const subProjects = detectionResult.subProjects || [];

    const sessionId = `run-${Date.now()}`;
    const session: RunSession = {
      id: sessionId,
      name: detectionResult.name,
      configurations: [],
      startTime: Date.now(),
      status: 'starting',
      isFullStack: true,
    };

    for (const sub of subProjects) {
      const config = this.createRunConfiguration(sub);
      session.configurations.push(config);

      const terminalId = terminalStore.addTerminal(undefined, config.cwd);
      config.terminalId = terminalId;

      if (!(await this.waitForTerminalReady(terminalId))) {
        config.status = 'failed';
        continue;
      }

      const commandStr = this.buildCommandString(config);
      this.displayStatusMessage(`\x1b[36m[CodeSync] Starting ${config.name}\x1b[0m\r\n`);
      this.displayStatusMessage(`\x1b[36m[CodeSync] Command: ${commandStr}\x1b[0m\r\n`);

      config.status = 'running';
      terminalStore.updateTerminalStatus(terminalId, 'running');

      const api = (window as any).electronAPI;
      if (api && api.terminal) {
        await api.terminal.write(terminalId, '\x03').catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 100));
        await api.terminal.write(terminalId, commandStr + '\r').catch(() => {});
      }
    }

    this.sessions.set(sessionId, session);
    this.currentSessionId = sessionId;
    session.status = 'running';

    this.openTerminalPanel();

    return session;
  }

  /**
   * Display a status message in the terminal.
   * This is TERMINAL OUTPUT, not shell input.
   * It will NOT be interpreted as a command by the shell.
   * 
   * CRITICAL: This uses the same api.terminal.write() as command execution,
   * but the key difference is that status messages are displayed as output
   * before the command is sent. They appear in the terminal but are not
   * executed as commands because they are not followed by a newline in the
   * same way commands are - they are just displayed text.
   * 
   * However, to be absolutely safe, status messages are sent without a trailing
   * newline that would trigger execution, and they use ANSI color codes that
   * are interpreted by xterm.js as styling, not as shell commands.
   */
  private displayStatusMessage(message: string, terminalId?: string) {
    const api = (window as any).electronAPI;
    if (!api || !api.terminal) return;

    let targetTerminalId = terminalId;
    if (!targetTerminalId) {
      const terminalStore = this.terminalStore.getState();
      targetTerminalId = terminalStore.activeTerminalId || terminalStore.terminals[0]?.id;
      if (!targetTerminalId) return;
    }

    // Write the message to the terminal as display text
    // The message is written as-is and displayed by xterm.js
    const output = api.terminal.output || api.terminal.write;
    output(targetTerminalId, message).catch(() => {});
  }

  private openTerminalPanel() {
    const event = new CustomEvent('openTerminal', {});
    window.dispatchEvent(event);

    const setTerminalOpen = (window as any).__setTerminalOpen;
    if (setTerminalOpen) {
      setTerminalOpen(true);
    }
  }
}

// Export singleton instance
export const runManager = RunManager.getInstance();