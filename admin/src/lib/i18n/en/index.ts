import { auditLogs } from "./audit-logs";
import { auth } from "./auth";
import { billing } from "./billing";
import { common } from "./common";
import { companies } from "./companies";
import { dashboard } from "./dashboard";
import { exchangeRates } from "./exchange-rates";
import { modules } from "./modules";
import { plans } from "./plans";
import { subscriptions } from "./subscriptions";
import { taxRates } from "./tax-rates";
import { team } from "./team";

export const en = { auth, common, companies, plans, subscriptions, auditLogs, taxRates, exchangeRates, team, dashboard, modules, billing };
export type Dictionary = typeof en;
