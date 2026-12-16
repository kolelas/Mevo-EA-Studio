import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  applicationLogs,
  backtestRuns,
  projectVersions,
  projects,
  users,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName, updatedAt: new Date() },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUserProjects(uid: string) {
  try {
    return await db
      .select({
        id: projects.id,
        name: projects.name,
        kind: projects.kind,
        templateId: projects.templateId,
        symbol: projects.symbol,
        timeframe: projects.timeframe,
        description: projects.description,
        strategyConfigJson: projects.strategyConfigJson,
        graphJson: projects.graphJson,
        sourceFilesJson: projects.sourceFilesJson,
        backtestConfigJson: projects.backtestConfigJson,
        aiConfigJson: projects.aiConfigJson,
        versionNumber: projects.versionNumber,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .innerJoin(users, eq(projects.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(projects.updatedAt));
  } catch (error) {
    console.error('Failed to list projects:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserProjectById(uid: string, projectId: number) {
  try {
    const rows = await db
      .select({
        id: projects.id,
        name: projects.name,
        kind: projects.kind,
        templateId: projects.templateId,
        symbol: projects.symbol,
        timeframe: projects.timeframe,
        description: projects.description,
        strategyConfigJson: projects.strategyConfigJson,
        graphJson: projects.graphJson,
        sourceFilesJson: projects.sourceFilesJson,
        backtestConfigJson: projects.backtestConfigJson,
        aiConfigJson: projects.aiConfigJson,
        versionNumber: projects.versionNumber,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .innerJoin(users, eq(projects.userId, users.id))
      .where(and(eq(users.uid, uid), eq(projects.id, projectId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to load project:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export interface SaveProjectPayload {
  name: string;
  kind: string;
  templateId: string;
  symbol: string;
  timeframe: string;
  description: string;
  strategyConfigJson: unknown;
  graphJson: unknown;
  sourceFilesJson: unknown;
  backtestConfigJson: unknown;
  aiConfigJson: unknown;
  versionLabel?: string;
}

export async function createUserProject(uid: string, email: string, payload: SaveProjectPayload) {
  try {
    const user = await getOrCreateUser(uid, email);
    const inserted = await db
      .insert(projects)
      .values({
        userId: user.id,
        name: payload.name,
        kind: payload.kind,
        templateId: payload.templateId,
        symbol: payload.symbol,
        timeframe: payload.timeframe,
        description: payload.description,
        strategyConfigJson: payload.strategyConfigJson,
        graphJson: payload.graphJson,
        sourceFilesJson: payload.sourceFilesJson,
        backtestConfigJson: payload.backtestConfigJson,
        aiConfigJson: payload.aiConfigJson,
        versionNumber: 1,
      })
      .returning();

    const created = inserted[0];

    await db.insert(projectVersions).values({
      projectId: created.id,
      versionNumber: 1,
      label: payload.versionLabel ?? 'Initial Snapshot',
      strategyConfigJson: payload.strategyConfigJson,
      graphJson: payload.graphJson,
      sourceFilesJson: payload.sourceFilesJson,
    });

    await db.insert(applicationLogs).values({
      userId: user.id,
      projectId: created.id,
      level: 'info',
      category: 'project',
      message: `Created project "${created.name}" (${created.kind.toUpperCase()})`,
    });

    return created;
  } catch (error) {
    console.error('Failed to create project:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateUserProject(
  uid: string,
  projectId: number,
  payload: SaveProjectPayload,
  createVersionSnapshot = true,
) {
  try {
    const existing = await getUserProjectById(uid, projectId);
    if (!existing) return null;

    const nextVersion = createVersionSnapshot ? existing.versionNumber + 1 : existing.versionNumber;

    const updatedRows = await db
      .update(projects)
      .set({
        name: payload.name,
        kind: payload.kind,
        templateId: payload.templateId,
        symbol: payload.symbol,
        timeframe: payload.timeframe,
        description: payload.description,
        strategyConfigJson: payload.strategyConfigJson,
        graphJson: payload.graphJson,
        sourceFilesJson: payload.sourceFilesJson,
        backtestConfigJson: payload.backtestConfigJson,
        aiConfigJson: payload.aiConfigJson,
        versionNumber: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId))
      .returning();

    const updated = updatedRows[0];

    if (createVersionSnapshot) {
      await db.insert(projectVersions).values({
        projectId: updated.id,
        versionNumber: nextVersion,
        label: payload.versionLabel ?? `v${nextVersion} Saved`,
        strategyConfigJson: payload.strategyConfigJson,
        graphJson: payload.graphJson,
        sourceFilesJson: payload.sourceFilesJson,
      });
    }

    return updated;
  } catch (error) {
    console.error('Failed to update project:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteUserProject(uid: string, projectId: number) {
  try {
    const existing = await getUserProjectById(uid, projectId);
    if (!existing) return false;
    await db.delete(projects).where(eq(projects.id, projectId));
    return true;
  } catch (error) {
    console.error('Failed to delete project:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listProjectVersions(uid: string, projectId: number) {
  try {
    const project = await getUserProjectById(uid, projectId);
    if (!project) return [];
    return await db
      .select()
      .from(projectVersions)
      .where(eq(projectVersions.projectId, projectId))
      .orderBy(desc(projectVersions.versionNumber));
  } catch (error) {
    console.error('Failed to list versions:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordBacktestRun(
  uid: string,
  email: string,
  projectId: number,
  data: { symbol: string; timeframe: string; mode: string; configJson: unknown; metricsJson: unknown },
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const project = await getUserProjectById(uid, projectId);
    if (!project) return null;

    const rows = await db
      .insert(backtestRuns)
      .values({
        projectId,
        userId: user.id,
        symbol: data.symbol,
        timeframe: data.timeframe,
        mode: data.mode,
        configJson: data.configJson,
        metricsJson: data.metricsJson,
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Failed to store backtest run:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listBacktestRuns(uid: string, projectId: number) {
  try {
    const project = await getUserProjectById(uid, projectId);
    if (!project) return [];
    return await db
      .select()
      .from(backtestRuns)
      .where(eq(backtestRuns.projectId, projectId))
      .orderBy(desc(backtestRuns.createdAt))
      .limit(20);
  } catch (error) {
    console.error('Failed to list backtest runs:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
