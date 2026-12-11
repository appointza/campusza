import { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  BookOpen,
  Settings,
  UserCircle,
  NotebookPen,
  TrendingUp,
  UsersRound,
  CalendarClock,
  Presentation,
  Shield,
  BellRing,
  FileSpreadsheet,
  Upload,
  ScrollText,
  Building2,
  Wallet,
  Library,
  BadgeCheck,
} from "lucide-react";
import { isNavItemActive } from "@/config/nav-active";

export { isNavItemActive } from "@/config/nav-active";

export type UserRole = "admin" | "admin_staff" | "staff" | "student" | "parent";

export interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  roles?: UserRole[];
  /** Visible only when session has users.isfactory (platform super admin). */
  superAdminOnly?: boolean;
  /** Visible only when the organization type is college or university. */
  collegeOnly?: boolean;
  /** Hidden for a college or university. School grade promotion is not the college path. */
  schoolOnly?: boolean;
  /** Plain label used when the organization is a college or university. */
  collegeLabel?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  /** Plain group label used when the organization is a college or university. */
  collegeLabel?: string;
  icon: ReactNode;
  items: NavItem[];
}

export interface AdminSidebarNav {
  standalone: NavItem[];
  groups: NavGroup[];
}

const navIcon = (Icon: LucideIcon) => <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />;

/** Admin sidebar: grouped structure (see bussines.md — navigation). */
export const adminSidebarNav: AdminSidebarNav = {
  standalone: [
    {
      label: "Registered schools",
      href: "/admin/platform",
      icon: navIcon(Building2),
      roles: ["admin", "admin_staff"],
      superAdminOnly: true,
    },
    {
      label: "Dashboard",
      href: "/admin",
      icon: navIcon(LayoutDashboard),
      roles: ["admin", "admin_staff"],
    },
  ],
  groups: [
    {
      id: "people",
      label: "People",
      icon: navIcon(UsersRound),
      items: [
        {
          label: "Classes",
          collegeLabel: "Sections",
          href: "/admin/classes",
          icon: navIcon(BookOpen),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Students",
          href: "/admin/students",
          icon: navIcon(GraduationCap),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Staff",
          href: "/admin/staff",
          icon: navIcon(Users),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Import",
          href: "/admin/import",
          icon: navIcon(Upload),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Fees",
          href: "/admin/fees",
          icon: navIcon(Wallet),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Move students",
          href: "/admin/promotion",
          icon: navIcon(TrendingUp),
          roles: ["admin", "admin_staff"],
          schoolOnly: true,
        },
      ],
    },
    {
      id: "college",
      label: "College",
      icon: navIcon(Library),
      items: [
        {
          label: "Courses",
          href: "/admin/courses",
          icon: navIcon(BookOpen),
          roles: ["admin", "admin_staff"],
          collegeOnly: true,
        },
        {
          label: "Batches",
          href: "/admin/admission-batches",
          icon: navIcon(UsersRound),
          roles: ["admin", "admin_staff"],
          collegeOnly: true,
        },
        {
          label: "Next semester",
          href: "/admin/academic-progress",
          icon: navIcon(TrendingUp),
          roles: ["admin", "admin_staff"],
          collegeOnly: true,
        },
      ],
    },
    {
      id: "timetable",
      label: "Day plan",
      collegeLabel: "Timetable",
      icon: navIcon(CalendarClock),
      items: [
        {
          label: "Period times",
          collegeLabel: "Lecture times",
          href: "/admin/bell-schedule",
          icon: navIcon(CalendarClock),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Class timetable",
          collegeLabel: "Timetable",
          href: "/admin/schedule",
          icon: navIcon(CalendarRange),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Holidays",
          collegeLabel: "College calendar",
          href: "/admin/calendar",
          icon: navIcon(CalendarDays),
          roles: ["admin", "admin_staff"],
        },
      ],
    },
    {
      id: "exams",
      label: "Exams",
      icon: navIcon(ScrollText),
      items: [
        {
          label: "Exams",
          href: "/admin/exams",
          icon: navIcon(ClipboardList),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Marks",
          href: "/admin/exam-marks",
          icon: navIcon(NotebookPen),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Approvals",
          href: "/admin/approvals",
          icon: navIcon(BadgeCheck),
          roles: ["admin", "admin_staff"],
        },
      ],
    },
    {
      id: "teaching",
      label: "Daily work",
      icon: navIcon(Presentation),
      items: [
        {
          label: "Attendance",
          href: "/admin/attendance",
          icon: navIcon(ClipboardList),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Homework",
          href: "/admin/homework",
          icon: navIcon(NotebookPen),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Leave requests",
          href: "/admin/leave",
          icon: navIcon(CalendarClock),
          roles: ["admin", "admin_staff"],
        },
      ],
    },
    {
      id: "administration",
      label: "More",
      icon: navIcon(Shield),
      items: [
        {
          label: "Notices",
          href: "/admin/notifications",
          icon: navIcon(BellRing),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Download",
          href: "/admin/reports",
          icon: navIcon(FileSpreadsheet),
          roles: ["admin", "admin_staff"],
        },
        {
          label: "Settings",
          href: "/admin/settings",
          icon: navIcon(Settings),
          roles: ["admin"],
        },
        {
          label: "My Profile",
          href: "/admin/profile",
          icon: navIcon(UserCircle),
          roles: ["admin", "admin_staff"],
        },
      ],
    },
  ],
};

function filterNavItems(
  items: NavItem[],
  role: UserRole,
  includeSuperAdmin: boolean,
  college: boolean
): NavItem[] {
  return items.filter((item) => {
    if (item.collegeOnly && !college) return false;
    if (item.schoolOnly && college) return false;
    if (includeSuperAdmin) {
      return item.superAdminOnly && (!item.roles || item.roles.includes(role));
    }
    if (item.superAdminOnly) return false;
    return !item.roles || item.roles.includes(role);
  });
}

export function getAdminSidebarNav(
  role: UserRole,
  includeSuperAdmin = false,
  institutionType = "school"
): AdminSidebarNav {
  const college = institutionType === "college" || institutionType === "university";
  if (includeSuperAdmin) {
    return {
      standalone: filterNavItems(adminSidebarNav.standalone, role, true, college),
      groups: [],
    };
  }
  return {
    standalone: filterNavItems(adminSidebarNav.standalone, role, false, college),
    groups: adminSidebarNav.groups
      .map((group) => ({
        ...group,
        label: college && group.collegeLabel ? group.collegeLabel : group.label,
        items: filterNavItems(group.items, role, false, college).map((item) =>
          college && item.collegeLabel ? { ...item, label: item.collegeLabel } : item
        ),
      }))
      .filter((group) => group.items.length > 0),
  };
}

export function flattenAdminNav(role: UserRole, includeSuperAdmin = false): NavItem[] {
  const { standalone, groups } = getAdminSidebarNav(role, includeSuperAdmin);
  return [...standalone, ...groups.flatMap((g) => g.items)];
}

export function getNavGroupIdForPath(pathname: string, groups: NavGroup[]): string | null {
  for (const group of groups) {
    if (group.items.some((item) => isNavItemActive(item.href, pathname))) {
      return group.id;
    }
  }
  return null;
}

export const staffNavItems: NavItem[] = [
  {
    label: "Dashboard",
    href: "/staff",
    icon: navIcon(LayoutDashboard),
    roles: ["staff"],
  },
  {
    label: "Classes & attendance",
    collegeLabel: "Sections & attendance",
    href: "/staff/classes",
    icon: navIcon(ClipboardList),
    roles: ["staff"],
  },
  {
    label: "Timetable",
    href: "/staff/schedule",
    icon: navIcon(CalendarRange),
    roles: ["staff"],
  },
  {
    label: "Homework",
    href: "/staff/classes?tab=homework",
    icon: navIcon(NotebookPen),
    roles: ["staff"],
  },
  {
    label: "Students",
    href: "/staff/students",
    icon: navIcon(GraduationCap),
    roles: ["staff"],
  },
  {
    label: "Exam marks",
    href: "/staff/exam-marks",
    icon: navIcon(ClipboardList),
    roles: ["staff"],
  },
  {
    label: "Notices",
    href: "/staff/notifications",
    icon: navIcon(BellRing),
    roles: ["staff"],
  },
  {
    label: "Profile",
    href: "/staff/profile",
    icon: navIcon(UserCircle),
    roles: ["staff"],
  },
];

export const studentNavItems: NavItem[] = [
  {
    label: "Home",
    href: "/student",
    icon: navIcon(LayoutDashboard),
    roles: ["student"],
  },
  {
    label: "Schedule",
    href: "/student/timetable",
    icon: navIcon(CalendarRange),
    roles: ["student"],
  },
  {
    label: "Homework",
    href: "/student/homework",
    icon: navIcon(NotebookPen),
    roles: ["student"],
  },
  {
    label: "Exams",
    href: "/student/exams",
    icon: navIcon(ScrollText),
    roles: ["student"],
  },
  {
    label: "Results",
    href: "/student/exam-results",
    icon: navIcon(TrendingUp),
    roles: ["student"],
  },
  {
    label: "Fees",
    href: "/student/fees",
    icon: navIcon(Wallet),
    roles: ["student"],
  },
  {
    label: "Profile",
    href: "/student/profile",
    icon: navIcon(UserCircle),
    roles: ["student"],
  },
];

export const parentNavItems: NavItem[] = [
  { label: "Home", href: "/parent", icon: navIcon(LayoutDashboard), roles: ["parent"] },
  { label: "Schedule", href: "/parent/schedule", icon: navIcon(CalendarDays), roles: ["parent"] },
  { label: "Attendance", href: "/parent/attendance", icon: navIcon(ClipboardList), roles: ["parent"] },
  { label: "Homework", href: "/parent/homework", icon: navIcon(NotebookPen), roles: ["parent"] },
  { label: "Fees", href: "/parent/fees", icon: navIcon(Wallet), roles: ["parent"] },
  { label: "Results", href: "/parent/results", icon: navIcon(TrendingUp), roles: ["parent"] },
  { label: "Profile", href: "/parent/profile", icon: navIcon(UserCircle), roles: ["parent"] },
];

export const getNavItemsByRole = (role: UserRole, college = false): NavItem[] => {
  if (role === "admin" || role === "admin_staff") {
    return flattenAdminNav(role);
  }
  if (role === "staff") {
    return staffNavItems
      .filter((item) => !item.roles || item.roles.includes(role))
      .map((item) => (college && item.collegeLabel ? { ...item, label: item.collegeLabel } : item));
  }
  if (role === "student") {
    return studentNavItems.filter((item) => !item.roles || item.roles.includes(role));
  }
  if (role === "parent") {
    return parentNavItems.filter((item) => !item.roles || item.roles.includes(role));
  }
  return [];
};

export const hasAccessToRoute = (route: string, role: UserRole): boolean => {
  const navItems = getNavItemsByRole(role);
  const path = route.split("?")[0];
  return navItems.some(
    (item) => path === item.href.split("?")[0] || path.startsWith(`${item.href.split("?")[0]}/`)
  );
};
