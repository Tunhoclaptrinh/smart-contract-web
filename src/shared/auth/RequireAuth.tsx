import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Forbidden } from "./Forbidden";
import { homeByRole, routeAllowed } from "../layout/navConfig";
import { useSession } from "./session";

/** Gate for signed-in routes; denied screens show the shared forbidden block. */
export function RequireAuth() {
  const { user, restoring } = useSession();
  const location = useLocation();

  if (restoring) return null;
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!routeAllowed(location.pathname, user.permissions)) return <Forbidden />;
  return <Outlet />;
}

/** `/` sends each role to its own landing screen. */
export function HomeRedirect() {
  const { user } = useSession();
  return <Navigate to={user ? homeByRole[user.role] : "/login"} replace />;
}
