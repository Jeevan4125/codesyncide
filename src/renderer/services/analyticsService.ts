// src/renderer/services/analyticsService.ts

import { useAnalyticsStore } from '../store/analyticsStore';
import { useProjectMapStore } from '../store/projectMapStore';
import { useTaskStore } from '../store/taskStore';
import { useSnapshotStore } from '../store/snapshotStore';
import { useNotificationStore } from '../store/notificationStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { projectMapService } from './projectMapService';
import { notificationService } from './notificationService';
import {
  ProjectAnalytics,
  LanguageMetric,
  DependencyMetrics,
  ComplexityMetrics,
  TechnicalDebtMetrics,
  TodoItem,
  TaskAnalytics,
  SnapshotAnalytics,
  ActivityAnalytics,
  GitAnalytics,
  DiagnosticsAnalytics,
  CodeHotspot,
  DeveloperRecommendation,
  ProjectHealth,
} from '../types/analytics';
import { ProjectMapNode } from '../types/projectMap';

class AnalyticsService {
  private static instance: AnalyticsService;
  private analysisInProgress = false;
  private lastFullAnalysis = 0;
  private cache = new Map<string, any>();

  private constructor() {}

  static getInstance(): AnalyticsService {
    if (!AnalyticsService.instance) {
      AnalyticsService.instance = new AnalyticsService();
    }
    return AnalyticsService.instance;
  }

  // ===== Main Analysis =====
  async analyzeProject(deep: boolean = false): Promise<ProjectAnalytics | null> {
    const store = useAnalyticsStore.getState();
    const workspaceStore = useWorkspaceStore.getState();
    const workspacePath = workspaceStore.workspacePath;

    if (!workspacePath) {
      store.setError('No project open');
      return null;
    }

    if (this.analysisInProgress) {
      return null;
    }

    this.analysisInProgress = true;
    store.setLoading(true);
    store.setError(null);

    try {
      const cacheKey = `${workspacePath}-${deep ? 'deep' : 'quick'}`;
      if (!deep && this.cache.has(cacheKey)) {
        const cached = this.cache.get(cacheKey);
        const now = Date.now();
        if (now - cached.timestamp < 30000) {
          store.setAnalytics(cached.data);
          this.analysisInProgress = false;
          store.setLoading(false);
          return cached.data;
        }
      }

      if (deep) {
        await projectMapService.scanProject(true);
      }

      const analytics = await this.buildAnalytics(workspacePath, deep);

      this.cache.set(cacheKey, {
        data: analytics,
        timestamp: Date.now(),
      });

      store.setAnalytics(analytics);
      this.analysisInProgress = false;
      store.setLoading(false);
      this.lastFullAnalysis = Date.now();

      notificationService.notify(
        '📊 Analytics Updated',
        `Analyzed ${analytics.files} files, ${analytics.languages.length} languages`,
        'success',
        'Analytics'
      );

      return analytics;

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      store.setError(errorMsg);
      this.analysisInProgress = false;
      store.setLoading(false);

      notificationService.notify(
        '❌ Analytics Failed',
        errorMsg,
        'error',
        'Analytics'
      );

      return null;
    }
  }

  // ===== Build Complete Analytics =====
  private async buildAnalytics(workspacePath: string, deep: boolean): Promise<ProjectAnalytics> {
    const projectMapStore = useProjectMapStore.getState();
    const taskStore = useTaskStore.getState();
    const snapshotStore = useSnapshotStore.getState();
    const notificationStore = useNotificationStore.getState();

    const nodes = projectMapStore.nodes;
    const edges = projectMapStore.edges;
    const tasks = taskStore.getTasks();
    const snapshots = snapshotStore.getSnapshots();
    const notifications = notificationStore.notifications;

    const fileNodes = nodes.filter(n => 
      n.type === 'file' || n.type === 'component' || n.type === 'service' || 
      n.type === 'store' || n.type === 'api' || n.type === 'electron' || 
      n.type === 'config' || n.type === 'test'
    );
    const folderNodes = nodes.filter(n => n.type === 'folder');

    const fileMetrics = await this.analyzeFilesDeep(fileNodes, deep);

    const languages = await this.detectLanguagesDeep(fileNodes, deep);

    const architecture = this.analyzeArchitecture(nodes, edges);

    const dependencyMetrics = this.calculateDependencyMetricsDeep(nodes, edges);

    const complexityMetrics = this.calculateComplexityDeep(nodes, fileMetrics);

    const { technicalDebt, todos } = await this.detectTechnicalDebtDeep(nodes, edges, fileMetrics);

    const taskAnalytics = this.calculateTaskAnalyticsDeep(tasks);

    const snapshotAnalytics = this.calculateSnapshotAnalyticsDeep(snapshots);

    const activityAnalytics = this.calculateActivityAnalyticsDeep(notifications);

    const gitAnalytics = await this.getGitAnalyticsDeep(workspacePath);

    const diagnosticsAnalytics = await this.getDiagnosticsAnalyticsDeep();

    const hotspots = this.calculateHotspotsDeep(nodes, edges, fileMetrics);

    const mostConnected = this.getMostConnectedDeep(nodes, edges);

    const largestFiles = this.getLargestFilesDeep(fileNodes, fileMetrics);

    const changeFrequency = this.analyzeChangeFrequency(notifications, fileNodes);

    const coupling = this.analyzeModuleCoupling(nodes, edges);

    const codeQuality = this.analyzeCodeQuality(fileMetrics);

    const health = this.calculateHealthScoreDeep({
      components: architecture.components,
      services: architecture.services,
      apis: architecture.apis,
      stores: architecture.stores,
      dependencies: dependencyMetrics,
      complexity: complexityMetrics,
      technicalDebt,
      tasks: taskAnalytics,
      diagnostics: diagnosticsAnalytics,
      codeQuality,
      coupling,
    });

    const recommendations = this.generateRecommendationsDeep({
      nodes,
      edges,
      files: fileNodes.length,
      dependencies: dependencyMetrics,
      complexity: complexityMetrics,
      technicalDebt,
      todos,
      tasks: taskAnalytics,
      diagnostics: diagnosticsAnalytics,
      health,
      hotspots,
      coupling,
      changeFrequency,
    });

    return {
      files: fileNodes.length,
      folders: folderNodes.length,
      lines: fileMetrics.totalLines,
      codeLines: fileMetrics.codeLines,
      commentLines: fileMetrics.commentLines,
      blankLines: fileMetrics.blankLines,
      languages,
      components: architecture.components,
      services: architecture.services,
      apis: architecture.apis,
      stores: architecture.stores,
      dependencies: dependencyMetrics,
      complexity: complexityMetrics,
      technicalDebt,
      todos,
      tasks: taskAnalytics,
      snapshots: snapshotAnalytics,
      activity: activityAnalytics,
      git: gitAnalytics,
      diagnostics: diagnosticsAnalytics,
      hotspots,
      mostConnected,
      largestFiles,
      health,
      recommendations,
      lastAnalyzed: Date.now(),
      projectPath: workspacePath,
      projectName: workspacePath.split(/[/\\]/).pop() || 'Project',
    };
  }

  // ===== 1. Deep File Analysis =====
  private async analyzeFilesDeep(fileNodes: ProjectMapNode[], deep: boolean): Promise<{
    totalLines: number;
    codeLines: number;
    commentLines: number;
    blankLines: number;
    fileDetails: Map<string, { lines: number; code: number; comments: number; blanks: number }>;
  }> {
    const api = window.electronAPI;
    let totalLines = 0;
    let codeLines = 0;
    let commentLines = 0;
    let blankLines = 0;
    const fileDetails = new Map<string, { lines: number; code: number; comments: number; blanks: number }>();

    if (deep && api) {
      const readableFiles = fileNodes.filter(n => n.path && this.isReadableFile(n.path));
      const batchSize = 10;
      
      for (let i = 0; i < readableFiles.length; i += batchSize) {
        const batch = readableFiles.slice(i, i + batchSize);
        await Promise.all(batch.map(async (file) => {
          try {
            const filePath = file.path || '';
            if (!filePath) return;
            
            const result = await api.readFile(filePath);
            if (result.success && result.content) {
              const content = result.content;
              const lines = content.split('\n');
              let code = 0, comments = 0, blanks = 0;
              
              lines.forEach((line: string) => {
                const trimmed = line.trim();
                if (trimmed === '') {
                  blanks++;
                } else if (this.isCommentLine(trimmed, filePath)) {
                  comments++;
                } else {
                  code++;
                }
              });

              const total = lines.length;
              totalLines += total;
              codeLines += code;
              commentLines += comments;
              blankLines += blanks;
              
              fileDetails.set(filePath, { lines: total, code, comments, blanks });
            }
          } catch {
            if (file.metadata?.lines) {
              const lines = file.metadata.lines;
              totalLines += lines;
              codeLines += Math.round(lines * 0.7);
              commentLines += Math.round(lines * 0.15);
              blankLines += Math.round(lines * 0.15);
            }
          }
        }));
      }
    } else {
      fileNodes.forEach(file => {
        if (file.metadata?.lines) {
          const lines = file.metadata.lines;
          totalLines += lines;
          codeLines += Math.round(lines * 0.7);
          commentLines += Math.round(lines * 0.15);
          blankLines += Math.round(lines * 0.15);
        }
      });
    }

    return { totalLines, codeLines, commentLines, blankLines, fileDetails };
  }

  private isReadableFile(path: string): boolean {
    const ext = path.split('.').pop()?.toLowerCase() || '';
    const readableExts = ['ts', 'tsx', 'js', 'jsx', 'css', 'scss', 'html', 'json', 'md', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php'];
    return readableExts.includes(ext);
  }

  private isCommentLine(line: string, path: string): boolean {
    if (line.startsWith('//') || line.startsWith('#')) return true;
    if (line.startsWith('/*') || line.startsWith('*') || line.startsWith('*/')) return true;
    if (line.startsWith('<!--')) return true;
    return false;
  }

  // ===== 2. Deep Language Detection =====
  private async detectLanguagesDeep(fileNodes: ProjectMapNode[], deep: boolean): Promise<LanguageMetric[]> {
    const langMap = new Map<string, { files: number; lines: number; code: number }>();
    const totalFiles = fileNodes.length;

    for (const file of fileNodes) {
      const ext = file.metadata?.extension || '';
      let language = this.detectLanguageFromExtension(ext);

      if (!langMap.has(language)) {
        langMap.set(language, { files: 0, lines: 0, code: 0 });
      }
      const data = langMap.get(language)!;
      data.files++;
      if (file.metadata?.lines) {
        data.lines += file.metadata.lines;
        data.code += Math.round(file.metadata.lines * 0.7);
      }
    }

    const result: LanguageMetric[] = [];
    langMap.forEach((data, language) => {
      result.push({
        language,
        fileCount: data.files,
        lines: data.lines,
        percentage: (data.files / totalFiles) * 100,
        averageFileSize: data.files > 0 ? Math.round(data.lines / data.files) : 0,
      });
    });

    return result.sort((a, b) => b.fileCount - a.fileCount);
  }

  private detectLanguageFromExtension(ext: string): string {
    const langMap: Record<string, string> = {
      'ts': 'TypeScript',
      'tsx': 'TSX',
      'js': 'JavaScript',
      'jsx': 'JSX',
      'css': 'CSS',
      'scss': 'SCSS',
      'less': 'Less',
      'html': 'HTML',
      'htm': 'HTML',
      'json': 'JSON',
      'md': 'Markdown',
      'py': 'Python',
      'java': 'Java',
      'c': 'C',
      'cpp': 'C++',
      'cc': 'C++',
      'cxx': 'C++',
      'h': 'C/C++ Header',
      'hpp': 'C++ Header',
      'go': 'Go',
      'rs': 'Rust',
      'rb': 'Ruby',
      'php': 'PHP',
      'swift': 'Swift',
      'kt': 'Kotlin',
      'dart': 'Dart',
      'sh': 'Shell',
      'bash': 'Bash',
      'ps1': 'PowerShell',
      'sql': 'SQL',
      'xml': 'XML',
      'yaml': 'YAML',
      'yml': 'YAML',
      'toml': 'TOML',
      'ini': 'INI',
    };
    return langMap[ext] || 'Other';
  }

  // ===== 3. Architecture Intelligence =====
  private analyzeArchitecture(nodes: ProjectMapNode[], edges: any[]): {
    components: number;
    services: number;
    apis: number;
    stores: number;
    modules: number;
    layers: { [key: string]: number };
    coupling: number;
  } {
    const components = nodes.filter(n => n.type === 'component').length;
    const services = nodes.filter(n => n.type === 'service').length;
    const apis = nodes.filter(n => n.type === 'api').length;
    const stores = nodes.filter(n => n.type === 'store').length;
    const modules = nodes.filter(n => n.type === 'branch' || n.type === 'folder').length;

    const layers: { [key: string]: number } = {};
    nodes.forEach(n => {
      if (n.path) {
        const parts = n.path.split(/[/\\]/);
        if (parts.length > 1) {
          const layer = parts[parts.length - 2] || 'root';
          layers[layer] = (layers[layer] || 0) + 1;
        }
      }
    });

    const connectionCounts = new Map<string, number>();
    edges.forEach(e => {
      connectionCounts.set(e.source, (connectionCounts.get(e.source) || 0) + 1);
      connectionCounts.set(e.target, (connectionCounts.get(e.target) || 0) + 1);
    });
    let totalCoupling = 0;
    connectionCounts.forEach(c => totalCoupling += c);
    const coupling = nodes.length > 0 ? Math.round(totalCoupling / nodes.length) : 0;

    return { components, services, apis, stores, modules, layers, coupling };
  }

  // ===== 4. Deep Dependency Metrics =====
  private calculateDependencyMetricsDeep(nodes: ProjectMapNode[], edges: any[]): DependencyMetrics {
    const total = edges.length;
    let unresolved = 0;
    let circular = 0;

    const nodeIds = new Set(nodes.map(n => n.id));

    edges.forEach(edge => {
      if (!nodeIds.has(edge.target)) {
        unresolved++;
      }
    });

    const stats = useProjectMapStore.getState().getStats();
    if (stats) {
      circular = stats.circularDependencies;
    }

    return {
      total,
      resolved: total - unresolved,
      unresolved,
      circular,
      highlyConnected: this.getHighlyConnectedCountDeep(nodes, edges),
    };
  }

  private getHighlyConnectedCountDeep(nodes: ProjectMapNode[], edges: any[]): number {
    const connectionCounts = new Map<string, number>();
    edges.forEach(edge => {
      connectionCounts.set(edge.source, (connectionCounts.get(edge.source) || 0) + 1);
      connectionCounts.set(edge.target, (connectionCounts.get(edge.target) || 0) + 1);
    });

    let count = 0;
    connectionCounts.forEach((connections) => {
      if (connections >= 10) count++;
    });
    return count;
  }

  // ===== 5. Deep Complexity Analysis =====
  private calculateComplexityDeep(nodes: ProjectMapNode[], fileMetrics: any): ComplexityMetrics {
    const fileNodes = nodes.filter(n => 
      n.type === 'file' || n.type === 'component' || n.type === 'service' || 
      n.type === 'store' || n.type === 'api'
    );
    const totalFiles = fileNodes.length;

    let low = 0, medium = 0, high = 0, critical = 0;
    let totalComplexity = 0;

    fileNodes.forEach(file => {
      const filePath = file.path || file.id;
      const fileData = fileMetrics.fileDetails?.get(filePath);
      let lines = fileData?.lines || file.metadata?.lines || 0;
      
      let complexity = 0;
      
      if (lines < 50) complexity += 1;
      else if (lines < 150) complexity += 2;
      else if (lines < 300) complexity += 3;
      else if (lines < 500) complexity += 4;
      else complexity += 5;

      if (fileData && fileData.lines > 0) {
        const commentRatio = fileData.comments / fileData.lines;
        if (commentRatio < 0.05) complexity += 1;
        else if (commentRatio > 0.2) complexity -= 1;
      }

      const incoming = file.metadata?.importedBy || 0;
      if (incoming > 5) complexity += 1;
      if (incoming > 10) complexity += 1;

      const finalComplexity = Math.max(1, Math.min(10, complexity));
      
      if (finalComplexity <= 2) low++;
      else if (finalComplexity <= 4) medium++;
      else if (finalComplexity <= 7) high++;
      else critical++;

      totalComplexity += finalComplexity;
    });

    return {
      totalFiles,
      low,
      medium,
      high,
      critical,
      averageComplexity: totalFiles > 0 ? Math.round(totalComplexity / totalFiles * 10) / 10 : 0,
    };
  }

  // ===== 6. Deep Technical Debt Detection =====
  private async detectTechnicalDebtDeep(
    nodes: ProjectMapNode[], 
    edges: any[], 
    fileMetrics: any
  ): Promise<{ technicalDebt: TechnicalDebtMetrics; todos: TodoItem[] }> {
    const api = window.electronAPI;
    const todos: TodoItem[] = [];
    const fileNodes = nodes.filter(n => n.type === 'file' || n.type === 'component' || n.type === 'service');

    for (const file of fileNodes) {
      if (!file.path) continue;
      try {
        if (api) {
          const result = await api.readFile(file.path);
          if (result.success && result.content) {
            const content = result.content;
            const lines = content.split('\n');
            lines.forEach((line: string, index: number) => {
              const trimmed = line.trim();
              const todoTypes = ['TODO', 'FIXME', 'HACK', 'XXX', 'BUG', 'OPTIMIZE', 'REFACTOR'];
              for (const type of todoTypes) {
                if (trimmed.includes(type)) {
                  todos.push({
                    filePath: file.path || '',
                    fileName: file.label,
                    line: index + 1,
                    text: trimmed,
                    type: type as 'TODO' | 'FIXME' | 'HACK' | 'XXX',
                  });
                  break;
                }
              }
            });
          }
        }
      } catch {
        // Ignore read errors
      }
    }

    let longMethods = 0;
    for (const file of fileNodes) {
      if (!file.path) continue;
      const filePath = file.path;
      const fileData = fileMetrics.fileDetails?.get(filePath);
      if (fileData && fileData.lines > 200) {
        longMethods++;
      }
    }

    const nodeIds = new Set(nodes.map(n => n.id));
    const unresolved = edges.filter(e => e.type === 'imports' && !nodeIds.has(e.target)).length;

    const techDebt: TechnicalDebtMetrics = {
      total: 0,
      highComplexityFiles: nodes.filter(n => (n.metadata?.lines || 0) > 300).length,
      circularDependencies: useProjectMapStore.getState().getStats()?.circularDependencies || 0,
      todoMarkers: todos.filter(t => t.type === 'TODO' || t.type === 'OPTIMIZE' || t.type === 'REFACTOR').length,
      fixmeMarkers: todos.filter(t => t.type === 'FIXME' || t.type === 'BUG').length,
      unresolvedImports: unresolved,
    };

    // Add longMethods to total
    const totalDebt = techDebt.highComplexityFiles + techDebt.circularDependencies + 
                      techDebt.todoMarkers + techDebt.fixmeMarkers + techDebt.unresolvedImports + longMethods;

    techDebt.total = totalDebt;

    return { technicalDebt: techDebt, todos };
  }

  // ===== 7. Deep Task Analytics =====
  private calculateTaskAnalyticsDeep(tasks: any[]): TaskAnalytics {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'done').length;
    const inProgress = tasks.filter(t => t.status === 'in-progress').length;
    const pending = tasks.filter(t => t.status === 'todo').length;
    const blocked = tasks.filter(t => t.status === 'blocked').length;
    const overdue = tasks.filter(t => t.dueDate && t.dueDate < Date.now() && t.status !== 'done').length;
    const highPriority = tasks.filter(t => t.priority === 'critical' || t.priority === 'high').length;

    return {
      total,
      completed,
      inProgress,
      pending,
      blocked,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
      overdue,
      highPriority,
    };
  }

  // ===== 8. Deep Snapshot Analytics =====
  private calculateSnapshotAnalyticsDeep(snapshots: any[]): SnapshotAnalytics {
    const sorted = [...snapshots].sort((a, b) => b.createdAt - a.createdAt);
    const latest = sorted.length > 0 ? sorted[0] : null;

    let frequency = 0;
    let averageInterval = 0;
    if (sorted.length > 1) {
      const intervals: number[] = [];
      for (let i = 1; i < sorted.length; i++) {
        intervals.push(sorted[i-1].createdAt - sorted[i].createdAt);
      }
      averageInterval = Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length / (24 * 60 * 60 * 1000));
      frequency = Math.round(24 / averageInterval);
    }

    return {
      total: snapshots.length,
      latest,
      frequency,
      averageInterval,
    };
  }

  // ===== 9. Deep Activity Analytics =====
  private calculateActivityAnalyticsDeep(notifications: any[]): ActivityAnalytics {
    const now = Date.now();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

    const todayNotifications = notifications.filter(n => n.timestamp >= today.getTime());
    const weekNotifications = notifications.filter(n => n.timestamp >= weekAgo);

    return {
      today: todayNotifications.length,
      thisWeek: weekNotifications.length,
      changes: weekNotifications.filter(n => n.type === 'info' || n.type === 'success').length,
      snapshots: weekNotifications.filter(n => n.title.includes('Snapshot')).length,
      tasksCompleted: weekNotifications.filter(n => n.title.includes('Task Completed')).length,
      filesModified: weekNotifications.filter(n => n.title.includes('File Saved')).length,
    };
  }

  // ===== 10. Deep Git Analytics =====
  private async getGitAnalyticsDeep(workspacePath: string): Promise<GitAnalytics | undefined> {
    const api = window.electronAPI;
    if (!api) return undefined;

    try {
      let result;
      try {
        result = await (api as any).getGitStatus?.(workspacePath);
      } catch {
        result = undefined;
      }

      if (!result) return undefined;

      return {
        branch: result.branch || 'main',
        commits: result.commits || 0,
        contributors: result.contributors || 0,
        modifiedFiles: result.modifiedFiles || 0,
        uncommittedChanges: result.uncommittedChanges || 0,
        recentCommits: result.recentCommits?.map((c: any) => ({
          hash: c.hash || '',
          message: c.message || '',
          author: c.author || '',
          date: c.date || '',
        })) || [],
      };
    } catch {
      return undefined;
    }
  }

  // ===== 11. Deep Diagnostics Analytics =====
  private async getDiagnosticsAnalyticsDeep(): Promise<DiagnosticsAnalytics | undefined> {
    const api = window.electronAPI;
    if (!api) return undefined;

    try {
      let result;
      try {
        result = await (api as any).getDiagnostics?.();
      } catch {
        result = undefined;
      }

      if (!result) return undefined;

      return {
        errors: result.errors || 0,
        warnings: result.warnings || 0,
        info: result.info || 0,
        total: (result.errors || 0) + (result.warnings || 0) + (result.info || 0),
        hotspots: result.hotspots || [],
      };
    } catch {
      return undefined;
    }
  }

  // ===== 12. Deep Hotspots =====
  private calculateHotspotsDeep(
    nodes: ProjectMapNode[], 
    edges: any[], 
    fileMetrics: any
  ): CodeHotspot[] {
    const fileNodes = nodes.filter(n => 
      n.type === 'file' || n.type === 'component' || n.type === 'service' || 
      n.type === 'store' || n.type === 'api'
    );
    
    const hotspots: CodeHotspot[] = [];
    const connectionCounts = new Map<string, { incoming: number; outgoing: number }>();

    edges.forEach(edge => {
      if (!connectionCounts.has(edge.source)) {
        connectionCounts.set(edge.source, { incoming: 0, outgoing: 0 });
      }
      connectionCounts.get(edge.source)!.outgoing++;

      if (!connectionCounts.has(edge.target)) {
        connectionCounts.set(edge.target, { incoming: 0, outgoing: 0 });
      }
      connectionCounts.get(edge.target)!.incoming++;
    });

    fileNodes.forEach(file => {
      const connections = connectionCounts.get(file.id) || { incoming: 0, outgoing: 0 };
      const totalConnections = connections.incoming + connections.outgoing;
      const filePath = file.path || file.id;
      const fileData = fileMetrics.fileDetails?.get(filePath);
      const lines = fileData?.lines || file.metadata?.lines || 0;

      let score = 0;
      const reasons: string[] = [];

      if (totalConnections >= 15) {
        score += 50;
        reasons.push('Very high number of connections');
      } else if (totalConnections >= 10) {
        score += 35;
        reasons.push('High number of connections');
      } else if (totalConnections >= 5) {
        score += 20;
        reasons.push('Moderate connections');
      }

      if (lines > 500) {
        score += 30;
        reasons.push('Very large file');
      } else if (lines > 300) {
        score += 20;
        reasons.push('Large file');
      } else if (lines > 150) {
        score += 10;
        reasons.push('Medium file');
      }

      if (connections.incoming >= 8) {
        score += 25;
        reasons.push('Many dependents');
      } else if (connections.incoming >= 4) {
        score += 15;
        reasons.push('Multiple dependents');
      }

      if (connections.outgoing >= 8) {
        score += 20;
        reasons.push('Imports many files');
      } else if (connections.outgoing >= 4) {
        score += 10;
        reasons.push('Imports multiple files');
      }

      if (score >= 40) {
        hotspots.push({
          filePath: filePath,
          fileName: file.label,
          metrics: {
            imports: connections.outgoing,
            dependents: connections.incoming,
            lines,
            complexity: Math.round(lines / 50),
          },
          score,
          reason: reasons.join(', ') || 'High complexity',
        });
      }
    });

    return hotspots.sort((a, b) => b.score - a.score).slice(0, 15);
  }

  // ===== 13. Most Connected Deep =====
  private getMostConnectedDeep(nodes: ProjectMapNode[], edges: any[]): Array<{ 
    filePath: string; 
    fileName: string; 
    connections: number;
    incoming: number;
    outgoing: number;
  }> {
    const connectionCounts = new Map<string, { incoming: number; outgoing: number }>();
    edges.forEach(edge => {
      if (!connectionCounts.has(edge.source)) {
        connectionCounts.set(edge.source, { incoming: 0, outgoing: 0 });
      }
      connectionCounts.get(edge.source)!.outgoing++;
      if (!connectionCounts.has(edge.target)) {
        connectionCounts.set(edge.target, { incoming: 0, outgoing: 0 });
      }
      connectionCounts.get(edge.target)!.incoming++;
    });

    const fileNodes = nodes.filter(n => 
      n.type === 'file' || n.type === 'component' || n.type === 'service' || 
      n.type === 'store' || n.type === 'api'
    );
    
    return fileNodes
      .map(node => {
        const counts = connectionCounts.get(node.id) || { incoming: 0, outgoing: 0 };
        return {
          filePath: node.path || node.id,
          fileName: node.label,
          connections: counts.incoming + counts.outgoing,
          incoming: counts.incoming,
          outgoing: counts.outgoing,
        };
      })
      .filter(f => f.connections > 0)
      .sort((a, b) => b.connections - a.connections)
      .slice(0, 15);
  }

  // ===== 14. Largest Files Deep =====
  private getLargestFilesDeep(fileNodes: ProjectMapNode[], fileMetrics: any): Array<{
    filePath: string;
    fileName: string;
    lines: number;
    code: number;
    comments: number;
    blanks: number;
  }> {
    return fileNodes
      .filter(n => n.metadata?.lines || 0 > 0)
      .map(node => {
        const filePath = node.path || node.id;
        const fileData = fileMetrics.fileDetails?.get(filePath);
        return {
          filePath: filePath,
          fileName: node.label,
          lines: fileData?.lines || node.metadata?.lines || 0,
          code: fileData?.code || Math.round((node.metadata?.lines || 0) * 0.7),
          comments: fileData?.comments || Math.round((node.metadata?.lines || 0) * 0.15),
          blanks: fileData?.blanks || Math.round((node.metadata?.lines || 0) * 0.15),
        };
      })
      .sort((a, b) => b.lines - a.lines)
      .slice(0, 15);
  }

  // ===== 15. Change Frequency Analysis =====
  private analyzeChangeFrequency(notifications: any[], fileNodes: ProjectMapNode[]): Array<{
    filePath: string;
    fileName: string;
    changes: number;
    lastChange: number;
  }> {
    const changes = new Map<string, { changes: number; lastChange: number }>();
    
    notifications.forEach(n => {
      if (n.title.includes('File Saved')) {
        const match = n.message.match(/"([^"]+)"/);
        if (match) {
          const fileName = match[1];
          const existing = changes.get(fileName);
          if (existing) {
            existing.changes++;
            existing.lastChange = Math.max(existing.lastChange, n.timestamp);
          } else {
            changes.set(fileName, { changes: 1, lastChange: n.timestamp });
          }
        }
      }
    });

    const result = Array.from(changes.entries())
      .map(([fileName, data]) => ({
        filePath: fileName,
        fileName,
        changes: data.changes,
        lastChange: data.lastChange,
      }))
      .sort((a, b) => b.changes - a.changes)
      .slice(0, 10);

    return result;
  }

  // ===== 16. Module Coupling Analysis =====
  private analyzeModuleCoupling(nodes: ProjectMapNode[], edges: any[]): {
    overallCoupling: number;
    modules: Array<{ name: string; coupling: number; dependencies: number }>;
  } {
    const moduleMap = new Map<string, { nodes: string[]; dependencies: number }>();
    
    nodes.forEach(n => {
      if (n.type === 'branch' || n.type === 'folder') {
        moduleMap.set(n.id, { nodes: [n.id], dependencies: 0 });
      }
    });

    edges.forEach(e => {
      const sourceNode = nodes.find(n => n.id === e.source);
      const targetNode = nodes.find(n => n.id === e.target);
      if (sourceNode && targetNode) {
        const sourceModule = this.findParentModule(sourceNode, nodes);
        const targetModule = this.findParentModule(targetNode, nodes);
        if (sourceModule && targetModule && sourceModule !== targetModule) {
          const mod = moduleMap.get(sourceModule);
          if (mod) {
            mod.dependencies++;
          }
        }
      }
    });

    const modules = Array.from(moduleMap.entries()).map(([name, data]) => ({
      name,
      coupling: data.dependencies,
      dependencies: data.dependencies,
    }));

    const totalCoupling = modules.reduce((sum, m) => sum + m.coupling, 0);
    const overallCoupling = modules.length > 0 ? Math.round(totalCoupling / modules.length) : 0;

    return { overallCoupling, modules };
  }

  private findParentModule(node: ProjectMapNode, nodes: ProjectMapNode[]): string | null {
    let current = node;
    while (current) {
      if (current.type === 'branch' || current.type === 'folder') {
        return current.id;
      }
      if (current.parentId) {
        current = nodes.find(n => n.id === current.parentId)!;
      } else {
        break;
      }
    }
    return null;
  }

  // ===== 17. Code Quality Analysis =====
  private analyzeCodeQuality(fileMetrics: any): {
    commentRatio: number;
    avgFileSize: number;
    qualityScore: number;
  } {
    let totalComments = 0;
    let totalLines = 0;
    let totalFiles = 0;

    fileMetrics.fileDetails?.forEach((data: any) => {
      totalComments += data.comments || 0;
      totalLines += data.lines || 0;
      totalFiles++;
    });

    const commentRatio = totalLines > 0 ? (totalComments / totalLines) : 0;
    const avgFileSize = totalFiles > 0 ? Math.round(totalLines / totalFiles) : 0;

    let qualityScore = 70;
    if (commentRatio > 0.15) qualityScore += 10;
    else if (commentRatio < 0.05) qualityScore -= 10;
    
    if (avgFileSize < 100) qualityScore += 10;
    else if (avgFileSize > 300) qualityScore -= 10;

    qualityScore = Math.max(0, Math.min(100, qualityScore));

    return { commentRatio, avgFileSize, qualityScore };
  }

  // ===== 18. Deep Health Score =====
  private calculateHealthScoreDeep(data: {
    components: number;
    services: number;
    apis: number;
    stores: number;
    dependencies: DependencyMetrics;
    complexity: ComplexityMetrics;
    technicalDebt: TechnicalDebtMetrics;
    tasks: TaskAnalytics;
    diagnostics?: DiagnosticsAnalytics;
    codeQuality: { qualityScore: number };
    coupling: { overallCoupling: number };
  }): ProjectHealth {
    const { dependencies, complexity, technicalDebt, tasks, diagnostics, codeQuality, coupling } = data;

    let architectureScore = 80;
    if (dependencies.circular > 0) architectureScore -= dependencies.circular * 8;
    if (dependencies.unresolved > 0) architectureScore -= dependencies.unresolved * 4;
    if (coupling.overallCoupling > 10) architectureScore -= 10;
    if (data.components > 0 && data.services > 0) architectureScore += 5;
    architectureScore = Math.max(0, Math.min(100, architectureScore));

    let dependencyScore = 90;
    if (dependencies.circular > 0) dependencyScore -= dependencies.circular * 12;
    if (dependencies.unresolved > 0) dependencyScore -= dependencies.unresolved * 4;
    if (dependencies.highlyConnected > 0) dependencyScore -= dependencies.highlyConnected * 2;
    dependencyScore = Math.max(0, Math.min(100, dependencyScore));

    let complexityScore = 80;
    if (complexity.critical > 0) complexityScore -= complexity.critical * 8;
    if (complexity.high > 5) complexityScore -= (complexity.high - 5) * 2;
    complexityScore = Math.max(0, Math.min(100, complexityScore));

    let debtScore = 80;
    if (technicalDebt.todoMarkers > 10) debtScore -= (technicalDebt.todoMarkers - 10) * 1;
    if (technicalDebt.fixmeMarkers > 5) debtScore -= (technicalDebt.fixmeMarkers - 5) * 2;
    if (technicalDebt.highComplexityFiles > 5) debtScore -= (technicalDebt.highComplexityFiles - 5) * 2;
    debtScore = Math.max(0, Math.min(100, debtScore));

    let taskScore = 80;
    if (tasks.overdue > 0) taskScore -= tasks.overdue * 4;
    if (tasks.highPriority > 3) taskScore -= (tasks.highPriority - 3) * 2;
    if (tasks.blocked > 0) taskScore -= tasks.blocked * 3;
    taskScore = Math.max(0, Math.min(100, taskScore));

    let buildScore = 100;
    if (diagnostics) {
      if (diagnostics.errors > 0) buildScore -= diagnostics.errors * 8;
      if (diagnostics.warnings > 10) buildScore -= (diagnostics.warnings - 10) * 1;
    }
    buildScore = Math.max(0, Math.min(100, buildScore));

    let qualityScore = codeQuality.qualityScore;

    const scores = [
      { value: architectureScore, weight: 0.2 },
      { value: dependencyScore, weight: 0.15 },
      { value: complexityScore, weight: 0.15 },
      { value: debtScore, weight: 0.15 },
      { value: taskScore, weight: 0.1 },
      { value: buildScore, weight: 0.15 },
      { value: qualityScore, weight: 0.1 },
    ];

    const overall = Math.round(scores.reduce((sum, s) => sum + s.value * s.weight, 0));

    const positive: string[] = [];
    const negative: string[] = [];

    if (architectureScore >= 80) positive.push('✓ Clean architecture');
    else if (architectureScore < 60) negative.push('⚠ Architecture issues');

    if (dependencyScore >= 80) positive.push('✓ Healthy dependencies');
    else if (dependencyScore < 60) negative.push('⚠ Dependency problems');

    if (complexityScore >= 80) positive.push('✓ Manageable complexity');
    else if (complexityScore < 60) negative.push('⚠ High complexity files');

    if (debtScore >= 80) positive.push('✓ Low technical debt');
    else if (debtScore < 60) negative.push('⚠ Technical debt accumulating');

    if (taskScore >= 80) positive.push('✓ Task management on track');
    else if (taskScore < 60) negative.push('⚠ Task backlog growing');

    if (buildScore >= 80) positive.push('✓ Build passing');
    else if (buildScore < 60) negative.push('⚠ Build issues');

    if (qualityScore >= 70) positive.push('✓ Good code quality');
    else if (qualityScore < 50) negative.push('⚠ Code quality needs improvement');

    return {
      score: overall,
      components: {
        architecture: architectureScore,
        dependencies: dependencyScore,
        complexity: complexityScore,
        diagnostics: buildScore,
        technicalDebt: debtScore,
        build: buildScore,
        tasks: taskScore,
      },
      breakdown: { positive, negative },
    };
  }

  // ===== 19. Deep Recommendations =====
  private generateRecommendationsDeep(data: {
    nodes: ProjectMapNode[];
    edges: any[];
    files: number;
    dependencies: DependencyMetrics;
    complexity: ComplexityMetrics;
    technicalDebt: TechnicalDebtMetrics;
    todos: TodoItem[];
    tasks: TaskAnalytics;
    diagnostics?: DiagnosticsAnalytics;
    health: ProjectHealth;
    hotspots: CodeHotspot[];
    coupling: { overallCoupling: number; modules: any[] };
    changeFrequency: any[];
  }): DeveloperRecommendation[] {
    const recommendations: DeveloperRecommendation[] = [];
    let id = 1;

    if (data.dependencies.circular > 0) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `Fix ${data.dependencies.circular} circular ${data.dependencies.circular === 1 ? 'dependency' : 'dependencies'}`,
        description: 'Circular dependencies can cause maintenance issues and unexpected behavior.',
        priority: 'critical',
        category: 'dependencies',
        action: { type: 'viewMap' },
      });
    }

    if (data.diagnostics && data.diagnostics.errors > 0) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `Fix ${data.diagnostics.errors} build ${data.diagnostics.errors === 1 ? 'error' : 'errors'}`,
        description: 'Build errors prevent your code from compiling.',
        priority: 'critical',
        category: 'diagnostics',
        action: { type: 'viewDiagnostics' },
      });
    }

    if (data.tasks.overdue > 0) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `${data.tasks.overdue} ${data.tasks.overdue === 1 ? 'task is' : 'tasks are'} overdue`,
        description: 'Overdue tasks require immediate attention.',
        priority: 'critical',
        category: 'tasks',
        action: { type: 'viewTasks' },
      });
    }

    if (data.dependencies.unresolved > 0) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `Resolve ${data.dependencies.unresolved} unresolved ${data.dependencies.unresolved === 1 ? 'import' : 'imports'}`,
        description: 'Unresolved imports indicate missing files or broken references.',
        priority: 'high',
        category: 'dependencies',
        action: { type: 'viewDiagnostics' },
      });
    }

    if (data.complexity.critical > 0) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `Review ${data.complexity.critical} critical complexity ${data.complexity.critical === 1 ? 'file' : 'files'}`,
        description: 'These files are highly complex and may be difficult to maintain.',
        priority: 'high',
        category: 'complexity',
        action: { type: 'viewMap' },
      });
    }

    if (data.hotspots.length > 0) {
      const topHotspot = data.hotspots[0];
      recommendations.push({
        id: `rec-${id++}`,
        title: `Refactor hotspot: ${topHotspot.fileName.replace(/^[^\s]+\s/, '')}`,
        description: topHotspot.reason,
        priority: 'high',
        category: 'complexity',
        action: { type: 'openFile', payload: { path: topHotspot.filePath } },
      });
    }

    if (data.technicalDebt.todoMarkers > 5) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `Address ${data.technicalDebt.todoMarkers} TODO items`,
        description: 'TODO markers indicate planned work that needs attention.',
        priority: 'medium',
        category: 'technicalDebt',
        action: { type: 'viewTasks' },
      });
    }

    if (data.tasks.highPriority > 3) {
      recommendations.push({
        id: `rec-${id++}`,
        title: `${data.tasks.highPriority} high-priority ${data.tasks.highPriority === 1 ? 'task' : 'tasks'}`,
        description: 'High-priority tasks need to be addressed.',
        priority: 'medium',
        category: 'tasks',
        action: { type: 'viewTasks' },
      });
    }

    if (data.coupling.overallCoupling > 8) {
      recommendations.push({
        id: `rec-${id++}`,
        title: 'Reduce module coupling',
        description: `High coupling (${data.coupling.overallCoupling}) between modules.`,
        priority: 'medium',
        category: 'architecture',
        action: { type: 'viewMap' },
      });
    }

    return recommendations.slice(0, 7);
  }

  // ===== Public Methods =====
  async refresh(): Promise<void> {
    await this.analyzeProject(false);
  }

  async deepAnalyze(): Promise<void> {
    await this.analyzeProject(true);
  }

  getCachedAnalytics(): ProjectAnalytics | null {
    return useAnalyticsStore.getState().analytics;
  }

  clearCache(): void {
    this.cache.clear();
  }

  dispose() {}
}

export const analyticsService = AnalyticsService.getInstance();