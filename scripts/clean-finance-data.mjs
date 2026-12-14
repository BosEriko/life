import { cleanPlan, cleanUser, connect, financeUsers, migrateUser, options } from "./finance-data.mjs";

const { apply, uid } = options(process.argv.slice(2));
const { db, projectId } = connect();
let users = await financeUsers(db, uid);
console.log(`${apply ? "APPLY" : "DRY RUN"} · ${projectId} · ${users.length} users with finance data`);
for (const user of users) console.log("migrate", user.uid, JSON.stringify(await migrateUser(db, user, apply)));
if (apply) users = await financeUsers(db, uid);
for (const user of users) {
  const plan = cleanPlan(user);
  console.log("clean", user.uid, JSON.stringify({ ready: plan.ready, counts: plan.counts, unknown: plan.unknown }));
  if (!plan.ready) console.log("  skipped until migrated");
  else if (apply) await cleanUser(db, user, plan);
}
