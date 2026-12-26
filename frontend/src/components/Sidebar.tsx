import { NavLink, useLocation } from "react-router-dom";
import { navigation } from "./navigation";

export function Navigation() {
  const { pathname } = useLocation();
  return (
    <nav className="main-nav" aria-label="Main navigation">
      {navigation.map(({ name, href }) => (
        <NavLink
          key={href}
          to={href}
          aria-label={name}
          end
          className={({ isActive }) =>
            isActive || (pathname === "/agent-call" && href === "/appointments") ? "current" : ""
          }
        >
          <span className="full-label">{name}</span>
          <span className="short-label">{name === "Appointments" ? "Visits" : name === "Summaries" ? "Records" : name}</span>
        </NavLink>
      ))}
    </nav>
  );
}
