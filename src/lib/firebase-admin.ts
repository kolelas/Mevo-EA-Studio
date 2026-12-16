import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let projectId = 'hardy-handbook-tmn89';
try {
  const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (raw?.projectId) {
      projectId = raw.projectId;
    }
  }
} catch {
  // Use default
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId,
    });

export const adminAuth = getAuth(adminApp);
