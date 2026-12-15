// calendar module — one file per screen; list each file here.

import { shared } from "./shared";
import { page } from "./page";
import { team } from "./team";
import { agenda } from "./agenda";
import { holidays } from "./holidays";
import { khmerImport } from "./khmerImport";
import { bulkDayOff } from "./bulkDayOff";

export const calendar = { shared, page, team, agenda, holidays, khmerImport, bulkDayOff };
