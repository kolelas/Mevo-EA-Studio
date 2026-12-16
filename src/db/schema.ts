import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('ea'), // 'ea' | 'indicator'
  templateId: text('template_id').notNull().default('custom'),
  symbol: text('symbol').notNull().default('EURUSD'),
  timeframe: text('timeframe').notNull().default('H1'),
  description: text('description').notNull().default(''),
  strategyConfigJson: jsonb('strategy_config_json').notNull(),
  graphJson: jsonb('graph_json').notNull(),
  sourceFilesJson: jsonb('source_files_json').notNull(),
  backtestConfigJson: jsonb('backtest_config_json').notNull(),
  aiConfigJson: jsonb('ai_config_json').notNull(),
  versionNumber: integer('version_number').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const projectVersions = pgTable('project_versions', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  label: text('label').notNull(),
  strategyConfigJson: jsonb('strategy_config_json').notNull(),
  graphJson: jsonb('graph_json').notNull(),
  sourceFilesJson: jsonb('source_files_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const backtestRuns = pgTable('backtest_runs', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  timeframe: text('timeframe').notNull(),
  mode: text('mode').notNull().default('historical'),
  configJson: jsonb('config_json').notNull(),
  metricsJson: jsonb('metrics_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applicationLogs = pgTable('application_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  level: text('level').notNull().default('info'),
  category: text('category').notNull().default('studio'),
  message: text('message').notNull(),
  metaJson: jsonb('meta_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  backtestRuns: many(backtestRuns),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  versions: many(projectVersions),
  backtestRuns: many(backtestRuns),
}));

export const projectVersionsRelations = relations(projectVersions, ({ one }) => ({
  project: one(projects, {
    fields: [projectVersions.projectId],
    references: [projects.id],
  }),
}));

export const backtestRunsRelations = relations(backtestRuns, ({ one }) => ({
  project: one(projects, {
    fields: [backtestRuns.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [backtestRuns.userId],
    references: [users.id],
  }),
}));
