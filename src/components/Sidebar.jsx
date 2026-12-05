import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  LayoutDashboard,
  BookOpen,
  BookMarked,
  ShieldCheck,
  Award,
  HelpCircle,
  Tags,
  FileText,
  CalendarDays,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronRight,
  LogOut,
  UserPlus,
  ClipboardList,
  X,
  KeyRound,
  UserCog,
  Star,
} from "lucide-react";
import { selectCurrentUser, logoutUser } from "../store/slices/authSlice";
import afenetLogo from "../assets/images/afenet-logo.jpeg";

const baseLinks = [
  { to: "/", label: "My Dashboard", icon: LayoutDashboard },
  { to: "/catalog", label: "Course Catalog", icon: BookOpen },
  { to: "/classes", label: "Classes", icon: CalendarDays },
  { to: "/quizzes", label: "Quizzes", icon: HelpCircle },
  { to: "/assignments", label: "Assignments", icon: FileText },
];

const adminLinks = [
  { to: "/admin", label: "Overview", icon: ShieldCheck },
  { to: "/admin/courses", label: "Courses", icon: BookOpen },
  { to: "/admin/categories", label: "Categories", icon: Tags },
  { to: "/admin/users", label: "Users", icon: UserPlus },
  { to: "/admin/admins", label: "Admins", icon: UserCog, permission: "manage-admins" },
  { to: "/admin/classes", label: "Classes", icon: CalendarDays },
  { to: "/admin/certificates", label: "Certificates", icon: Award },
  { to: "/admin/reviews", label: "Reviews", icon: Star },
  { to: "/admin/enroll", label: "Enroll users", icon: ClipboardList },
  { to: "/admin/roles", label: "Roles & permissions", icon: KeyRound },
];

export default function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const [adminOpen, setAdminOpen] = useState(true);

  // Trainers only ever see the classes they teach on this page, so the nav
  // label reflects that; admins and learners both get the full, browsable
  // "Classes" list (learners self-enroll from there).
  const links = baseLinks
    // Admins manage classes from Admin → Classes, so skip the duplicate here.
    .filter((link) => !(link.to === "/classes" && currentUser.role === "admin"))
    .map((link) => {
      if (link.to === "/classes" && currentUser.role === "trainer") return { ...link, label: "My Classes" };
      if (link.to === "/quizzes" && currentUser.role === "learner") return { ...link, label: "My Quizzes" };
      if (link.to === "/assignments" && currentUser.role === "learner") return { ...link, label: "My Assignments" };
      return link;
    });
  // Only learners earn certificates — admins manage them under Admin > Certificates.
  if (currentUser.role === "learner") {
    links.splice(2, 0, { to: "/my-courses", label: "My Courses", icon: BookMarked });
    links.push({ to: "/certificates", label: "My Certificates", icon: Award });
  }
  if (currentUser.role === "trainer") {
    links.splice(1, 0, { to: "/trainer/courses", label: "Courses", icon: BookMarked });
    links.push({ to: "/trainer/certificates", label: "Certificates", icon: Award });
  }

  // Send people back to the sign-in page for their kind of account.
  const handleLogout = () => {
    const signInPage = currentUser.role === "admin" ? "/admin/login" : "/login";
    dispatch(logoutUser());
    navigate(signInPage);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onCloseMobile} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-full shrink-0 flex-col overflow-hidden bg-gradient-to-b from-brand-800 via-brand-900 to-brand-950 text-brand-50 shadow-xl transition-all duration-200 lg:static
          ${collapsed ? "lg:w-[76px]" : "lg:w-64"}
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"} w-64 lg:translate-x-0`}
      >
        {/* Decorative glow accents to make the gradient feel intentional, not flat */}
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 -left-10 h-40 w-40 rounded-full bg-brand-300/10 blur-3xl" />

        <div className="relative flex items-center justify-between gap-2 border-b border-white/10 px-4 py-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-white/20">
              <img src={afenetLogo} alt="AFENET" className="h-full w-full object-contain" />
            </div>
            {!collapsed && <span className="truncate text-sm font-bold tracking-tight text-white">Afenet LMS</span>}
          </div>
          <button onClick={onCloseMobile} className="text-brand-100/70 hover:text-white lg:hidden">
            <X size={18} />
          </button>
          <button
            onClick={onToggleCollapse}
            className="hidden shrink-0 text-brand-100/70 hover:text-white lg:block"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>

        <nav className="relative flex-1 space-y-1 overflow-y-auto p-3">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={onCloseMobile}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  collapsed ? "justify-center" : ""
                } ${
                  isActive
                    ? "bg-white/15 text-white shadow-sm ring-1 ring-white/10"
                    : "text-brand-100/75 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <Icon size={16} className="shrink-0" />
              {!collapsed && label}
            </NavLink>
          ))}

          {currentUser.role === "admin" && (
            <div className="pt-2">
              <button
                onClick={() => setAdminOpen((v) => !v)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider text-brand-200/60 hover:text-brand-100 ${
                  collapsed ? "justify-center" : "justify-between"
                }`}
              >
                {!collapsed && <span>Admin</span>}
                {!collapsed && (adminOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
                {collapsed && <ShieldCheck size={16} />}
              </button>
              {(adminOpen || collapsed) && (
                <div className="space-y-1">
                  {adminLinks
                    .filter((link) => !link.permission || currentUser.permissions?.includes(link.permission))
                    .map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/admin"}
                      onClick={onCloseMobile}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          collapsed ? "justify-center" : "pl-6"
                        } ${
                          isActive
                            ? "bg-white/15 text-white shadow-sm ring-1 ring-white/10"
                            : "text-brand-100/75 hover:bg-white/10 hover:text-white"
                        }`
                      }
                    >
                      <Icon size={15} className="shrink-0" />
                      {!collapsed && label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>

        <div className="relative border-t border-white/10 bg-black/10 p-3">
          <button
            onClick={handleLogout}
            title="Log out"
            className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-brand-100/70 transition hover:bg-white/10 hover:text-rose-300 ${
              collapsed ? "justify-center" : ""
            }`}
          >
            <LogOut size={14} />
            {!collapsed && "Log out"}
          </button>
        </div>
      </aside>
    </>
  );
}
