import { readSettings } from "./config/settings";
import type { Settings } from "./config/types";
import { RejectedRequest } from "./http/errors";
import { errorResponse } from "./http/responses";
import type { RouteHandler } from "./http/types";
import { handleDiscovery, VOTE_PATH } from "./routes/discovery";
import { handleVote } from "./routes/vote";

const ROUTES: Record<string, Partial<Record<string, RouteHandler>>> = {
  [VOTE_PATH]: { POST: handleVote },
  "/openapi.json": { GET: handleDiscovery },
};

const routeFor = (pathname: string, method: string): RouteHandler | undefined => {
  const methods = Object.hasOwn(ROUTES, pathname) ? ROUTES[pathname] : undefined;
  return methods && Object.hasOwn(methods, method) ? methods[method] : undefined;
};

const errorResponseFor = (error: unknown): Response => {
  if (error instanceof RejectedRequest)
    return errorResponse(error.code, error.message, error.status, error.details);
  console.error("request failed", error);
  return errorResponse("internal_error", "Something went wrong", 500);
};

export default {
  async fetch(request, env): Promise<Response> {
    let settings: Settings;
    try {
      settings = readSettings(env);
    } catch (error) {
      console.error("invalid worker settings", error);
      return errorResponse("server_misconfigured", "Server configuration error", 500);
    }

    const route = routeFor(new URL(request.url).pathname, request.method);
    if (!route) return errorResponse("not_found", "Not found", 404);

    return route({ request, settings }).catch(errorResponseFor);
  },
} satisfies ExportedHandler<Env>;
