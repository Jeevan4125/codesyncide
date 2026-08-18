// src/renderer/types/analytics.ts

import { ProjectMapNode, ProjectMapEdge } from './projectMap';
import { CodeSyncTask } from './task';
import { CodeSyncSnapshot } from './snapshot';
import { CodeSyncNotification } from './notification';

export interface LanguageMetric {
  language: string;
  fileCount: number;
  lines: number;
  codeLines?: number;
  percentage: number;
  averageFileSize: number;
}

export interface DependencyMetrics {
  total: number;
  resolved: number;
  unresolved: number;
  circular: number;
  highlyConnected: number;
  externalDependencies?: number;
  internalDependencies?: number;
  dependencyDensity?: number;
}

export interface ComplexityMetrics {
  totalFiles: number;
  low: number;
  medium: number;
  high: number;
  critical: number;
  averageComplexity: number;
  maxComplexity?: number;
}

export interface TechnicalDebtMetrics {
  total: number;
  highComplexityFiles: number;
  circularDependencies: number;
  todoMarkers: number;
  fixmeMarkers: number;
  unresolvedImports: number;
  codeSmells?: number;
  duplicateCode?: number;
  longMethods?: number;
  technicalDebtRatio?: number;
}

export interface TodoItem {
  filePath: string;
  fileName: string;
  line: number;
  text: string;
  type: 'TODO' | 'FIXME' | 'HACK' | 'XXX' | 'BUG' | 'OPTIMIZE' | 'REFACTOR';
}

export interface TaskAnalytics {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  blocked: number;
  completionRate: number;
  overdue: number;
  highPriority: number;
  lowPriority?: number;
  noDueDate?: number;
  avgCompletionTime?: number;
  taskVelocity?: number;
}

export interface SnapshotAnalytics {
  total: number;
  latest: CodeSyncSnapshot | null;
  frequency: number;
  averageInterval: number;
  avgSnapshotSize?: number;
  totalFilesSnapshotted?: number;
}

export interface ActivityAnalytics {
  today: number;
  thisWeek: number;
  changes: number;
  snapshots: number;
  tasksCompleted: number;
  filesModified: number;
  thisMonth?: number;
  avgDailyActivity?: number;
}

export interface GitAnalytics {
  branch: string;
  commits: number;
  contributors: number;
  modifiedFiles: number;
  uncommittedChanges: number;
  recentCommits: Array<{
    hash: string;
    message: string;
    author: string;
    date: string;
  }>;
  commitFrequency?: number;
  linesAdded?: number;
  linesRemoved?: number;
}

export interface DiagnosticsAnalytics {
  errors: number;
  warnings: number;
  info: number;
  total: number;
  hotspots: Array<{
    filePath: string;
    fileName: string;
    count: number;
    severity: 'error' | 'warning' | 'info';
  }>;
  errorRate?: number;
}

export interface CodeHotspot {
  filePath: string;
  fileName: string;
  metrics: {
    imports: number;
    dependents: number;
    lines: number;
    complexity?: number;
    changeFrequency?: number;
    commentRatio?: number;
  };
  score: number;
  reason: string;
}

export interface DeveloperRecommendation {
  id: string;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  category: 'architecture' | 'dependencies' | 'complexity' | 'technicalDebt' | 'tasks' | 'diagnostics' | 'build';
  action: {
    type: 'openFile' | 'viewMap' | 'viewTasks' | 'viewSnapshots' | 'viewTimeMachine' | 'createTask' | 'viewDiagnostics';
    payload?: any;
  };
}

export interface ProjectHealth {
  score: number;
  components: {
    architecture: number;
    dependencies: number;
    complexity: number;
    diagnostics: number;
    technicalDebt: number;
    build: number;
    tasks: number;
  };
  breakdown: {
    positive: string[];
    negative: string[];
  };
}

export interface ProjectAnalytics {
  // Basic stats
  files: number;
  folders: number;
  lines: number;
  codeLines: number;
  commentLines: number;
  blankLines: number;

  // Language
  languages: LanguageMetric[];

  // Architecture
  components: number;
  services: number;
  apis: number;
  stores: number;

  // Dependencies
  dependencies: DependencyMetrics;

  // Complexity
  complexity: ComplexityMetrics;

  // Technical Debt
  technicalDebt: TechnicalDebtMetrics;
  todos: TodoItem[];

  // Tasks
  tasks: TaskAnalytics;

  // Snapshots
  snapshots: SnapshotAnalytics;

  // Activity
  activity: ActivityAnalytics;

  // Git
  git?: GitAnalytics;

  // Diagnostics
  diagnostics?: DiagnosticsAnalytics;

  // Hotspots
  hotspots: CodeHotspot[];

  // Most connected files
  mostConnected: Array<{ filePath: string; fileName: string; connections: number; incoming?: number; outgoing?: number }>;

  // Largest files
  largestFiles: Array<{ filePath: string; fileName: string; lines: number; code?: number; comments?: number; blanks?: number }>;

  // Health
  health: ProjectHealth;

  // Recommendations
  recommendations: DeveloperRecommendation[];

  // Metadata
  lastAnalyzed: number;
  projectPath: string;
  projectName: string;
}