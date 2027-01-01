import type { ReactNode } from 'react'

function Icon({ size = 18, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

interface Props {
  size?: number
}

export const PlusIcon = (p: Props) => <Icon {...p}><path d="M12 4v16M4 12h16" /></Icon>
export const UploadIcon = (p: Props) => <Icon {...p}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14" /></Icon>
export const DownloadIcon = (p: Props) => <Icon {...p}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14" /></Icon>
export const ColumnsIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16M15 4v16" />
  </Icon>
)
export const FilterIcon = (p: Props) => <Icon {...p}><path d="M4 7h16M7 12h10M10 17h4" /></Icon>
export const ArrowDownIcon = (p: Props) => <Icon {...p}><path d="M12 4v16M5 13l7 7 7-7" /></Icon>
export const CloseIcon = (p: Props) => <Icon {...p}><path d="M5 5l14 14M19 5 5 19" /></Icon>
export const CheckIcon = (p: Props) => <Icon {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>
export const PencilIcon = (p: Props) => <Icon {...p}><path d="M4 20l1-4L16.5 4.5l3 3L8 19l-4 1Z" /></Icon>
export const FileIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5" />
  </Icon>
)
export const TrashIcon = (p: Props) => <Icon {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></Icon>
export const EyeIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M2.5 12C4.6 8 8 6 12 6s7.4 2 9.5 6c-2.1 4-5.5 6-9.5 6s-7.4-2-9.5-6Z" />
    <circle cx="12" cy="12" r="2.8" />
  </Icon>
)
export const DotsIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="5" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="19" cy="12" r="1" fill="currentColor" />
  </Icon>
)
export const ChevronIcon = (p: Props) => <Icon {...p}><path d="m9 5 7 7-7 7" /></Icon>
export const SearchIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </Icon>
)
export const PaletteIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" />
    <circle cx="7.5" cy="11.5" r="1.2" fill="currentColor" />
    <circle cx="10" cy="7.5" r="1.2" fill="currentColor" />
    <circle cx="14.5" cy="7.5" r="1.2" fill="currentColor" />
  </Icon>
)
export const SettingsIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
  </Icon>
)
export const UserIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6" />
  </Icon>
)
export const AccountIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="10" r="3" />
    <path d="M6.5 18.5c1.3-2 3.2-3 5.5-3s4.2 1 5.5 3" />
  </Icon>
)
export const LogoutIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M10 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
    <path d="M15 17l5-5-5-5M20 12H9" />
  </Icon>
)
export const BackIcon = (p: Props) => <Icon {...p}><path d="M15 5l-7 7 7 7" /></Icon>
export const CompanyIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M4 21V5l9-2v18M13 9h7v12M2 21h20" />
    <path d="M8 8.5h1M8 12.5h1M8 16.5h1M16.5 13h.5M16.5 17h.5" />
  </Icon>
)
