import type { SVGProps } from "react";

/* A small, consistent stroke icon set (1.5px, 20px grid). */
type P = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => (
  <Icon {...p}><rect x="3" y="3" width="6" height="6" rx="1.5" /><rect x="11" y="3" width="6" height="6" rx="1.5" />
    <rect x="3" y="11" width="6" height="6" rx="1.5" /><rect x="11" y="11" width="6" height="6" rx="1.5" /></Icon>
);
export const IconPeople = (p: P) => (
  <Icon {...p}><circle cx="8" cy="7" r="3" /><path d="M2.5 16.5c.7-2.6 2.9-4 5.5-4s4.8 1.4 5.5 4" />
    <path d="M13 4.3a3 3 0 0 1 0 5.4M15 12.8c1.3.6 2.1 1.9 2.5 3.7" /></Icon>
);
export const IconPipeline = (p: P) => (
  <Icon {...p}><rect x="2.5" y="3" width="4" height="14" rx="1.2" /><rect x="8" y="3" width="4" height="9" rx="1.2" />
    <rect x="13.5" y="3" width="4" height="11.5" rx="1.2" /></Icon>
);
export const IconMail = (p: P) => (
  <Icon {...p}><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="m3 5.5 7 5.5 7-5.5" /></Icon>
);
export const IconUser = (p: P) => (
  <Icon {...p}><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><circle cx="7.5" cy="9" r="2" />
    <path d="M4.8 13.8c.5-1.2 1.5-1.8 2.7-1.8s2.2.6 2.7 1.8M12 8h3M12 11h3" /></Icon>
);
export const IconDatabase = (p: P) => (
  <Icon {...p}><ellipse cx="10" cy="5" rx="6" ry="2.2" /><path d="M4 5v10c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2V5" />
    <path d="M4 10c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2" /></Icon>
);
export const IconArrowRight = (p: P) => (<Icon {...p}><path d="M4 10h12M11 5l5 5-5 5" /></Icon>);
export const IconArrowLeft = (p: P) => (<Icon {...p}><path d="M16 10H4M9 5l-5 5 5 5" /></Icon>);
export const IconSearch = (p: P) => (<Icon {...p}><circle cx="9" cy="9" r="5.5" /><path d="m13 13 4 4" /></Icon>);
export const IconCheck = (p: P) => (<Icon {...p}><path d="m4.5 10.5 3.5 3.5 7.5-8" /></Icon>);
export const IconCopy = (p: P) => (
  <Icon {...p}><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /></Icon>
);
export const IconRefresh = (p: P) => (
  <Icon {...p}><path d="M16.5 8A6.5 6.5 0 0 0 4.6 6M3.5 12a6.5 6.5 0 0 0 11.9 2" /><path d="M16.5 3.5V8H12M3.5 16.5V12H8" /></Icon>
);
export const IconPaperclip = (p: P) => (
  <Icon {...p}><path d="m15.5 9.5-6 6a3.5 3.5 0 0 1-5-5l6.5-6.5a2.3 2.3 0 0 1 3.3 3.3l-6.4 6.4a1.2 1.2 0 0 1-1.7-1.7L12 6.2" /></Icon>
);
export const IconSend = (p: P) => (<Icon {...p}><path d="M17.5 2.5 9 11M17.5 2.5 12 17.5l-3-6.5-6.5-3z" /></Icon>);
export const IconExternal = (p: P) => (<Icon {...p}><path d="M11 3h6v6M17 3l-8 8M14 12v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" /></Icon>);
export const IconLogout = (p: P) => (<Icon {...p}><path d="M8 17H4.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1H8M13 14l4-4-4-4M17 10H8" /></Icon>);
export const IconSpark = (p: P) => (<Icon {...p}><path d="M10 2.5v4M10 13.5v4M2.5 10h4M13.5 10h4M5 5l2.5 2.5M12.5 12.5 15 15M15 5l-2.5 2.5M7.5 12.5 5 15" /></Icon>);
export const IconClock = (p: P) => (<Icon {...p}><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2" /></Icon>);
export const IconTrash = (p: P) => (<Icon {...p}><path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.8 10.6a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9l.8-10.6" /></Icon>);
export const IconUpload = (p: P) => (<Icon {...p}><path d="M10 13V3.5M6 7.5l4-4 4 4M3.5 13v2.5a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V13" /></Icon>);
export const IconShield = (p: P) => (<Icon {...p}><path d="M10 2.5 4 5v4.5c0 3.8 2.6 6.6 6 8 3.4-1.4 6-4.2 6-8V5z" /><path d="m7.5 10 2 2 3.5-4" /></Icon>);
export const IconLink = (p: P) => (<Icon {...p}><path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" /></Icon>);
export const IconChevronDown = (p: P) => (<Icon {...p}><path d="m5 8 5 5 5-5" /></Icon>);
export const IconX = (p: P) => (<Icon {...p}><path d="M5 5l10 10M15 5 5 15" /></Icon>);
export const IconPlus = (p: P) => (<Icon {...p}><path d="M10 4v12M4 10h12" /></Icon>);
