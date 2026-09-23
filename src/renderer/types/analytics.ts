// src/renderer/types/analytics.ts

export interface LanguageMetric {
  language: string;
  fileCount: number;
  lines: number;
  percentage: number;
}

export interface DependencyMetrics {
  total: number;
  resolved: number;
  unresolved: number;
  circular: number;
  highlyConnected: number;
}

export interface ComplexityMetrics {
  totalFiles: number;
  low: number;
  medium: number;
  high: number;
  critical: number;
  averageComplexity: number;
}

export interface TechnicalDebtMetrics {
  total: number;
  highComplexityFiles: number;
  circularDependencies: number;
  todoMarkers: number;
  fixmeMarkers: number;
  unresolvedImports: number;
}

export interface TodoItem {
  filePath: string;
  fileName: string;
  line: number;
  text: string;
}

export interface CodeHotspot {
  filePath: string;
  fileName: string;
  score: number;
  metrics: { lines: number; imports: number; dependents: number };
  reason: string;
}

export interface ConnectedFile {
  filePath: string;
  fileName: string;
  connections: number;
}

export interface LargeFile {
  filePath: string;
  fileName: string;
  lines: number;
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
  breakdown: { positive: string[]; negative: string[] };
}

export type RecommendationActionType =
  | 'openFile'
  | 'viewMap'
  | 'viewTasks'
  | 'viewSnapshots'
  | 'viewTimeMachine'
  | 'createTask'
  | 'viewDiagnostics';

export interface RecommendationAction {
  type: RecommendationActionType;
  payload?: {
    path?: string;
    line?: number;
    [key: string]: unknown;
  };
}

export interface DeveloperRecommendation {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  action: RecommendationAction;
}

export interface ProjectAnalytics {
  projectName: string;
  lastAnalyzed: number;
  files: number;
  folders: number;
  lines: number;
  codeLines: number;
  commentLines: number;
  components: number;
  services: number;
  dependencies: DependencyMetrics;
  health: ProjectHealth;
  languages: LanguageMetric[];
  complexity: ComplexityMetrics;
  technicalDebt: TechnicalDebtMetrics;
  todos: TodoItem[];
  hotspots: CodeHotspot[];
  mostConnected: ConnectedFile[];
  largestFiles: LargeFile[];
  recommendations: DeveloperRecommendation[];
}

export interface AnalyticsProgress {
  pct: number;
  message: string;
}