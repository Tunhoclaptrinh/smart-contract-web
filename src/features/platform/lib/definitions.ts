import { ApiError } from "@scw/api-client";
import type { ResourceDefinition } from "@scw/contracts";
import contract from "../../../../packages/contracts/resources.json";
import { platform } from "@/shared/api/platform";

/** Generic resources the gateway routes to identity (btl-backend `gateway/routes.json`). */
const ROUTED_RESOURCES = ["organizations", "users", "settings"];

/**
 * The resource definitions the generic screen builds its columns and forms from. The gateway
 * routes each resource (`/resources/<name>`) but not the list of definitions (`/resources`), so
 * that one answer is 404 `ROUTE_NOT_FOUND` and the definitions of the routed resources come from
 * the shared contract the services are built from. Every other failure is a real error.
 */
export async function loadDefinitions(): Promise<ResourceDefinition[]> {
  try {
    return await platform.get<ResourceDefinition[]>("/resources");
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "ROUTE_NOT_FOUND"))
      throw error;
    return (contract as ResourceDefinition[]).filter((definition) =>
      ROUTED_RESOURCES.includes(definition.name),
    );
  }
}
