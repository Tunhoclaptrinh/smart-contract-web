import { ApiError } from "@scw/api-client";
import type { ResourceDefinition } from "@scw/contracts";
import contract from "../../../../packages/contracts/resources.json";
import { platform } from "@/shared/api/platform";

/** Generic resources the gateway routes to identity (btl-backend `gateway/routes.json`). */
const ROUTED_RESOURCES = ["organizations", "users", "settings"];

/** The definitions of the resources this screen can actually list: a tab for any other is dead. */
const routed = (definitions: ResourceDefinition[]) =>
  definitions.filter((definition) =>
    ROUTED_RESOURCES.includes(definition.name),
  );

/**
 * The resource definitions the generic screen builds its columns and forms from. Identity answers
 * `GET /resources` with every resource of the shared contract, also those the gateway does not
 * route to it. A gateway without the route for the list itself answers 404 `ROUTE_NOT_FOUND`; the
 * same definitions then come from the shared contract the services are built from. Every other
 * failure is a real error.
 */
export async function loadDefinitions(): Promise<ResourceDefinition[]> {
  try {
    return routed(await platform.get<ResourceDefinition[]>("/resources"));
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "ROUTE_NOT_FOUND"))
      throw error;
    return routed(contract as ResourceDefinition[]);
  }
}
