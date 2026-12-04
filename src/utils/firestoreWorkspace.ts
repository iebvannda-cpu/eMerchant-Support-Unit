import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  SEED_AUDIT_LOGS,
  SEED_MAKER_CHECKER_REQUESTS,
  SEED_MERCHANTS,
} from '../data/seedMerchants';
import {
  SEED_ONBOARDING_PIPELINE,
  SEED_PROJECTS,
  SEED_SUPPORT_TICKETS,
  SEED_TEAM_KPI_UNITS,
  SEED_VELOCITY_ALERTS,
} from '../data/seedOperations';
import { SEED_SUPPORT_KEY_TICKETS } from '../data/supportHierarchy';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuditLogEntry,
  MakerCheckerRequest,
  Merchant,
  OnboardingInspectionRecord,
  OnboardingPipelineItem,
  ProjectInitiative,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
  VelocityAlert,
} from '../types/merchant';
import {
  clampStr,
  FIELD_LIMITS,
  sanitizeAuditLogPayload,
  sanitizeId,
  sanitizeKpiUnitPayload,
  sanitizeMakerCheckerPayload,
  sanitizeMerchantPayload,
  sanitizeOnboardingInspectionRecord,
  sanitizeOnboardingPayload,
  sanitizeProjectPayload,
  sanitizeSupportKeyTicketPayload,
  sanitizeSupportTicketPayload,
  sanitizeVelocityAlertPayload,
} from './firestoreSanitizer';
import { hydrateMerchantRecord } from './merchantLogic';
import { hydrateOnboardingPipelineItem } from './onboardingInspectionLogic';

export function merchantDocId(id: number): string {
  return `m_${Math.max(1, Math.round(id))}`;
}

export async function ensureUserAndWorkspace(user: User): Promise<void> {
  const uid = sanitizeId(user.uid);
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const workspacePath = `workspaces/${uid}`;

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const displayName = clampStr(
      user.displayName || user.email?.split('@')[0] || 'Ops Specialist',
      FIELD_LIMITS.displayName,
      'Ops Specialist',
    );
    const photoURL = clampStr(user.photoURL ?? '', FIELD_LIMITS.photoURL);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName,
        photoURL,
        role: 'operator',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const privateSnap = await getDoc(privateRef);
    const email = clampStr(
      user.email || `${uid}@example.com`,
      FIELD_LIMITS.email,
      `${uid}@example.com`,
    );
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  const wsRef = doc(db, 'workspaces', uid);
  let needsSeed = false;
  try {
    const wsSnap = await getDoc(wsRef);
    if (!wsSnap.exists()) {
      await setDoc(wsRef, {
        id: uid,
        ownerId: uid,
        name: 'eMerchant Operations Workspace',
        seeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      needsSeed = true;
    } else if (wsSnap.data()?.seeded === false) {
      needsSeed = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }

  if (needsSeed) {
    await seedWorkspaceCollections(uid, { includeAuditLogs: true });
    try {
      await updateDoc(wsRef, {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, workspacePath);
    }
  }
}

export async function seedWorkspaceCollections(
  uid: string,
  options: { includeAuditLogs?: boolean } = {},
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `workspaces/${safeUid}`;
  const { includeAuditLogs = true } = options;
  try {
    let shouldSeedAuditLogs = includeAuditLogs;
    if (shouldSeedAuditLogs) {
      const existingLogsSnap = await getDocs(
        query(
          collection(db, 'workspaces', safeUid, 'auditLogs'),
          where('ownerId', '==', safeUid),
        ),
      );
      if (!existingLogsSnap.empty) {
        shouldSeedAuditLogs = false;
      }
    }

    const batch = writeBatch(db);

    for (const merchant of SEED_MERCHANTS) {
      const ref = doc(db, 'workspaces', safeUid, 'merchants', merchantDocId(merchant.id));
      batch.set(ref, {
        ...sanitizeMerchantPayload(merchant, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const req of SEED_MAKER_CHECKER_REQUESTS) {
      const docId = sanitizeId(req.id);
      const ref = doc(db, 'workspaces', safeUid, 'makerCheckerRequests', docId);
      batch.set(ref, {
        ...sanitizeMakerCheckerPayload(req, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (shouldSeedAuditLogs) {
      for (const log of SEED_AUDIT_LOGS) {
        const docId = sanitizeId(log.id);
        const ref = doc(db, 'workspaces', safeUid, 'auditLogs', docId);
        batch.set(ref, {
          ...sanitizeAuditLogPayload(log, safeUid, safeUid),
          createdAt: serverTimestamp(),
        });
      }
    }

    for (const item of SEED_ONBOARDING_PIPELINE) {
      const docId = sanitizeId(item.id);
      const ref = doc(db, 'workspaces', safeUid, 'onboardingItems', docId);
      batch.set(ref, {
        ...sanitizeOnboardingPayload(item, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const alert of SEED_VELOCITY_ALERTS) {
      const docId = sanitizeId(alert.id);
      const ref = doc(db, 'workspaces', safeUid, 'velocityAlerts', docId);
      batch.set(ref, {
        ...sanitizeVelocityAlertPayload(alert, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ticket of SEED_SUPPORT_TICKETS) {
      const docId = sanitizeId(ticket.id);
      const ref = doc(db, 'workspaces', safeUid, 'supportTickets', docId);
      batch.set(ref, {
        ...sanitizeSupportTicketPayload(ticket, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const project of SEED_PROJECTS) {
      const docId = sanitizeId(project.id);
      const ref = doc(db, 'workspaces', safeUid, 'projects', docId);
      batch.set(ref, {
        ...sanitizeProjectPayload(project, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const unit of SEED_TEAM_KPI_UNITS) {
      const docId = sanitizeId(unit.id);
      const ref = doc(db, 'workspaces', safeUid, 'kpiUnits', docId);
      batch.set(ref, {
        ...sanitizeKpiUnitPayload(unit, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const keyTicket of SEED_SUPPORT_KEY_TICKETS) {
      const docId = sanitizeId(keyTicket.id);
      const ref = doc(db, 'workspaces', safeUid, 'supportKeyTickets', docId);
      batch.set(ref, {
        ...sanitizeSupportKeyTicketPayload(keyTicket, safeUid, safeUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface WorkspaceSnapshotHandlers {
  onMerchants: (items: Merchant[]) => void;
  onRequests: (items: MakerCheckerRequest[]) => void;
  onAuditLogs: (items: AuditLogEntry[]) => void;
  onOnboarding: (items: OnboardingPipelineItem[]) => void;
  onAlerts: (items: VelocityAlert[]) => void;
  onTickets: (items: SupportTicket[]) => void;
  onProjects: (items: ProjectInitiative[]) => void;
  onKpiUnits: (items: TeamKpiUnit[]) => void;
  onSupportKeyTickets: (items: SupportKeyTicket[]) => void;
}

export function subscribeWorkspaceCollections(
  uid: string,
  handlers: WorkspaceSnapshotHandlers,
  onError: (err: unknown) => void,
): () => void {
  const safeUid = sanitizeId(uid);
  const unsubscribers: Unsubscribe[] = [];

  const listen = <T>(
    colName: string,
    mapDoc: (data: Record<string, unknown>) => T,
    deliver: (items: T[]) => void,
  ) => {
    const colPath = `workspaces/${safeUid}/${colName}`;
    const q = query(
      collection(db, 'workspaces', safeUid, colName),
      where('ownerId', '==', safeUid),
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((d) =>
          mapDoc(d.data() as Record<string, unknown>),
        );
        deliver(mapped);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, colPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    );
    unsubscribers.push(unsub);
  };

  listen(
    'merchants',
    (d) => hydrateMerchantRecord(d as unknown as Partial<Merchant> & { id: number }),
    (items) => handlers.onMerchants(items.sort((a, b) => a.id - b.id)),
  );

  listen(
    'makerCheckerRequests',
    (d) => ({
      id: String(d.id),
      merchantId: Number(d.merchantId),
      merchantNameEn: String(d.merchantNameEn),
      cif: String(d.cif),
      type: d.type as MakerCheckerRequest['type'],
      summary: String(d.summary),
      changes: (d.changes as MakerCheckerRequest['changes']) ?? [],
      patch: (d.patch as MakerCheckerRequest['patch']) ?? {},
      requestedBy: String(d.requestedBy),
      requestedAt: String(d.requestedAt),
      status: d.status as MakerCheckerRequest['status'],
      ...(d.reviewedBy ? { reviewedBy: String(d.reviewedBy) } : {}),
      ...(d.reviewedAt ? { reviewedAt: String(d.reviewedAt) } : {}),
    }),
    (items) =>
      handlers.onRequests(
        items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
      ),
  );

  listen(
    'auditLogs',
    (d) => ({
      id: String(d.id),
      timestamp: String(d.timestamp),
      actor: String(d.actor),
      action: String(d.action),
      target: String(d.target),
      detail: String(d.detail),
    }),
    (items) =>
      handlers.onAuditLogs(
        items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
      ),
  );

  listen(
    'onboardingItems',
    (d) => {
      const stageRaw = String(d.stage);
      const stage =
        stageRaw === 'Pending 4-Eyes' || stageRaw === 'Agreement Signed off'
          ? 'Agreement Signed'
          : stageRaw;
      return hydrateOnboardingPipelineItem({
        id: String(d.id),
        merchantId: Number(d.merchantId),
        merchantNameEn: String(d.merchantNameEn),
        merchantNameKh: String(d.merchantNameKh ?? d.merchantNameEn),
        cif: String(d.cif),
        channel: d.channel as OnboardingPipelineItem['channel'],
        merchantType: d.merchantType as OnboardingPipelineItem['merchantType'],
        stage: stage as OnboardingPipelineItem['stage'],
        riskRating: d.riskRating as OnboardingPipelineItem['riskRating'],
        kycStatus: d.kycStatus as OnboardingPipelineItem['kycStatus'],
        assignee: String(d.assignee),
        submittedAt: String(d.submittedAt),
        notes: String(d.notes ?? ''),
        ...(d.inspectionRecord && typeof d.inspectionRecord === 'object'
          ? {
              inspectionRecord:
                d.inspectionRecord as OnboardingInspectionRecord,
            }
          : {}),
      });
    },
    (items) => handlers.onOnboarding(items),
  );

  listen(
    'velocityAlerts',
    (d) => ({
      id: String(d.id),
      merchantId: Number(d.merchantId),
      merchantNameEn: String(d.merchantNameEn),
      cif: String(d.cif),
      rail: d.rail as VelocityAlert['rail'],
      trigger: String(d.trigger),
      severity: d.severity as VelocityAlert['severity'],
      metricValue: String(d.metricValue),
      detectedAt: String(d.detectedAt),
      acknowledged: Boolean(d.acknowledged),
    }),
    (items) => handlers.onAlerts(items),
  );

  listen(
    'supportTickets',
    (d) => ({
      id: String(d.id),
      merchantId: Number(d.merchantId),
      merchantNameEn: String(d.merchantNameEn),
      channel: d.channel as SupportTicket['channel'],
      priority: d.priority as SupportTicket['priority'],
      status: d.status as SupportTicket['status'],
      subject: String(d.subject),
      assignedAgent: String(d.assignedAgent),
      slaRemainingSec: Number(d.slaRemainingSec ?? 0),
      createdAt: String(d.ticketCreatedAt ?? ''),
    }),
    (items) => handlers.onTickets(items),
  );

  listen(
    'projects',
    (d) => ({
      id: String(d.id),
      name: String(d.name),
      code: String(d.code),
      lead: String(d.lead),
      targetDate: String(d.targetDate),
      progress: Number(d.progress ?? 0),
      risk: d.risk as ProjectInitiative['risk'],
      status: d.status as ProjectInitiative['status'],
      unit: String(d.unit),
      ...(d.dependency ? { dependency: String(d.dependency) } : {}),
    }),
    (items) =>
      handlers.onProjects(items.sort((a, b) => a.id.localeCompare(b.id))),
  );

  listen(
    'kpiUnits',
    (d) => ({
      id: String(d.id),
      unitName: d.unitName as TeamKpiUnit['unitName'],
      lead: String(d.lead),
      headcount: Number(d.headcount ?? 1),
      achievedPoints: Number(d.achievedPoints ?? 0),
      pointCap: Number(d.pointCap ?? 100),
      slaBonus: Number(d.slaBonus ?? 0),
      turnaroundTarget: String(d.turnaroundTarget),
    }),
    (items) =>
      handlers.onKpiUnits(items.sort((a, b) => a.id.localeCompare(b.id))),
  );

  listen(
    'supportKeyTickets',
    (d) => ({
      id: String(d.id),
      loggedBy: String(d.loggedBy ?? 'IEB Vannda'),
      createdAt: String(d.ticketCreatedAt ?? ''),
      updatedAt: String(d.ticketUpdatedAt ?? d.ticketCreatedAt ?? ''),
      communicationType: d.communicationType as SupportKeyTicket['communicationType'],
      priority: d.priority as SupportKeyTicket['priority'],
      taskCategory: d.taskCategory as SupportKeyTicket['taskCategory'],
      subCategory: String(d.subCategory ?? ''),
      itemIssue: String(d.itemIssue ?? ''),
      merchantId: String(d.merchantId ?? ''),
      merchantName: String(d.merchantName ?? ''),
      terminalId: String(d.terminalId ?? ''),
      accountNumber: String(d.accountNumber ?? ''),
      contactNumber: String(d.contactNumber ?? ''),
      description: String(d.description ?? ''),
      status: (String(d.status) === 'Pending'
        ? 'Processing'
        : d.status) as SupportKeyTicket['status'],
    }),
    (items) =>
      handlers.onSupportKeyTickets(
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
  );

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

export async function createMerchantInFirestore(
  uid: string,
  merchant: Merchant,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = merchantDocId(merchant.id);
  const path = `workspaces/${safeUid}/merchants/${docId}`;
  try {
    await setDoc(doc(db, 'workspaces', safeUid, 'merchants', docId), {
      ...sanitizeMerchantPayload(merchant, safeUid, safeUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertMerchantsInFirestore(
  uid: string,
  merchants: Merchant[],
  replaceAll: boolean,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const colPath = `workspaces/${safeUid}/merchants`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'workspaces', safeUid, 'merchants'),
        where('ownerId', '==', safeUid),
      ),
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    if (replaceAll && existingSnap.docs.length > 0) {
      for (let i = 0; i < existingSnap.docs.length; i += 400) {
        const delBatch = writeBatch(db);
        for (const d of existingSnap.docs.slice(i, i + 400)) {
          delBatch.delete(d.ref);
        }
        await delBatch.commit();
      }
      existingIds.clear();
    }

    for (let i = 0; i < merchants.length; i += 400) {
      const batch = writeBatch(db);
      for (const merchant of merchants.slice(i, i + 400)) {
        const docId = merchantDocId(merchant.id);
        const ref = doc(db, 'workspaces', safeUid, 'merchants', docId);
        const payload = sanitizeMerchantPayload(merchant, safeUid, safeUid);
        if (existingIds.has(docId) && !replaceAll) {
          const {
            id: _id,
            ownerId: _o,
            workspaceId: _w,
            cif: _cif,
            ...updatable
          } = payload;
          batch.update(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function updateMerchantFieldsInFirestore(
  uid: string,
  merchantId: number,
  patch: Partial<Merchant>,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = merchantDocId(merchantId);
  const path = `workspaces/${safeUid}/merchants/${docId}`;
  try {
    const ref = doc(db, 'workspaces', safeUid, 'merchants', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = hydrateMerchantRecord(
      snap.data() as unknown as Partial<Merchant> & { id: number },
    );
    const merged = sanitizeMerchantPayload(
      {
        ...current,
        ...patch,
        ...(patch.gateway_status && !patch.status
          ? { status: patch.gateway_status }
          : {}),
      },
      safeUid,
      safeUid,
    );
    const allowedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    for (const key of Object.keys(patch) as Array<keyof Merchant>) {
      if (key in merged && key !== 'id' && key !== 'cif') {
        allowedPatch[key] = merged[key as keyof typeof merged];
      }
    }
    if ('gateway_status' in patch) {
      allowedPatch.status = merged.status;
    }
    await updateDoc(ref, allowedPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createMakerCheckerInFirestore(
  uid: string,
  request: MakerCheckerRequest,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(request.id);
  const path = `workspaces/${safeUid}/makerCheckerRequests/${docId}`;
  try {
    await setDoc(doc(db, 'workspaces', safeUid, 'makerCheckerRequests', docId), {
      ...sanitizeMakerCheckerPayload(request, safeUid, safeUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMakerCheckerDecisionInFirestore(
  uid: string,
  requestId: string,
  status: 'Approved' | 'Rejected',
  reviewedBy: string,
  reviewedAt: string,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(requestId);
  const path = `workspaces/${safeUid}/makerCheckerRequests/${docId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, 'makerCheckerRequests', docId), {
      status,
      reviewedBy: clampStr(reviewedBy, FIELD_LIMITS.actor, 'Ops Checker'),
      reviewedAt: clampStr(reviewedAt, 40, '2026-11-30 00:00'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function appendAuditLogInFirestore(
  uid: string,
  entry: AuditLogEntry,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(entry.id);
  const path = `workspaces/${safeUid}/auditLogs/${docId}`;
  try {
    await setDoc(doc(db, 'workspaces', safeUid, 'auditLogs', docId), {
      ...sanitizeAuditLogPayload(entry, safeUid, safeUid),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createOnboardingItemInFirestore(
  uid: string,
  item: OnboardingPipelineItem,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(item.id);
  const path = `workspaces/${safeUid}/onboardingItems/${docId}`;
  try {
    await setDoc(doc(db, 'workspaces', safeUid, 'onboardingItems', docId), {
      ...sanitizeOnboardingPayload(item, safeUid, safeUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOnboardingItemInFirestore(
  uid: string,
  itemId: string,
  patch: Partial<
    Pick<
      OnboardingPipelineItem,
      | 'stage'
      | 'kycStatus'
      | 'riskRating'
      | 'merchantNameEn'
      | 'cif'
      | 'channel'
      | 'merchantType'
      | 'notes'
      | 'inspectionRecord'
    >
  >,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(itemId);
  const path = `workspaces/${safeUid}/onboardingItems/${docId}`;
  try {
    const cleanPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.stage !== undefined) cleanPatch.stage = patch.stage;
    if (patch.kycStatus !== undefined) cleanPatch.kycStatus = patch.kycStatus;
    if (patch.riskRating !== undefined) cleanPatch.riskRating = patch.riskRating;
    if (patch.merchantNameEn !== undefined) {
      cleanPatch.merchantNameEn = clampStr(
        patch.merchantNameEn,
        FIELD_LIMITS.merchantName,
        'Merchant',
      );
    }
    if (patch.cif !== undefined) {
      cleanPatch.cif = clampStr(patch.cif, FIELD_LIMITS.cif, '0000000');
    }
    if (patch.channel !== undefined) cleanPatch.channel = patch.channel;
    if (patch.merchantType !== undefined) cleanPatch.merchantType = patch.merchantType;
    if (patch.notes !== undefined) {
      cleanPatch.notes = clampStr(patch.notes, FIELD_LIMITS.notes);
    }
    if (patch.inspectionRecord !== undefined) {
      cleanPatch.inspectionRecord = sanitizeOnboardingInspectionRecord(
        patch.inspectionRecord,
      );
    }
    await updateDoc(
      doc(db, 'workspaces', safeUid, 'onboardingItems', docId),
      cleanPatch,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acknowledgeAlertInFirestore(
  uid: string,
  alertId: string,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(alertId);
  const path = `workspaces/${safeUid}/velocityAlerts/${docId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, 'velocityAlerts', docId), {
      acknowledged: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTicketStatusInFirestore(
  uid: string,
  ticketId: string,
  status: SupportTicket['status'],
  slaRemainingSec: number,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(ticketId);
  const path = `workspaces/${safeUid}/supportTickets/${docId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, 'supportTickets', docId), {
      status,
      slaRemainingSec: Math.max(0, Math.round(slaRemainingSec)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectInFirestore(
  uid: string,
  projectId: string,
  status: ProjectInitiative['status'],
  progress: number,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(projectId);
  const path = `workspaces/${safeUid}/projects/${docId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, 'projects', docId), {
      status,
      progress: Math.min(100, Math.max(0, Math.round(progress))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateKpiUnitInFirestore(
  uid: string,
  unitId: string,
  achievedPoints: number,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(unitId);
  const path = `workspaces/${safeUid}/kpiUnits/${docId}`;
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, 'kpiUnits', docId), {
      achievedPoints: Math.max(0, achievedPoints),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertSupportKeyTicketInFirestore(
  uid: string,
  ticket: SupportKeyTicket,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(ticket.id);
  const path = `workspaces/${safeUid}/supportKeyTickets/${docId}`;
  try {
    const ref = doc(db, 'workspaces', safeUid, 'supportKeyTickets', docId);
    const snap = await getDoc(ref);
    const payload = sanitizeSupportKeyTicketPayload(ticket, safeUid, safeUid);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const {
        id: _id,
        ownerId: _o,
        workspaceId: _w,
        ticketCreatedAt: _tc,
        ...updatable
      } = payload;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchUpsertSupportKeyTicketsInFirestore(
  uid: string,
  tickets: SupportKeyTicket[],
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const colPath = `workspaces/${safeUid}/supportKeyTickets`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'workspaces', safeUid, 'supportKeyTickets'),
        where('ownerId', '==', safeUid),
      ),
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    for (let i = 0; i < tickets.length; i += 400) {
      const batch = writeBatch(db);
      for (const ticket of tickets.slice(i, i + 400)) {
        const docId = sanitizeId(ticket.id);
        const ref = doc(db, 'workspaces', safeUid, 'supportKeyTickets', docId);
        const payload = sanitizeSupportKeyTicketPayload(ticket, safeUid, safeUid);
        if (existingIds.has(docId)) {
          const {
            id: _id,
            ownerId: _o,
            workspaceId: _w,
            ticketCreatedAt: _tc,
            ...updatable
          } = payload;
          batch.update(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function deleteSupportKeyTicketInFirestore(
  uid: string,
  ticketId: string,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(ticketId);
  const path = `workspaces/${safeUid}/supportKeyTickets/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', safeUid, 'supportKeyTickets', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetWorkspaceInFirestore(uid: string): Promise<void> {
  const safeUid = sanitizeId(uid);
  const cols = [
    'merchants',
    'makerCheckerRequests',
    'onboardingItems',
    'velocityAlerts',
    'supportTickets',
    'projects',
    'kpiUnits',
    'supportKeyTickets',
  ];
  try {
    for (const colName of cols) {
      const snap = await getDocs(
        query(
          collection(db, 'workspaces', safeUid, colName),
          where('ownerId', '==', safeUid),
        ),
      );
      for (let i = 0; i < snap.docs.length; i += 400) {
        const delBatch = writeBatch(db);
        for (const d of snap.docs.slice(i, i + 400)) {
          delBatch.delete(d.ref);
        }
        await delBatch.commit();
      }
    }
    await seedWorkspaceCollections(safeUid, { includeAuditLogs: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${safeUid}`);
  }
}
