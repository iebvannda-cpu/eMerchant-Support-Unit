import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { AuditTrailView } from './components/AuditTrailView';
import { BottomActionRibbon } from './components/BottomActionRibbon';
import { ExecutiveDashboardView } from './components/ExecutiveDashboardView';
import { KpiCards } from './components/KpiCards';
import { LiquidGlassButton } from './components/LiquidGlassButton';
import { ManagementReportsView } from './components/ManagementReportsView';
import { MerchantDirectory } from './components/MerchantDirectory';
import { MerchantDrawer } from './components/MerchantDrawer';
import { OnboardMerchantModal } from './components/OnboardMerchantModal';
import { OnboardingPipelineView } from './components/OnboardingPipelineView';
import { ProjectManagementView } from './components/ProjectManagementView';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  SettingsView,
  type WorkspacePreferences,
} from './components/SettingsView';
import { SidebarNav } from './components/SidebarNav';
import {
  SupabaseAuthModal,
  type AuthModalMode,
} from './components/SupabaseAuthModal';
import { SupportCenterView } from './components/SupportCenterView';
import { TeamKpiTrackerView } from './components/TeamKpiTrackerView';
import {
  TopBar,
  WORKSPACE_VIEW_META,
  type TopBarNotificationItem,
} from './components/TopBar';
import { ProtectedAccessGate } from './components/ProtectedAccessGate';
import { UserManagementView } from './components/UserManagementView';
import { UserProfileDashboard } from './components/UserProfileDashboard';
import { VolumeRiskView } from './components/VolumeRiskView';
import { useFirebaseAuth } from './contexts/FirebaseContext';
import { getAccessibleModules, hasPermission } from './utils/rbacLogic';

import { isSupabaseConfigured } from './lib/supabase';
import {
  appendAuditLogInSupabase,
  batchUpsertSupportKeyTicketsInSupabase,
  createMakerCheckerInSupabase,
  deleteSupportKeyTicketInSupabase,
  loadWorkspaceFromSupabase,
  resetWorkspaceInSupabase,
  saveWorkspacePreferencesInSupabase,
  updateMakerCheckerDecisionInSupabase,
  upsertKpiUnitInSupabase,
  upsertMerchantInSupabase,
  upsertMerchantsInSupabase,
  upsertOnboardingItemInSupabase,
  upsertProjectInSupabase,
  upsertSupportKeyTicketInSupabase,
  upsertSupportTicketInSupabase,
  upsertVelocityAlertInSupabase,
} from './utils/supabaseWorkspace';

import {
  SEED_AUDIT_LOGS,
  SEED_MAKER_CHECKER_REQUESTS,
  SEED_MERCHANTS,
} from './data/seedMerchants';
import {
  SEED_ONBOARDING_PIPELINE,
  SEED_PAYMENT_RAILS,
  SEED_PROJECTS,
  SEED_SUPPORT_TICKETS,
  SEED_TEAM_KPI_UNITS,
  SEED_VELOCITY_ALERTS,
} from './data/seedOperations';
import { SEED_SUPPORT_KEY_TICKETS } from './data/supportHierarchy';
import type {
  AuditLogEntry,
  ExecutivePeriod,
  MakerCheckerChange,
  MakerCheckerRequest,
  MakerCheckerRequestType,
  Merchant,
  MerchantFilters,
  MerchantType,
  OnboardingPipelineItem,
  ProjectInitiative,
  ProjectStatus,
  RegisterType,
  RiskRating,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
  TicketStatus,
  TransactionAttemptScenario,
  TransactionTrendTimeframe,
  VelocityAlert,
  WorkspaceView,
} from './types/merchant';
import {
  applyMakerCheckerDecision,
  buildMerchantExportRows,
  buildMerchantsCsv,
  computeOnboardingChartData,
  computePortfolioKpis,
  computePortfolioSnapshot,
  DEFAULT_FILTERS,
  EXCEL_TEMPLATE_HEADERS,
  filterMerchants,
  hydrateMerchantRecord,
  isBlankImportedRow,
  mergeOrReplaceMerchants,
  normalizeImportedMerchantRow,
  type NewMerchantInput,
} from './utils/merchantLogic';
import {
  createInspectionRecordFromMerchant,
  hydrateOnboardingPipelineItem,
} from './utils/onboardingInspectionLogic';
import {
  computeOpsExecutiveSummary,
  getNextOnboardingStage,
} from './utils/operationsLogic';
import { evaluateSupportTicketSla } from './utils/supportKeyLogic';
import {
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  toggleThemeMode,
  type ThemeMode,
} from './utils/themeLogic';
import {
  buildAttemptMockupLogs,
  buildTransactionTrendDataset,
  mergeCustomInputsIntoTrend,
  type CustomTransactionAttemptInput,
} from './utils/transactionTrendLogic';

const STORAGE_KEYS = {
  merchants: 'emerchant_workspace_merchants_v1',
  requests: 'emerchant_workspace_requests_v1',
  audit: 'emerchant_workspace_audit_v1',
  onboarding: 'emerchant_workspace_onboarding_v1',
  alerts: 'emerchant_workspace_alerts_v1',
  tickets: 'emerchant_workspace_tickets_v1',
  keyTickets: 'emerchant_workspace_support_key_tickets_v1',
  projects: 'emerchant_workspace_projects_v1',
  kpi: 'emerchant_workspace_kpi_v1',
  preferences: 'emerchant_workspace_preferences_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback)) {
      if (!Array.isArray(parsed)) return fallback;
      return parsed.filter(
        (item) => item !== null && typeof item === 'object',
      ) as T;
    }
    if (typeof fallback === 'object' && fallback !== null) {
      if (typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
      return { ...fallback, ...(parsed as Record<string, unknown>) } as T;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [merchants, setMerchants] = useState<Merchant[]>(() =>
    readStorage(STORAGE_KEYS.merchants, SEED_MERCHANTS).map(hydrateMerchantRecord),
  );
  const [requests, setRequests] = useState<MakerCheckerRequest[]>(() =>
    readStorage(STORAGE_KEYS.requests, SEED_MAKER_CHECKER_REQUESTS),
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    readStorage(STORAGE_KEYS.audit, SEED_AUDIT_LOGS),
  );
  const [onboardingPipeline, setOnboardingPipeline] = useState<
    OnboardingPipelineItem[]
  >(() =>
    readStorage(STORAGE_KEYS.onboarding, SEED_ONBOARDING_PIPELINE).map(
      (item) => {
        const raw = item.stage as string;
        const normalized =
          raw === 'Pending 4-Eyes' || raw === 'Agreement Signed off'
            ? { ...item, stage: 'Agreement Signed' as const }
            : item;
        return hydrateOnboardingPipelineItem(normalized);
      },
    ),
  );
  const [alerts, setAlerts] = useState<VelocityAlert[]>(() =>
    readStorage(STORAGE_KEYS.alerts, SEED_VELOCITY_ALERTS),
  );
  const [tickets, setTickets] = useState<SupportTicket[]>(() =>
    readStorage(STORAGE_KEYS.tickets, SEED_SUPPORT_TICKETS),
  );
  const [keyTickets, setKeyTickets] = useState<SupportKeyTicket[]>(() =>
    readStorage(STORAGE_KEYS.keyTickets, SEED_SUPPORT_KEY_TICKETS).map((t) =>
      (t.status as string) === 'Pending' ? { ...t, status: 'Processing' } : t,
    ),
  );
  const [projects, setProjects] = useState<ProjectInitiative[]>(() => {
    const stored = readStorage(STORAGE_KEYS.projects, SEED_PROJECTS);
    const existingIds = new Set(stored.map((p) => p.id));
    const missing = SEED_PROJECTS.filter((p) => !existingIds.has(p.id));
    return missing.length > 0 ? [...stored, ...missing] : stored;
  });
  const [kpiUnits, setKpiUnits] = useState<TeamKpiUnit[]>(() =>
    readStorage(STORAGE_KEYS.kpi, SEED_TEAM_KPI_UNITS),
  );
  const rails = SEED_PAYMENT_RAILS;

  const [activeView, setActiveView] = useState<WorkspaceView>('portfolio');
  const [executivePeriod, setExecutivePeriod] =
    useState<ExecutivePeriod>('This Month');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [filters, setFilters] = useState<MerchantFilters>(DEFAULT_FILTERS);
  const [selectedMerchantId, setSelectedMerchantId] = useState<number | null>(
    null,
  );
  const {
    user,
    accessProfile,
    modules,
    isAccessGranted,
    isPasswordRecovery,
    revocationNotice,
    authReady,
    authBusy,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailToken,
    requestPasswordReset,
    completePasswordReset,
    refreshAccessProfile,
    clearRevocationNotice,
    clearPasswordRecovery,
    signOut,
  } = useFirebaseAuth();
  const [cloudError, setCloudError] = useState<Error | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signup');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [onboardModalOpen, setOnboardModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() =>
    readStorage(STORAGE_KEYS.preferences, DEFAULT_WORKSPACE_PREFERENCES),
  );
  const [slaPulseTick, setSlaPulseTick] = useState(0);
  const [trendTimeframe, setTrendTimeframe] =
    useState<TransactionTrendTimeframe>('24H');
  const [trendScenario, setTrendScenario] =
    useState<TransactionAttemptScenario>('card_testing');
  const [trendSeed, setTrendSeed] = useState(0);
  const [customTrendInputs, setCustomTrendInputs] = useState<
    CustomTransactionAttemptInput[]
  >([]);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return resolveInitialTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return 'dark';
    }
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => toggleThemeMode(prev));
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlaPulseTick((prev) => prev + 1);
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const currentActor =
    user?.displayName || user?.email || 'IEB Vannda';

  const runCloudSync = (op: Promise<void>) => {
    op.catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('schema cache') ||
        msg.includes('Could not find the table') ||
        msg.includes('does not exist')
      ) {
        setToastMessage(
          'Saved locally — run supabase/schema.sql in Supabase SQL Editor to enable cloud tables',
        );
        return;
      }
      setToastMessage(`Saved locally (cloud sync note: ${msg})`);
    });
  };

  // Hydrate workspace from Supabase only after verified + admin-approved access is granted
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !isAccessGranted) return;
    let active = true;

    loadWorkspaceFromSupabase()
      .then((snapshot) => {
        if (!active || !snapshot) return;
        if (snapshot.merchants) {
          setMerchants(snapshot.merchants.map(hydrateMerchantRecord));
        }
        if (snapshot.requests) setRequests(snapshot.requests);
        if (snapshot.auditLogs) setAuditLogs(snapshot.auditLogs);
        if (snapshot.onboardingPipeline) {
          setOnboardingPipeline(
            snapshot.onboardingPipeline.map(hydrateOnboardingPipelineItem),
          );
        }
        if (snapshot.alerts) setAlerts(snapshot.alerts);
        if (snapshot.tickets) setTickets(snapshot.tickets);
        if (snapshot.keyTickets) setKeyTickets(snapshot.keyTickets);
        if (snapshot.projects) setProjects(snapshot.projects);
        if (snapshot.kpiUnits) setKpiUnits(snapshot.kpiUnits);
        if (snapshot.preferences) {
          setPreferences({
            ...DEFAULT_WORKSPACE_PREFERENCES,
            ...snapshot.preferences,
          });
        }
      })
      .catch(() => {
        // Keep cached local workspace state if Supabase tables are not initialized yet
      });

    return () => {
      active = false;
    };
  }, [authReady, isAccessGranted, user?.uid]);

  // Persist workspace state
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.merchants,
        JSON.stringify(merchants),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [merchants]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.requests,
        JSON.stringify(requests),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [requests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.audit,
        JSON.stringify(auditLogs),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [auditLogs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.onboarding,
        JSON.stringify(onboardingPipeline),
      );
      window.localStorage.setItem(STORAGE_KEYS.alerts, JSON.stringify(alerts));
      window.localStorage.setItem(
        STORAGE_KEYS.tickets,
        JSON.stringify(tickets),
      );
      window.localStorage.setItem(
        STORAGE_KEYS.keyTickets,
        JSON.stringify(keyTickets),
      );
      window.localStorage.setItem(
        STORAGE_KEYS.projects,
        JSON.stringify(projects),
      );
      window.localStorage.setItem(STORAGE_KEYS.kpi, JSON.stringify(kpiUnits));
      window.localStorage.setItem(
        STORAGE_KEYS.preferences,
        JSON.stringify(preferences),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [onboardingPipeline, alerts, tickets, keyTickets, projects, kpiUnits, preferences]);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);



  const filteredMerchants = useMemo(
    () => filterMerchants(merchants, filters),
    [merchants, filters],
  );

  const kpis = useMemo(
    () => computePortfolioKpis(filteredMerchants),
    [filteredMerchants],
  );

  const portfolioSnapshot = useMemo(
    () => computePortfolioSnapshot(filteredMerchants),
    [filteredMerchants],
  );

  const onboardingChartData = useMemo(
    () => computeOnboardingChartData(filteredMerchants),
    [filteredMerchants],
  );

  const selectedMerchant = useMemo(
    () => merchants.find((m) => m.id === selectedMerchantId) ?? null,
    [merchants, selectedMerchantId],
  );

  const pendingRequestCount = useMemo(
    () => requests.filter((r) => r.status === 'Pending').length,
    [requests],
  );

  const unacknowledgedAlertCount = useMemo(
    () => alerts.filter((a) => !a.acknowledged).length,
    [alerts],
  );

  const opsSummary = useMemo(
    () =>
      computeOpsExecutiveSummary({
        rails,
        projects,
        tickets,
        kpiUnits,
        keyTickets,
        now: new Date(),
      }),
    [rails, projects, tickets, kpiUnits, keyTickets, slaPulseTick],
  );

  const allowedViewList = useMemo(
    () => getAccessibleModules(accessProfile, modules),
    [accessProfile, modules],
  );

  const allowedViews = useMemo(
    () => new Set<WorkspaceView>(allowedViewList),
    [allowedViewList],
  );

  const canCreateMerchant = hasPermission(accessProfile, 'create_merchant');

  // Keep activeView pointed to an authorized module whenever roles/modules update
  useEffect(() => {
    if (!isAccessGranted) return;
    if (allowedViewList.length > 0 && !allowedViews.has(activeView)) {
      setActiveView(allowedViewList[0]);
    }
  }, [isAccessGranted, allowedViewList, allowedViews, activeView]);

  // Surface automatic session revocation notice if an admin disables the active user
  useEffect(() => {
    if (!revocationNotice) return;
    setToastMessage(revocationNotice);
    clearRevocationNotice();
  }, [revocationNotice, clearRevocationNotice]);

  const topBarNotifications = useMemo<TopBarNotificationItem[]>(() => {
    const now = new Date();
    const slaBreaches = keyTickets.filter(
      (t) => evaluateSupportTicketSla(t, now).status === 'Overdue',
    ).length;
    const allItems: TopBarNotificationItem[] = [
      {
        id: 'notif-alerts',
        label: 'Unacknowledged suspicious alerts',
        count: unacknowledgedAlertCount,
        tone: 'danger',
        targetView: 'monitoring',
      },
      {
        id: 'notif-sla',
        label: 'Overdue 24/7 support SLA breaches',
        count: slaBreaches,
        tone: 'danger',
        targetView: 'support',
      },
      {
        id: 'notif-mc',
        label: 'Pending Maker-Checker approvals',
        count: pendingRequestCount,
        tone: 'warn',
        targetView: 'onboarding',
      },
      {
        id: 'notif-projects',
        label: 'At-risk project milestones',
        count: opsSummary.atRiskProjects,
        tone: 'info',
        targetView: 'projects',
      },
    ];
    return allItems.filter((item) => allowedViews.has(item.targetView));
  }, [
    keyTickets,
    unacknowledgedAlertCount,
    pendingRequestCount,
    opsSummary.atRiskProjects,
    slaPulseTick,
    allowedViews,
  ]);

  const mergedTrendData = useMemo(() => {
    const basePoints = buildTransactionTrendDataset(
      trendTimeframe,
      trendScenario,
      trendSeed,
    );
    const baseLogs = buildAttemptMockupLogs(trendScenario, trendSeed);
    return mergeCustomInputsIntoTrend(basePoints, baseLogs, customTrendInputs);
  }, [trendTimeframe, trendScenario, trendSeed, customTrendInputs]);

  const transactionTrendPoints = mergedTrendData.points;
  const attemptMockupLogs = mergedTrendData.logs;

  const handleRegenerateTrendMockup = () => {
    setTrendSeed((prev) => prev + 1);
    setToastMessage('Simulated fresh transaction & suspicious attempt mockup data');
  };

  const handleAddCustomTrendInput = (
    input: Omit<CustomTransactionAttemptInput, 'id'>,
  ) => {
    const id = `ATT-${9500 + customTrendInputs.length + 1}`;
    setCustomTrendInputs((prev) => [{ ...input, id }, ...prev]);
    setToastMessage(
      `Added ${input.attemptCount} attempts (${input.outcome}) at ${input.slotLabel}`,
    );
  };

  const handleClearCustomTrendInputs = () => {
    setCustomTrendInputs([]);
    setToastMessage('Cleared custom transaction & attempt entries');
  };

  const appendAuditLog = (action: string, target: string, detail: string) => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: now,
      actor: currentActor,
      action,
      target,
      detail,
    };
    setAuditLogs((prev) => [entry, ...prev]);
    if (isSupabaseConfigured && user) {
      runCloudSync(appendAuditLogInSupabase(entry));
    }
  };

  const handleOpenSignUp = () => {
    setAuthModalMode('signup');
    setAuthModalOpen(true);
  };

  const handleSignIn = () => {
    setAuthModalMode('signin');
    setAuthModalOpen(true);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      setToastMessage('Signed out of workspace');
    } catch {
      setToastMessage('Unable to sign out right now.');
    }
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setToastMessage('Filters reset to default view');
  };

  const handleToggleRegisterType = (reg: RegisterType) => {
    setFilters((prev) => ({
      ...prev,
      registerType: prev.registerType === reg ? 'ALL' : reg,
    }));
  };

  const handleToggleCategory = (category: string) => {
    setFilters((prev) => ({
      ...prev,
      category: prev.category === category ? 'ALL' : category,
    }));
  };

  const handleToggleMerchantType = (merchantType: MerchantType) => {
    setFilters((prev) => ({
      ...prev,
      merchantType: prev.merchantType === merchantType ? 'ALL' : merchantType,
    }));
  };

  const handleExportCsv = () => {
    if (filteredMerchants.length === 0) {
      setToastMessage('No merchants available to export');
      return;
    }
    const csvString = buildMerchantsCsv(filteredMerchants);
    const blob = new Blob([`\uFEFF${csvString}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Merchant_Profile_Export_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    appendAuditLog(
      'Exported CSV',
      `${filteredMerchants.length} Merchant(s)`,
      'Downloaded filtered merchant portfolio CSV',
    );
    setToastMessage(
      `Exported ${filteredMerchants.length} record(s) to CSV`,
    );
  };

  const handleExportExcel = () => {
    if (filteredMerchants.length === 0) {
      setToastMessage('No merchants available to export');
      return;
    }
    const rows = buildMerchantExportRows(filteredMerchants);
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = EXCEL_TEMPLATE_HEADERS.map(([h]) => ({
      wch: Math.max(16, h.length + 4),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'eMerchant_Portfolio');
    XLSX.writeFile(
      wb,
      `eMerchant_Portfolio_Export_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    appendAuditLog(
      'Exported Excel (.xlsx)',
      `${filteredMerchants.length} Merchant(s)`,
      'Downloaded filtered merchant portfolio Excel workbook',
    );
    setToastMessage(
      `Exported ${filteredMerchants.length} record(s) to Excel (.xlsx)`,
    );
  };

  const handleSubmitMakerRequest = (payload: {
    merchant: Merchant;
    type: MakerCheckerRequestType;
    summary: string;
    changes: MakerCheckerChange[];
    patch: Partial<Merchant>;
  }) => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const reqId = `MC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;

    const newReq: MakerCheckerRequest = {
      id: reqId,
      merchantId: payload.merchant.id,
      merchantNameEn: payload.merchant.merchant_name_en,
      cif: payload.merchant.cif,
      type: payload.type,
      summary: payload.summary,
      changes: payload.changes,
      patch: payload.patch,
      requestedBy: currentActor,
      requestedAt: now,
      status: 'Pending',
    };

    setRequests((prev) => [newReq, ...prev]);
    if (isSupabaseConfigured && user) {
      runCloudSync(createMakerCheckerInSupabase(newReq));
    }
    appendAuditLog(
      'Queued Maker-Checker Request',
      `${payload.merchant.merchant_name_en} (CIF ${payload.merchant.cif})`,
      `${reqId}: ${payload.summary}`,
    );
    setToastMessage(
      `${reqId} queued in Maker-Checker Queue for approval`,
    );
  };

  const handleDecision = (
    requestId: string,
    decision: 'Approved' | 'Rejected',
  ) => {
    const reviewedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const result = applyMakerCheckerDecision(
      merchants,
      requests,
      requestId,
      decision,
      currentActor,
      reviewedAt,
    );
    if (!result.appliedRequest) return;

    setMerchants(result.merchants);
    setRequests(result.requests);
    if (isSupabaseConfigured && user) {
      const updatedRequest = result.requests.find((r) => r.id === requestId);
      if (updatedRequest) {
        runCloudSync(updateMakerCheckerDecisionInSupabase(updatedRequest));
      }
      if (decision === 'Approved') {
        const updatedMerchant = result.merchants.find(
          (m) => m.id === result.appliedRequest!.merchantId,
        );
        if (updatedMerchant) {
          runCloudSync(upsertMerchantInSupabase(updatedMerchant));
        }
      }
    }
    appendAuditLog(
      `Maker-Checker ${decision}`,
      `${result.appliedRequest.merchantNameEn} (CIF ${result.appliedRequest.cif})`,
      `${requestId}: ${result.appliedRequest.summary}`,
    );
    setToastMessage(
      `${requestId} ${decision.toLowerCase()} for ${result.appliedRequest.merchantNameEn}`,
    );
  };

  const handleCreateMerchant = (input: NewMerchantInput) => {
    const nextId =
      merchants.length > 0 ? Math.max(...merchants.map((m) => m.id)) + 1 : 1;
    const today = new Date().toISOString().slice(0, 10);

    const created: Merchant = {
      id: nextId,
      merchant_name_en: input.merchant_name_en.trim(),
      merchant_name_kh: input.merchant_name_kh.trim() || input.merchant_name_en.trim(),
      trading_name_en: input.trading_name_en.trim(),
      trading_name_kh:
        input.merchant_name_kh.trim() || input.trading_name_en.trim(),
      merchant_type: input.merchant_type,
      business_category: input.business_category,
      outlets: input.outlets,
      cif: input.cif.trim(),
      new_cif: `${input.cif.trim()} (Active)`,
      usd_account: input.usd_account.trim(),
      khr_account: input.khr_account.trim() || 'N/A',
      register_type: input.register_type,
      register_by: currentActor,
      register_date: today,
      created_by: currentActor,
      name_status: 'UNVERIFIED',
      invite_status: 'Pending',
      status: 'Active',
      gateway_status: 'Active',
      terminate_by: 'N/A',
      terminate_date: 'N/A',
      terminate_reason: 'N/A',
      allow_tip: input.allow_tip,
      enable_remark: input.enable_remark,
      tag: input.merchant_type === 'Online' ? 'E-Commerce-New' : 'SME-Standard',
      dormancy_period: '0 Days',
      dormancy_date: 'N/A',
      company_phone: input.phone.trim(),
      company_email: input.email.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      contact_title: 'Mr./Ms.',
      contact_given_name: input.contact_given_name.trim(),
      contact_family_name: input.contact_family_name.trim(),
      contact_position: input.contact_position.trim() || 'Owner',
      refer_by: 'Direct Ops Onboarding',
      referral_id: 'N/A',
      cif_referrer: 'N/A',
      address: input.address.trim() || 'Phnom Penh, Cambodia',
      address_kh: 'N/A',
      website: input.website.trim() || 'N/A',
    };

    const newOnboardingItem: OnboardingPipelineItem = {
      id: `ONB-${Date.now().toString().slice(-5)}-${Math.floor(10 + Math.random() * 90)}`,
      merchantId: created.id,
      merchantNameEn: created.merchant_name_en,
      merchantNameKh: created.merchant_name_kh,
      cif: created.cif,
      channel: created.register_type,
      merchantType: created.merchant_type,
      stage: 'Draft',
      riskRating: created.merchant_type === 'Online' ? 'Medium' : 'Low',
      kycStatus: 'UNVERIFIED',
      assignee: currentActor,
      submittedAt: today,
      notes: `New ${created.register_type} submission with ${created.outlets} outlet(s).`,
      inspectionRecord: createInspectionRecordFromMerchant(created),
    };

    setMerchants((prev) => [created, ...prev]);
    setOnboardingPipeline((prev) => [newOnboardingItem, ...prev]);
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertMerchantInSupabase(created));
      runCloudSync(upsertOnboardingItemInSupabase(newOnboardingItem));
    }
    setActiveView('merchants');
    appendAuditLog(
      'Onboarded Merchant',
      `${created.merchant_name_en} (CIF ${created.cif})`,
      `Registered via ${created.register_type} with ${created.outlets} outlet(s)`,
    );
    setToastMessage(`Onboarded ${created.merchant_name_en}`);
  };

  const handleAdvanceOnboardingStage = (itemId: string) => {
    const target = onboardingPipeline.find((p) => p.id === itemId);
    if (!target) return;
    const nextStage = getNextOnboardingStage(target.stage);
    if (!nextStage) return;

    const nextKyc =
      nextStage === 'Active Production' ? 'VERIFIED' : target.kycStatus;

    const updatedItem: OnboardingPipelineItem = {
      ...target,
      stage: nextStage,
      kycStatus: nextKyc,
    };

    setOnboardingPipeline((prev) =>
      prev.map((item) => (item.id === itemId ? updatedItem : item)),
    );

    const verifiedMerchant =
      nextStage === 'Active Production'
        ? merchants.find((m) => m.id === target.merchantId)
        : undefined;

    if (nextStage === 'Active Production') {
      setMerchants((prev) =>
        prev.map((m) =>
          m.id === target.merchantId ? { ...m, name_status: 'VERIFIED' } : m,
        ),
      );
    }

    if (isSupabaseConfigured && user) {
      runCloudSync(upsertOnboardingItemInSupabase(updatedItem));
      if (verifiedMerchant) {
        runCloudSync(
          upsertMerchantInSupabase({
            ...verifiedMerchant,
            name_status: 'VERIFIED',
          }),
        );
      }
    }

    appendAuditLog(
      'Advanced Onboarding Stage',
      `${target.merchantNameEn} (${itemId})`,
      `${target.stage} -> ${nextStage}`,
    );
    setToastMessage(`${target.merchantNameEn} moved to ${nextStage}`);
  };

  const handleUpdateOnboardingRisk = (itemId: string, risk: RiskRating) => {
    const target = onboardingPipeline.find((p) => p.id === itemId);
    if (!target) return;
    const updatedRiskItem = { ...target, riskRating: risk };
    setOnboardingPipeline((prev) =>
      prev.map((item) => (item.id === itemId ? updatedRiskItem : item)),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertOnboardingItemInSupabase(updatedRiskItem));
    }
    appendAuditLog(
      'Updated Risk Rating',
      `${target.merchantNameEn} (${itemId})`,
      `Risk tag set to ${risk}`,
    );
    setToastMessage(`${target.merchantNameEn} risk updated to ${risk}`);
  };

  const handleSaveOnboardingInspection = (
    item: OnboardingPipelineItem,
    isEdit: boolean,
  ) => {
    setOnboardingPipeline((prev) =>
      isEdit ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev],
    );

    const matchedMerchant =
      item.stage === 'Active Production'
        ? merchants.find(
            (m) =>
              m.id === item.merchantId ||
              (item.cif.trim() !== '' && m.cif === item.cif.trim()),
          )
        : undefined;

    if (matchedMerchant && matchedMerchant.name_status !== 'VERIFIED') {
      const updatedMerchant: Merchant = {
        ...matchedMerchant,
        name_status: 'VERIFIED',
      };
      setMerchants((prev) =>
        prev.map((m) => (m.id === matchedMerchant.id ? updatedMerchant : m)),
      );
      if (isSupabaseConfigured && user) {
        runCloudSync(upsertMerchantInSupabase(updatedMerchant));
      }
    }

    if (isSupabaseConfigured && user) {
      runCloudSync(upsertOnboardingItemInSupabase(item));
    }
    appendAuditLog(
      isEdit
        ? 'Updated Onboarding Inspection Record'
        : 'Created Onboarding Inspection Record',
      `${item.merchantNameEn} (${item.id})`,
      `MID ${item.inspectionRecord?.merchant_profile.merchant_mid ?? item.cif} · Outlet ${item.inspectionRecord?.outlet_details.outlet_name ?? 'Main'}`,
    );
    setToastMessage(
      isEdit
        ? `Updated inspection data for ${item.merchantNameEn}`
        : `Saved inspection record for ${item.merchantNameEn}`,
    );
  };

  const handleToggleGatewayFreeze = (merchant: Merchant) => {
    const isFrozen = merchant.gateway_status === 'Frozen';
    const nextStatus = isFrozen ? 'Active' : 'Frozen';

    if (preferences.requireMakerCheckerForFreeze) {
      handleSubmitMakerRequest({
        merchant,
        type: isFrozen ? 'GATEWAY_UNFREEZE' : 'GATEWAY_FREEZE',
        summary: isFrozen
          ? 'Restore payment gateway settlement and terminal acceptance'
          : 'Place temporary hold on payment gateway acceptance',
        changes: [
          {
            field: 'gateway_status',
            label: 'Gateway Status',
            before: merchant.gateway_status,
            after: nextStatus,
          },
        ],
        patch: {
          gateway_status: nextStatus,
          status: nextStatus,
        },
      });
      return;
    }

    const updatedMerchant: Merchant = {
      ...merchant,
      gateway_status: nextStatus,
      status: nextStatus,
    };
    setMerchants((prev) =>
      prev.map((m) => (m.id === merchant.id ? updatedMerchant : m)),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertMerchantInSupabase(updatedMerchant));
    }
    appendAuditLog(
      nextStatus === 'Frozen'
        ? 'Emergency Gateway Freeze'
        : 'Gateway Unfrozen',
      `${merchant.merchant_name_en} (CIF ${merchant.cif})`,
      `Gateway rail status switched to ${nextStatus}`,
    );
    setToastMessage(
      `${merchant.merchant_name_en} gateway is now ${nextStatus}`,
    );
  };

  const handleAcknowledgeAlert = (alertId: string) => {
    const target = alerts.find((a) => a.id === alertId);
    if (!target) return;
    const updatedAlert: VelocityAlert = { ...target, acknowledged: true };
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? updatedAlert : a)),
    );
    if (isSupabaseConfigured && user && !target.acknowledged) {
      runCloudSync(upsertVelocityAlertInSupabase(updatedAlert));
    }
    appendAuditLog(
      'Acknowledged Velocity Alert',
      `${target.merchantNameEn} (${alertId})`,
      `${target.rail}: ${target.trigger}`,
    );
    setToastMessage(`Acknowledged alert ${alertId}`);
  };

  const handleUpdateTicketStatus = (ticketId: string, status: TicketStatus) => {
    const target = tickets.find((t) => t.id === ticketId);
    if (!target) return;
    const nextSla =
      status === 'Resolved'
        ? 0
        : target.slaRemainingSec > 0
          ? target.slaRemainingSec
          : preferences.slaWarningMinutes * 60;
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              status,
              slaRemainingSec: nextSla,
            }
          : t,
      ),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertSupportTicketInSupabase(target, status, nextSla));
    }
    appendAuditLog(
      `Ticket ${status}`,
      `${target.merchantNameEn} (${ticketId})`,
      `${target.channel} • ${target.priority}`,
    );
    setToastMessage(`${ticketId} marked as ${status}`);
  };

  const handleSaveKeyTicket = (ticket: SupportKeyTicket, isEdit: boolean) => {
    setKeyTickets((prev) =>
      isEdit
        ? prev.map((t) => (t.id === ticket.id ? ticket : t))
        : [ticket, ...prev],
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertSupportKeyTicketInSupabase(ticket));
    }
    appendAuditLog(
      isEdit ? 'Updated 24/7 Support Ticket' : 'Logged 24/7 Support Ticket',
      `${ticket.merchantName} (${ticket.id})`,
      `${ticket.taskCategory} · ${ticket.priority} · ${ticket.status}`,
    );
    setToastMessage(
      isEdit
        ? `Updated ticket ${ticket.id}`
        : `Submitted ticket ${ticket.id}`,
    );
  };

  const handleImportKeyTickets = (
    imported: SupportKeyTicket[],
    fileName: string,
  ) => {
    setKeyTickets((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      for (const item of imported) {
        map.set(item.id, item);
      }
      return Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
    });
    if (isSupabaseConfigured && user) {
      runCloudSync(batchUpsertSupportKeyTicketsInSupabase(imported));
    }
    appendAuditLog(
      'Imported 24/7 Tickets CSV',
      `${imported.length} Ticket(s)`,
      `Imported from "${fileName}"`,
    );
    setToastMessage(
      `Imported ${imported.length} support ticket(s) from ${fileName}`,
    );
  };

  const handleDeleteKeyTicket = (ticketId: string) => {
    const target = keyTickets.find((t) => t.id === ticketId);
    setKeyTickets((prev) => prev.filter((t) => t.id !== ticketId));
    if (isSupabaseConfigured && user) {
      runCloudSync(deleteSupportKeyTicketInSupabase(ticketId));
    }
    if (target) {
      appendAuditLog(
        'Deleted 24/7 Support Ticket',
        `${target.merchantName} (${ticketId})`,
        `${target.taskCategory} · ${target.itemIssue}`,
      );
    }
    setToastMessage(`Deleted ticket ${ticketId}`);
  };

  const handleCycleProjectStatus = (projectId: string) => {
    const order: ProjectStatus[] = [
      'Not Start/Todo',
      'On Track',
      'In Review',
      'Dependency',
      'Completed',
    ];
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const currentIdx = order.indexOf(target.status);
    const next = order[(currentIdx === -1 ? 0 : currentIdx + 1) % order.length];
    const nextProgress =
      next === 'Completed'
        ? 100
        : next === 'Not Start/Todo'
          ? 0
          : target.progress === 0 || target.progress === 100
            ? 25
            : target.progress;

    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              status: next,
              progress: nextProgress,
            }
          : p,
      ),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertProjectInSupabase(target, next, nextProgress));
    }
    appendAuditLog(
      'Updated Project Status',
      `${target.code} (${projectId})`,
      `Status cycled to ${next}`,
    );
    setToastMessage(`${target.code} status set to ${next}`);
  };

  const handleAdvanceProjectProgress = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const nextProgress = Math.min(100, target.progress + 10);
    const nextStatus: ProjectStatus =
      nextProgress === 100
        ? 'Completed'
        : target.status === 'Not Start/Todo'
          ? 'On Track'
          : target.status;

    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              progress: nextProgress,
              status: nextStatus,
            }
          : p,
      ),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertProjectInSupabase(target, nextStatus, nextProgress));
    }
    setToastMessage(`${target.code} progress updated to ${nextProgress}%`);
  };

  const handleAdjustKpiPoints = (unitId: string, delta: number) => {
    const target = kpiUnits.find((u) => u.id === unitId);
    if (!target) return;
    const nextPoints = Math.max(0, target.achievedPoints + delta);
    setKpiUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? { ...u, achievedPoints: nextPoints }
          : u,
      ),
    );
    if (isSupabaseConfigured && user) {
      runCloudSync(upsertKpiUnitInSupabase(target, nextPoints));
    }
    setToastMessage(
      `${target.unitName} points ${delta > 0 ? `+${delta}` : delta}`,
    );
  };

  const handleResetWorkspaceData = () => {
    setMerchants(SEED_MERCHANTS);
    setRequests(SEED_MAKER_CHECKER_REQUESTS);
    if (!user) {
      setAuditLogs(SEED_AUDIT_LOGS);
    }
    setOnboardingPipeline(SEED_ONBOARDING_PIPELINE);
    setAlerts(SEED_VELOCITY_ALERTS);
    setTickets(SEED_SUPPORT_TICKETS);
    setKeyTickets(SEED_SUPPORT_KEY_TICKETS);
    setProjects(SEED_PROJECTS);
    setKpiUnits(SEED_TEAM_KPI_UNITS);
    setFilters(DEFAULT_FILTERS);
    setSelectedMerchantId(null);
    if (isSupabaseConfigured && user) {
      runCloudSync(
        resetWorkspaceInSupabase({
          merchants: SEED_MERCHANTS,
          requests: SEED_MAKER_CHECKER_REQUESTS,
          onboardingPipeline: SEED_ONBOARDING_PIPELINE,
          alerts: SEED_VELOCITY_ALERTS,
          tickets: SEED_SUPPORT_TICKETS,
          keyTickets: SEED_SUPPORT_KEY_TICKETS,
          projects: SEED_PROJECTS,
          kpiUnits: SEED_TEAM_KPI_UNITS,
        }),
      );
      appendAuditLog(
        'Restored Workspace Seed',
        'Portfolio & Ops Collections',
        'Reset workspace records to initial baseline dataset',
      );
    }
    setToastMessage('Workspace restored to initial portfolio records');
  };

  const handleDownloadTemplate = () => {
    const headers = EXCEL_TEMPLATE_HEADERS.map(([label]) => label);
    const sampleRows = SEED_MERCHANTS.slice(0, 2).map((merchant) =>
      EXCEL_TEMPLATE_HEADERS.map(([, field]) => merchant[field] ?? ''),
    );

    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
    ws['!cols'] = headers.map((h) => ({ wch: Math.max(16, h.length + 4) }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'eMerchant_Template');
    XLSX.writeFile(wb, 'eMerchant_Onboarding_Template.xlsx');

    appendAuditLog(
      'Downloaded Excel Template',
      '40-Column Onboarding Template',
      'Generated .xlsx template with 40-column acquiring schema headers',
    );
    setToastMessage('Downloaded 40-column Excel onboarding template (.xlsx)');
  };

  const handleImportFile = async (file: File) => {
    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const wb = isCsv
        ? XLSX.read(await file.text(), { type: 'string' })
        : XLSX.read(await file.arrayBuffer(), {
            type: 'array',
            codepage: 65001,
          });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        setToastMessage('Uploaded file does not contain any worksheet');
        return;
      }

      const rawRows = XLSX.utils
        .sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
          defval: '',
          raw: false,
        })
        .filter((row) => !isBlankImportedRow(row));

      if (rawRows.length === 0) {
        setToastMessage(`"${file.name}" has no merchant data rows`);
        return;
      }

      const normalized = rawRows.map((row, idx) =>
        normalizeImportedMerchantRow(row, idx),
      );
      const nextMerchants = mergeOrReplaceMerchants(
        merchants,
        normalized,
        importMode,
      );

      setMerchants(nextMerchants);
      if (isSupabaseConfigured && user) {
        runCloudSync(
          upsertMerchantsInSupabase(nextMerchants, importMode === 'replace'),
        );
      }
      setActiveView('merchants');
      appendAuditLog(
        'Imported Excel/CSV',
        `${normalized.length} Merchant Row(s)`,
        `Loaded "${file.name}" using ${importMode} mode (40-col schema)`,
      );
      setToastMessage(
        `Imported ${normalized.length} record(s) from ${file.name}`,
      );
    } catch {
      setToastMessage(`Unable to read "${file.name}". Check file format.`);
    }
  };

  const handleInspectMerchant = (
    merchantId: number,
    cif?: string,
    fallbackName?: string,
  ) => {
    const match = merchants.find(
      (m) =>
        m.id === merchantId ||
        (cif !== undefined && cif.trim() !== '' && m.cif === cif.trim()),
    );
    if (!match) {
      setToastMessage(
        fallbackName
          ? `${fallbackName} is an onboarding inspection record not yet promoted to the Master Merchant Directory`
          : 'Merchant record is no longer in the current dataset',
      );
      return;
    }
    setSelectedMerchantId(match.id);
  };

  if (cloudError) {
    let readableMessage = cloudError.message;
    try {
      const parsed = JSON.parse(cloudError.message) as {
        error?: string;
        path?: string;
      };
      readableMessage = parsed.path
        ? `${parsed.error ?? cloudError.message} (${parsed.path})`
        : (parsed.error ?? cloudError.message);
    } catch {
      // Keep plain error message
    }

    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full glass-modal border-[#e83e91]/40 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#e83e91]/15 text-[var(--accent-pink-ink)] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[var(--text-primary)]">
                Workspace Connection Issue
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                A cloud persistence operation encountered an error.
              </p>
            </div>
          </div>

          <p className="text-xs text-[var(--text-secondary)] glass-subcard p-3.5 break-words">
            {readableMessage}
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
            >
              Continue Offline
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="glass-modal rounded-3xl px-6 py-5 flex items-center gap-3.5 max-w-sm w-full">
          <div className="w-9 h-9 rounded-full bg-[#3ee5ff]/15 text-[var(--accent-cyan-ink)] flex items-center justify-center shrink-0">
            <RefreshCw className="w-4 h-4 animate-spin" />
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Verifying Session
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Checking account approval &amp; permissions...
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Protected route gate: never expose confidential merchant data before verified + approved access
  if (!isAccessGranted || isPasswordRecovery) {
    return (
      <>
        <ProtectedAccessGate
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onNotify={setToastMessage}
        />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-8 right-6 z-50 glass-modal border-[#9be92b]/55 px-4 py-2.5 rounded-full flex items-center gap-3 max-w-sm"
          >
            <div className="w-7 h-7 rounded-full bg-[#9be92b]/15 text-[var(--accent-lime-ink)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <span className="text-xs font-medium text-[var(--text-primary)]">
              {toastMessage}
            </span>
          </div>
        )}
      </>
    );
  }

  const activeViewMeta =
    WORKSPACE_VIEW_META[activeView] ?? WORKSPACE_VIEW_META.portfolio;
  const isCurrentModuleAllowed = allowedViews.has(activeView);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <SidebarNav
        activeView={activeView}
        onSelectView={setActiveView}
        allowedViews={allowedViews}
        userRoleLabel={accessProfile?.role}
        userDepartmentLabel={accessProfile?.department}
        pendingCount={pendingRequestCount}
        openTicketCount={opsSummary.openTickets}
        suspiciousCount={unacknowledgedAlertCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <TopBar
          activeView={activeView}
          onSelectView={setActiveView}
          onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
          onOpenOnboardModal={() => setOnboardModalOpen(true)}
          canCreateMerchant={canCreateMerchant}
          notifications={topBarNotifications}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          user={user}
          authReady={authReady}
          authBusy={authBusy}
          onOpenSignUp={handleOpenSignUp}
          onOpenProfile={() => setProfileModalOpen(true)}
          onSignOut={() => void handleSignOut()}
        />

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 lg:px-7 py-6 space-y-5">
          {/* Unified Page Heading matching structured workspace layout */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                {activeViewMeta.title}
              </h1>
              {activeViewMeta.subtitle && (
                <p className="text-xs sm:text-[13px] text-[var(--text-muted)] mt-1">
                  {activeViewMeta.subtitle}
                </p>
              )}
            </div>

            {(activeView === 'portfolio' || activeView === 'reports') && (
              <div className="flex items-center gap-2.5 shrink-0">
                <label className="sr-only" htmlFor="executive-period-select">
                  Reporting period
                </label>
                <select
                  id="executive-period-select"
                  value={executivePeriod}
                  onChange={(e) =>
                    setExecutivePeriod(e.target.value as ExecutivePeriod)
                  }
                  className="glass-input-pill px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <option value="This Month">This Month</option>
                  <option value="Today">Today</option>
                  <option value="This Week">This Week</option>
                  <option value="This Quarter">This Quarter</option>
                </select>
                <LiquidGlassButton
                  size="sm"
                  onClick={() => window.print()}
                  title="Print or export current overview"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
                  <span>Export</span>
                </LiquidGlassButton>
              </div>
            )}
          </div>

          {!isCurrentModuleAllowed ? (
            <div className="glass-card rounded-3xl p-8 max-w-xl mx-auto my-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#e83e91]/15 text-[var(--accent-pink-ink)] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                  Module Access Restricted
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  This module is currently disabled or not authorized for your assigned role ({accessProfile?.role}). Contact a Super Admin or Deputy Head to request access.
                </p>
              </div>
              {allowedViewList.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveView(allowedViewList[0])}
                    className="glass-capsule-btn glass-capsule-btn-cyan px-4 py-2 text-xs font-bold"
                  >
                    Return to Authorized Workspace
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
          {activeView === 'portfolio' && (
            <ExecutiveDashboardView
              period={executivePeriod}
              merchants={merchants}
              onboardingPipeline={onboardingPipeline}
              requests={requests}
              alerts={alerts}
              keyTickets={keyTickets}
              projects={projects}
              kpiUnits={kpiUnits}
              slaCompliancePct={opsSummary.slaCompliancePct}
              theme={theme}
              onSelectView={setActiveView}
            />
          )}

          {activeView === 'merchants' && (
            <div className="space-y-4">
              <AnalyticsCharts
                merchants={filteredMerchants}
                onboardingData={onboardingChartData}
                filters={filters}
                theme={theme}
                onToggleRegisterType={handleToggleRegisterType}
                onToggleCategory={handleToggleCategory}
                onToggleMerchantType={handleToggleMerchantType}
                onSelectMerchant={(m) => setSelectedMerchantId(m.id)}
              />
              <KpiCards kpis={kpis} snapshot={portfolioSnapshot} />
              <MerchantDirectory
                merchants={filteredMerchants}
                totalCount={merchants.length}
                filters={filters}
                onChangeFilters={setFilters}
                onResetFilters={handleResetFilters}
                onSelectMerchant={(m) => setSelectedMerchantId(m.id)}
                selectedMerchantId={selectedMerchantId}
              />
            </div>
          )}

          {activeView === 'onboarding' && (
            <OnboardingPipelineView
              pipeline={onboardingPipeline}
              merchants={merchants}
              requests={requests}
              staffName={currentActor}
              onAdvanceStage={handleAdvanceOnboardingStage}
              onUpdateRisk={handleUpdateOnboardingRisk}
              onSaveInspectionRecord={handleSaveOnboardingInspection}
              onDecision={handleDecision}
              onInspectMerchant={handleInspectMerchant}
              onNotify={setToastMessage}
            />
          )}

          {activeView === 'monitoring' && (
            <VolumeRiskView
              rails={rails}
              alerts={alerts}
              merchants={merchants}
              trendPoints={transactionTrendPoints}
              attemptLogs={attemptMockupLogs}
              trendTimeframe={trendTimeframe}
              trendScenario={trendScenario}
              customInputCount={customTrendInputs.length}
              theme={theme}
              requireMakerCheckerForFreeze={preferences.requireMakerCheckerForFreeze}
              onChangeTrendTimeframe={setTrendTimeframe}
              onChangeTrendScenario={setTrendScenario}
              onRegenerateTrendMockup={handleRegenerateTrendMockup}
              onAddCustomInput={handleAddCustomTrendInput}
              onClearCustomInputs={handleClearCustomTrendInputs}
              onToggleGatewayFreeze={handleToggleGatewayFreeze}
              onAcknowledgeAlert={handleAcknowledgeAlert}
              onInspectMerchant={(m) => setSelectedMerchantId(m.id)}
            />
          )}

          {activeView === 'support' && (
            <SupportCenterView
              keyTickets={keyTickets}
              merchants={merchants}
              staffName={currentActor}
              onSaveKeyTicket={handleSaveKeyTicket}
              onImportKeyTickets={handleImportKeyTickets}
              onDeleteKeyTicket={handleDeleteKeyTicket}
              onInspectMerchant={handleInspectMerchant}
              onNotify={setToastMessage}
            />
          )}

          {activeView === 'projects' && (
            <ProjectManagementView
              projects={projects}
              onCycleStatus={handleCycleProjectStatus}
              onAdvanceProgress={handleAdvanceProjectProgress}
            />
          )}

          {activeView === 'kpi' && (
            <TeamKpiTrackerView
              units={kpiUnits}
              keyTickets={keyTickets}
              theme={theme}
              onAdjustPoints={handleAdjustKpiPoints}
            />
          )}

          {activeView === 'reports' && (
            <ManagementReportsView
              period={executivePeriod}
              merchants={merchants}
              onboardingPipeline={onboardingPipeline}
              alerts={alerts}
              keyTickets={keyTickets}
              projects={projects}
              kpiUnits={kpiUnits}
              monthlyVolumeFormatted={opsSummary.monthlyVolumeFormatted}
              monthlyTxCount={opsSummary.monthlyTxCount}
              weightedApprovalRate={opsSummary.weightedApprovalRate}
              slaCompliancePct={opsSummary.slaCompliancePct}
              trendPoints={transactionTrendPoints}
              attemptLogs={attemptMockupLogs}
              trendTimeframe={trendTimeframe}
              trendScenario={trendScenario}
              theme={theme}
              onChangeTrendTimeframe={setTrendTimeframe}
              onChangeTrendScenario={setTrendScenario}
              onRegenerateTrendMockup={handleRegenerateTrendMockup}
              onExportCsv={handleExportCsv}
              onExportExcel={handleExportExcel}
              onSelectView={setActiveView}
            />
          )}

          {activeView === 'users' && (
            <UserManagementView
              onNotify={setToastMessage}
              onModulesChanged={refreshAccessProfile}
            />
          )}

          {activeView === 'audit' && <AuditTrailView logs={auditLogs} />}

          {activeView === 'settings' && (
            <SettingsView
              preferences={preferences}
              onUpdatePreferences={(next) => {
                setPreferences(next);
                if (isSupabaseConfigured && user) {
                  runCloudSync(saveWorkspacePreferencesInSupabase(next));
                }
              }}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              importMode={importMode}
              onChangeImportMode={setImportMode}
              onDownloadTemplate={handleDownloadTemplate}
              onExportCsv={handleExportCsv}
              onResetWorkspaceData={handleResetWorkspaceData}
              user={user}
              authBusy={authBusy}
              onSignIn={handleSignIn}
              onSignOut={() => void handleSignOut()}
              onNotify={setToastMessage}
            />
          )}
            </>
          )}
        </main>

        {isCurrentModuleAllowed && activeView === 'merchants' && (
          <BottomActionRibbon
            onImportFile={handleImportFile}
            onDownloadTemplate={handleDownloadTemplate}
            onExportCsv={handleExportCsv}
            onExportExcel={handleExportExcel}
            exportCount={filteredMerchants.length}
          />
        )}
      </div>

      {/* 4-Tab Profile Control Drawer */}
      <MerchantDrawer
        merchant={selectedMerchant}
        onClose={() => setSelectedMerchantId(null)}
        onSubmitMakerRequest={handleSubmitMakerRequest}
        onNotify={setToastMessage}
      />

      {/* Onboard Merchant Modal (guarded by create_merchant permission) */}
      {canCreateMerchant && (
        <OnboardMerchantModal
          isOpen={onboardModalOpen}
          existingMerchants={merchants}
          onClose={() => setOnboardModalOpen(false)}
          onCreateMerchant={handleCreateMerchant}
        />
      )}

      {/* User Account, Permissions & Password Security Dashboard */}
      <UserProfileDashboard
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onSelectView={setActiveView}
        onNotify={setToastMessage}
      />

      {/* User Sign Up / Log In / Password Reset Modal */}
      <SupabaseAuthModal
        open={authModalOpen || isPasswordRecovery}
        initialMode={isPasswordRecovery ? 'reset' : authModalMode}
        busy={authBusy}
        onClose={() => {
          setAuthModalOpen(false);
          if (isPasswordRecovery) clearPasswordRecovery();
        }}
        onSignIn={signInWithEmail}
        onSignUp={signUpWithEmail}
        onVerifyEmail={verifyEmailToken}
        onRequestPasswordReset={requestPasswordReset}
        onCompletePasswordReset={async (newPw, token) => {
          await completePasswordReset(newPw, token);
          clearPasswordRecovery();
        }}
        onNotify={setToastMessage}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-6 z-50 glass-modal border-[#9be92b]/55 px-4 py-2.5 rounded-full flex items-center gap-3 max-w-sm"
        >
          <div className="w-7 h-7 rounded-full bg-[#9be92b]/15 text-[var(--accent-lime-ink)] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="text-xs font-medium text-[var(--text-primary)]">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
