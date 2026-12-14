import { cert, initializeApp } from "firebase-admin/app";
import { FieldPath, FieldValue, getFirestore } from "firebase-admin/firestore";

const TARGET = "PHP";
const CURRENCIES = ["PHP", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY", "HKD", "SGD", "KRW", "INR", "AED", "NZD"];
const ZERO_DECIMAL = ["JPY", "KRW"];
const RETIRED = { accounts: ["currency"], budgets: ["currency"], records: ["currency"] };
const KNOWN = {
  settings: ["accounts", "budgets", "categories", "labels", "currency", "revision", "accountsLocked", "budgetsLocked", "budgetsJobLossMode", "lastRecalculatedAt", "emergencyFundMonths", "emergencyFundAverageMonths", "emergencyFundUseBudget"],
  accounts: ["id", "name", "color", "type", "initialMinor", "balanceMinor", "excludeFromStatistics", "provider", "order", "deletedAt", "hiddenAt", "source"],
  budgets: ["id", "name", "color", "icon", "amountMinor", "period", "categoryIds", "accountIds", "labels", "fixed", "freezable", "deadlineDay", "order"],
  records: ["id", "type", "amountMinor", "accountId", "destinationId", "category", "labels", "date", "occurredAt", "description", "debtAction", "taskId", "wiseId"],
};

const legacy = (item) => item.currency !== undefined && item.currency !== TARGET;

function scaled(item, fields) {
  if (!CURRENCIES.includes(item.currency)) throw new Error(`Unknown currency ${JSON.stringify(item.currency)}`);
  const factor = ZERO_DECIMAL.includes(item.currency) ? 100 : 1;
  const patch = { currency: TARGET };
  if (factor !== 1) for (const field of fields) {
    patch[field] = item[field] * factor;
    if (!Number.isSafeInteger(patch[field])) throw new Error(`Unsafe amount in ${field}`);
  }
  return patch;
}

export function migrateRecord(record) {
  return legacy(record) ? scaled(record, ["amountMinor"]) : null;
}

export function migrateSettings(settings, tasks = {}, links = {}) {
  const accounts = settings.accounts ?? {};
  const currency = settings.currency ?? TARGET;
  const settingsPatch = [];
  const taskPatch = [];
  const changed = [];
  if (settings.currency === undefined) settingsPatch.push([["currency"], TARGET]);
  for (const [kind, fields] of [["accounts", ["initialMinor", "balanceMinor"]], ["budgets", ["amountMinor"]]]) {
    for (const [id, item] of Object.entries(settings[kind] ?? {})) {
      if (!legacy(item)) continue;
      const patch = scaled(item, fields);
      for (const [field, value] of Object.entries(patch)) settingsPatch.push([[kind, id, field], value]);
      const field = fields.at(-1);
      changed.push({ kind, name: item.name, from: item.currency, before: item[field], after: patch[field] ?? item[field], deleted: !!item.deletedAt });
    }
  }
  for (const [id, task] of Object.entries(tasks)) {
    const account = accounts[task.finance?.accountId];
    if (account && legacy(account) && ZERO_DECIMAL.includes(account.currency)) taskPatch.push([["tasks", id, "finance", "amountMinor"], task.finance.amountMinor * 100]);
  }
  const keptLinks = Object.fromEntries(Object.entries(links).filter(([key]) => key === currency));
  const droppedLinks = Object.entries(links).filter(([key]) => key !== currency);
  for (const [, id] of droppedLinks) if (accounts[id]) settingsPatch.push([["accounts", id, "source"], null]);
  return { settingsPatch, taskPatch, keptLinks, droppedLinks, changed };
}

export function cleanFields(kind, item) {
  return RETIRED[kind].filter((field) => item[field] !== undefined);
}

export function unknownFields(kind, item) {
  return Object.keys(item).filter((field) => !KNOWN[kind].includes(field) && !(RETIRED[kind] ?? []).includes(field));
}

export function connect() {
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) throw new Error("Run with: node --env-file=.env.local scripts/<script>.mjs");
  const db = getFirestore(initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) }));
  return { db, projectId };
}

export function options(argv) {
  const value = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  return { apply: argv.includes("--apply"), uid: value("--uid"), backup: value("--backup") };
}

const refs = (db, uid) => {
  const user = db.collection("users").doc(uid);
  return {
    settings: user.collection("financeSettings").doc("current"),
    tasks: user.collection("taskSettings").doc("current"),
    records: user.collection("financeRecords"),
    wise: db.collection("wiseConnections").doc(uid),
  };
};

export async function financeUsers(db, uid) {
  const ids = uid ? [uid] : (await db.collection("users").listDocuments()).map((ref) => ref.id);
  const users = [];
  for (const id of ids) {
    const ref = refs(db, id);
    const [settings, tasks, wise, records] = await Promise.all([ref.settings.get(), ref.tasks.get(), ref.wise.get(), ref.records.get()]);
    if (settings.exists || !records.empty) users.push({ uid: id, ref, settings, tasks, wise, records });
  }
  return users;
}

export function backupOf(user) {
  const wise = user.wise.data();
  if (wise) delete wise.token;
  return { uid: user.uid, settings: user.settings.data() ?? null, tasks: user.tasks.data() ?? null, wise: wise ?? null, records: Object.fromEntries(user.records.docs.map((doc) => [doc.id, doc.data()])) };
}

const updateArgs = (patch) => patch.flatMap(([path, value]) => [new FieldPath(...path), value]);

async function updateRecords(db, updates) {
  for (let index = 0; index < updates.length; index += 400) {
    const batch = db.batch();
    for (const { doc, patch } of updates.slice(index, index + 400)) batch.update(doc.ref, patch, { lastUpdateTime: doc.updateTime });
    await batch.commit();
  }
}

export async function migrateUser(db, user, apply) {
  const updates = user.records.docs.map((doc) => ({ doc, patch: migrateRecord(doc.data()), from: doc.data().currency })).filter((item) => item.patch);
  const plan = migrateSettings(user.settings.data() ?? {}, user.tasks.data()?.tasks, user.wise.data()?.accounts);
  const byCurrency = {};
  for (const { from } of updates) byCurrency[from] = (byCurrency[from] ?? 0) + 1;
  const summary = { records: byCurrency, settingsFields: plan.settingsPatch.length, tasks: plan.taskPatch.length, droppedWiseLinks: plan.droppedLinks.map(([key]) => key), changed: plan.changed };
  if (!apply) return summary;
  await updateRecords(db, updates);
  await db.runTransaction(async (tx) => {
    const [settings, tasks, wise] = await Promise.all([tx.get(user.ref.settings), tx.get(user.ref.tasks), tx.get(user.ref.wise)]);
    if (!settings.exists) return;
    const next = migrateSettings(settings.data(), tasks.data()?.tasks, wise.data()?.accounts);
    if (next.settingsPatch.length) tx.update(user.ref.settings, ...updateArgs(next.settingsPatch));
    if (next.taskPatch.length) tx.update(user.ref.tasks, ...updateArgs(next.taskPatch));
    if (next.droppedLinks.length) tx.update(user.ref.wise, { accounts: next.keptLinks });
  });
  return summary;
}

export function cleanPlan(user) {
  const settings = user.settings.data() ?? {};
  const unknown = {};
  const note = (kind, item) => { for (const field of unknownFields(kind, item)) unknown[`${kind}.${field}`] = (unknown[`${kind}.${field}`] ?? 0) + 1; };
  note("settings", settings);
  const paths = [];
  const counts = { accounts: 0, budgets: 0, records: 0 };
  for (const kind of ["accounts", "budgets"]) for (const [id, item] of Object.entries(settings[kind] ?? {})) {
    note(kind, item);
    for (const field of cleanFields(kind, item)) { paths.push([kind, id, field]); counts[kind] += 1; }
  }
  const updates = [];
  for (const doc of user.records.docs) {
    note("records", doc.data());
    const fields = cleanFields("records", doc.data());
    if (fields.length) { updates.push({ doc, patch: Object.fromEntries(fields.map((field) => [field, FieldValue.delete()])) }); counts.records += 1; }
  }
  return { ready: settings.currency !== undefined && !user.records.docs.some((doc) => legacy(doc.data())) && !["accounts", "budgets"].some((kind) => Object.values(settings[kind] ?? {}).some(legacy)), paths, updates, counts, unknown };
}

export async function cleanUser(db, user, plan) {
  if (plan.paths.length) await user.ref.settings.update(...updateArgs(plan.paths.map((path) => [path, FieldValue.delete()])));
  await updateRecords(db, plan.updates);
}
