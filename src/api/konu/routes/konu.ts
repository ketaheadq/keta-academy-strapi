/**
 * konu router. Not public: only API tokens (the import script) and the admin panel use it.
 */

import { factories } from "@strapi/strapi";

export default factories.createCoreRouter("api::konu.konu");
