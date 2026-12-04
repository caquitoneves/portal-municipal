import { Module, type DynamicModule } from "@nestjs/common";
import {
  AdminAppearanceController,
  PublicAppearanceController,
} from "./modules/appearance/appearance.controller.ts";
import { AdminSiteController, PublicSiteController } from "./modules/site/site.controller.ts";
import { AdminAccess } from "./platform/auth/admin-access.ts";
import { LocalStorage } from "./platform/storage/local-storage.ts";
import { API_ENV, type Env } from "./env.ts";
import { IdentityController } from "./modules/identity/identity.controller.ts";
import { AdminTeamController } from "./modules/identity/team.controller.ts";
import { PublicOrganizations } from "./modules/orgs/index.ts";
import { OrgsController } from "./modules/orgs/orgs.controller.ts";
import { DatabaseService } from "./platform/db/database.service.ts";
import { RevalidationQueue } from "./platform/queue/revalidation.ts";
import {
  AdminTransparencyController,
  PublicTransparencyController,
} from "./modules/transparency/transparency.controller.ts";
import {
  AdminOmbudsmanController,
  PublicOmbudsmanController,
} from "./modules/ombudsman/ombudsman.controller.ts";
import { AdminSicController, PublicSicController } from "./modules/sic/sic.controller.ts";
import { AttendanceNotices } from "./platform/attendance/notices.ts";
import { AdminRadarController } from "./modules/radar/radar.controller.ts";
import {
  AdminGazetteController,
  PublicGazetteController,
} from "./modules/gazette/gazette.controller.ts";
import { GazetteWorker } from "./modules/gazette/gazette-worker.ts";
import { AdminPncpController, PublicPncpController } from "./modules/pncp/pncp.controller.ts";
import { PncpWorker } from "./modules/pncp/worker.ts";
import {
  PublicProtocolController,
  AdminProtocolController,
} from "./modules/protocol/protocol.controller.ts";
import { HealthController } from "./health/health.controller.ts";

@Module({
  controllers: [
    HealthController,
    PublicProtocolController,
    AdminProtocolController,
    AdminPncpController,
    PublicPncpController,
    AdminGazetteController,
    PublicGazetteController,
    AdminRadarController,
    PublicSicController,
    AdminSicController,
    PublicOmbudsmanController,
    AdminOmbudsmanController,
    IdentityController,
    AdminTeamController,
    OrgsController,
    AdminSiteController,
    PublicSiteController,
    PublicTransparencyController,
    AdminTransparencyController,
    AdminAppearanceController,
    PublicAppearanceController,
  ],
})
export class AppModule {
  static configure(env: Env): DynamicModule {
    return {
      module: AppModule,
      providers: [
        { provide: API_ENV, useValue: env },
        DatabaseService,
        RevalidationQueue,
        AttendanceNotices,
        GazetteWorker,
        PncpWorker,
        AdminAccess,
        LocalStorage,
        PublicOrganizations,
      ],
    };
  }
}
